import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import Button from '../components/ui/Button.jsx';

export default function PublicLayout() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] font-sans text-[#252A27]">
      {/* Top Header Navigation */}
      <header className="sticky top-0 z-40 bg-[#FAF8F4]/90 backdrop-blur-md border-b border-[#EDE6DB] shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          {/* Lodge Branding */}
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-2xl bg-[#23473D] text-[#FAF8F4] flex items-center justify-center font-serif font-bold text-xl shadow-md shadow-[#23473D]/20 group-hover:bg-[#B78A50] transition-colors duration-300">
              L
            </div>
            <div>
              <span className="font-serif font-bold text-[#252A27] text-lg tracking-tight leading-tight block">
                Lodge Booking
              </span>
              <span className="text-[10px] text-[#B78A50] font-bold uppercase tracking-widest block">
                Luxury Stays &amp; Hospitality
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-8">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `text-xs font-bold uppercase tracking-wider transition-colors ${
                  isActive ? 'text-[#23473D] border-b-2 border-[#B78A50] pb-1' : 'text-[#717A74] hover:text-[#252A27]'
                }`
              }
            >
              Home
            </NavLink>
            <NavLink
              to="/rooms"
              className={({ isActive }) =>
                `text-xs font-bold uppercase tracking-wider transition-colors ${
                  isActive ? 'text-[#23473D] border-b-2 border-[#B78A50] pb-1' : 'text-[#717A74] hover:text-[#252A27]'
                }`
              }
            >
              Browse Rooms
            </NavLink>
            {isAuthenticated && (
              <NavLink
                to="/my-bookings"
                className={({ isActive }) =>
                  `text-xs font-bold uppercase tracking-wider transition-colors ${
                    isActive ? 'text-[#23473D] border-b-2 border-[#B78A50] pb-1' : 'text-[#717A74] hover:text-[#252A27]'
                  }`
                }
              >
                My Bookings
              </NavLink>
            )}
          </nav>

          {/* User Auth Controls */}
          <div className="hidden md:flex items-center gap-3">
            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                {user?.role === 'ADMIN' && (
                  <Link to="/admin">
                    <Button type="button" variant="primary" className="text-xs py-2 px-4">
                      Admin Portal
                    </Button>
                  </Link>
                )}
                <Link to="/my-bookings">
                  <Button type="button" variant="gold" className="text-xs py-2 px-4">
                    My Bookings
                  </Button>
                </Link>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleLogout}
                  className="text-xs py-2 px-4"
                >
                  Sign Out
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login">
                  <Button type="button" variant="outline" className="text-xs py-2 px-4">
                    Sign In
                  </Button>
                </Link>
                <Link to="/register">
                  <Button type="button" variant="gold" className="text-xs py-2 px-4">
                    Register
                  </Button>
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 text-[#252A27] hover:text-[#23473D] rounded-xl focus:outline-none"
            aria-label="Toggle Navigation Menu"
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

        {/* Mobile Dropdown Navigation */}
        {mobileMenuOpen && (
          <div className="md:hidden border-b border-[#EDE6DB] bg-[#FAF8F4] px-4 pt-3 pb-6 space-y-4">
            <NavLink
              to="/"
              end
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-bold text-[#252A27] hover:text-[#23473D] py-1"
            >
              Home
            </NavLink>
            <NavLink
              to="/rooms"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-bold text-[#252A27] hover:text-[#23473D] py-1"
            >
              Browse Rooms
            </NavLink>
            {isAuthenticated && (
              <NavLink
                to="/my-bookings"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-sm font-bold text-[#252A27] hover:text-[#23473D] py-1"
              >
                My Bookings
              </NavLink>
            )}
            <div className="pt-3 border-t border-[#EDE6DB] flex flex-col gap-2">
              {isAuthenticated ? (
                <>
                  {user?.role === 'ADMIN' && (
                    <Link to="/admin" onClick={() => setMobileMenuOpen(false)}>
                      <Button type="button" variant="primary" className="w-full text-xs">
                        Admin Portal
                      </Button>
                    </Link>
                  )}
                  <Button type="button" variant="outline" onClick={handleLogout} className="w-full text-xs">
                    Sign Out ({user?.name})
                  </Button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                    <Button type="button" variant="outline" className="w-full text-xs justify-center">
                      Sign In
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                    <Button type="button" variant="gold" className="w-full text-xs justify-center">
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
      <footer className="bg-[#23473D] text-[#FAF8F4]/80 border-t border-[#B78A50]/20 text-xs py-12 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-10">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#B78A50] text-white flex items-center justify-center font-serif font-bold text-base">
                L
              </div>
              <span className="font-serif font-bold text-white text-lg">Lodge Booking System</span>
            </div>
            <p className="text-[#FAF8F4]/70 leading-relaxed max-w-sm">
              Offering comfortable physical room stays, verified property amenities, and transparent cancellation policies.
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="font-bold text-white text-xs uppercase tracking-widest">Navigation</h4>
            <ul className="space-y-2 text-[#FAF8F4]/70">
              <li>
                <Link to="/" className="hover:text-white transition-colors">
                  Home &amp; Amenities
                </Link>
              </li>
              <li>
                <Link to="/rooms" className="hover:text-white transition-colors">
                  Explore Rooms &amp; Rates
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-white transition-colors">
                  Guest Login / Register
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h4 className="font-bold text-white text-xs uppercase tracking-widest">Contact &amp; Location</h4>
            <p className="text-[#FAF8F4]/70 leading-relaxed">
              Have questions or special accommodation requests? Reach out directly to our front desk team.
            </p>
            <p className="text-[#B78A50] font-bold mt-2">© {new Date().getFullYear()} Lodge Booking System. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
