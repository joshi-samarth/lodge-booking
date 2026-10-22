import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import AuthLoadingSpinner from '../ui/AuthLoadingSpinner.jsx';

export default function GuestRoute() {
  const location = useLocation();
  const { user, isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return <AuthLoadingSpinner />;
  }

  if (isAuthenticated) {
    // 1. Check location state from
    const stateFrom = location.state?.from;
    // 2. Check query parameter ?from= or ?redirect=
    const searchParams = new URLSearchParams(location.search);
    const queryFrom = searchParams.get('from') || searchParams.get('redirect');
    // 3. Check sessionStorage fallback
    let sessionFrom = null;
    try {
      sessionFrom = sessionStorage.getItem('lodge_auth_redirect');
      if (sessionFrom) {
        sessionStorage.removeItem('lodge_auth_redirect');
      }
    } catch {
      // Ignore storage errors
    }

    const candidate = stateFrom || queryFrom || sessionFrom;
    let target = null;
    if (candidate) {
      if (typeof candidate === 'string') {
        target = candidate;
      } else if (candidate.pathname) {
        target = `${candidate.pathname}${candidate.search || ''}${candidate.hash || ''}`;
      }
    }

    // Default to role home if no valid previous page or avoid redirect loop
    if (!target || target === '/login' || target === '/register') {
      target = user?.role === 'ADMIN' ? '/admin' : '/';
    }

    return <Navigate to={target} replace />;
  }

  return <Outlet />;
}

