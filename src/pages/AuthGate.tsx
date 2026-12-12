import { useEffect, useState, type FormEvent } from 'react';
import { GAMER_AVATARS } from '../constants/avatars';
import { useAuth } from '../contexts/AuthContext';
import { dataProvider } from '../services';
import { THEMES } from '../styles/themes';
import type { FamilyMemberSummary, ThemeId } from '../types';

export function AuthGate() {
  const { isRemote, registerPlayer, loginPlayer, previewTheme } = useAuth();

  const [members, setMembers] = useState<FamilyMemberSummary[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [creating, setCreating] = useState(false);
  const [selectedMember, setSelectedMember] = useState<FamilyMemberSummary | null>(null);

  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<string>('🎮');
  const [theme, setTheme] = useState<ThemeId>('rose');
  const [pin, setPin] = useState('');
  const [nameError, setNameError] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await dataProvider.listFamilyMembers();
        if (!active) return;
        setMembers(res.members);
        if (res.members.length > 0) {
          setSelectedMember(res.members[0]);
          previewTheme(res.members[0].theme);
          setCreating(false);
        } else {
          setCreating(true);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Erro ao carregar jogadores.');
          setCreating(true);
        }
      } finally {
        if (active) setLoadingMembers(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedMember) return;
    setError('');
    setSubmitting(true);
    try {
      await loginPlayer({ playerId: selectedMember.id, pin });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setNameError('');
    setError('');
    if (nickname.trim().length < 2) {
      setNameError('Digite seu nome (pelo menos 2 caracteres).');
      return;
    }
    if (pin.length !== 4) {
      setError('O PIN deve ter exatamente 4 números.');
      return;
    }
    setSubmitting(true);
    try {
      await registerPlayer({ nickname, avatar, pin, theme });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível cadastrar.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app-shell" style={{ paddingBottom: 24 }}>
      <div className="page-container" style={{ marginTop: 12 }}>
        <div className="card" style={{ textAlign: 'center' }}>
          <h1 style={{ margin: '0 0 4px', color: 'var(--accent)', fontSize: '1.65rem' }}>
            🎮 Sudoku da Família
          </h1>
          <p className="muted" style={{ margin: '0 0 10px' }}>
            Suba de nível, dispute o ranking e interaja com a família!
          </p>
          <span className="badge">
            {isRemote ? '🌐 Modo Online (Supabase)' : '📱 Modo Local (este navegador)'}
          </span>
        </div>

        {loadingMembers ? (
          <div className="card" style={{ textAlign: 'center' }}>
            <span className="muted">Carregando jogadores...</span>
          </div>
        ) : !creating && members.length > 0 ? (
          <form className="card stack" onSubmit={(e) => void handleLogin(e)}>
            <h3 style={{ margin: 0 }}>Quem vai jogar?</h3>
            <div className="stack">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`rank-item ${selectedMember?.id === m.id ? 'me' : ''}`}
                  style={{ width: '100%', textAlign: 'left' }}
                  onClick={() => {
                    setSelectedMember(m);
                    previewTheme(m.theme);
                    setPin('');
                    setError('');
                  }}
                >
                  <span className="row">
                    <span style={{ fontSize: '1.4rem' }}>{m.avatar}</span>
                    <strong>{m.nickname}</strong>
                  </span>
                  <span className="muted">
                    {selectedMember?.id === m.id ? 'Selecionado' : 'Escolher'}
                  </span>
                </button>
              ))}
            </div>

            {selectedMember && (
              <>
                <label className="stack" style={{ gap: 4 }}>
                  <span className="muted">PIN de 4 números para {selectedMember.nickname}</span>
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    maxLength={4}
                    placeholder="••••"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  />
                </label>
                {error && <div className="error-text">{error}</div>}
                <button type="submit" className="primary" disabled={submitting || pin.length !== 4}>
                  {submitting ? 'Entrando...' : `Entrar como ${selectedMember.nickname}`}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setCreating(true);
                previewTheme(theme);
                setPin('');
                setError('');
              }}
            >
              + Criar novo usuário
            </button>
          </form>
        ) : (
          <form className="card stack" onSubmit={(e) => void handleRegister(e)}>
            <div className="row-between">
              <h3 style={{ margin: 0 }}>Criar usuário</h3>
              {members.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    if (selectedMember) previewTheme(selectedMember.theme);
                    setPin('');
                    setNameError('');
                    setError('');
                  }}
                >
                  Voltar
                </button>
              )}
            </div>

            <label className="stack" style={{ gap: 4 }}>
              <span className="muted">Seu nome / apelido</span>
              <input
                type="text"
                placeholder="Ex.: Nome..."
                maxLength={20}
                value={nickname}
                onChange={(e) => {
                  setNickname(e.target.value);
                  if (nameError) setNameError('');
                }}
              />
              {nameError && <span className="error-text">{nameError}</span>}
            </label>

            <div className="stack" style={{ gap: 4 }}>
              <span className="muted">Escolha seu avatar</span>
              <div className="avatar-grid">
                {GAMER_AVATARS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={`avatar-btn ${avatar === a ? 'selected' : ''}`}
                    onClick={() => setAvatar(a)}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>

            <div className="stack" style={{ gap: 4 }}>
              <span className="muted">Sua cor favorita</span>
              <div className="theme-grid">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`theme-btn ${theme === t.id ? 'selected' : ''}`}
                    onClick={() => {
                      setTheme(t.id);
                      previewTheme(t.id);
                    }}
                  >
                    <span className="theme-swatch" style={{ background: t.swatch }} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="stack" style={{ gap: 4 }}>
              <span className="muted">Crie um PIN simples (4 números)</span>
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                maxLength={4}
                placeholder="Ex.: 1234"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              />
            </label>

            {error && <div className="error-text">{error}</div>}
            <button type="submit" className="primary" disabled={submitting}>
              {submitting ? 'Salvando...' : 'Criar usuário e jogar'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
