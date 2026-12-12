import React, { createContext, useContext, useEffect, useState } from 'react';
import { dataProvider } from '../services';
import type { LoginInput, RegisterPlayerInput } from '../services/storageProvider';
import { THEMES } from '../styles/themes';
import type { PlayerProfile, ThemeId } from '../types';

const SESSION_KEY = 'sudoku-familia-session-v1';

interface AuthContextValue {
  player: PlayerProfile | null;
  isRemote: boolean;
  registerPlayer: (input: RegisterPlayerInput) => Promise<void>;
  loginPlayer: (input: LoginInput) => Promise<void>;
  logout: () => void;
  setTheme: (theme: ThemeId) => Promise<void>;
  setAvatar: (avatar: string) => Promise<void>;
  previewTheme: (theme: ThemeId) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function applyThemeToDom(theme: ThemeId) {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  const found = THEMES.find((t) => t.id === theme);
  if (meta && found) {
    meta.setAttribute('content', found.themeColor);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [player, setPlayer] = useState<PlayerProfile | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as PlayerProfile) : null;
    } catch {
      return null;
    }
  });

  const [draftTheme, setDraftTheme] = useState<ThemeId>('rose');

  useEffect(() => {
    applyThemeToDom(player?.theme ?? draftTheme);
  }, [player?.theme, draftTheme]);

  // Ao abrir, confirma que a sessão ainda é válida no servidor
  useEffect(() => {
    if (!player || !dataProvider.validateSession) return;
    let cancelled = false;
    void dataProvider.validateSession().then((ok) => {
      if (!ok && !cancelled) {
        setPlayer(null);
        localStorage.removeItem(SESSION_KEY);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player?.id]);

  const persistSession = (p: PlayerProfile) => {
    setPlayer(p);
    localStorage.setItem(SESSION_KEY, JSON.stringify(p));
  };

  const registerPlayer = async (input: RegisterPlayerInput) => {
    const p = await dataProvider.registerPlayer(input);
    persistSession(p);
  };

  const loginPlayer = async (input: LoginInput) => {
    const p = await dataProvider.loginPlayer(input);
    persistSession(p);
  };

  const logout = () => {
    void dataProvider.logout?.();
    setPlayer(null);
    localStorage.removeItem(SESSION_KEY);
  };

  const setTheme = async (theme: ThemeId) => {
    if (!player) return;
    const updated = { ...player, theme };
    persistSession(updated);
    await dataProvider.updateTheme(player.id, theme);
  };

  const setAvatar = async (avatar: string) => {
    if (!player) return;
    const updated = { ...player, avatar };
    persistSession(updated);
    await dataProvider.updateAvatar(player.id, avatar);
  };

  return (
    <AuthContext.Provider
      value={{
        player,
        isRemote: dataProvider.isRemote,
        registerPlayer,
        loginPlayer,
        logout,
        setTheme,
        setAvatar,
        previewTheme: setDraftTheme,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
