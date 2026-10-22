import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Hotel, Menu, X, Calendar, User, LogOut, Shield, LogIn, UserPlus } from 'lucide-react';
import ThemeToggle from '../ui/ThemeToggle.jsx';
import AccountDropdown from './AccountDropdown.jsx';
import Button from '../ui/Button.jsx';
import { useAuth } from '../../hooks/useAuth.js';

export default function PublicNavbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname, location.hash]);

  // Handle Contact navigation with smooth scrolling
  const handleContactClick = (e) => {
    e.preventDefault();
    setMobileMenuOpen(false);

    if (location.pathname === '/') {
      const contactEl = document.getElementById('contact');
      if (contactEl) {
        contactEl.scrollIntoView({ behavior: 'smooth' });
        window.history.pushState(null, '', '#contact');
      }
    } else {
      navigate('/#contact');
      setTimeout(() => {
        const contactEl = document.getElementById('contact');
        if (contactEl) {
          contactEl.scrollIntoView({ behavior: 'smooth' });
        }
      }, 150);
    }
  };

  const handleMobileLogout = async () => {
    setMobileMenuOpen(false);
    await logout();
    navigate('/login');
  };

  // Determine which single top-level link is active
  const isContactActive = location.hash === '#contact';
  const isHomeActive = location.pathname === '/' && !isContactActive;
  const isRoomsActive = location.pathname.startsWith('/rooms');
  const isLodgeActive = location.pathname.startsWith('/lodge');

  const getNavLinkClass = (isActive) =>
    `text-xs tracking-wide whitespace-nowrap transition-colors pb-1 border-b-2 ${
      isActive
        ? 'font-bold text-[#1F3442] dark:text-[#F7F5F0] border-[#B77952]'
        : 'font-medium text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] border-transparent'
    }`;

  const getMobileNavLinkClass = (isActive) =>
    `block py-2 text-xs transition-colors rounded-lg px-3 ${
      isActive
        ? 'font-bold text-[#1F3442] dark:text-[#F7F5F0] bg-[#F0EBE4] dark:bg-[#243640] border-l-3 border-[#B77952]'
        : 'font-medium text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] hover:bg-[#F0EBE4]/60 dark:hover:bg-[#243640]/60'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#1B2A32]/95 backdrop-blur-md border-b border-[#DCD7CF] dark:border-[#40515A] transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
        {/* Left: Lodge Logo & Brand */}
        <Link to="/" className="flex items-center gap-2.5 sm:gap-3 group shrink-0" aria-label="City Lodge Homepage">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#1F3442] text-white dark:bg-[#B77952] dark:text-[#101A20] flex items-center justify-center font-bold text-lg shadow-xs transition-colors duration-200 shrink-0">
            <Hotel className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base sm:text-lg tracking-tight leading-tight block truncate">
              City Lodge
            </span>
            <span className="text-[9px] sm:text-[10px] text-[#B77952] dark:text-[#D79B72] font-semibold uppercase tracking-wider block truncate">
              Urban Boutique Stays
            </span>
          </div>
        </Link>

        {/* Center: Simplified Desktop Navigation Links */}
        <nav className="hidden lg:flex items-center gap-8" aria-label="Main Navigation">
          <Link to="/" className={getNavLinkClass(isHomeActive)}>
            Home
          </Link>
          <Link to="/rooms" className={getNavLinkClass(isRoomsActive)}>
            Rooms
          </Link>
          <Link to="/lodge" className={getNavLinkClass(isLodgeActive)}>
            The Lodge
          </Link>
          <a
            href="#contact"
            onClick={handleContactClick}
            className={getNavLinkClass(isContactActive)}
          >
            Contact
          </a>
        </nav>

        {/* Right: Theme Toggle, Check Availability & Account Dropdown */}
        <div className="hidden lg:flex items-center gap-3 shrink-0">
          <ThemeToggle />

          <Link to="/rooms">
            <Button
              type="button"
              variant="primary"
              className="text-xs py-2 px-4 shadow-xs font-semibold whitespace-nowrap"
            >
              Check Availability
            </Button>
          </Link>

          <AccountDropdown />
        </div>

        {/* Mobile / Tablet Header Controls (< 1024px) */}
        <div className="lg:hidden flex items-center gap-2 shrink-0">
          <ThemeToggle />

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="p-2 text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B77952]/40 cursor-pointer"
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Dropdown Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-b border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] px-4 pt-3 pb-6 space-y-4 animate-in slide-in-from-top duration-150">
          {/* Primary Navigation Links */}
          <nav className="space-y-1" aria-label="Mobile Navigation">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className={getMobileNavLinkClass(isHomeActive)}
            >
              Home
            </Link>
            <Link
              to="/rooms"
              onClick={() => setMobileMenuOpen(false)}
              className={getMobileNavLinkClass(isRoomsActive)}
            >
              Rooms
            </Link>
            <Link
              to="/lodge"
              onClick={() => setMobileMenuOpen(false)}
              className={getMobileNavLinkClass(isLodgeActive)}
            >
              The Lodge
            </Link>
            <a
              href="#contact"
              onClick={handleContactClick}
              className={getMobileNavLinkClass(isContactActive)}
            >
              Contact
            </a>
          </nav>

          {/* Call to Action */}
          <div className="pt-2">
            <Link to="/rooms" onClick={() => setMobileMenuOpen(false)} className="block w-full">
              <Button type="button" variant="primary" className="w-full text-xs py-2.5 font-semibold">
                Check Availability
              </Button>
            </Link>
          </div>

          {/* Account / Authentication Section */}
          <div className="pt-3 border-t border-[#DCD7CF]/60 dark:border-[#40515A]/60">
            {isAuthenticated ? (
              <div className="space-y-2">
                {/* User identity card */}
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-[#F0EBE4]/60 dark:bg-[#243640]/60">
                  <div className="w-7 h-7 rounded-full bg-[#1F3442] dark:bg-[#B77952] text-white dark:text-[#101A20] font-bold text-xs flex items-center justify-center shrink-0">
                    {user?.name?.charAt(0).toUpperCase() || 'U'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0] truncate">
                      {user?.name || 'Account'}
                    </p>
                    <p className="text-[10px] text-[#38444B]/80 dark:text-[#CDD5D8]/80 truncate">
                      {user?.email}
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  <Link
                    to="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] rounded-lg"
                  >
                    <User className="w-4 h-4 text-[#B77952]" />
                    <span>My Profile</span>
                  </Link>
                  <Link
                    to="/my-bookings"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] rounded-lg"
                  >
                    <Calendar className="w-4 h-4 text-[#B77952]" />
                    <span>My Bookings</span>
                  </Link>
                  {user?.role === 'ADMIN' && (
                    <Link
                      to="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] rounded-lg"
                    >
                      <Shield className="w-4 h-4 text-[#B77952]" />
                      <span>Admin Portal</span>
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleMobileLogout}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link to="/login" state={{ from: location }} onClick={() => setMobileMenuOpen(false)}>
                  <Button type="button" variant="outline" className="w-full text-xs justify-center py-2 flex items-center gap-1.5">
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </Button>
                </Link>
                <Link to="/register" state={{ from: location }} onClick={() => setMobileMenuOpen(false)}>
                  <Button type="button" variant="secondary" className="w-full text-xs justify-center py-2 flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Register</span>
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
