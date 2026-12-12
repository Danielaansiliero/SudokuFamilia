import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { dataProvider } from '../services';
import {
  cacheMessages,
  cacheScores,
  enqueueScore,
  isNetworkError,
  readCachedMessages,
  readCachedScores,
  readPendingScores,
  writePendingScores,
} from '../services/offline';
import type { ChatMessage, ScoreEntry } from '../types';
import { useAuth } from './AuthContext';

interface FamilyDataContextValue {
  scores: ScoreEntry[];
  messages: ChatMessage[];
  unreadCount: number;
  unreadRanking: number;
  markChatRead: () => void;
  refreshAll: () => Promise<void>;
  submitScore: (
    score: Omit<ScoreEntry, 'id' | 'createdAt' | 'familyId' | 'playerId' | 'playerNickname' | 'playerAvatar'>
  ) => Promise<ScoreEntry | null>;
  sendChatMessage: (text: string, kind?: 'text' | 'achievement') => Promise<void>;
  toggleReaction: (messageId: string, emoji: string) => Promise<void>;
}

const FamilyDataContext = createContext<FamilyDataContextValue | null>(null);

export function FamilyDataProvider({
  activeTab,
  children,
}: {
  activeTab: string;
  children: React.ReactNode;
}) {
  const { player } = useAuth();
  const [scores, setScores] = useState<ScoreEntry[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // Instante da última mensagem vista, guardado por jogador: não zera ao reabrir o app
  const seenKey = player ? `sudoku-familia-chat-seen-${player.id}` : '';
  const [lastSeenAt, setLastSeenAt] = useState('');

  useEffect(() => {
    setLastSeenAt(seenKey ? localStorage.getItem(seenKey) ?? '' : '');
  }, [seenKey]);

  const newestAt = messages.length ? messages[messages.length - 1].createdAt : '';

  const markSeen = useCallback(
    (at: string) => {
      if (!seenKey || !at) return;
      setLastSeenAt((prev) => (at > prev ? at : prev));
      const prev = localStorage.getItem(seenKey) ?? '';
      if (at > prev) localStorage.setItem(seenKey, at);
    },
    [seenKey]
  );

  // Na primeira vez (sem marca salva) o histórico existente conta como lido
  useEffect(() => {
    if (!seenKey || !newestAt) return;
    if (!localStorage.getItem(seenKey)) markSeen(newestAt);
  }, [seenKey, newestAt, markSeen]);

  // Com o chat aberto, tudo que chega é considerado lido
  useEffect(() => {
    if (activeTab === 'chat') markSeen(newestAt);
  }, [activeTab, newestAt, markSeen]);

  const unreadCount = useMemo(() => {
    if (!player || !lastSeenAt) return 0;
    return messages.filter((m) => m.playerId !== player.id && m.createdAt > lastSeenAt).length;
  }, [messages, lastSeenAt, player]);

  // Ranking: novas pontuações de outros jogadores desde a última visita à aba
  const rankKey = player ? `sudoku-familia-ranking-seen-${player.id}` : '';
  const [rankSeenAt, setRankSeenAt] = useState('');

  useEffect(() => {
    setRankSeenAt(rankKey ? localStorage.getItem(rankKey) ?? '' : '');
  }, [rankKey]);

  const newestScoreAt = useMemo(
    () => scores.reduce((max, s) => (s.createdAt > max ? s.createdAt : max), ''),
    [scores]
  );

  const markRankSeen = useCallback(
    (at: string) => {
      if (!rankKey || !at) return;
      setRankSeenAt((prev) => (at > prev ? at : prev));
      const prev = localStorage.getItem(rankKey) ?? '';
      if (at > prev) localStorage.setItem(rankKey, at);
    },
    [rankKey]
  );

  useEffect(() => {
    if (!rankKey || !newestScoreAt) return;
    if (!localStorage.getItem(rankKey)) markRankSeen(newestScoreAt);
  }, [rankKey, newestScoreAt, markRankSeen]);

  useEffect(() => {
    if (activeTab === 'ranking') markRankSeen(newestScoreAt);
  }, [activeTab, newestScoreAt, markRankSeen]);

  const unreadRanking = useMemo(() => {
    if (!player || !rankSeenAt) return 0;
    return scores.filter((sc) => sc.playerId !== player.id && sc.createdAt > rankSeenAt).length;
  }, [scores, rankSeenAt, player]);

  // Número também no ícone do app instalado (quando o navegador suporta)
  useEffect(() => {
    const nav = navigator as Navigator & {
      setAppBadge?: (n?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    const total = unreadCount + unreadRanking;
    if (total > 0) void nav.setAppBadge?.(total).catch(() => undefined);
    else void nav.clearAppBadge?.().catch(() => undefined);
  }, [unreadCount, unreadRanking]);

  const loadScores = useCallback(async () => {
    if (!player) {
      setScores([]);
      return;
    }
    try {
      const list = await dataProvider.getScores(player.familyId);
      setScores(list);
      cacheScores(player.familyId, list);
    } catch (err) {
      if (!isNetworkError(err)) throw err;
      setScores((prev) => (prev.length ? prev : readCachedScores(player.familyId)));
    }
  }, [player]);

  const loadMessages = useCallback(async () => {
    if (!player) {
      setMessages([]);
      return;
    }
    let list: ChatMessage[];
    try {
      list = await dataProvider.getMessages(player.familyId);
      cacheMessages(player.familyId, list);
    } catch (err) {
      if (!isNetworkError(err)) throw err;
      list = readCachedMessages(player.familyId);
    }
    setMessages(list);
  }, [player]);

  const flushPending = useCallback(async () => {
    if (!player) return;
    const queue = readPendingScores();
    const mine = queue.filter((q) => q.playerId === player.id);
    if (mine.length === 0) return;
    const rest = queue.filter((q) => q.playerId !== player.id);
    const failed: typeof queue = [];
    for (const item of mine) {
      try {
        await dataProvider.submitScore(item);
      } catch (err) {
        if (isNetworkError(err)) failed.push(item);
        // erro definitivo (ex.: regra do banco): descarta para não repetir para sempre
      }
    }
    writePendingScores([...rest, ...failed]);
  }, [player]);

  const refreshAll = useCallback(async () => {
    await flushPending().catch(() => undefined);
    await Promise.all([loadScores(), loadMessages()]).catch(() => undefined);
  }, [flushPending, loadScores, loadMessages]);

  useEffect(() => {
    const onOnline = () => void refreshAll();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [refreshAll]);

  useEffect(() => {
    void refreshAll();
    if (!player) return;

    const unsubscribe = dataProvider.subscribeFamily(player.familyId, {
      onMessagesChange: () => {
        void loadMessages();
      },
      onScoresChange: () => {
        void loadScores();
      },
    });
    return unsubscribe;
  }, [player, refreshAll, loadMessages, loadScores]);

  const markChatRead = useCallback(() => {
    markSeen(newestAt);
  }, [markSeen, newestAt]);

  const submitScore: FamilyDataContextValue['submitScore'] = async (score) => {
    if (!player) return null;
    const full = {
      ...score,
      familyId: player.familyId,
      playerId: player.id,
      playerNickname: player.nickname,
      playerAvatar: player.avatar,
    };
    try {
      const saved = await dataProvider.submitScore(full);
      await loadScores();
      return saved;
    } catch (err) {
      if (!isNetworkError(err)) throw err;
      enqueueScore(full); // sem internet: guarda e envia quando voltar
      return null;
    }
  };

  const sendChatMessage = async (text: string, kind: 'text' | 'achievement' = 'text') => {
    if (!player) return;
    await dataProvider.sendMessage({
      familyId: player.familyId,
      playerId: player.id,
      playerNickname: player.nickname,
      playerAvatar: player.avatar,
      kind,
      text,
    });
    await loadMessages();
  };

  const toggleReaction = async (messageId: string, emoji: string) => {
    if (!player) return;
    await dataProvider.toggleReaction(messageId, player.id, emoji);
    await loadMessages();
  };

  return (
    <FamilyDataContext.Provider
      value={{
        scores,
        messages,
        unreadCount,
        unreadRanking,
        markChatRead,
        refreshAll,
        submitScore,
        sendChatMessage,
        toggleReaction,
      }}
    >
      {children}
    </FamilyDataContext.Provider>
  );
}

export function useFamilyData(): FamilyDataContextValue {
  const ctx = useContext(FamilyDataContext);
  if (!ctx) throw new Error('useFamilyData must be used inside FamilyDataProvider');
  return ctx;
}
