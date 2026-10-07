import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import AuthLoadingSpinner from '../ui/AuthLoadingSpinner.jsx';

export default function GuestRoute() {
  const { user, isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return <AuthLoadingSpinner />;
  }

  if (isAuthenticated) {
    const defaultTarget = user?.role === 'ADMIN' ? '/admin' : '/';
    return <Navigate to={defaultTarget} replace />;
  }

  return <Outlet />;
}

