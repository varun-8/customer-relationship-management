import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { api, setSessionToken } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Always require fresh login when app is opened and handle unauthorized events
  useEffect(() => {
    localStorage.removeItem('vasantham_crm_token');
    setUser(null);
    setLoading(false);

    const handleUnauthorized = () => {
      setUser(null);
    };

    const handlePasswordChanged = () => setUser((current) => (current ? { ...current, usesDefaultPassword: false } : current));

    window.addEventListener('vasantham_unauthorized', handleUnauthorized);
    window.addEventListener('vasantham_password_changed', handlePasswordChanged);
    return () => {
      window.removeEventListener('vasantham_unauthorized', handleUnauthorized);
      window.removeEventListener('vasantham_password_changed', handlePasswordChanged);
    };
  }, []);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const res = await api.login(email, password);
      if (res?.success && res.data) {
        const { token, ...profile } = res.data;
        setSessionToken(token);
        setUser(profile);
        return { success: true };
      }
      return { success: false, message: res?.message || 'Sign-in failed. Please try again.' };
    } catch (err) {
      return { success: false, message: err.message };
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setSessionToken(null);
    setUser(null);
  };

  const isOwner = user?.role === 'owner' || user?.role === 'admin';
  const isEmployee = user?.role === 'employee';

  const value = useMemo(() => ({
    user,
    loading,
    login,
    logout,
    isOwner,
    isEmployee,
  }), [user, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
