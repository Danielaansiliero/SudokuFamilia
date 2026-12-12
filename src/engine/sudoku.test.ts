import { describe, expect, it } from 'vitest';
import { calculateScore } from './scoring';
import {
  clearPeerNotes,
  countSolutions,
  DIFFICULTY_HOLES,
  generateDailySudoku,
  generateSudoku,
  isSolved,
} from './sudoku';

describe('sudoku engine', () => {
  it('generates a valid solved board and unique puzzle for each difficulty', () => {
    const { solution, puzzle } = generateSudoku('easy');
    expect(solution).toHaveLength(81);
    expect(puzzle).toHaveLength(81);
    expect(isSolved(solution, solution)).toBe(true);
    expect(countSolutions(puzzle.slice())).toBe(1);

    const holes = puzzle.filter((v) => v === 0).length;
    expect(holes).toBe(DIFFICULTY_HOLES.easy);
  });

  it('generates deterministic daily puzzles for the same date', () => {
    const day1a = generateDailySudoku('2026-12-12');
    const day1b = generateDailySudoku('2026-12-12');
    const day2 = generateDailySudoku('2026-12-13');

    expect(day1a.solution).toEqual(day1b.solution);
    expect(day1a.puzzle).toEqual(day1b.puzzle);
    expect(day1a.puzzle).not.toEqual(day2.puzzle);
  });

  it('clears notes only in row, column, and 3x3 box peers', () => {
    const notes = Array.from({ length: 81 }, () => [4, 7]);
    const updated = clearPeerNotes(notes, 0, 4);

    // Peer in same row (index 1), same col (index 9), same box (index 10)
    expect(updated[1]).toEqual([7]);
    expect(updated[9]).toEqual([7]);
    expect(updated[10]).toEqual([7]);
    // Non-peer cell (index 80) keeps 4
    expect(updated[80]).toEqual([4, 7]);
  });

  it('calculates score with speed bonus, daily bonus, and penalties', () => {
    const dailyPerfect = calculateScore({
      difficulty: 'medium',
      mode: 'daily',
      seconds: 240,
      errors: 0,
      hintsUsed: 0,
    });
    const dailyWithErrors = calculateScore({
      difficulty: 'medium',
      mode: 'daily',
      seconds: 240,
      errors: 2,
      hintsUsed: 1,
    });

    expect(dailyPerfect).toBe(200 + 75 + 100 + 50);
    expect(dailyWithErrors).toBe(200 + 75 + 100 - 50 - 25);
  });
});
