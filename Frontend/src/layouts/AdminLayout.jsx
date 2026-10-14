import { useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import Button from '../components/ui/Button.jsx';
import ThemeToggle from '../components/ui/ThemeToggle.jsx';

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { label: 'Dashboard', path: '/admin', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
    { label: 'Analytics', path: '/admin/analytics', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
    { label: 'Reports', path: '/admin/reports', icon: 'M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
    { label: 'Guest Stays', path: '/admin/stays', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
    { label: 'Reservations', path: '/admin/bookings', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
    { label: 'Lodges', path: '/admin/lodges', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    { label: 'Room Types', path: '/admin/room-types', icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10' },
    { label: 'Physical Rooms', path: '/admin/rooms', icon: 'M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z' },
    { label: 'Amenities', path: '/admin/amenities', icon: 'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z' },
    { label: 'Maintenance Blocks', path: '/admin/maintenance', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
    { label: 'Cancellation Policy', path: '/admin/cancellation-rules', icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z' },
  ];

  const futureItems = [];

  const isLodgeActive = location.pathname.startsWith('/admin/lodge');

  return (
    <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#151D1A] flex flex-col md:flex-row font-sans text-charcoal dark:text-[#F4F1EA] transition-colors duration-200">
      {/* Mobile Header Bar */}
      <div className="md:hidden bg-[#142822] dark:bg-[#101A16] text-ivory px-4 py-3 flex items-center justify-between shadow-md border-b border-[#23473D] dark:border-[#394940]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-md bg-gold-500 text-forest-950 flex items-center justify-center font-bold text-sm tracking-wider">
            L
          </div>
          <span className="font-serif font-bold text-base tracking-tight text-ivory">Lodge Admin</span>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 text-sand hover:text-white rounded-lg focus:outline-none"
            aria-label="Toggle navigation menu"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              {mobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Sidebar Navigation */}
      <aside
        className={`${
          mobileMenuOpen ? 'block' : 'hidden'
        } md:block w-full md:w-64 bg-[#142822] dark:bg-[#101A16] text-sand dark:text-[#B8C4BB] flex-shrink-0 flex flex-col border-r border-[#23473D] dark:border-[#394940] transition-colors duration-200`}
      >
        <div className="p-6 hidden md:flex items-center gap-3 border-b border-[#23473D] dark:border-[#394940]">
          <div className="w-9 h-9 rounded-lg bg-gold-500 text-forest-950 flex items-center justify-center font-bold text-lg shadow-md shadow-gold-500/20">
            L
          </div>
          <div>
            <h1 className="font-serif font-bold text-ivory text-base leading-tight">Lodge Booking</h1>
            <p className="text-[10px] text-gold-400 dark:text-[#D4AC73] font-semibold uppercase tracking-widest">Admin Control</p>
          </div>
        </div>

        {/* Current Admin User Info */}
        <div className="px-6 py-4 border-b border-[#23473D]/60 dark:border-[#394940]/60 bg-[#0d1b17]/40 dark:bg-[#0b120f]/60">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-gold-500/20 text-gold-400 dark:text-[#D4AC73] border border-gold-500/40 dark:border-[#D4AC73]/40 flex items-center justify-center font-bold text-xs">
              {user?.name?.charAt(0).toUpperCase() || 'A'}
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-medium text-ivory truncate">{user?.name}</p>
              <p className="text-[10px] text-muted dark:text-[#B8C4BB]/60 truncate">{user?.email}</p>
            </div>
          </div>
        </div>

        {/* Navigation List */}
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          <p className="px-3 text-[10px] font-bold text-gold-400 dark:text-[#D4AC73] uppercase tracking-widest mb-2">Management</p>
          {navItems.map((item) => {
            const isActive =
              item.path === '/admin/lodges'
                ? isLodgeActive
                : item.path === '/admin'
                  ? location.pathname === '/admin'
                  : location.pathname.startsWith(item.path);

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/admin'}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-gold-500 text-forest-950 font-semibold shadow-sm'
                    : 'text-sand/80 dark:text-[#B8C4BB]/80 hover:text-ivory hover:bg-[#23473D]/50 dark:hover:bg-[#202B26]'
                }`}
              >
                <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                </svg>
                {item.label}
              </NavLink>
            );
          })}

          {futureItems.length > 0 && (
            <>
              <p className="px-3 text-[10px] font-bold text-gold-400 uppercase tracking-widest mt-6 mb-2">Upcoming Modules</p>
              {futureItems.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between px-3.5 py-2 rounded-lg text-xs text-sand/40 cursor-not-allowed"
                >
                  <span>{item.label}</span>
                  <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#23473D] text-sand/60">
                    Soon
                  </span>
                </div>
              ))}
            </>
          )}
        </nav>

        {/* Footer / Sign Out */}
        <div className="p-4 border-t border-[#23473D] dark:border-[#394940]">
          <Button
            type="button"
            variant="secondary"
            onClick={handleLogout}
            className="w-full justify-center text-xs py-2 bg-[#23473D] dark:bg-[#202B26] hover:bg-[#2e5a4e] dark:hover:bg-[#29362F] text-ivory border-none cursor-pointer"
          >
            <svg className="w-4 h-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="hidden md:flex items-center justify-between px-8 py-4 bg-white dark:bg-[#202B26] border-b border-sand dark:border-[#394940] shadow-xs transition-colors duration-200">
          <div>
            <h2 className="text-xs font-medium uppercase tracking-wider text-muted dark:text-[#B8C4BB]">Lodge Management Portal</h2>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <span className="text-[10px] font-bold px-2.5 py-1 rounded bg-gold-50 dark:bg-[#29362F] text-gold-700 dark:text-[#D4AC73] border border-gold-200 dark:border-[#D4AC73]/30 uppercase tracking-wider">
              ADMINISTRATOR
            </span>
            <Button
              type="button"
              variant="outline"
              onClick={handleLogout}
              className="text-xs py-1.5 px-3 border-sand dark:border-[#394940] hover:bg-sand/30 dark:hover:bg-[#29362F] text-charcoal dark:text-[#F4F1EA]"
            >
              Sign Out
            </Button>
          </div>
        </header>

        <div className="p-4 sm:p-6 lg:p-8 flex-1">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
