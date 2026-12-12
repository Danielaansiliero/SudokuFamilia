import type { ScoreEntry } from '../types';

export type DailySortBy = 'time' | 'errors' | 'points';
export type OverallSortBy = 'points' | 'time' | 'errors';

export interface AggregatedPlayer {
  playerId: string;
  nickname: string;
  avatar: string;
  totalPoints: number;
  wins: number;
  dailyWins: number;
  totalErrors: number;
  perfectGames: number;
  avgErrors: number;
  bestTime: number | null;
  avgTime: number;
}

export function buildDailyRanking(
  scores: ScoreEntry[],
  dateKey: string,
  sortBy: DailySortBy = 'time'
): ScoreEntry[] {
  const byPlayer = new Map<string, ScoreEntry>();
  scores
    .filter((s) => s.mode === 'daily' && s.dailyDate === dateKey)
    .forEach((s) => {
      const existing = byPlayer.get(s.playerId);
      if (!existing || s.createdAt < existing.createdAt) {
        byPlayer.set(s.playerId, s);
      }
    });

  return Array.from(byPlayer.values()).sort((a, b) => {
    if (sortBy === 'errors') {
      if (a.errors !== b.errors) return a.errors - b.errors;
      if (a.seconds !== b.seconds) return a.seconds - b.seconds;
      return a.hintsUsed - b.hintsUsed;
    }
    if (sortBy === 'points') {
      if (b.points !== a.points) return b.points - a.points;
      if (a.seconds !== b.seconds) return a.seconds - b.seconds;
      return a.errors - b.errors;
    }
    // default: 'time'
    if (a.seconds !== b.seconds) return a.seconds - b.seconds;
    if (a.errors !== b.errors) return a.errors - b.errors;
    return a.hintsUsed - b.hintsUsed;
  });
}

export function buildOverallRanking(
  scores: ScoreEntry[],
  sortBy: OverallSortBy = 'points'
): AggregatedPlayer[] {
  const map = new Map<
    string,
    AggregatedPlayer & { totalTime: number }
  >();

  const seenDaily = new Set<string>();
  for (const s of scores) {
    // Only the first daily submission per player/day counts (guards against duplicates)
    if (s.mode === 'daily') {
      const key = `${s.playerId}|${s.dailyDate}`;
      if (seenDaily.has(key)) continue;
      seenDaily.add(key);
    }
    const current = map.get(s.playerId) ?? {
      playerId: s.playerId,
      nickname: s.playerNickname,
      avatar: s.playerAvatar,
      totalPoints: 0,
      wins: 0,
      dailyWins: 0,
      totalErrors: 0,
      perfectGames: 0,
      avgErrors: 0,
      bestTime: null,
      avgTime: 0,
      totalTime: 0,
    };

    current.totalPoints += s.points;
    current.wins += 1;
    if (s.mode === 'daily') current.dailyWins += 1;
    current.totalErrors += s.errors;
    if (s.errors === 0) current.perfectGames += 1;
    current.totalTime += s.seconds;
    if (current.bestTime === null || s.seconds < current.bestTime) {
      current.bestTime = s.seconds;
    }
    map.set(s.playerId, current);
  }

  const list: AggregatedPlayer[] = Array.from(map.values()).map(
    ({ totalTime, ...rest }) => ({
      ...rest,
      avgErrors: Number((rest.totalErrors / rest.wins).toFixed(2)),
      avgTime: Math.round(totalTime / rest.wins),
    })
  );

  return list.sort((a, b) => {
    if (sortBy === 'time') {
      const ta = a.bestTime ?? Number.POSITIVE_INFINITY;
      const tb = b.bestTime ?? Number.POSITIVE_INFINITY;
      if (ta !== tb) return ta - tb;
      if (a.avgErrors !== b.avgErrors) return a.avgErrors - b.avgErrors;
      return b.totalPoints - a.totalPoints;
    }
    if (sortBy === 'errors') {
      if (a.avgErrors !== b.avgErrors) return a.avgErrors - b.avgErrors;
      if (b.wins !== a.wins) return b.wins - a.wins;
      const ta = a.bestTime ?? Number.POSITIVE_INFINITY;
      const tb = b.bestTime ?? Number.POSITIVE_INFINITY;
      return ta - tb;
    }
    // default: 'points'
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (a.totalErrors !== b.totalErrors) return a.totalErrors - b.totalErrors;
    return b.wins - a.wins;
  });
}
