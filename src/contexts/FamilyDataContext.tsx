import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { dataProvider } from '../services';
import type { ChatMessage, ScoreEntry } from '../types';
import { useAuth } from './AuthContext';

interface FamilyDataContextValue {
  scores: ScoreEntry[];
  messages: ChatMessage[];
  unreadCount: number;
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
  const [unreadCount, setUnreadCount] = useState(0);
  const lastSeenCountRef = useRef(0);
  const activeTabRef = useRef(activeTab);

  useEffect(() => {
    activeTabRef.current = activeTab;
    if (activeTab === 'chat') {
      lastSeenCountRef.current = messages.length;
      setUnreadCount(0);
    }
  }, [activeTab, messages.length]);

  const loadScores = useCallback(async () => {
    if (!player) {
      setScores([]);
      return;
    }
    const list = await dataProvider.getScores(player.familyId);
    setScores(list);
  }, [player]);

  const loadMessages = useCallback(async () => {
    if (!player) {
      setMessages([]);
      setUnreadCount(0);
      lastSeenCountRef.current = 0;
      return;
    }
    const list = await dataProvider.getMessages(player.familyId);
    setMessages(list);
    if (activeTabRef.current === 'chat') {
      lastSeenCountRef.current = list.length;
      setUnreadCount(0);
    } else if (lastSeenCountRef.current === 0) {
      lastSeenCountRef.current = list.length;
    } else if (list.length > lastSeenCountRef.current) {
      setUnreadCount(list.length - lastSeenCountRef.current);
    }
  }, [player]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadScores(), loadMessages()]);
  }, [loadScores, loadMessages]);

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
    lastSeenCountRef.current = messages.length;
    setUnreadCount(0);
  }, [messages.length]);

  const submitScore: FamilyDataContextValue['submitScore'] = async (score) => {
    if (!player) return null;
    const saved = await dataProvider.submitScore({
      ...score,
      familyId: player.familyId,
      playerId: player.id,
      playerNickname: player.nickname,
      playerAvatar: player.avatar,
    });
    await loadScores();
    return saved;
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
