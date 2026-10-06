import { useState, useEffect, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AuthContext } from './AuthContextObject.js';
import { authApi } from '../api/auth.api.js';
import { setAccessToken, clearAccessToken, setOnAuthFailure } from '../api/tokenStore.js';
import { singleFlightRefresh } from '../api/axios.js';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const queryClient = useQueryClient();

  const handleSessionSuccess = useCallback((authResponse) => {
    const accessToken = authResponse?.data?.accessToken;
    const userData = authResponse?.data?.user;

    if (accessToken) {
      setAccessToken(accessToken);
    }
    if (userData) {
      setUser(userData);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Still clear local auth state even if server session revocation fails/errored
    } finally {
      clearAccessToken();
      setUser(null);
      queryClient.clear();
    }
  }, [queryClient]);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await authApi.getMe();
      if (res?.data?.user) {
        setUser(res.data.user);
        return res.data.user;
      }
    } catch (err) {
      setUser(null);
      throw err;
    }
  }, []);

  // Bootstrap auth on application mount
  useEffect(() => {
    let isMounted = true;

    const bootstrapAuth = async () => {
      try {
        const token = await singleFlightRefresh();
        if (token && isMounted) {
          const res = await authApi.getMe();
          if (isMounted && res?.data?.user) {
            setUser(res.data.user);
          }
        }
      } catch {
        clearAccessToken();
        if (isMounted) {
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setIsInitializing(false);
        }
      }
    };

    bootstrapAuth();

    // Register listener for background 401 refresh failures
    setOnAuthFailure(() => {
      if (isMounted) {
        setUser(null);
        queryClient.clear();
      }
    });
  }, [queryClient]);

  const value = {
    user,
    isAuthenticated: Boolean(user),
    isInitializing,
    loginSession: handleSessionSuccess,
    logout,
    fetchProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
