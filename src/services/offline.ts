import type { ChatMessage, ScoreEntry } from '../types';

type PendingScore = Omit<ScoreEntry, 'id' | 'createdAt'>;

const read = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage cheio: ignora */
  }
};

export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /failed to fetch|networkerror|network request failed|load failed|fetch|sem conexão com o servidor/i.test(msg);
}

// Cache da última lista conhecida, para mostrar ranking e chat sem internet
export const cacheScores = (familyId: string, list: ScoreEntry[]) =>
  write(`sudoku-familia-cache-scores-${familyId}`, list);
export const readCachedScores = (familyId: string) =>
  read<ScoreEntry[]>(`sudoku-familia-cache-scores-${familyId}`, []);
export const cacheMessages = (familyId: string, list: ChatMessage[]) =>
  write(`sudoku-familia-cache-messages-${familyId}`, list);
export const readCachedMessages = (familyId: string) =>
  read<ChatMessage[]>(`sudoku-familia-cache-messages-${familyId}`, []);

// Fila de pontuações jogadas sem internet; enviadas quando a conexão volta
const QUEUE_KEY = 'sudoku-familia-pending-scores-v1';
export const readPendingScores = () => read<PendingScore[]>(QUEUE_KEY, []);
export const writePendingScores = (list: PendingScore[]) => write(QUEUE_KEY, list);
export function enqueueScore(score: PendingScore) {
  const list = readPendingScores();
  const dup =
    score.mode === 'daily' &&
    list.some((s) => s.playerId === score.playerId && s.dailyDate === score.dailyDate);
  if (!dup) writePendingScores([...list, score]);
}
