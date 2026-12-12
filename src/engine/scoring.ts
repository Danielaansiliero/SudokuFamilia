import type { Difficulty, GameMode } from '../types';

const BASE_POINTS: Record<Difficulty, number> = {
  easy: 100,
  medium: 200,
  hard: 350,
  expert: 500,
};

const TARGET_SECONDS: Record<Difficulty, number> = {
  easy: 300,
  medium: 480,
  hard: 720,
  expert: 960,
};

export interface ScoreInput {
  difficulty: Difficulty;
  mode: GameMode;
  seconds: number;
  errors: number;
  hintsUsed: number;
}

export function calculateScore({
  difficulty,
  mode,
  seconds,
  errors,
  hintsUsed,
}: ScoreInput): number {
  const base = BASE_POINTS[difficulty];
  const target = TARGET_SECONDS[difficulty];
  const speedBonus = Math.max(0, Math.round(((target - seconds) / target) * 150));
  const dailyBonus = mode === 'daily' ? 100 : 0;
  const zeroErrorBonus = errors === 0 ? 50 : 0;
  const penalty = errors * 25 + hintsUsed * 25;

  return Math.max(25, base + speedBonus + dailyBonus + zeroErrorBonus - penalty);
}
