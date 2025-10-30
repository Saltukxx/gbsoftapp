import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';

const AuthContext = createContext(null);

const authClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002',
  timeout: 10000
});

function getStoredAuth() {
  try {
    const raw = localStorage.getItem('ebbapp-auth');
    if (!raw) {
      return { token: null, user: null };
    }
    const parsed = JSON.parse(raw);
    return {
      token: parsed.token || null,
      user: parsed.user || null
    };
  } catch (error) {
    console.error('Failed to parse auth storage', error);
    return { token: null, user: null };
  }
}

function storeAuth(token, user) {
  if (!token) {
    localStorage.removeItem('ebbapp-auth');
    return;
  }
  localStorage.setItem('ebbapp-auth', JSON.stringify({ token, user }));
}

function normalizeUserProfile(user) {
  if (!user) {
    return null;
  }
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    departmentKey: user.departmentKey ?? null,
    fullName: user.fullName ?? null,
    email: user.email ?? null,
    phone: user.phone ?? null,
    avatarUrl: user.avatarUrl ?? null
  };
}

export function AuthProvider({ children }) {
  const initialAuth = useMemo(() => getStoredAuth(), []);
  const [token, setToken] = useState(initialAuth.token);
  const [user, setUser] = useState(() => normalizeUserProfile(initialAuth.user));
  const [authenticating, setAuthenticating] = useState(false);

  useEffect(() => {
    storeAuth(token, user);
    if (token) {
      authClient.defaults.headers.common.Authorization = `Bearer ${token}`;
    } else {
      delete authClient.defaults.headers.common.Authorization;
    }
  }, [token, user]);

  useEffect(() => {
    const validate = async () => {
      if (!initialAuth.token) {
        return;
      }
      try {
        authClient.defaults.headers.common.Authorization = `Bearer ${initialAuth.token}`;
        const { data } = await authClient.get('/auth/me');
        setUser(normalizeUserProfile(data?.user));
        setToken(initialAuth.token);
      } catch (error) {
        console.warn('Stored session invalid, clearing.', error?.response?.status);
        setToken(null);
        setUser(null);
        storeAuth(null, null);
        delete authClient.defaults.headers.common.Authorization;
      }
    };
    validate();
  }, [initialAuth.token]);

  const login = useCallback(async (username, password) => {
    setAuthenticating(true);
    try {
      const { data } = await authClient.post('/auth/login', { username, password });
      setToken(data.token);
      const normalized = normalizeUserProfile(data.user);
      setUser(normalized);
      return normalized;
    } finally {
      setAuthenticating(false);
    }
  }, []);

  const hydrateSession = useCallback((nextToken, nextUser) => {
    if (!nextToken || !nextUser) {
      throw new Error('hydrateSession requires both token and user.');
    }
    setToken(nextToken);
    setUser(normalizeUserProfile(nextUser));
  }, []);

  const logout = useCallback(async () => {
    try {
      if (authClient.defaults.headers.common.Authorization) {
        await authClient.post('/auth/logout');
      }
    } catch (error) {
      console.warn('Logout request failed', error?.response?.status || error?.message);
    } finally {
      setToken(null);
      setUser(null);
      storeAuth(null, null);
      delete authClient.defaults.headers.common.Authorization;
    }
  }, []);

  const value = useMemo(() => ({
    token,
    user,
    login,
    hydrateSession,
    logout,
    isAuthenticated: !!token,
    authenticating
  }), [token, user, login, logout, hydrateSession, authenticating]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
