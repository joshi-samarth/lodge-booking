import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import Button from '../components/ui/Button.jsx';
import ThemeToggle from '../components/ui/ThemeToggle.jsx';
import { Hotel, Menu, X, Calendar, User, LogOut, Shield } from 'lucide-react';

export default function PublicLayout() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const scrollToSection = (sectionId) => {
    setMobileMenuOpen(false);
    if (location.pathname !== '/') {
      navigate(`/#${sectionId}`);
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    } else {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F5F0] dark:bg-[#101A20] font-sans text-[#1F3442] dark:text-[#F7F5F0] transition-colors duration-200">
      {/* Top Header Navigation */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#1B2A32]/95 backdrop-blur-md border-b border-[#DCD7CF] dark:border-[#40515A] transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          {/* Lodge Branding */}
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-lg bg-[#1F3442] text-white dark:bg-[#B77952] dark:text-[#101A20] flex items-center justify-center font-bold text-lg shadow-sm transition-colors duration-200">
              <Hotel className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-lg tracking-tight leading-tight block">
                City Lodge
              </span>
              <span className="text-[10px] text-[#B77952] dark:text-[#D79B72] font-semibold uppercase tracking-wider block">
                Urban Boutique Stays
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-7">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `text-xs font-semibold tracking-wide transition-colors ${
                  isActive
                    ? 'text-[#1F3442] dark:text-[#F7F5F0] font-bold border-b-2 border-[#B77952] pb-0.5'
                    : 'text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0]'
                }`
              }
            >
              Home
            </NavLink>
            <NavLink
              to="/rooms"
              className={({ isActive }) =>
                `text-xs font-semibold tracking-wide transition-colors ${
                  isActive
                    ? 'text-[#1F3442] dark:text-[#F7F5F0] font-bold border-b-2 border-[#B77952] pb-0.5'
                    : 'text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0]'
                }`
              }
            >
              Rooms
            </NavLink>
            <NavLink
              to="/lodge"
              className={({ isActive }) =>
                `text-xs font-semibold tracking-wide transition-colors ${
                  isActive
                    ? 'text-[#1F3442] dark:text-[#F7F5F0] font-bold border-b-2 border-[#B77952] pb-0.5'
                    : 'text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0]'
                }`
              }
            >
              Lodge Details
            </NavLink>
            <button
              type="button"
              onClick={() => scrollToSection('facilities')}
              className="text-xs font-semibold tracking-wide text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] transition-colors cursor-pointer"
            >
              Facilities
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('location')}
              className="text-xs font-semibold tracking-wide text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] transition-colors cursor-pointer"
            >
              Location
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('contact')}
              className="text-xs font-semibold tracking-wide text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] transition-colors cursor-pointer"
            >
              Contact
            </button>
            {isAuthenticated && (
              <>
                <NavLink
                  to="/my-bookings"
                  className={({ isActive }) =>
                    `text-xs font-semibold tracking-wide transition-colors ${
                      isActive
                        ? 'text-[#1F3442] dark:text-[#F7F5F0] font-bold border-b-2 border-[#B77952] pb-0.5'
                        : 'text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0]'
                    }`
                  }
                >
                  My Bookings
                </NavLink>
                <NavLink
                  to="/profile"
                  className={({ isActive }) =>
                    `text-xs font-semibold tracking-wide transition-colors ${
                      isActive
                        ? 'text-[#1F3442] dark:text-[#F7F5F0] font-bold border-b-2 border-[#B77952] pb-0.5'
                        : 'text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0]'
                    }`
                  }
                >
                  My Profile
                </NavLink>
              </>
            )}
          </nav>

          {/* User Auth Controls & Theme Switcher */}
          <div className="hidden lg:flex items-center gap-3">
            <ThemeToggle />

            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                {user?.role === 'ADMIN' && (
                  <Link to="/admin">
                    <Button type="button" variant="outline" className="text-xs py-2 px-3">
                      <Shield className="w-3.5 h-3.5 mr-1 text-[#B77952]" /> Admin
                    </Button>
                  </Link>
                )}
                <Link to="/profile">
                  <Button type="button" variant="ghost" className="text-xs py-2 px-3 flex items-center gap-1.5" title="My Profile">
                    <User className="w-3.5 h-3.5 text-[#B77952]" />
                    <span className="max-w-[120px] truncate">{user?.name || 'Profile'}</span>
                  </Button>
                </Link>
                <Link to="/rooms">
                  <Button type="button" variant="primary" className="text-xs py-2 px-4 shadow-xs font-semibold">
                    Check Availability
                  </Button>
                </Link>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleLogout}
                  className="text-xs py-2 px-3"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login">
                  <Button type="button" variant="ghost" className="text-xs py-2 px-3">
                    Sign In
                  </Button>
                </Link>
                <Link to="/register">
                  <Button type="button" variant="outline" className="text-xs py-2 px-3">
                    Register
                  </Button>
                </Link>
                <Link to="/rooms">
                  <Button type="button" variant="primary" className="text-xs py-2 px-4 shadow-xs font-semibold">
                    Check Availability
                  </Button>
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle Button */}
          <div className="lg:hidden flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] rounded-lg focus:outline-none"
              aria-label="Toggle Navigation Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-b border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] px-4 pt-3 pb-6 space-y-3">
            <NavLink
              to="/"
              end
              onClick={() => setMobileMenuOpen(false)}
              className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] py-1.5"
            >
              Home
            </NavLink>
            <NavLink
              to="/rooms"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] py-1.5"
            >
              Rooms
            </NavLink>
            <NavLink
              to="/lodge"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] py-1.5"
            >
              Lodge Details
            </NavLink>
            <button
              type="button"
              onClick={() => scrollToSection('facilities')}
              className="block w-full text-left text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8] hover:text-[#B77952] py-1.5"
            >
              Facilities
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('location')}
              className="block w-full text-left text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8] hover:text-[#B77952] py-1.5"
            >
              Location
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('contact')}
              className="block w-full text-left text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8] hover:text-[#B77952] py-1.5"
            >
              Contact
            </button>
            {isAuthenticated && (
              <>
                <NavLink
                  to="/my-bookings"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] py-1.5"
                >
                  My Bookings
                </NavLink>
                <NavLink
                  to="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] py-1.5"
                >
                  My Profile
                </NavLink>
              </>
            )}

            <div className="pt-3 border-t border-[#DCD7CF] dark:border-[#40515A] flex flex-col gap-2">
              <Link to="/rooms" onClick={() => setMobileMenuOpen(false)}>
                <Button type="button" variant="primary" className="w-full text-xs py-2.5">
                  Check Availability
                </Button>
              </Link>
              {isAuthenticated ? (
                <>
                  {user?.role === 'ADMIN' && (
                    <Link to="/admin" onClick={() => setMobileMenuOpen(false)}>
                      <Button type="button" variant="outline" className="w-full text-xs py-2">
                        Admin Portal
                      </Button>
                    </Link>
                  )}
                  <Button type="button" variant="secondary" onClick={handleLogout} className="w-full text-xs py-2">
                    Sign Out ({user?.name})
                  </Button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                    <Button type="button" variant="outline" className="w-full text-xs justify-center py-2">
                      Sign In
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                    <Button type="button" variant="secondary" className="w-full text-xs justify-center py-2">
                      Register
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Page Content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Footer */}
      <footer id="contact" className="bg-[#1F3442] dark:bg-[#101A20] text-[#F7F5F0]/80 dark:text-[#CDD5D8] border-t border-[#DCD7CF]/20 dark:border-[#40515A] text-xs py-14 mt-20 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="space-y-3 md:col-span-1">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#B77952] text-white flex items-center justify-center font-bold text-sm">
                <Hotel className="w-4 h-4" />
              </div>
              <span className="font-bold text-white text-base">City Lodge</span>
            </div>
            <p className="text-[#F7F5F0]/70 dark:text-[#CDD5D8]/70 leading-relaxed text-xs">
              Comfortable, modern boutique stays designed for business travelers, couples, and families.
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="font-bold text-white text-xs uppercase tracking-wider">Quick Navigation</h4>
            <ul className="space-y-2 text-[#F7F5F0]/70 dark:text-[#CDD5D8]/70">
              <li>
                <Link to="/" className="hover:text-white dark:hover:text-[#D79B72] transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/rooms" className="hover:text-white dark:hover:text-[#D79B72] transition-colors">
                  Rooms &amp; Rates
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-white dark:hover:text-[#D79B72] transition-colors">
                  Guest Sign In
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h4 className="font-bold text-white text-xs uppercase tracking-wider">Information</h4>
            <ul className="space-y-2 text-[#F7F5F0]/70 dark:text-[#CDD5D8]/70">
              <li>
                <button type="button" onClick={() => scrollToSection('facilities')} className="hover:text-white dark:hover:text-[#D79B72] transition-colors">
                  Property Facilities
                </button>
              </li>
              <li>
                <button type="button" onClick={() => scrollToSection('location')} className="hover:text-white dark:hover:text-[#D79B72] transition-colors">
                  Location &amp; Directions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => scrollToSection('house-rules')} className="hover:text-white dark:hover:text-[#D79B72] transition-colors">
                  House Rules &amp; Check-In
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h4 className="font-bold text-white text-xs uppercase tracking-wider">Front Desk</h4>
            <p className="text-[#F7F5F0]/70 dark:text-[#CDD5D8]/70 leading-relaxed text-xs">
              Open 24 hours for guest assistance, check-in, and accommodation inquiries.
            </p>
            <p className="text-[#D79B72] font-semibold text-[11px] pt-2">
              &copy; {new Date().getFullYear()} City Lodge. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
