interface NumberPadProps {
  grid: number[];
  solution: number[];
  onPlace: (num: number) => void;
}

export function NumberPad({ grid, solution, onPlace }: NumberPadProps) {
  const counts = Array<number>(10).fill(0);
  grid.forEach((v, i) => {
    if (v && v === solution[i]) counts[v]++;
  });

  return (
    <div className="pad">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
        const remaining = 9 - counts[n];
        return (
          <button
            key={n}
            type="button"
            className={remaining <= 0 ? 'done' : undefined}
            onClick={() => onPlace(n)}
            aria-label={`Número ${n}`}
          >
            {n}
            <small>{remaining > 0 ? remaining : ''}</small>
          </button>
        );
      })}
    </div>
  );
}
