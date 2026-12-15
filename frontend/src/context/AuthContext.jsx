import { createContext, useContext, useEffect, useState } from 'react';
import { api, getStoredStaffToken, setStoredStaffToken } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getStoredStaffToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .me(token)
      .then((res) => {
        if (res.user && res.user.role !== 'victim_session') {
          setUser(res.user);
        } else {
          setStoredStaffToken(null);
        }
      })
      .catch(() => {
        setStoredStaffToken(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const res = await api.login(email, password);
    setStoredStaffToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    setStoredStaffToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
