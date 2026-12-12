import { isPeer } from '../engine/sudoku';

interface BoardProps {
  puzzle: number[];
  solution: number[];
  grid: number[];
  notes: number[][];
  selected: number;
  onSelect: (index: number) => void;
}

export function Board({
  puzzle,
  solution,
  grid,
  notes,
  selected,
  onSelect,
}: BoardProps) {
  const selectedVal = selected >= 0 ? grid[selected] : 0;

  return (
    <div className="board" role="grid" aria-label="Tabuleiro de Sudoku">
      {grid.map((val, i) => {
        const r = Math.floor(i / 9);
        const classes = ['cell'];
        if (r % 3 === 2 && r < 8) classes.push('rb');
        if (r % 3 === 0 && r > 0) classes.push('rt');
        if (puzzle[i]) classes.push('given');
        else if (val) classes.push('user');

        if (selected >= 0) {
          if (i === selected) classes.push('sel');
          else if (selectedVal && val === selectedVal) classes.push('same');
          else if (isPeer(i, selected)) classes.push('peer');
        }

        if (val && val !== solution[i]) classes.push('err');

        return (
          <div
            key={i}
            role="gridcell"
            tabIndex={0}
            aria-selected={i === selected}
            className={classes.join(' ')}
            onClick={() => onSelect(i)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(i);
              }
            }}
          >
            {val ? (
              val
            ) : notes[i].length > 0 ? (
              <div className="notes">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => (
                  <span key={k}>{notes[i].includes(k) ? k : ''}</span>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
