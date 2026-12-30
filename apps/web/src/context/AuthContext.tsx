import React, { createContext, useContext, useState } from 'react';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'ENGINEER' | 'VIEWER';
  organization?: { id: string; name: string; role: string } | null;
}

export interface LoginResult {
  ok: boolean;
  error?: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  /** True while the app runs without a real API session (read-only demo identity). */
  isDemo: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  loginDemo: (role?: 'ADMIN' | 'ENGINEER') => void;
  logout: () => void;
  register: (input: { name: string; email: string; password: string; organizationName?: string }) => Promise<LoginResult>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * The identity a visitor browses with before signing in. It carries the name of
 * the person who built the platform, so every demo screen says whose demo it is,
 * and it never wears the name of a fictional customer or employee.
 */
const DEMO_USER: User = {
  id: 'usr-demo-engineer',
  name: 'Hady Sleam (demo)',
  email: 'demo@solarmind.ai',
  role: 'ENGINEER',
};

const readStoredUser = (): User | null => {
  try {
    const saved = localStorage.getItem('solarmind_user');
    return saved ? (JSON.parse(saved) as User) : null;
  } catch {
    return null;
  }
};

const readStoredToken = (): string | null => {
  try {
    return localStorage.getItem('solarmind_token');
  } catch {
    return null;
  }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => readStoredToken());
  const [user, setUser] = useState<User | null>(() => readStoredUser() || DEMO_USER);

  // A real session is one with a token issued by the API; without it the app is in demo mode.
  const isDemo = !token;

  const persist = (nextUser: User, nextToken: string | null) => {
    setUser(nextUser);
    setToken(nextToken);
    try {
      localStorage.setItem('solarmind_user', JSON.stringify(nextUser));
      if (nextToken) {
        localStorage.setItem('solarmind_token', nextToken);
      } else {
        localStorage.removeItem('solarmind_token');
      }
    } catch {
      // Storage can be unavailable in private windows; the in-memory session still works.
    }
  };

  const login = async (email: string, password: string): Promise<LoginResult> => {
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => null);

      if (res.ok && data?.success) {
        persist(data.data.user, data.data.token);
        return { ok: true };
      }
      if (res.status === 401) {
        return { ok: false, error: 'Wrong email or password.' };
      }
      return { ok: false, error: data?.error || `Sign-in failed (HTTP ${res.status}).` };
    } catch {
      return { ok: false, error: 'The API is unreachable, so signing in is not possible right now.' };
    }
  };

  /**
   * Create an account. The API opens a company for the person and makes them its owner, so
   * this returns a working session the same way signing in does.
   */
  const register = async (input: {
    name: string;
    email: string;
    password: string;
    organizationName?: string;
  }): Promise<LoginResult> => {
    try {
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json().catch(() => null);

      if (res.ok && data?.success) {
        persist(data.data.user, data.data.token);
        return { ok: true };
      }
      if (res.status === 409) {
        return { ok: false, error: 'An account with this email already exists. Sign in instead.' };
      }
      const detail = Array.isArray(data?.details) && data.details[0]?.message
        ? data.details[0].message
        : data?.error;
      return { ok: false, error: detail || `Creating the account failed (HTTP ${res.status}).` };
    } catch {
      return { ok: false, error: 'The API is unreachable, so the account could not be created.' };
    }
  };

  const loginDemo = (role: 'ADMIN' | 'ENGINEER' = 'ENGINEER') => {
    persist(
      role === 'ADMIN'
        ? {
            id: 'usr-demo-admin',
            name: 'Hady Sleam (demo)',
            email: 'demo@solarmind.ai',
            role: 'ADMIN',
          }
        : DEMO_USER,
      null
    );
  };

  const logout = () => {
    // Tell the server first: a signed-out token must stop working, not just disappear from
    // this browser. The call is fired without waiting, because signing out on screen must
    // never depend on the network.
    const current = readStoredToken();
    if (current) {
      fetch('/api/v1/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${current}` },
      }).catch(() => undefined);
    }

    setUser(null);
    setToken(null);
    try {
      localStorage.removeItem('solarmind_user');
      localStorage.removeItem('solarmind_token');
    } catch {
      // ignore
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user,
        isDemo,
        login,
        loginDemo,
        logout,
        register,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
