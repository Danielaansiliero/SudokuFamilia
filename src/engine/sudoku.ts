import type { Difficulty } from '../types';

export const DIFFICULTY_HOLES: Record<Difficulty, number> = {
  easy: 38,
  medium: 46,
  hard: 52,
  expert: 57,
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Fácil',
  medium: 'Médio',
  hard: 'Difícil',
  expert: 'Especialista',
};

export const DAILY_DIFFICULTY: Difficulty = 'medium';

export type RngFn = () => number;

/** Hash string (FNV-1a 32-bit) for deterministic daily seeds. */
export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic PRNG (Mulberry32). */
export function mulberry32(seed: number): RngFn {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shuffle<T>(arr: T[], rng: RngFn = Math.random): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function candidates(grid: number[], index: number): number[] {
  const r = Math.floor(index / 9);
  const c = index % 9;
  const used = new Set<number>();

  for (let k = 0; k < 9; k++) {
    used.add(grid[r * 9 + k]);
    used.add(grid[k * 9 + c]);
  }
  const br = r - (r % 3);
  const bc = c - (c % 3);
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 3; x++) {
      used.add(grid[(br + y) * 9 + bc + x]);
    }
  }

  const out: number[] = [];
  for (let n = 1; n <= 9; n++) {
    if (!used.has(n)) out.push(n);
  }
  return out;
}

export function fillGrid(grid: number[], rng: RngFn = Math.random): boolean {
  let best = -1;
  let bestC: number[] | null = null;

  for (let i = 0; i < 81; i++) {
    if (!grid[i]) {
      const c = candidates(grid, i);
      if (!bestC || c.length < bestC.length) {
        best = i;
        bestC = c;
        if (c.length <= 1) break;
      }
    }
  }
  if (best < 0 || !bestC) return true;

  for (const n of shuffle([...bestC], rng)) {
    grid[best] = n;
    if (fillGrid(grid, rng)) return true;
  }
  grid[best] = 0;
  return false;
}

export function countSolutions(grid: number[], limit = 2): number {
  let best = -1;
  let bestC: number[] | null = null;

  for (let i = 0; i < 81; i++) {
    if (!grid[i]) {
      const c = candidates(grid, i);
      if (!bestC || c.length < bestC.length) {
        best = i;
        bestC = c;
        if (c.length <= 1) break;
      }
    }
  }
  if (best < 0 || !bestC) return 1;

  let total = 0;
  for (const n of bestC) {
    grid[best] = n;
    total += countSolutions(grid, limit - total);
    if (total >= limit) break;
  }
  grid[best] = 0;
  return total;
}

export interface GeneratedSudoku {
  solution: number[];
  puzzle: number[];
}

export function generateSudoku(
  difficulty: Difficulty,
  rng: RngFn = Math.random
): GeneratedSudoku {
  const solution = Array<number>(81).fill(0);
  fillGrid(solution, rng);

  const puzzle = solution.slice();
  let toRemove = DIFFICULTY_HOLES[difficulty];
  const indices = shuffle(
    Array.from({ length: 81 }, (_, i) => i),
    rng
  );

  for (const i of indices) {
    if (toRemove <= 0) break;
    const prev = puzzle[i];
    puzzle[i] = 0;
    if (countSolutions(puzzle.slice()) !== 1) {
      puzzle[i] = prev;
    } else {
      toRemove--;
    }
  }

  return { solution, puzzle };
}

export function generateDailySudoku(dateKey = getTodayDateKey()): GeneratedSudoku {
  const seed = hashString(`sudoku-da-familia-${dateKey}`);
  return generateSudoku(DAILY_DIFFICULTY, mulberry32(seed));
}

export function isPeer(a: number, b: number): boolean {
  if (a === b) return false;
  const ar = Math.floor(a / 9);
  const ac = a % 9;
  const br = Math.floor(b / 9);
  const bc = b % 9;
  return (
    ar === br ||
    ac === bc ||
    (Math.floor(ar / 3) === Math.floor(br / 3) &&
      Math.floor(ac / 3) === Math.floor(bc / 3))
  );
}

export function clearPeerNotes(notes: number[][], index: number, value: number): number[][] {
  return notes.map((cellNotes, j) =>
    isPeer(index, j) ? cellNotes.filter((n) => n !== value) : cellNotes
  );
}

export function isSolved(grid: number[], solution: number[]): boolean {
  return grid.length === 81 && grid.every((v, i) => v !== 0 && v === solution[i]);
}

export function formatTime(totalSeconds: number): string {
  const m = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const s = String(totalSeconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}
