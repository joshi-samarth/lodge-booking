import { useState, useRef, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import Button from '../components/ui/Button.jsx';
import ThemeToggle from '../components/ui/ThemeToggle.jsx';
import {
  LayoutDashboard,
  BarChart3,
  FileSpreadsheet,
  Key,
  CalendarCheck,
  Building2,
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
  UserCheck,
} from 'lucide-react';

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const mainContentRef = useRef(null);

  useEffect(() => {
    if (mainContentRef.current) {
      mainContentRef.current.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  }, [location.pathname]);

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

  const navItems = [
    { label: 'Dashboard', path: '/admin', Icon: LayoutDashboard, exact: true },
    { label: 'Analytics', path: '/admin/analytics', Icon: BarChart3 },
    { label: 'Reports', path: '/admin/reports', Icon: FileSpreadsheet },
    { label: 'Guest Stays', path: '/admin/stays', Icon: Key },
    { label: 'Reservations', path: '/admin/bookings', Icon: CalendarCheck },
    { label: 'Lodges', path: '/admin/lodges', Icon: Building2 },
    { label: 'Room Types', path: '/admin/room-types', Icon: Tags },
    { label: 'Physical Rooms', path: '/admin/rooms', Icon: DoorOpen },
    { label: 'Amenities', path: '/admin/amenities', Icon: Sparkles },
    { label: 'Maintenance', path: '/admin/maintenance', Icon: Wrench },
    { label: 'Cancellation Policy', path: '/admin/cancellation-rules', Icon: ShieldCheck },
    { label: 'Admin Profile', path: '/admin/profile', Icon: UserCheck },
  ];

  const isLodgeActive = location.pathname.startsWith('/admin/lodge');

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#F7F5F0] dark:bg-[#101A20] flex flex-col md:flex-row font-sans text-[#1F3442] dark:text-[#F7F5F0] transition-colors duration-200">
      {/* Mobile Top Header */}
      <div className="md:hidden bg-[#1F3442] text-white px-4 py-3 flex items-center justify-between shadow-sm border-b border-[#2B3D47] sticky top-0 z-30 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#B77952] text-white flex items-center justify-center font-bold text-sm">
            <Hotel className="w-4 h-4" />
          </div>
          <div>
            <span className="font-bold text-sm tracking-tight block leading-tight">City Lodge</span>
            <span className="text-[10px] text-[#C7B6A0] tracking-wider block">Admin Portal</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 text-white/80 hover:text-white rounded-lg focus:outline-none"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Sidebar Navigation */}
      <aside
        className={`${
          mobileMenuOpen ? 'flex' : 'hidden'
        } md:flex w-full md:w-64 h-full bg-[#1F3442] dark:bg-[#101A20] text-[#CDD5D8] shrink-0 flex-col border-r border-[#2B3D47] dark:border-[#40515A] transition-colors duration-200 z-30`}
      >
        {/* Logo Banner */}
        <div className="p-6 hidden md:flex items-center gap-3 border-b border-[#2B3D47] dark:border-[#40515A] shrink-0">
          <div className="w-9 h-9 rounded-lg bg-[#B77952] text-white flex items-center justify-center font-bold shadow-xs">
            <Hotel className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-white text-base leading-tight">City Lodge</h1>
            <p className="text-[10px] text-[#C7B6A0] dark:text-[#D79B72] font-semibold uppercase tracking-wider">
              Admin Portal
            </p>
          </div>
        </div>

        {/* Navigation List - independently scrollable if screen height is small */}
        <nav className="flex-1 min-h-0 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive =
              item.path === '/admin/lodges'
                ? isLodgeActive
                : item.exact
                ? location.pathname === '/admin'
                : location.pathname.startsWith(item.path);

            const Icon = item.Icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.exact}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-[#2B3D47] text-white font-semibold shadow-xs'
                    : 'text-[#CDD5D8] hover:text-white hover:bg-[#2B3D47]/50'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#D79B72]' : 'text-[#C7B6A0]'
                  }`}
                />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* User Info & Sign Out Footer - strictly pinned to bottom of sidebar */}
        <div className="p-4 border-t border-[#2B3D47] dark:border-[#40515A] space-y-3 shrink-0">
          <Link
            to="/admin/profile"
            className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-[#2B3D47]/40 transition-colors"
            title="Manage Admin Profile & Credentials"
          >
            <div className="w-8 h-8 rounded-full bg-[#B77952] text-white flex items-center justify-center font-bold text-xs shrink-0">
              {user?.name?.charAt(0).toUpperCase() || 'A'}
            </div>
            <div className="overflow-hidden min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user?.name || 'Administrator'}</p>
              <p className="text-[10px] text-[#CDD5D8]/70 truncate">{user?.email || 'admin@citylodge.com'}</p>
            </div>
          </Link>

          <Button
            type="button"
            variant="ghost"
            onClick={handleLogout}
            className="w-full justify-start text-xs text-[#CDD5D8] hover:text-white hover:bg-[#2B3D47]/60 py-2 px-2"
          >
            <LogOut className="w-4 h-4 mr-2 text-[#D79B72]" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content Area - independently scrollable with full height */}
      <main ref={mainContentRef} className="flex-1 h-full flex flex-col min-w-0 overflow-y-auto">
        {/* Top Header Bar */}
        <header className="hidden md:flex items-center justify-between px-8 py-3.5 bg-white dark:bg-[#1B2A32] border-b border-[#DCD7CF] dark:border-[#40515A] shadow-xs transition-colors duration-200 sticky top-0 z-20 shrink-0">
          {/* Search Bar matching Reference Image */}
          <form onSubmit={handleSearchSubmit} className="relative w-80 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#38444B]/50 dark:text-[#CDD5D8]/50" />
            <input
              type="text"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-[#F7F5F0] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] rounded-lg text-xs text-[#1F3442] dark:text-[#F7F5F0] placeholder-[#38444B]/50 dark:placeholder-[#CDD5D8]/50 focus:outline-none focus:ring-1 focus:ring-[#1F3442] dark:focus:ring-[#B77952]"
            />
          </form>

          {/* Right Header Controls */}
          <div className="flex items-center gap-4">
            <ThemeToggle />

            {/* Admin Avatar & Label */}
            <Link
              to="/admin/profile"
              className="flex items-center gap-2 pl-2 border-l border-[#DCD7CF] dark:border-[#40515A] hover:opacity-85 transition-opacity"
              title="View Admin Profile & Security Settings"
            >
              <div className="w-7 h-7 rounded-full bg-[#1F3442] dark:bg-[#B77952] text-white dark:text-[#101A20] flex items-center justify-center font-bold text-xs">
                {user?.name?.charAt(0).toUpperCase() || 'A'}
              </div>
              <span className="text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                {user?.name || 'Administrator'}
              </span>
            </Link>
          </div>
        </header>

        {/* Dynamic Route Content */}
        <div className="p-4 sm:p-6 lg:p-8 pb-24 flex-1">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
