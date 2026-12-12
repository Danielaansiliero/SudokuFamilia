import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eraser, Lightbulb, Pencil, Undo2 } from 'lucide-react';
import { Board } from '../components/Board';
import { NumberPad } from '../components/NumberPad';
import { WinModal } from '../components/WinModal';
import { useAuth } from '../contexts/AuthContext';
import { useFamilyData } from '../contexts/FamilyDataContext';
import { dataProvider } from '../services';
import { calculateScore } from '../engine/scoring';
import {
  clearPeerNotes,
  DAILY_DIFFICULTY,
  DIFFICULTY_LABELS,
  formatTime,
  generateDailySudoku,
  generateSudoku,
  getTodayDateKey,
  isSolved,
} from '../engine/sudoku';
import type { Difficulty, GameMode, SavedGameState } from '../types';

interface HistoryEntry {
  grid: number[];
  notes: number[][];
}

interface PlayPageProps {
  isActive: boolean;
  onGoToRanking: () => void;
}

function saveKey(playerId: string, mode: GameMode): string {
  return `sudoku-familia-save-${playerId}-${mode}`;
}

function createInitialGame(mode: GameMode, difficulty: Difficulty): SavedGameState {
  const dailyDate = mode === 'daily' ? getTodayDateKey() : null;
  const generated =
    mode === 'daily' && dailyDate
      ? generateDailySudoku(dailyDate)
      : generateSudoku(difficulty);

  return {
    solution: generated.solution,
    puzzle: generated.puzzle,
    grid: generated.puzzle.slice(),
    notes: Array.from({ length: 81 }, () => []),
    errors: 0,
    hintsUsed: 0,
    seconds: 0,
    difficulty: mode === 'daily' ? DAILY_DIFFICULTY : difficulty,
    mode,
    dailyDate,
  };
}

