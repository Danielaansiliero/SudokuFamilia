export const GAMER_AVATARS = [
  '🎮', '🕹️', '👾', '🤖', '🐉', '🥷',
  '🧙', '🦸', '🦊', '🐺', '🦁', '🐯',
  '🐼', '🐱', '🐸', '🦉', '🦄', '👻',
  '👑', '⚔️', '🛡️', '⚡', '🔥', '🚀',
  '🎧', '🏆', '💎', '🧩', '🌟', '💗',
] as const;

export interface PlayerLevelInfo {
  level: number;
  xp: number;
  inLevelXp: number;
  levelSize: number;
  progressPct: number;
  rankTitle: string;
}

const RANK_TITLES = [
  'Recruta',
  'Explorador',
  'Estrategista',
  'Mestre da Grade',
  'Lenda',
  'Grão-Mestre',
];

export function getPlayerLevel(totalPoints: number): PlayerLevelInfo {
  const xp = Math.max(0, totalPoints);
  const levelSize = 500;
  const level = Math.floor(xp / levelSize) + 1;
  const inLevelXp = xp % levelSize;
  const progressPct = Math.round((inLevelXp / levelSize) * 100);
  const rankTitle = RANK_TITLES[Math.min(level - 1, RANK_TITLES.length - 1)];

  return { level, xp, inLevelXp, levelSize, progressPct, rankTitle };
}
