import React, { createContext, useContext, useState, useEffect } from 'react';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'ENGINEER' | 'VIEWER';
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  loginDemo: (role?: 'ADMIN' | 'ENGINEER') => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('solarmind_user');
    return saved ? JSON.parse(saved) : {
      id: 'usr-engineer-demo',
      name: 'Dr. Elena Vance (Lead Solar Scientist)',
      email: 'engineer@solarmind.ai',
      role: 'ENGINEER' as const,
    };
  });

  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem('solarmind_token') || 'demo_jwt_token_solarmind_2026';
  });

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (data.success) {
        setUser(data.data.user);
        setToken(data.data.token);
        localStorage.setItem('solarmind_user', JSON.stringify(data.data.user));
        localStorage.setItem('solarmind_token', data.data.token);
        return true;
      }
      return false;
    } catch {
      // Demo fallback login
      loginDemo();
      return true;
    }
  };

  const loginDemo = (role: 'ADMIN' | 'ENGINEER' = 'ENGINEER') => {
    const demoUser: User = {
      id: role === 'ADMIN' ? 'usr-admin-demo' : 'usr-engineer-demo',
      name: role === 'ADMIN' ? 'Operations Admin' : 'Tariq Al-Mansoor (PV Field Engineer)',
      email: role === 'ADMIN' ? 'admin@solarmind.ai' : 'engineer@solarmind.ai',
      role,
    };
    setUser(demoUser);
    setToken('demo_jwt_token_solarmind_2026');
    localStorage.setItem('solarmind_user', JSON.stringify(demoUser));
    localStorage.setItem('solarmind_token', 'demo_jwt_token_solarmind_2026');
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('solarmind_user');
    localStorage.removeItem('solarmind_token');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user,
        login,
        loginDemo,
        logout,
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
