import ThemeToggle from '../components/ui/ThemeToggle.jsx';
import { useState, useRef, useEffect, useLayoutEffect, Suspense } from 'react';
import { Link, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import SessionExpiredBanner from '../components/navigation/SessionExpiredBanner.jsx';
import RouteLoadingFallback from '../components/ui/RouteLoadingFallback.jsx';
import {
  LayoutDashboard,
  BarChart3,
  FileSpreadsheet,
  Key,
  CalendarCheck,
  Building2,
  Images,
  Tags,
  DoorOpen,
  Sparkles,
  Wrench,
  ShieldCheck,
  Search,
  LogOut,
  Menu,
  X,
  Hotel,
  UserCog,
  ExternalLink,
  ConciergeBell,
  UserPlus,
  Users,
} from 'lucide-react';
import { ROLES, ROLE_LABELS } from '../utils/roles.js';

const ADMIN = [ROLES.ADMIN];
const STAFF = [ROLES.ADMIN, ROLES.RECEPTIONIST];

/**
 * Each entry maps to one real page. `match` decides when the entry is highlighted, so
 * nested pages (for example a single room's photos) keep their section active.
 * `roles` lists who sees the entry (default: admin only). The backend enforces the same split.
 */
const NAV_GROUPS = [
  {
    label: null,
    items: [{ label: 'Overview', to: '/admin', Icon: LayoutDashboard, match: (p) => p === '/admin' }],
  },
  {
    label: 'Front desk',
    roles: STAFF,
    items: [
      { label: 'Today at the desk', to: '/admin/front-desk', Icon: ConciergeBell, match: (p) => p.startsWith('/admin/front-desk') },
      { label: 'New walk-in booking', to: '/admin/walk-in', Icon: UserPlus, match: (p) => p.startsWith('/admin/walk-in') },
    ],
  },
  {
    label: 'Bookings',
    roles: STAFF,
    items: [
      { label: 'Reservations', to: '/admin/bookings', Icon: CalendarCheck, match: (p) => p.startsWith('/admin/bookings') },
      { label: 'Guest stays', to: '/admin/stays', Icon: Key, match: (p) => p.startsWith('/admin/stays') },
    ],
  },
  {
    label: 'Lodge',
    items: [
      {
        label: 'Lodge profile',
        to: '/admin/lodge',
        Icon: Building2,
        match: (p) => p === '/admin/lodge' || p.startsWith('/admin/lodges'),
      },
      { label: 'Photos', to: '/admin/lodge/images', Icon: Images, match: (p) => p.startsWith('/admin/lodge/images') },
      { label: 'Amenities', to: '/admin/amenities', Icon: Sparkles, match: (p) => p.startsWith('/admin/amenities') },
    ],
  },
  {
    label: 'Rooms',
    items: [
      { label: 'Rooms', to: '/admin/rooms', Icon: DoorOpen, match: (p) => p.startsWith('/admin/rooms') },
      { label: 'Room types', to: '/admin/room-types', Icon: Tags, match: (p) => p.startsWith('/admin/room-types') },
      { label: 'Maintenance', to: '/admin/maintenance', Icon: Wrench, match: (p) => p.startsWith('/admin/maintenance') },
    ],
  },
  {
    label: 'Policies',
    items: [
      {
        label: 'Cancellation policy',
        to: '/admin/cancellation-rules',
        Icon: ShieldCheck,
        match: (p) => p.startsWith('/admin/cancellation-rules'),
      },
    ],
  },
  {
    label: 'Insights',
    items: [
      { label: 'Analytics', to: '/admin/analytics', Icon: BarChart3, match: (p) => p.startsWith('/admin/analytics') },
      { label: 'Reports', to: '/admin/reports', Icon: FileSpreadsheet, match: (p) => p.startsWith('/admin/reports') },
    ],
  },
  {
    label: 'Team',
    items: [{ label: 'Staff accounts', to: '/admin/staff', Icon: Users, match: (p) => p.startsWith('/admin/staff') }],
  },
];

function navGroupsForRole(role) {
  return NAV_GROUPS.filter((g) => (g.roles || ADMIN).includes(role));
}

// Sidebar scroll position, kept outside React so it survives the sidebar being re-created
// (the mobile drawer is rebuilt each time it opens).
const savedNavScroll = { desktop: 0, drawer: 0 };

function NavList({ pathname, onNavigate, role, scrollKey = 'desktop' }) {
  const navRef = useRef(null);
  const [scrolled, setScrolled] = useState(false);

  // Restore the remembered position before paint, then make sure the selected item is visible.
  // Only the menu itself is scrolled (never the page), and only when the item is actually out of view.
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    nav.scrollTop = savedNavScroll[scrollKey] || 0;
    const active = nav.querySelector('[aria-current="page"]');
    if (active) {
      const navBox = nav.getBoundingClientRect();
      const itemBox = active.getBoundingClientRect();
      const margin = 12;
      if (itemBox.top < navBox.top) {
        nav.scrollTop -= navBox.top - itemBox.top + margin;
      } else if (itemBox.bottom > navBox.bottom) {
        nav.scrollTop += itemBox.bottom - navBox.bottom + margin;
      }
    }
    savedNavScroll[scrollKey] = nav.scrollTop;
    setScrolled(nav.scrollTop > 0);
  }, [pathname, scrollKey]);

  return (
    <nav
      ref={navRef}
      onScroll={(e) => {
        savedNavScroll[scrollKey] = e.currentTarget.scrollTop;
        setScrolled(e.currentTarget.scrollTop > 0);
      }}
      className={`sidebar-scroll min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 py-3 transition-shadow ${
        scrolled ? 'shadow-[inset_0_10px_8px_-8px_rgba(0,0,0,0.45)]' : ''
      }`}
      aria-label="Back office"
    >
      {navGroupsForRole(role).map((group, gi) => (
        <div key={group.label || gi}>
          {group.label && (
            <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-[#C7B6A0]/80">
              {group.label}
            </p>
          )}
          <ul className="space-y-0.5">
            {group.items.map(({ label, to, Icon, match }) => {
              const active = match(pathname);
              return (
                <li key={to}>
                  <Link
                    to={to}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors md:min-h-9 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D79B72] ${
                      active
                        ? 'bg-[#2B3D47] font-semibold text-white'
                        : 'font-medium text-[#CDD5D8] hover:bg-[#2B3D47]/60 hover:text-white'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#D79B72]' : 'text-[#C7B6A0]'}`} aria-hidden="true" />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpenAt, setDrawerOpenAt] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const mainContentRef = useRef(null);
  const drawerRef = useRef(null);
  const toggleRef = useRef(null);

  const pathname = location.pathname;
  const drawerOpen = drawerOpenAt === pathname;
  const closeDrawer = () => setDrawerOpenAt(null);
  const role = user?.role;
  const isFrontDeskOnly = role === ROLES.RECEPTIONIST;
  const currentTitle =
    navGroupsForRole(role).flatMap((g) => g.items).find((i) => i.match(pathname))?.label ||
    (isFrontDeskOnly ? 'Front desk' : 'Admin');

  useEffect(() => {
    mainContentRef.current?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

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

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/admin/bookings?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const renderAccountBlock = (onNavigate) => (
    <div className="shrink-0 space-y-0.5 border-t border-[#2B3D47] p-2.5" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
      <Link
        to="/"
        onClick={onNavigate}
        className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-[#CDD5D8] md:min-h-9 hover:bg-[#2B3D47]/60 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D79B72]"
      >
        <ExternalLink className="h-4 w-4 text-[#C7B6A0]" aria-hidden="true" /> View website
      </Link>
      <Link
        to="/admin/profile"
        onClick={onNavigate}
        className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-[#CDD5D8] md:min-h-9 hover:bg-[#2B3D47]/60 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D79B72]"
      >
        <UserCog className="h-4 w-4 text-[#C7B6A0]" aria-hidden="true" />
        <span className="min-w-0">
          <span className="block truncate">{user?.name || ROLE_LABELS[role] || 'Staff'}</span>
          <span className="block truncate text-[11px] font-normal text-[#CDD5D8]/70">Account and password</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={handleLogout}
        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-medium md:min-h-9 text-[#CDD5D8] hover:bg-[#2B3D47]/60 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D79B72]"
      >
        <LogOut className="h-4 w-4 text-[#D79B72]" aria-hidden="true" /> Sign out
      </button>
    </div>
  );

  const renderBrand = () => (
    <div className="flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
        <Hotel className="h-5 w-5" aria-hidden="true" />
      </span>
      <span>
        <span className="block text-base font-bold leading-tight text-white">City Lodge</span>
        <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#D79B72]">
          {isFrontDeskOnly ? 'Front Desk' : 'Admin'}
        </span>
      </span>
    </div>
  );

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-[#F7F5F0] font-sans text-[#1F3442] transition-colors duration-200 dark:bg-[#101A20] dark:text-[#F7F5F0] md:flex-row">
      {/* Mobile top bar */}
      <header className="z-30 flex shrink-0 items-center justify-between border-b border-[#2B3D47] bg-[#1F3442] px-3 py-2 text-white dark:bg-[#101A20] md:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <button
            ref={toggleRef}
            type="button"
            onClick={() => setDrawerOpenAt(pathname)}
            aria-expanded={drawerOpen}
            aria-controls="admin-drawer"
            aria-label="Open admin menu"
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg hover:bg-[#2B3D47] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D79B72]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="truncate text-base font-semibold">{currentTitle}</span>
        </div>
        <ThemeToggle onNavy />
      </header>

      {/* Desktop sidebar */}
      <aside className="hidden h-full w-64 shrink-0 flex-col border-r border-[#2B3D47] bg-[#1F3442] text-[#CDD5D8] dark:border-[#40515A] dark:bg-[#101A20] md:flex">
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#2B3D47] px-5 dark:border-[#40515A]">
          {renderBrand()}
          <ThemeToggle onNavy />
        </div>
        <NavList pathname={pathname} role={role} />
        {renderAccountBlock()}
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Close admin menu"
            tabIndex={-1}
            onClick={closeDrawer}
            className="absolute inset-0 cursor-default bg-black/60"
          />
          <div
            id="admin-drawer"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Admin menu"
            className="absolute inset-y-0 left-0 flex w-[min(20rem,88vw)] flex-col bg-[#1F3442] text-[#CDD5D8] shadow-xl dark:bg-[#101A20]"
          >
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#2B3D47] px-4">
              {renderBrand()}
              <button
                type="button"
                onClick={() => {
                  closeDrawer();
                  toggleRef.current?.focus();
                }}
                aria-label="Close admin menu"
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-white hover:bg-[#2B3D47] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D79B72]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <NavList pathname={pathname} onNavigate={closeDrawer} role={role} scrollKey="drawer" />
            {renderAccountBlock(closeDrawer)}
          </div>
        </div>
      )}

      <main ref={mainContentRef} className="flex h-full min-w-0 flex-1 flex-col overflow-y-auto">
        <SessionExpiredBanner />
        <header className="sticky top-0 z-20 hidden shrink-0 items-center justify-between border-b border-[#DCD7CF] bg-white px-8 py-3 dark:border-[#40515A] dark:bg-[#1B2A32] md:flex">
          <form onSubmit={handleSearchSubmit} role="search" className="relative w-80 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#38444B]/60 dark:text-[#CDD5D8]/60" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search reservations"
              placeholder="Search reservations by name, email or number"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="min-h-10 w-full rounded-lg border border-[#DCD7CF] bg-[#F7F5F0] pl-9 pr-3 text-sm text-[#1F3442] placeholder-[#38444B]/60 focus:outline-none focus:ring-2 focus:ring-[#1F3442]/20 dark:border-[#40515A] dark:bg-[#101A20] dark:text-[#F7F5F0] dark:placeholder-[#CDD5D8]/60 dark:focus:ring-[#B77952]/40"
            />
          </form>
        </header>

        <div className="flex-1 p-4 pb-24 sm:p-6 lg:p-8">
          {/* Own loading boundary: while a page's code loads only this area shows a spinner, so the
              sidebar stays mounted and keeps its scroll position */}
          <Suspense fallback={<RouteLoadingFallback />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
