import { DIFFICULTY_LABELS, formatTime } from '../engine/sudoku';
import type { Difficulty, GameMode } from '../types';

interface WinModalProps {
  open: boolean;
  nickname: string;
  mode: GameMode;
  difficulty: Difficulty;
  seconds: number;
  errors: number;
  hintsUsed: number;
  points: number;
  sharedToChat: boolean;
  onShareChat: () => void;
  onPlayAgain: () => void;
  onViewRanking: () => void;
}

export function WinModal({
  open,
  nickname,
  mode,
  difficulty,
  seconds,
  errors,
  hintsUsed,
  points,
  sharedToChat,
  onShareChat,
  onPlayAgain,
  onViewRanking,
}: WinModalProps) {
  if (!open) return null;

  const modeLabel =
    mode === 'daily' ? 'Desafio Diário' : `Nível ${DIFFICULTY_LABELS[difficulty]}`;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="win-title">
      <div className="modal-box stack">
        <h2 id="win-title">Parabéns, {nickname}! 🎉</h2>
        <p className="muted" style={{ margin: 0 }}>
          {modeLabel} concluído!
        </p>
        <div className="card" style={{ boxShadow: 'none' }}>
          <div>
            ⏱ Tempo: <strong>{formatTime(seconds)}</strong> · ✖ Erros: <strong>{errors}</strong>
          </div>
          <div>
            💡 Dicas: <strong>{hintsUsed}</strong> · ⭐ Pontos: <strong>+{points}</strong>
          </div>
        </div>
        <button
          type="button"
          className="primary"
          disabled={sharedToChat}
          onClick={onShareChat}
        >
          {sharedToChat ? '✅ Compartilhado no Chat' : '💬 Compartilhar no Chat da Família'}
        </button>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button type="button" onClick={onViewRanking} style={{ flex: 1 }}>
            🏆 Ver Ranking
          </button>
          <button type="button" onClick={onPlayAgain} style={{ flex: 1 }}>
            🔄 Novo Jogo
          </button>
        </div>
      </div>
    </div>
  );
}
