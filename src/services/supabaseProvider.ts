import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ChatMessage, PlayerProfile, ScoreEntry, ThemeId } from '../types';
import {
  DEFAULT_FAMILY_CODE,
  isValidPin,
  normalizeFamilyCode,
  type DataProvider,
  type FamilyMembersResult,
  type FamilyRealtimeCallbacks,
  type LoginInput,
  type NewChatMessageInput,
  type RegisterPlayerInput,
} from './storageProvider';

const TOKEN_KEY = 'sudoku-familia-token-v1';

function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

export function hasSupabaseConfig(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return Boolean(url && key && url.startsWith('http'));
}

interface RpcPlayerRow {
  id: string;
  family_id: string;
  family_code: string;
  nickname: string;
  avatar: string;
  theme: ThemeId;
  created_at: string;
}

function mapPlayerRow(row: RpcPlayerRow): PlayerProfile {
  return {
    id: row.id,
    familyId: row.family_id,
    familyCode: row.family_code,
    nickname: row.nickname,
    avatar: row.avatar,
    theme: row.theme,
    createdAt: row.created_at,
  };
}

export class SupabaseDataProvider implements DataProvider {
  readonly isRemote = true;
  private client: SupabaseClient;

  constructor() {
    const url = import.meta.env.VITE_SUPABASE_URL as string;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
    this.client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        // Envia o token de sessão em toda requisição; o RLS do banco usa esse header.
        fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          const token = getToken();
          if (token) headers.set('x-session-token', token);
          return fetch(input, { ...init, headers });
        },
      },
    });
  }

  async registerPlayer(input: RegisterPlayerInput): Promise<PlayerProfile> {
    const code = normalizeFamilyCode(input.familyCode ?? DEFAULT_FAMILY_CODE) || DEFAULT_FAMILY_CODE;
    const nickname = input.nickname.trim();
    if (nickname.length < 2) throw new Error('Digite seu nome (pelo menos 2 caracteres).');
    if (!isValidPin(input.pin)) throw new Error('O PIN deve ter exatamente 4 números.');

    const { data, error } = await this.client.rpc('register_family_player', {
      p_family_code: code,
      p_nickname: nickname,
      p_avatar: input.avatar,
      p_pin: input.pin.trim(),
      p_theme: input.theme,
    });
    if (error) throw new Error(error.message);
    return this.startSession(data as RpcPlayerRow & { token?: string });
  }

  private startSession(row: (RpcPlayerRow & { token?: string }) | null): PlayerProfile {
    if (!row || !row.id || !row.token) throw new Error('PIN incorreto.');
    setToken(row.token);
    return mapPlayerRow(row);
  }

  async validateSession(): Promise<boolean> {
    if (!getToken()) return false;
    const { data, error } = await this.client.rpc('session_valid');
    if (error) return true; // erro de rede: não desloga o usuário à toa
    return data === true;
  }

  async logout(): Promise<void> {
    try {
      await this.client.rpc('logout_session');
    } finally {
      setToken(null);
    }
  }

  async loginPlayer(input: LoginInput): Promise<PlayerProfile> {
    const code = normalizeFamilyCode(input.familyCode ?? DEFAULT_FAMILY_CODE) || DEFAULT_FAMILY_CODE;
    if (!isValidPin(input.pin)) throw new Error('O PIN deve ter 4 números.');

    const { data, error } = await this.client.rpc('login_family_player', {
      p_family_code: code,
      p_player_id: input.playerId,
      p_pin: input.pin.trim(),
    });
    if (error) throw new Error(error.message);
    return this.startSession(data as (RpcPlayerRow & { token?: string }) | null);
  }

  async listFamilyMembers(familyCode = DEFAULT_FAMILY_CODE): Promise<FamilyMembersResult> {
    const code = normalizeFamilyCode(familyCode) || DEFAULT_FAMILY_CODE;
    const { data, error } = await this.client.rpc('list_family_members', { p_family_code: code });
    if (error) throw new Error(error.message);
    const res = data as {
      familyId: string;
      familyCode: string;
      members: { id: string; nickname: string; avatar: string; theme: ThemeId }[];
    };
    return { familyId: res.familyId, familyCode: res.familyCode, members: res.members ?? [] };
  }

  async updateTheme(playerId: string, theme: ThemeId): Promise<void> {
    const { error } = await this.client
      .from('players')
      .update({ theme })
      .eq('id', playerId);
    if (error) throw new Error(error.message);
  }

  async updateAvatar(playerId: string, avatar: string): Promise<void> {
    const { error } = await this.client
      .from('players')
      .update({ avatar })
      .eq('id', playerId);
    if (error) throw new Error(error.message);
  }

  async submitScore(score: Omit<ScoreEntry, 'id' | 'createdAt'>): Promise<ScoreEntry> {
    const { data, error } = await this.client
      .from('scores')
      .insert({
        family_id: score.familyId,
        player_id: score.playerId,
        player_nickname: score.playerNickname,
        player_avatar: score.playerAvatar,
        mode: score.mode,
        difficulty: score.difficulty,
        daily_date: score.dailyDate,
        seconds: score.seconds,
        errors: score.errors,
        hints_used: score.hintsUsed,
        points: score.points,
      })
      .select('*')
      .single();

    if (error) {
      // 23505 = unique violation: daily score already recorded for this player/day
      if (error.code === '23505' && score.mode === 'daily') {
        const { data: existing, error: e2 } = await this.client
          .from('scores')
          .select('*')
          .eq('player_id', score.playerId)
          .eq('mode', 'daily')
          .eq('daily_date', score.dailyDate)
          .single();
        if (e2 || !existing) throw new Error(error.message);
        return this.mapScore(existing);
      }
      throw new Error(error.message);
    }
    return this.mapScore(data);
  }

  private mapScore(data: any): ScoreEntry {
    return {
      id: data.id,
      familyId: data.family_id,
      playerId: data.player_id,
      playerNickname: data.player_nickname,
      playerAvatar: data.player_avatar,
      mode: data.mode,
      difficulty: data.difficulty,
      dailyDate: data.daily_date,
      seconds: data.seconds,
      errors: data.errors,
      hintsUsed: data.hints_used,
      points: data.points,
      createdAt: data.created_at,
    };
  }

  async getScores(familyId: string): Promise<ScoreEntry[]> {
    const PAGE = 1000;
    const MAX = 10000;
    const rows: any[] = [];
    for (let from = 0; from < MAX; from += PAGE) {
      const { data, error } = await this.client
        .from('scores')
        .select('*')
        .eq('family_id', familyId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, from + PAGE - 1);
      if (error) throw new Error(error.message);
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE) break;
    }
    return rows.map((row) => this.mapScore(row));
  }

  async getMessages(familyId: string): Promise<ChatMessage[]> {
    const { data, error } = await this.client
      .from('chat_messages')
      .select('*')
      .eq('family_id', familyId)
      .order('created_at', { ascending: true })
      .limit(100);

    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      familyId: row.family_id,
      playerId: row.player_id,
      playerNickname: row.player_nickname,
      playerAvatar: row.player_avatar,
      kind: row.kind,
      text: row.text,
      reactions: (row.reactions as Record<string, string[]>) ?? {},
      createdAt: row.created_at,
    }));
  }

  async sendMessage(input: NewChatMessageInput): Promise<ChatMessage> {
    const text = input.text.trim();
    if (!text) throw new Error('Mensagem vazia.');

    const { data, error } = await this.client
      .from('chat_messages')
      .insert({
        family_id: input.familyId,
        player_id: input.playerId,
        player_nickname: input.playerNickname,
        player_avatar: input.playerAvatar,
        kind: input.kind,
        text,
      })
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return {
      id: data.id,
      familyId: data.family_id,
      playerId: data.player_id,
      playerNickname: data.player_nickname,
      playerAvatar: data.player_avatar,
      kind: data.kind,
      text: data.text,
      reactions: (data.reactions as Record<string, string[]>) ?? {},
      createdAt: data.created_at,
    };
  }

  async toggleReaction(messageId: string, playerId: string, emoji: string): Promise<void> {
    // o jogador é identificado pela sessão no servidor; playerId é ignorado
    void playerId;
    const { error } = await this.client.rpc('toggle_chat_reaction', {
      p_message_id: messageId,
      p_emoji: emoji,
    });
    if (error) throw new Error(error.message);
  }

  // O Realtime do Supabase não enxerga o token de sessão (RLS), então usa polling leve.
  subscribeFamily(_familyId: string, callbacks: FamilyRealtimeCallbacks): () => void {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      callbacks.onMessagesChange();
      callbacks.onScoresChange();
    }, 6000);
    return () => window.clearInterval(id);
  }
}
