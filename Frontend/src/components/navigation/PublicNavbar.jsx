import ThemeToggle from '../ui/ThemeToggle.jsx';
import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Hotel,
  Menu,
  X,
  LogIn,
  LogOut,
  User,
  CalendarCheck,
  Shield,
  UserPlus,
  Home,
  BedDouble,
  Info,
  Mail,
} from 'lucide-react';
import AccountDropdown from './AccountDropdown.jsx';
import { isReceptionist } from '../../utils/roles.js';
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

// Mobile drawer rows: one shared style so every link looks the same
const drawerRowBase =
  'relative flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-[15px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';
const drawerRow = (isActive) =>
  `${drawerRowBase} ${
    isActive
      ? 'bg-surface-secondary font-semibold text-foreground'
      : 'font-medium text-foreground-secondary hover:bg-surface-secondary hover:text-foreground'
  }`;
const drawerLink = ({ isActive }) => drawerRow(isActive);

function DrawerNavItem({ to, end, icon: Icon, children }) {
  return (
    <NavLink to={to} end={end} className={drawerLink}>
      {({ isActive }) => (
        <>
          {isActive && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent" aria-hidden="true" />}
          <Icon className={`h-4.5 w-4.5 shrink-0 ${isActive ? 'text-accent' : ''}`} aria-hidden="true" />
          {children}
        </>
      )}
    </NavLink>
  );
}

export default function PublicNavbar() {
  const [drawerOpenAt, setDrawerOpenAt] = useState(null);
  const [drawerShown, setDrawerShown] = useState(false);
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
  // Forget the stored location as soon as the route changes. Otherwise coming back to that exact URL
  // (browser back/forward, or a CTA that links to a page the menu was once opened on) would reopen the menu.
  const [seenLocationKey, setSeenLocationKey] = useState(locationKey);
  if (seenLocationKey !== locationKey) {
    setSeenLocationKey(locationKey);
    setDrawerOpenAt(null);
  }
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
    // Next frame: flip to the "shown" state so the slide-in / fade-in transitions run
    const raf = requestAnimationFrame(() => setDrawerShown(true));
    return () => {
      cancelAnimationFrame(raf);
      setDrawerShown(false);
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
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6 lg:h-[72px] lg:px-8">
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

        <nav className="hidden shrink-0 items-center gap-4 lg:flex xl:gap-7" aria-label="Main">
          <NavLink to="/" end className={desktopLink}>
            Home
          </NavLink>
          <NavLink to="/rooms" className={desktopLink}>
            View rooms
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

      {/* Portaled to <body>: the header's backdrop-blur would otherwise trap `fixed` inside the 64px header */}
      {drawerOpen &&
        createPortal(
          <div className="fixed inset-0 z-100 lg:hidden">
            <button
              type="button"
              aria-label="Close menu"
              tabIndex={-1}
              onClick={closeDrawer}
              className={`absolute inset-0 cursor-default bg-black/55 transition-opacity duration-300 ${
                drawerShown ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <div
              id="mobile-nav-drawer"
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Site menu"
              className={`absolute right-0 top-0 flex h-dvh w-[min(88vw,400px)] max-w-full flex-col overflow-hidden bg-surface shadow-2xl transition-transform duration-300 ease-out ${
                drawerShown ? 'translate-x-0' : 'translate-x-full'
              }`}
            >
              <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border pl-5 pr-3">
                <span className="truncate text-base font-bold tracking-tight text-foreground">{brand}</span>
                <button
                  type="button"
                  onClick={() => {
                    closeDrawer();
                    toggleRef.current?.focus();
                  }}
                  aria-label="Close menu"
                  className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-foreground-secondary transition-colors hover:bg-surface-secondary hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              {/* One scroll area for links + account, so nothing is ever clipped on short screens */}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <nav className="space-y-0.5 p-3" aria-label="Mobile">
                <DrawerNavItem to="/" end icon={Home}>
                  Home
                </DrawerNavItem>
                <DrawerNavItem to="/rooms" icon={BedDouble}>
                  View rooms
                </DrawerNavItem>
                <DrawerNavItem to="/lodge" icon={Info}>
                  About
                </DrawerNavItem>
                <a href="#contact" onClick={goToContact} className={drawerRow(false)}>
                  <Mail className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                  Contact
                </a>
              </nav>

              <div
                className="space-y-3 border-t border-border p-4"
                style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
              >
                <Link
                  to="/rooms"
                  className="flex min-h-12 items-center justify-center rounded-lg bg-primary text-[15px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  Book a room
                </Link>

                {isAuthenticated ? (
                  <div className="space-y-1">
                    <div className="flex items-center gap-3 rounded-lg bg-surface-secondary px-3 py-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                        {user?.name?.charAt(0).toUpperCase() || <User className="h-4 w-4" aria-hidden="true" />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{user?.name}</p>
                        <p className="truncate text-xs text-foreground-secondary">{user?.email}</p>
                      </div>
                    </div>
                    <Link to="/profile" className={drawerRow(false)}>
                      <User className="h-4.5 w-4.5 shrink-0 text-accent" aria-hidden="true" /> Profile
                    </Link>
                    {user?.role === 'ADMIN' && (
                      <Link to="/admin" className={drawerRow(false)}>
                        <Shield className="h-4.5 w-4.5 shrink-0 text-accent" aria-hidden="true" /> Admin area
                      </Link>
                    )}
                    {isReceptionist(user) ? (
                      <Link to="/admin/front-desk" className={drawerRow(false)}>
                        <Shield className="h-4.5 w-4.5 shrink-0 text-accent" aria-hidden="true" /> Front desk
                      </Link>
                    ) : (
                      <Link to="/my-bookings" className={drawerRow(false)}>
                        <CalendarCheck className="h-4.5 w-4.5 shrink-0 text-accent" aria-hidden="true" /> My bookings
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className={`${drawerRowBase} cursor-pointer font-medium text-destructive hover:bg-destructive/10`}
                    >
                      <LogOut className="h-4.5 w-4.5 shrink-0" aria-hidden="true" /> Sign out
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      to="/login"
                      state={{ from: location }}
                      className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border text-sm font-semibold text-foreground transition-colors hover:bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <LogIn className="h-4 w-4" aria-hidden="true" /> Sign in
                    </Link>
                    <Link
                      to="/register"
                      state={{ from: location }}
                      className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border text-sm font-semibold text-foreground transition-colors hover:bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" /> Register
                    </Link>
                  </div>
                )}
              </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </header>
  );
}
