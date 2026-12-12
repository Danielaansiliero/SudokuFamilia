import { useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useFamilyData } from '../contexts/FamilyDataContext';
import {
  buildDailyRanking,
  buildOverallRanking,
  type DailySortBy,
  type OverallSortBy,
} from '../engine/ranking';
import { formatTime, getTodayDateKey } from '../engine/sudoku';

type RankTab = 'daily' | 'overall';
type SortBy = DailySortBy & OverallSortBy;

const MEDALS = ['🥇', '🥈', '🥉'];
const SORTS: { id: SortBy; label: string }[] = [
  { id: 'points', label: '⭐ Pontos' },
  { id: 'time', label: '⏱ Tempo' },
  { id: 'errors', label: '✖ Erros' },
];

function Podium({
  items,
}: {
  items: { id: string; avatar: string; name: string; value: string; me: boolean }[];
}) {
  if (items.length === 0) return null;
  // visual order: 2nd, 1st, 3rd
  const order = [1, 0, 2].filter((i) => items[i]);
  return (
    <div className="podium">
      {order.map((i) => (
        <div key={items[i].id} className={`podium-col pos-${i + 1} ${items[i].me ? 'me' : ''}`}>
          <span className="podium-avatar">{items[i].avatar}</span>
          <strong className="podium-name">{items[i].name}</strong>
          <span className="podium-value">{items[i].value}</span>
          <div className="podium-step">{MEDALS[i]}</div>
        </div>
      ))}
    </div>
  );
}

export function RankingPage() {
  const { player } = useAuth();
  const { scores } = useFamilyData();
  const [tab, setTab] = useState<RankTab>('daily');
  const [sortBy, setSortBy] = useState<SortBy>('points');
  const today = getTodayDateKey();

  const dailyRanking = useMemo(
    () => buildDailyRanking(scores, today, sortBy),
    [scores, today, sortBy]
  );
  const overallRanking = useMemo(() => buildOverallRanking(scores, sortBy), [scores, sortBy]);

  const dailyValue = (s: (typeof dailyRanking)[number]) =>
    sortBy === 'time' ? formatTime(s.seconds) : sortBy === 'errors' ? `${s.errors} erros` : `${s.points} pts`;
  const overallValue = (p: (typeof overallRanking)[number]) =>
    sortBy === 'time'
      ? p.bestTime !== null ? formatTime(p.bestTime) : '—'
      : sortBy === 'errors'
        ? `${p.avgErrors} /jogo`
        : `${p.totalPoints} pts`;

  const sortChips = (
    <div className="chip-row" role="tablist" aria-label="Ordenar por">
      {SORTS.map((s) => (
        <button
          key={s.id}
          type="button"
          role="tab"
          aria-selected={sortBy === s.id}
          className={`chip ${sortBy === s.id ? 'active' : ''}`}
          onClick={() => setSortBy(s.id)}
        >
          {s.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="page-container">
      <div className="mode-switch">
        <button type="button" className={tab === 'daily' ? 'active' : undefined} onClick={() => setTab('daily')}>
          ⚡ Arena de Hoje
        </button>
        <button type="button" className={tab === 'overall' ? 'active' : undefined} onClick={() => setTab('overall')}>
          🏆 Hall da Fama
        </button>
      </div>

      <div className="card stack">
        <div className="row-between">
          <h3 style={{ margin: 0 }}>{tab === 'daily' ? `Desafio Diário · ${today}` : 'Ranking Geral'}</h3>
          <span className="badge">
            {tab === 'daily'
              ? `${dailyRanking.length} concluído(s)`
              : `${overallRanking.length} jogador(es)`}
          </span>
        </div>

        {(tab === 'daily' ? dailyRanking.length : overallRanking.length) === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {tab === 'daily'
              ? 'Ninguém completou o Desafio Diário de hoje ainda. Seja o primeiro!'
              : 'Complete uma partida para aparecer no ranking da família!'}
          </p>
        ) : (
          <>
            {sortChips}
            {tab === 'daily' ? (
              <>
                <Podium
                  items={dailyRanking.slice(0, 3).map((s) => ({
                    id: s.id,
                    avatar: s.playerAvatar,
                    name: s.playerNickname,
                    value: dailyValue(s),
                    me: s.playerId === player?.id,
                  }))}
                />
                <div className="stack" style={{ gap: 8 }}>
                  {dailyRanking.map((item, idx) => (
                    <div key={item.id} className={`rank-item ${item.playerId === player?.id ? 'me' : ''}`}>
                      <div className="rank-left">
                        <span className="rank-pos">{MEDALS[idx] ?? `${idx + 1}º`}</span>
                        <span className="rank-avatar">{item.playerAvatar}</span>
                        <div>
                          <strong>{item.playerNickname}</strong>
                          <div className="rank-meta">
                            ⏱ {formatTime(item.seconds)} · ✖ {item.errors} · 💡 {item.hintsUsed}
                          </div>
                        </div>
                      </div>
                      <div className="rank-score">{dailyValue(item)}</div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <Podium
                  items={overallRanking.slice(0, 3).map((p) => ({
                    id: p.playerId,
                    avatar: p.avatar,
                    name: p.nickname,
                    value: overallValue(p),
                    me: p.playerId === player?.id,
                  }))}
                />
                <div className="stack" style={{ gap: 8 }}>
                  {overallRanking.map((item, idx) => (
                    <div key={item.playerId} className={`rank-item ${item.playerId === player?.id ? 'me' : ''}`}>
                      <div className="rank-left">
                        <span className="rank-pos">{MEDALS[idx] ?? `${idx + 1}º`}</span>
                        <span className="rank-avatar">{item.avatar}</span>
                        <div>
                          <strong>{item.nickname}</strong>
                          <div className="rank-meta">
                            {item.wins} vitória(s) · {item.dailyWins} diário(s) · {item.perfectGames} perfeito(s)
                            {item.bestTime !== null ? ` · Melhor: ${formatTime(item.bestTime)}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="rank-score">{overallValue(item)}</div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