function loadSavedGame(playerId: string, mode: GameMode): SavedGameState | null {
  try {
    const raw = localStorage.getItem(saveKey(playerId, mode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedGameState;
    if (mode === 'daily' && parsed.dailyDate !== getTodayDateKey()) {
      return null;
    }
    if (parsed.grid?.length !== 81 || parsed.solution?.length !== 81) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function PlayPage({ isActive, onGoToRanking }: PlayPageProps) {
  const { player } = useAuth();
  const { scores, submitScore, sendChatMessage } = useFamilyData();
  const playerId = player?.id ?? 'guest';

  const [mode, setMode] = useState<GameMode>('classic');
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('medium');
  const [game, setGame] = useState<SavedGameState>(
    () => loadSavedGame(playerId, 'classic') ?? createInitialGame('classic', 'medium')
  );
  const [selected, setSelected] = useState<number>(-1);
  const [noteMode, setNoteMode] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [finished, setFinished] = useState(() => isSolved(game.grid, game.solution));
  const [earnedPoints, setEarnedPoints] = useState(0);
  const [sharedToChat, setSharedToChat] = useState(false);
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef<number | null>(null);

  const todayKey = getTodayDateKey();

  const dailyAlreadyScored = useMemo(() => {
    return scores.some(
      (s) => s.playerId === playerId && s.mode === 'daily' && s.dailyDate === todayKey
    );
  }, [scores, playerId, todayKey]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2500);
  }, []);

  // Load saved game when switching mode or player
  const switchMode = (nextMode: GameMode) => {
    setMode(nextMode);
    const loaded = loadSavedGame(playerId, nextMode);
    const nextGame = loaded ?? createInitialGame(nextMode, selectedDifficulty);
    setGame(nextGame);
    setSelectedDifficulty(nextGame.difficulty);
    setHistory([]);
    setSelected(-1);
    setSharedToChat(false);
    setFinished(isSolved(nextGame.grid, nextGame.solution));
  };

  // Persist current game
  useEffect(() => {
    localStorage.setItem(saveKey(playerId, mode), JSON.stringify(game));
  }, [playerId, mode, game]);

  // Timer ticks only when playing, active tab, and page visible
  useEffect(() => {
    if (!isActive || finished) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setGame((prev) => ({ ...prev, seconds: prev.seconds + 1 }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isActive, finished]);

  const startNewGame = useCallback(
    (diff: Difficulty = selectedDifficulty, targetMode: GameMode = mode): boolean => {
      const hasProgress =
        !finished && game.grid.some((v, i) => v !== 0 && !game.puzzle[i]);
      if (
        hasProgress &&
        !window.confirm('Começar um novo jogo? O progresso atual será perdido.')
      ) {
        return false;
      }
      const next = createInitialGame(targetMode, diff);
      setGame(next);
      setHistory([]);
      setSelected(-1);
      setFinished(false);
      setSharedToChat(false);
      setEarnedPoints(0);
      return true;
    },
    [finished, game.grid, game.puzzle, mode, selectedDifficulty]
  );

  const finalizeVictory = useCallback(
    async (wonState: SavedGameState) => {
      setFinished(true);
      const pts = calculateScore({
        difficulty: wonState.difficulty,
        mode: wonState.mode,
        seconds: wonState.seconds,
        errors: wonState.errors,
        hintsUsed: wonState.hintsUsed,
      });

      const isDuplicateDaily = wonState.mode === 'daily' && dailyAlreadyScored;
      setEarnedPoints(isDuplicateDaily ? 0 : pts);

      if (!isDuplicateDaily) {
        try {
          const saved = await submitScore({
            mode: wonState.mode,
            difficulty: wonState.difficulty,
            dailyDate: wonState.dailyDate,
            seconds: wonState.seconds,
            errors: wonState.errors,
            hintsUsed: wonState.hintsUsed,
            points: pts,
          });
          if (!saved && dataProvider.isRemote) {
            showToast('Sem internet: sua pontuação será enviada quando a conexão voltar.');
          }
        } catch {
          showToast('Não foi possível enviar sua pontuação ao ranking agora.');
        }
      }
    },
    [dailyAlreadyScored, submitScore, showToast]
  );

  const pushHistory = useCallback((state: SavedGameState) => {
    setHistory((prev) => {
      const next = [
        ...prev,
        { grid: state.grid.slice(), notes: state.notes.map((n) => n.slice()) },
      ];
      if (next.length > 200) next.shift();
      return next;
    });
  }, []);

  const placeNumber = useCallback(
    (n: number) => {
      if (selected < 0 || finished || game.puzzle[selected]) return;

      if (noteMode) {
        if (game.grid[selected]) return;
        pushHistory(game);
        setGame((prev) => {
          const nextNotes = prev.notes.map((arr, idx) => {
            if (idx !== selected) return arr;
            return arr.includes(n)
              ? arr.filter((x) => x !== n)
              : [...arr, n].sort((a, b) => a - b);
          });
          return { ...prev, notes: nextNotes };
        });
        return;
      }

      if (game.grid[selected] === n) return;
      pushHistory(game);

      const nextGrid = game.grid.slice();
      nextGrid[selected] = n;
      const wrong = n !== game.solution[selected];
      let nextNotes = game.notes.map((arr, idx) => (idx === selected ? [] : arr));
      if (!wrong) {
        nextNotes = clearPeerNotes(nextNotes, selected, n);
      }

      const nextGame: SavedGameState = {
        ...game,
        grid: nextGrid,
        notes: nextNotes,
        errors: wrong ? game.errors + 1 : game.errors,
      };
      setGame(nextGame);

      if (isSolved(nextGame.grid, nextGame.solution)) {
        void finalizeVictory(nextGame);
      }
    },
    [selected, finished, game, noteMode, pushHistory, finalizeVictory]
  );

  const eraseCell = useCallback(() => {
    if (selected < 0 || finished || game.puzzle[selected]) return;
    if (!game.grid[selected] && game.notes[selected].length === 0) return;
    pushHistory(game);
    setGame((prev) => {
      const nextGrid = prev.grid.slice();
      nextGrid[selected] = 0;
      const nextNotes = prev.notes.map((arr, idx) => (idx === selected ? [] : arr));
      return { ...prev, grid: nextGrid, notes: nextNotes };
    });
  }, [selected, finished, game, pushHistory]);

  const undoMove = useCallback(() => {
    if (finished || history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    // Note: errors are preserved on undo so ranking fairness is kept
    setGame((prev) => ({
      ...prev,
      grid: last.grid,
      notes: last.notes,
    }));
  }, [finished, history]);

  const useHint = useCallback(() => {
    if (finished) return;
    let target = selected;
    if (target < 0 || game.puzzle[target] || game.grid[target] === game.solution[target]) {
      const open = game.grid
        .map((v, idx) => (v !== game.solution[idx] ? idx : -1))
        .filter((idx) => idx >= 0);
      if (open.length === 0) return;
      target = open[Math.floor(Math.random() * open.length)];
    }
    pushHistory(game);
    setSelected(target);

    const answer = game.solution[target];
    const nextGrid = game.grid.slice();
    nextGrid[target] = answer;
    const nextNotes = clearPeerNotes(
      game.notes.map((arr, idx) => (idx === target ? [] : arr)),
      target,
      answer
    );

    const nextGame: SavedGameState = {
      ...game,
      grid: nextGrid,
      notes: nextNotes,
      hintsUsed: game.hintsUsed + 1,
    };
    setGame(nextGame);
    showToast('💡 Dica aplicada!');

    if (isSolved(nextGame.grid, nextGame.solution)) {
      void finalizeVictory(nextGame);
    }
  }, [finished, selected, game, pushHistory, showToast, finalizeVictory]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key >= '1' && e.key <= '9') {
        placeNumber(Number(e.key));
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        eraseCell();
      } else if (e.key.toLowerCase() === 'n') {
        setNoteMode((v) => !v);
      } else if (e.key.toLowerCase() === 'h') {
        useHint();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undoMove();
      } else if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        setSelected((prev) => {
          if (prev < 0) return 40;
          let r = Math.floor(prev / 9);
          let c = prev % 9;
          if (e.key === 'ArrowUp') r = (r + 8) % 9;
          if (e.key === 'ArrowDown') r = (r + 1) % 9;
          if (e.key === 'ArrowLeft') c = (c + 8) % 9;
          if (e.key === 'ArrowRight') c = (c + 1) % 9;
          return r * 9 + c;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, placeNumber, eraseCell, useHint, undoMove]);

  const handleShareWin = async () => {
    if (!player || sharedToChat) return;
    const modeLabel =
      game.mode === 'daily'
        ? `Desafio Diário (${todayKey})`
        : `nível ${DIFFICULTY_LABELS[game.difficulty]}`;
    try {
      await sendChatMessage(
        `🎉 ${player.nickname} completou o ${modeLabel} em ${formatTime(game.seconds)} (${game.errors} erros)!`,
        'achievement'
      );
      setSharedToChat(true);
      showToast('Compartilhado no chat!');
    } catch {
      showToast('Não foi possível compartilhar no chat agora.');
    }
  };

  return (
    <div className="page-container">
      <div className="mode-switch">
        <button
          type="button"
          className={mode === 'classic' ? 'active' : undefined}
          onClick={() => switchMode('classic')}
        >
          🎮 Modo Livre
        </button>
        <button
          type="button"
          className={mode === 'daily' ? 'active' : undefined}
          onClick={() => switchMode('daily')}
        >
          ⚡ Desafio Diário
        </button>
      </div>

      {mode === 'daily' && (
        <div className="card row-between" style={{ padding: '8px 12px' }}>
          <span className="muted">
            📅 Tabuleiro de hoje ({todayKey}) · <strong>{DIFFICULTY_LABELS[DAILY_DIFFICULTY]}</strong>
          </span>
          {dailyAlreadyScored && <span className="badge">✅ Concluído</span>}
        </div>
      )}

      <div className="bar">
        {mode === 'classic' ? (
          <select
            aria-label="Dificuldade"
            value={selectedDifficulty}
            onChange={(e) => {
              const nextDiff = e.target.value as Difficulty;
              if (startNewGame(nextDiff, 'classic')) {
                setSelectedDifficulty(nextDiff);
              }
            }}
          >
            <option value="easy">Fácil</option>
            <option value="medium">Médio</option>
            <option value="hard">Difícil</option>
            <option value="expert">Especialista</option>
          </select>
        ) : (
          <span className="badge">Mesmo jogo para toda família</span>
        )}

        <span className="info">
          ⏱ {formatTime(game.seconds)} · ✖ {game.errors}
        </span>

        <button
          type="button"
          className="primary"
          onClick={() => startNewGame(selectedDifficulty, mode)}
        >
          {mode === 'daily' ? 'Reiniciar' : 'Novo jogo'}
        </button>
      </div>

      <Board
        puzzle={game.puzzle}
        solution={game.solution}
        grid={game.grid}
        notes={game.notes}
        selected={selected}
        onSelect={setSelected}
      />

      <NumberPad grid={game.grid} solution={game.solution} onPlace={placeNumber} />

      <div className="actions">
        <button
          type="button"
          className={noteMode ? 'on' : undefined}
          onClick={() => setNoteMode((v) => !v)}
        >
          <Pencil size={16} />
          <span>Anotações</span>
        </button>
        <button type="button" onClick={useHint}>
          <Lightbulb size={16} />
          <span>Dica</span>
        </button>
        <button type="button" onClick={eraseCell}>
          <Eraser size={16} />
          <span>Apagar</span>
        </button>
        <button type="button" onClick={undoMove} disabled={history.length === 0}>
          <Undo2 size={16} />
          <span>Desfazer</span>
        </button>
      </div>

      <div className="toast">{toast}</div>

      <WinModal
        open={finished}
        nickname={player?.nickname ?? 'Jogador'}
        mode={game.mode}
        difficulty={game.difficulty}
        seconds={game.seconds}
        errors={game.errors}
        hintsUsed={game.hintsUsed}
        points={earnedPoints}
        sharedToChat={sharedToChat}
        onShareChat={() => void handleShareWin()}
        onPlayAgain={() => startNewGame(selectedDifficulty, mode)}
        onViewRanking={onGoToRanking}
      />
    </div>
  );
}
