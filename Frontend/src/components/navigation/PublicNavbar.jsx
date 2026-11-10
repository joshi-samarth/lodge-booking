import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Hotel, Menu, X, LogIn, LogOut, User, CalendarCheck, Shield, UserPlus } from 'lucide-react';
import ThemeToggle from '../ui/ThemeToggle.jsx';
import AccountDropdown from './AccountDropdown.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { lodgeApi } from '../../api/lodge.api.js';

const linkBase =
  'inline-flex min-h-10 items-center border-b-2 px-0.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';
const desktopLink = ({ isActive }) =>
  `${linkBase} ${
    isActive
      ? 'border-accent font-semibold text-foreground'
      : 'border-transparent font-medium text-foreground-secondary hover:text-foreground'
  }`;
const drawerItem = (isActive) =>
  `flex min-h-12 items-center rounded-lg px-3 text-base ${
    isActive ? 'bg-surface-secondary font-semibold text-foreground' : 'font-medium text-foreground hover:bg-surface-secondary'
  } focus:outline-none focus-visible:ring-2 focus-visible:ring-accent`;
const drawerLink = ({ isActive }) => drawerItem(isActive);

export default function PublicNavbar() {
  const [drawerOpenAt, setDrawerOpenAt] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, isInitializing, logout } = useAuth();
  const drawerRef = useRef(null);
  const toggleRef = useRef(null);

  const { data: lodge } = useQuery({
    queryKey: ['public-lodge'],
    queryFn: async () => (await lodgeApi.getAllLodges())?.data?.[0] || null,
  });
  const brand = lodge?.name || 'City Lodge';

  // The drawer is open only for the exact location it was opened on, so any navigation closes it
  const locationKey = `${location.pathname}${location.search}${location.hash}`;
  const drawerOpen = drawerOpenAt === locationKey;
  const closeDrawer = () => setDrawerOpenAt(null);

  // Escape closes, background does not scroll while open, focus moves into the drawer
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setDrawerOpenAt(null);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    drawerRef.current?.querySelector('a, button')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [drawerOpen]);

  const goToContact = (e) => {
    e.preventDefault();
    closeDrawer();
    const scroll = () => document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
    if (location.pathname === '/' || document.getElementById('contact')) {
      scroll();
    } else {
      navigate('/');
      setTimeout(scroll, 250);
    }
  };

  const handleLogout = async () => {
    closeDrawer();
    await logout();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:h-[72px] lg:px-8">
        <Link
          to="/"
          className="flex min-w-0 items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          aria-label={`${brand} home`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Hotel className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="truncate text-lg font-bold tracking-tight text-foreground">{brand}</span>
        </Link>

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Main">
          <NavLink to="/" end className={desktopLink}>
            Home
          </NavLink>
          <NavLink to="/rooms" className={desktopLink}>
            Browse rooms
          </NavLink>
          {isAuthenticated && (
            <NavLink to="/my-bookings" className={desktopLink}>
              My bookings
            </NavLink>
          )}
          <NavLink to="/lodge" className={desktopLink}>
            About
          </NavLink>
          <a
            href="#contact"
            onClick={goToContact}
            className={`${linkBase} border-transparent font-medium text-foreground-secondary hover:text-foreground`}
          >
            Contact
          </a>
        </nav>

        <div className="hidden shrink-0 items-center gap-3 lg:flex">
          <ThemeToggle />
          <Link
            to="/rooms"
            className="inline-flex min-h-10 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            Book a room
          </Link>
          {isInitializing ? (
            <span className="h-9 w-24 rounded-lg bg-surface-secondary" aria-hidden="true" />
          ) : (
            <AccountDropdown />
          )}
        </div>

        {/* Compact controls below 1024px: account stays one tap away */}
        <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
          <ThemeToggle />
          {!isInitializing && !isAuthenticated && (
            <Link
              to="/login"
              state={{ from: location }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-foreground hover:bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span className="hidden min-[400px]:inline">Sign in</span>
            </Link>
          )}
          {isAuthenticated && (
            <Link
              to="/my-bookings"
              aria-label="My bookings"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              {user?.name?.charAt(0).toUpperCase() || <User className="h-4 w-4" aria-hidden="true" />}
            </Link>
          )}
          <button
            ref={toggleRef}
            type="button"
            onClick={() => setDrawerOpenAt(locationKey)}
            aria-expanded={drawerOpen}
            aria-controls="mobile-nav-drawer"
            aria-label="Open menu"
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-foreground hover:bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={closeDrawer}
            className="absolute inset-0 cursor-default bg-black/50"
          />
          <div
            id="mobile-nav-drawer"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            className="absolute inset-y-0 right-0 flex w-[min(20rem,88vw)] flex-col bg-surface shadow-xl"
          >
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <span className="truncate text-base font-bold text-foreground">{brand}</span>
              <button
                type="button"
                onClick={() => {
                  closeDrawer();
                  toggleRef.current?.focus();
                }}
                aria-label="Close menu"
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-foreground hover:bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Mobile">
              <NavLink to="/" end className={drawerLink}>
                Home
              </NavLink>
              <NavLink to="/rooms" className={drawerLink}>
                Browse rooms
              </NavLink>
              {isAuthenticated && (
                <NavLink to="/my-bookings" className={drawerLink}>
                  My bookings
                </NavLink>
              )}
              <NavLink to="/lodge" className={drawerLink}>
                About
              </NavLink>
              <a href="#contact" onClick={goToContact} className={drawerItem(false)}>
                Contact
              </a>
            </nav>

            <div
              className="space-y-2 border-t border-border p-4"
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            >
              <Link
                to="/rooms"
                className="flex min-h-12 items-center justify-center rounded-lg bg-primary text-base font-semibold text-primary-foreground hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Book a room
              </Link>
              {isAuthenticated ? (
                <>
                  <div className="px-1 pt-2">
                    <p className="truncate text-sm font-semibold text-foreground">{user?.name}</p>
                    <p className="truncate text-xs text-foreground-secondary">{user?.email}</p>
                  </div>
                  <Link to="/profile" className={`${drawerItem(false)} gap-2.5`}>
                    <User className="h-4 w-4 text-accent" aria-hidden="true" /> Profile
                  </Link>
                  {user?.role === 'ADMIN' && (
                    <Link to="/admin" className={`${drawerItem(false)} gap-2.5`}>
                      <Shield className="h-4 w-4 text-accent" aria-hidden="true" /> Admin area
                    </Link>
                  )}
                  <Link to="/my-bookings" className={`${drawerItem(false)} gap-2.5`}>
                    <CalendarCheck className="h-4 w-4 text-accent" aria-hidden="true" /> My bookings
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className={`${drawerItem(false)} w-full cursor-pointer gap-2.5 text-destructive`}
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    state={{ from: location }}
                    className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border text-sm font-semibold text-foreground hover:bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <LogIn className="h-4 w-4" aria-hidden="true" /> Sign in
                  </Link>
                  <Link
                    to="/register"
                    state={{ from: location }}
                    className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border text-sm font-semibold text-foreground hover:bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" /> Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
