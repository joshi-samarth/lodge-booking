import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AuthContext } from './AuthContextObject.js';
import { authApi } from '../api/auth.api.js';
import { setAccessToken, clearAccessToken, setOnAuthFailure } from '../api/tokenStore.js';
import { singleFlightRefresh } from '../api/axios.js';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);
  // True when a signed-in session ended unexpectedly (refresh failed), so the UI can explain it
  const [sessionExpired, setSessionExpired] = useState(false);
  const hadSessionRef = useRef(false);
  const queryClient = useQueryClient();

  const handleSessionSuccess = useCallback((authResponse) => {
    const accessToken = authResponse?.data?.accessToken;
    const userData = authResponse?.data?.user;

    if (accessToken) {
      setAccessToken(accessToken);
    }
    if (userData) {
      hadSessionRef.current = true;
      setUser(userData);
      setSessionExpired(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Still clear local auth state even if server session revocation fails/errored
    } finally {
      clearAccessToken();
      hadSessionRef.current = false;
      setUser(null);
      setSessionExpired(false);
      queryClient.clear();
    }
  }, [queryClient]);

  const dismissSessionExpired = useCallback(() => setSessionExpired(false), []);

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

  // Bootstrap auth on application mount. Refresh goes through the shared single-flight
  // promise, so concurrent callers (StrictMode, parallel requests) cause one refresh only.
  useEffect(() => {
    let isMounted = true;

    const bootstrapAuth = async () => {
      try {
        const token = await singleFlightRefresh();
        if (token && isMounted) {
          const res = await authApi.getMe();
          if (isMounted && res?.data?.user) {
            hadSessionRef.current = true;
            setUser(res.data.user);
          }
        }
      } catch {
        // No valid refresh cookie: the visitor is simply signed out (not an "expired" session)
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

    // A background 401 whose refresh also failed means a signed-in session has ended
    setOnAuthFailure(() => {
      if (isMounted) {
        if (hadSessionRef.current) setSessionExpired(true);
        hadSessionRef.current = false;
        setUser(null);
        queryClient.clear();
      }
    });

    return () => {
      isMounted = false;
      setOnAuthFailure(null);
    };
  }, [queryClient]);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isInitializing,
      sessionExpired,
      dismissSessionExpired,
      loginSession: handleSessionSuccess,
      logout,
      fetchProfile,
    }),
    [user, isInitializing, sessionExpired, dismissSessionExpired, handleSessionSuccess, logout, fetchProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
