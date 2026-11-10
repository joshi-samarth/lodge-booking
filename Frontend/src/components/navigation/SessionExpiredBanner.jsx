import { Link, useLocation } from 'react-router-dom';
import { LogIn, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';

/**
 * Shown when a signed-in session ends unexpectedly (for example the refresh token was
 * revoked or expired). Explains what happened and offers a one-click way back in.
 */
export default function SessionExpiredBanner() {
  const { sessionExpired, dismissSessionExpired, isAuthenticated } = useAuth();
  const location = useLocation();

  if (!sessionExpired || isAuthenticated) return null;
  if (location.pathname === '/login') return null;

  return (
    <div
      role="alert"
      className="border-b border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6 lg:px-8">
        <p className="min-w-0 flex-1 text-sm font-medium">
          Your session has expired. Sign in again to continue where you left off.
        </p>
        <Link
          to="/login"
          state={{ from: location, message: 'Your session expired. Sign in again to continue.' }}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-amber-900 px-4 text-sm font-semibold text-white hover:bg-amber-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 dark:bg-amber-200 dark:text-amber-950 dark:hover:bg-amber-100"
        >
          <LogIn className="h-4 w-4" aria-hidden="true" /> Sign in
        </Link>
        <button
          type="button"
          onClick={dismissSessionExpired}
          aria-label="Dismiss session notice"
          className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 dark:hover:bg-white/10"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
