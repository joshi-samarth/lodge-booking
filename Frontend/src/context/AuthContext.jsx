import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AuthContext } from './AuthContextObject.js';
import { authApi } from '../api/auth.api.js';
import {
  setAccessToken,
  clearAccessToken,
  setOnAuthFailure,
  getAccessToken,
  getAccessTokenExpiry,
  onAccessTokenChange,
  notifyAuthFailure,
} from '../api/tokenStore.js';
import { singleFlightRefresh, isSessionRejection } from '../api/axios.js';

// Renew the access token this long before it expires, so users never hit an expired token mid-action
const REFRESH_MARGIN_MS = 60 * 1000;
// After a temporary refresh failure (server waking up, network drop) try again after this delay
const REFRESH_RETRY_MS = 30 * 1000;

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

  // Keep the session alive: refresh the access token shortly before it expires, and again when the tab
  // wakes up (laptop sleep, background tab throttling) or the connection comes back.
  useEffect(() => {
    let timer = null;

    const clearTimer = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const schedule = (delayMs) => {
      clearTimer();
      timer = setTimeout(refreshNow, delayMs);
    };

    async function refreshNow() {
      clearTimer();
      if (!getAccessToken()) return;
      try {
        await singleFlightRefresh(); // a successful refresh re-schedules itself through the token subscription
      } catch (error) {
        if (isSessionRejection(error)) {
          notifyAuthFailure(); // the server ended the session: show the "session expired" notice
        } else {
          schedule(REFRESH_RETRY_MS); // temporary problem: stay signed in and try again shortly
        }
      }
    }

    const scheduleFromToken = (token) => {
      clearTimer();
      const expiresAt = getAccessTokenExpiry(token);
      if (!token || !expiresAt) return;
      schedule(Math.max(5000, expiresAt - Date.now() - REFRESH_MARGIN_MS));
    };

    const refreshIfDue = () => {
      if (document.visibilityState === 'hidden') return;
      const expiresAt = getAccessTokenExpiry();
      if (expiresAt && expiresAt - Date.now() < REFRESH_MARGIN_MS) {
        refreshNow();
      }
    };

    const unsubscribe = onAccessTokenChange(scheduleFromToken);
    scheduleFromToken(getAccessToken());
    document.addEventListener('visibilitychange', refreshIfDue);
    window.addEventListener('focus', refreshIfDue);
    window.addEventListener('online', refreshIfDue);

    return () => {
      clearTimer();
      unsubscribe();
      document.removeEventListener('visibilitychange', refreshIfDue);
      window.removeEventListener('focus', refreshIfDue);
      window.removeEventListener('online', refreshIfDue);
    };
  }, []);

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
