export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

export type ThemeId = 'rose' | 'ocean' | 'mint' | 'lavender' | 'dark';

export type GameMode = 'classic' | 'daily';

export type AppTab = 'play' | 'ranking' | 'chat' | 'profile';

export interface PlayerProfile {
  id: string;
  familyId: string;
  familyCode: string;
  nickname: string;
  avatar: string;
  theme: ThemeId;
  createdAt: string;
}

export interface FamilyMemberSummary {
  id: string;
  nickname: string;
  avatar: string;
  theme: ThemeId;
}

export interface ScoreEntry {
  id: string;
  familyId: string;
  playerId: string;
  playerNickname: string;
  playerAvatar: string;
  mode: GameMode;
  difficulty: Difficulty;
  dailyDate: string | null;
  seconds: number;
  errors: number;
  hintsUsed: number;
  points: number;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  familyId: string;
  playerId: string;
  playerNickname: string;
  playerAvatar: string;
  kind: 'text' | 'achievement';
  text: string;
  reactions: Record<string, string[]>;
  createdAt: string;
}

export interface SavedGameState {
  solution: number[];
  puzzle: number[];
  grid: number[];
  notes: number[][];
  errors: number;
  hintsUsed: number;
  seconds: number;
  difficulty: Difficulty;
  mode: GameMode;
  dailyDate: string | null;
}
