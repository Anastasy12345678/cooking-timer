import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { User } from '../types';
import { clearSession, loadSession, loginUser, registerUser } from '../auth';
import type { AuthError } from '../auth';

interface AuthContextValue {
  user: User | null;
  /** Проверка пароля идёт по хешу PBKDF2, поэтому вход и регистрация асинхронные. */
  signIn: (username: string, password: string) => Promise<AuthError | null>;
  signUp: (username: string, password: string) => Promise<AuthError | null>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Прототип авторизации на localStorage: сеанс переживает перезагрузку вкладки. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => loadSession());

  const signIn = useCallback(async (username: string, password: string): Promise<AuthError | null> => {
    const result = await loginUser(username, password);
    if (!result.ok) return result.error;
    setUser(result.user);
    return null;
  }, []);

  const signUp = useCallback(async (username: string, password: string): Promise<AuthError | null> => {
    const result = await registerUser(username, password);
    if (!result.ok) return result.error;
    setUser(result.user);
    return null;
  }, []);

  const signOut = useCallback(() => {
    clearSession();
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, signIn, signUp, signOut }),
    [user, signIn, signUp, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
