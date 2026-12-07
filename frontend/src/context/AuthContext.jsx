import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../utils/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [demoMode, setDemoMode] = useState(true);

  const loadDemoAccounts = useCallback(async () => {
    try {
      const data = await apiRequest('/auth/demo-accounts');
      setDemoAccounts(data.accounts || []);
      setDemoMode(Boolean(data.demoMode));
    } catch {
      // ignore on boot
    }
  }, []);

  useEffect(() => {
    async function bootstrap() {
      await loadDemoAccounts();
      const token = getStoredToken();
      if (token) {
        try {
          const data = await apiRequest('/auth/me');
          setUser(data.user);
        } catch {
          setStoredToken(null);
        }
      }
      setLoading(false);
    }
    bootstrap();
  }, [loadDemoAccounts]);

  const login = async (identifier, password) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: { identifier, password },
    });
    setStoredToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const demoSwitch = async (roleOrPayload) => {
    const body = typeof roleOrPayload === 'string' ? { role: roleOrPayload } : roleOrPayload;
    const data = await apiRequest('/auth/demo-switch', {
      method: 'POST',
      body,
    });
    setStoredToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
  };

  const resetDemoData = async () => {
    await apiRequest('/demo/reset', { method: 'POST' });
    await loadDemoAccounts();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        demoAccounts,
        demoMode,
        loading,
        login,
        demoSwitch,
        logout,
        resetDemoData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
