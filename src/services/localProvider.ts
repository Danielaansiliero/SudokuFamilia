import type { ChatMessage, PlayerProfile, ScoreEntry, ThemeId } from '../types';
import {
  DEFAULT_FAMILY_CODE,
  generateId,
  isValidPin,
  normalizeFamilyCode,
  type DataProvider,
  type FamilyMembersResult,
  type FamilyRealtimeCallbacks,
  type LoginInput,
  type NewChatMessageInput,
  type RegisterPlayerInput,
} from './storageProvider';

interface StoredFamily {
  id: string;
  code: string;
  createdAt: string;
}

interface StoredPlayer extends PlayerProfile {
  pinHash: string;
}

interface LocalDb {
  families: StoredFamily[];
  players: StoredPlayer[];
  scores: ScoreEntry[];
  messages: ChatMessage[];
}

const DB_KEY = 'sudoku-familia-local-db-v1';

async function hashPin(pin: string, salt: string): Promise<string> {
  const input = `${salt}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function readDb(): LocalDb {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return { families: [], players: [], scores: [], messages: [] };
    const parsed = JSON.parse(raw) as Partial<LocalDb>;
    return {
      families: parsed.families ?? [],
      players: parsed.players ?? [],
      scores: parsed.scores ?? [],
      messages: parsed.messages ?? [],
    };
  } catch {
    return { families: [], players: [], scores: [], messages: [] };
  }
}

function writeDb(db: LocalDb): void {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function toPublicPlayer(p: StoredPlayer): PlayerProfile {
  return {
    id: p.id,
    familyId: p.familyId,
    familyCode: p.familyCode,
    nickname: p.nickname,
    avatar: p.avatar,
    theme: p.theme,
    createdAt: p.createdAt,
  };
}

export class LocalDataProvider implements DataProvider {
  readonly isRemote = false;

  async registerPlayer(input: RegisterPlayerInput): Promise<PlayerProfile> {
    const code = normalizeFamilyCode(input.familyCode ?? DEFAULT_FAMILY_CODE) || DEFAULT_FAMILY_CODE;
    const nickname = input.nickname.trim();
    if (nickname.length < 2) throw new Error('Digite seu nome (pelo menos 2 caracteres).');
    if (!isValidPin(input.pin)) throw new Error('O PIN deve ter exatamente 4 números.');

    const db = readDb();
    const now = new Date().toISOString();
    let family = db.families.find((f) => f.code === code);
    if (!family) {
      family = { id: generateId(), code, createdAt: now };
      db.families.push(family);
    }

    const exists = db.players.some(
      (p) => p.familyId === family.id && p.nickname.toLowerCase() === nickname.toLowerCase()
    );
    if (exists) {
      throw new Error('Já existe alguém com esse apelido.');
    }

    const playerId = generateId();
    const pinHash = await hashPin(input.pin.trim(), playerId);
    const player: StoredPlayer = {
      id: playerId,
      familyId: family.id,
      familyCode: family.code,
      nickname,
      avatar: input.avatar,
      theme: input.theme,
      createdAt: now,
      pinHash,
    };

    db.players.push(player);
    db.messages.push({
      id: generateId(),
      familyId: family.id,
      playerId: player.id,
      playerNickname: player.nickname,
      playerAvatar: player.avatar,
      kind: 'achievement',
      text: `👋 ${player.nickname} entrou no Sudoku da Família!`,
      reactions: {},
      createdAt: now,
    });
    writeDb(db);

    return toPublicPlayer(player);
  }

  async loginPlayer(input: LoginInput): Promise<PlayerProfile> {
    const code = normalizeFamilyCode(input.familyCode ?? DEFAULT_FAMILY_CODE) || DEFAULT_FAMILY_CODE;
    if (!isValidPin(input.pin)) throw new Error('O PIN deve ter 4 números.');

    const db = readDb();
    const player = db.players.find(
      (p) => p.familyCode === code && p.id === input.playerId
    );
    if (!player) throw new Error('Jogador não encontrado.');

    const candidateHash = await hashPin(input.pin.trim(), player.id);
    if (candidateHash !== player.pinHash) {
      throw new Error('PIN incorreto.');
    }
    return toPublicPlayer(player);
  }

  async listFamilyMembers(familyCode = DEFAULT_FAMILY_CODE): Promise<FamilyMembersResult> {
    const code = normalizeFamilyCode(familyCode) || DEFAULT_FAMILY_CODE;
    const db = readDb();
    const family = db.families.find((f) => f.code === code);
    if (!family) {
      return { familyId: '', familyCode: code, members: [] };
    }

    const members = db.players
      .filter((p) => p.familyId === family.id)
      .map((p) => ({
        id: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        theme: p.theme,
      }));

    return { familyId: family.id, familyCode: family.code, members };
  }

  async updateTheme(playerId: string, theme: ThemeId): Promise<void> {
    const db = readDb();
    const player = db.players.find((p) => p.id === playerId);
    if (player) {
      player.theme = theme;
      writeDb(db);
    }
  }

  async updateAvatar(playerId: string, avatar: string): Promise<void> {
    const db = readDb();
    const player = db.players.find((p) => p.id === playerId);
    if (player) {
      player.avatar = avatar;
      writeDb(db);
    }
  }

  async submitScore(score: Omit<ScoreEntry, 'id' | 'createdAt'>): Promise<ScoreEntry> {
    const db = readDb();
    const entry: ScoreEntry = {
      ...score,
      id: generateId(),
      createdAt: new Date().toISOString(),
    };
    db.scores.push(entry);
    writeDb(db);
    return entry;
  }

  async getScores(familyId: string): Promise<ScoreEntry[]> {
    const db = readDb();
    return db.scores
      .filter((s) => s.familyId === familyId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getMessages(familyId: string): Promise<ChatMessage[]> {
    const db = readDb();
    return db.messages
      .filter((m) => m.familyId === familyId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(-100);
  }

  async sendMessage(input: NewChatMessageInput): Promise<ChatMessage> {
    const text = input.text.trim();
    if (!text) throw new Error('Mensagem vazia.');
    const db = readDb();
    const msg: ChatMessage = {
      ...input,
      id: generateId(),
      text,
      reactions: {},
      createdAt: new Date().toISOString(),
    };
    db.messages.push(msg);
    writeDb(db);
    return msg;
  }

  async toggleReaction(messageId: string, playerId: string, emoji: string): Promise<void> {
    const db = readDb();
    const msg = db.messages.find((m) => m.id === messageId);
    if (!msg) return;
    const current = msg.reactions[emoji] ?? [];
    if (current.includes(playerId)) {
      const next = current.filter((id) => id !== playerId);
      if (next.length === 0) delete msg.reactions[emoji];
      else msg.reactions[emoji] = next;
    } else {
      msg.reactions[emoji] = [...current, playerId];
    }
    writeDb(db);
  }

  subscribeFamily(_familyId: string, callbacks: FamilyRealtimeCallbacks): () => void {
    const onStorage = (e: StorageEvent) => {
      if (e.key === DB_KEY) {
        callbacks.onMessagesChange();
        callbacks.onScoresChange();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }
}
