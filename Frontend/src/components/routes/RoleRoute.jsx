import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import AuthLoadingSpinner from '../ui/AuthLoadingSpinner.jsx';
import { homePathForRole } from '../../utils/roles.js';

/**
 * Renders child routes only for the given roles.
 * Signed-out visitors go to the login page; signed-in users without the role go to their own home page
 * (so a receptionist opening an admin-only page lands on the front desk, not on the public site).
 */
export default function RoleRoute({ roles }) {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return <AuthLoadingSpinner />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!roles.includes(user?.role)) {
    return <Navigate to={homePathForRole(user?.role)} replace />;
  }

  return <Outlet />;
}
