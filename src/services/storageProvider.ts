import type {
  ChatMessage,
  FamilyMemberSummary,
  PlayerProfile,
  ScoreEntry,
  ThemeId,
} from '../types';

export const DEFAULT_FAMILY_CODE = 'FAMILIA';

export interface RegisterPlayerInput {
  familyCode?: string;
  nickname: string;
  avatar: string;
  pin: string;
  theme: ThemeId;
}

export interface LoginInput {
  familyCode?: string;
  playerId: string;
  pin: string;
}

export interface NewChatMessageInput {
  familyId: string;
  playerId: string;
  playerNickname: string;
  playerAvatar: string;
  kind: 'text' | 'achievement';
  text: string;
}

export interface FamilyMembersResult {
  familyId: string;
  familyCode: string;
  members: FamilyMemberSummary[];
}

export interface FamilyRealtimeCallbacks {
  onMessagesChange: () => void;
  onScoresChange: () => void;
}

export interface DataProvider {
  readonly isRemote: boolean;
  registerPlayer(input: RegisterPlayerInput): Promise<PlayerProfile>;
  loginPlayer(input: LoginInput): Promise<PlayerProfile>;
  listFamilyMembers(familyCode?: string): Promise<FamilyMembersResult>;
  updateTheme(playerId: string, theme: ThemeId): Promise<void>;
  updateAvatar(playerId: string, avatar: string): Promise<void>;
  submitScore(score: Omit<ScoreEntry, 'id' | 'createdAt'>): Promise<ScoreEntry>;
  getScores(familyId: string): Promise<ScoreEntry[]>;
  getMessages(familyId: string): Promise<ChatMessage[]>;
  sendMessage(input: NewChatMessageInput): Promise<ChatMessage>;
  toggleReaction(messageId: string, playerId: string, emoji: string): Promise<void>;
  /** Remoto: confirma que o token de sessão ainda vale. */
  validateSession?(): Promise<boolean>;
  logout?(): Promise<void>;
  subscribeFamily(familyId: string, callbacks: FamilyRealtimeCallbacks): () => void;
}

export function normalizeFamilyCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9-]/g, '');
}

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
