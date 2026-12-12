import { useEffect, useMemo, useState } from 'react';
import { Grid3x3, MessageCircle, Trophy, User } from 'lucide-react';
import { InstallBanner } from './components/InstallBanner';
import { getPlayerLevel } from './constants/avatars';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { FamilyDataProvider, useFamilyData } from './contexts/FamilyDataContext';
import { AuthGate } from './pages/AuthGate';
import { ChatPage } from './pages/ChatPage';
import { PlayPage } from './pages/PlayPage';
import { ProfilePage } from './pages/ProfilePage';
import { RankingPage } from './pages/RankingPage';
import type { AppTab } from './types';

function AuthenticatedShell() {
  const { player } = useAuth();
  const [tab, setTab] = useState<AppTab>('play');

  return (
    <FamilyDataProvider activeTab={tab}>
      <AppContent
        playerId={player?.id ?? ''}
        nickname={player?.nickname ?? ''}
        avatar={player?.avatar ?? '🎮'}
        tab={tab}
        setTab={setTab}
      />
    </FamilyDataProvider>
  );
}

function AppContent({
  playerId,
  nickname,
  avatar,
  tab,
  setTab,
}: {
  playerId: string;
  nickname: string;
  avatar: string;
  tab: AppTab;
  setTab: (tab: AppTab) => void;
}) {
  const { scores, unreadCount, unreadRanking, markChatRead } = useFamilyData();

  const levelInfo = useMemo(() => {
    const pts = scores
      .filter((s) => s.playerId === playerId)
      .reduce((sum, s) => sum + s.points, 0);
    return getPlayerLevel(pts);
  }, [scores, playerId]);

  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  const openChat = () => {
    setTab('chat');
    markChatRead();
  };

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="brand">
          <h1>🎮 Sudoku da Família</h1>
          <small>Arena da Família · {levelInfo.rankTitle}</small>
        </div>
        <button
          type="button"
          className="player-pill"
          onClick={() => setTab('profile')}
          aria-label="Abrir perfil"
        >
          <span>{avatar}</span>
          <span>{nickname}</span>
          <span className="level-chip">Nv.{levelInfo.level}</span>
        </button>
      </header>

      {!online && (
        <div className="offline-banner" role="status">
          📴 Sem internet — você pode jogar; ranking e chat sincronizam quando voltar.
        </div>
      )}

      <InstallBanner />

      <div style={{ display: tab === 'play' ? 'contents' : 'none' }}>
        <PlayPage isActive={tab === 'play'} onGoToRanking={() => setTab('ranking')} />
      </div>
      {tab === 'ranking' && <RankingPage />}
      {tab === 'chat' && <ChatPage />}
      {tab === 'profile' && <ProfilePage />}

      <nav className="bottom-nav" aria-label="Navegação principal">
        <div className="bottom-nav-inner">
          <button
            type="button"
            className={`nav-btn ${tab === 'play' ? 'active' : ''}`}
            onClick={() => setTab('play')}
          >
            <Grid3x3 size={20} />
            <span>Jogar</span>
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === 'ranking' ? 'active' : ''}`}
            onClick={() => setTab('ranking')}
          >
            <Trophy size={20} />
            <span>Ranking</span>
            {unreadRanking > 0 && (
              <span className="nav-badge" aria-label={`${unreadRanking} novas pontuações`}>
                {unreadRanking > 9 ? '9+' : unreadRanking}
              </span>
            )}
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === 'chat' ? 'active' : ''}`}
            onClick={openChat}
          >
            <MessageCircle size={20} />
            <span>Chat</span>
            {unreadCount > 0 && (
              <span className="nav-badge" aria-label={`${unreadCount} mensagens não lidas`}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === 'profile' ? 'active' : ''}`}
            onClick={() => setTab('profile')}
          >
            <User size={20} />
            <span>Perfil</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

function RootRouter() {
  const { player } = useAuth();
  if (!player) return <AuthGate />;
  return <AuthenticatedShell />;
}

export function App() {
  return (
    <AuthProvider>
      <RootRouter />
    </AuthProvider>
  );
}

export default App;
