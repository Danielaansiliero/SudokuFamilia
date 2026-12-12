import { describe, expect, it } from 'vitest';
import type { ScoreEntry } from '../types';
import { buildDailyRanking, buildOverallRanking } from './ranking';
import { calculateScore } from './scoring';

function makeScore(overrides: Partial<ScoreEntry>): ScoreEntry {
  return {
    id: overrides.id ?? 'id-1',
    familyId: 'fam-1',
    playerId: overrides.playerId ?? 'p1',
    playerNickname: overrides.playerNickname ?? 'Jogador 1',
    playerAvatar: overrides.playerAvatar ?? '🎮',
    mode: overrides.mode ?? 'daily',
    difficulty: overrides.difficulty ?? 'medium',
    dailyDate: overrides.dailyDate ?? '2026-12-12',
    seconds: overrides.seconds ?? 300,
    errors: overrides.errors ?? 0,
    hintsUsed: overrides.hintsUsed ?? 0,
    points:
      overrides.points ??
      calculateScore({
        difficulty: overrides.difficulty ?? 'medium',
        mode: overrides.mode ?? 'daily',
        seconds: overrides.seconds ?? 300,
        errors: overrides.errors ?? 0,
        hintsUsed: overrides.hintsUsed ?? 0,
      }),
    createdAt: overrides.createdAt ?? '2026-12-12T10:00:00.000Z',
  };
}

describe('ranking engine', () => {
  const sampleScores: ScoreEntry[] = [
    // Ana: fast (180s), but 3 errors
    makeScore({
      id: 's1',
      playerId: 'ana',
      playerNickname: 'Ana',
      seconds: 180,
      errors: 3,
      createdAt: '2026-12-12T09:00:00.000Z',
    }),
    // Bruno: slightly slower (220s), 0 errors (zero error bonus!)
    makeScore({
      id: 's2',
      playerId: 'bruno',
      playerNickname: 'Bruno',
      seconds: 220,
      errors: 0,
      createdAt: '2026-12-12T09:15:00.000Z',
    }),
    // Carlos: slowest (300s), 1 error
    makeScore({
      id: 's3',
      playerId: 'carlos',
      playerNickname: 'Carlos',
      seconds: 300,
      errors: 1,
      createdAt: '2026-12-12T09:30:00.000Z',
    }),
    // Ana also won a classic game
    makeScore({
      id: 's4',
      playerId: 'ana',
      playerNickname: 'Ana',
      mode: 'classic',
      difficulty: 'hard',
      dailyDate: null,
      seconds: 250,
      errors: 2,
      createdAt: '2026-12-12T10:00:00.000Z',
    }),
  ];

  it('orders daily ranking by time, fewest errors, or points', () => {
    const byTime = buildDailyRanking(sampleScores, '2026-12-12', 'time');
    expect(byTime.map((s) => s.playerId)).toEqual(['ana', 'bruno', 'carlos']);

    const byErrors = buildDailyRanking(sampleScores, '2026-12-12', 'errors');
    expect(byErrors.map((s) => s.playerId)).toEqual(['bruno', 'carlos', 'ana']);

    const byPoints = buildDailyRanking(sampleScores, '2026-12-12', 'points');
    expect(byPoints[0].playerId).toBe('bruno');
  });

  it('orders overall ranking by points, best time, or fewest errors', () => {
    const byPoints = buildOverallRanking(sampleScores, 'points');
    expect(byPoints[0].playerId).toBe('ana');
    expect(byPoints[0].wins).toBe(2);

    const byTime = buildOverallRanking(sampleScores, 'time');
    expect(byTime[0].playerId).toBe('ana');
    expect(byTime[0].bestTime).toBe(180);

    const byErrors = buildOverallRanking(sampleScores, 'errors');
    expect(byErrors[0].playerId).toBe('bruno');
    expect(byErrors[0].avgErrors).toBe(0);
    expect(byErrors[0].perfectGames).toBe(1);
  });

  it('keeps earliest daily submission if duplicate entries exist for the same player', () => {
    const dupes = [
      makeScore({
        id: 'd2',
        playerId: 'bruno',
        seconds: 100,
        createdAt: '2026-12-12T11:00:00.000Z',
      }),
      makeScore({
        id: 'd1',
        playerId: 'bruno',
        seconds: 220,
        createdAt: '2026-12-12T09:00:00.000Z',
      }),
    ];
    const result = buildDailyRanking(dupes, '2026-12-12', 'time');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('d1');
  });

  it('counts only one daily score per player per day in the overall ranking', () => {
    const list = [
      makeScore({ id: 'a1', playerId: 'ana', points: 300, createdAt: '2026-12-12T09:00:00.000Z' }),
      makeScore({ id: 'a2', playerId: 'ana', points: 300, createdAt: '2026-12-12T11:00:00.000Z' }),
    ];
    const [ana] = buildOverallRanking(list, 'points');
    expect(ana.wins).toBe(1);
    expect(ana.totalPoints).toBe(300);
  });
});

describe('scoring', () => {
  const base = { difficulty: 'medium' as const, mode: 'classic' as const, seconds: 480, errors: 0, hintsUsed: 0 };

  it('rewards zero errors and daily mode, never drops below 25', () => {
    expect(calculateScore(base)).toBe(250);
    expect(calculateScore({ ...base, mode: 'daily' })).toBe(350);
    expect(calculateScore({ ...base, errors: 50, hintsUsed: 50 })).toBe(25);
  });

  it('gives no speed bonus past the target time', () => {
    expect(calculateScore({ ...base, seconds: 5000 })).toBe(250);
    expect(calculateScore({ ...base, seconds: 0 })).toBe(400);
  });
});
