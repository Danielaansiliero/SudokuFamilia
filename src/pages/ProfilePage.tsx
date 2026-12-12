import { useMemo } from 'react';
import { LogOut } from 'lucide-react';
import { GAMER_AVATARS, getPlayerLevel } from '../constants/avatars';
import { useAuth } from '../contexts/AuthContext';
import { useFamilyData } from '../contexts/FamilyDataContext';
import { THEMES } from '../styles/themes';

export function ProfilePage() {
  const { player, isRemote, setTheme, setAvatar, logout } = useAuth();
  const { scores } = useFamilyData();

  const totalPoints = useMemo(() => {
    if (!player) return 0;
    return scores
      .filter((s) => s.playerId === player.id)
      .reduce((sum, s) => sum + s.points, 0);
  }, [scores, player]);

  if (!player) return null;

  const levelInfo = getPlayerLevel(totalPoints);

  return (
    <div className="page-container">
      <div className="card stack">
        <div className="row-between">
          <div className="row">
            <span className="avatar-ring">{player.avatar}</span>
            <div>
              <h2 style={{ margin: 0 }}>{player.nickname}</h2>
              <span className="muted">
                Nv. {levelInfo.level} · {levelInfo.rankTitle}
              </span>
            </div>
          </div>
          <span className="badge">{isRemote ? '🌐 Online' : '📱 Local'}</span>
        </div>

        <div className="stack" style={{ gap: 5 }}>
          <div className="row-between" style={{ fontSize: '0.8rem' }}>
            <span className="muted">Progresso de XP</span>
            <strong>
              {levelInfo.xp} XP ({levelInfo.inLevelXp}/{levelInfo.levelSize})
            </strong>
          </div>
          <div className="xp-bar">
            <div className="xp-fill" style={{ width: `${levelInfo.progressPct}%` }} />
          </div>
        </div>
      </div>

      <div className="card stack">
        <h3>Seu avatar gamer</h3>
        <div className="avatar-grid">
          {GAMER_AVATARS.map((a) => (
            <button
              key={a}
              type="button"
              className={`avatar-btn ${player.avatar === a ? 'selected' : ''}`}
              onClick={() => void setAvatar(a)}
            >
              {a}
            </button>
          ))}
        </div>
      </div>

      <div className="card stack">
        <h3>Tema do seu perfil</h3>
        <div className="theme-grid">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`theme-btn ${player.theme === t.id ? 'selected' : ''}`}
              onClick={() => void setTheme(t.id)}
            >
              <span className="theme-swatch" style={{ background: t.swatch }} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="card stack">
        <h3>Conta e dispositivo</h3>
        <p className="muted" style={{ margin: 0 }}>
          {isRemote
            ? 'Sincronizado com Supabase: ranking e chat funcionam entre todos os celulares da família.'
            : 'Modo Local ativo: os dados ficam salvos neste navegador. Para sincronizar entre celulares, configure o Supabase no .env.'}
        </p>
        <button type="button" onClick={logout}>
          <LogOut size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Trocar de jogador / Sair
        </button>
      </div>
    </div>
  );
}
