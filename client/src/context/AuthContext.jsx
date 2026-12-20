import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('reqflow_token');
    if (!token) {
      setLoading(false);
      return;
    }
    api.get('/auth/me')
      .then((res) => setUser(res.data.data.user))
      .catch(() => localStorage.removeItem('reqflow_token'))
      .finally(() => setLoading(false));
  }, []);

  function applySession(data) {
    localStorage.setItem('reqflow_token', data.token);
    setUser(data.user);
  }

  async function login(email, password) {
    const res = await api.post('/auth/login', { email, password });
    applySession(res.data.data);
  }

  async function register(name, email, password) {
    const res = await api.post('/auth/register', { name, email, password });
    applySession(res.data.data);
  }

  function logout() {
    localStorage.removeItem('reqflow_token');
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
