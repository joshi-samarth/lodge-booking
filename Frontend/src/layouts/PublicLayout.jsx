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
    <div className="min-h-screen flex flex-col bg-slate-50 font-sans text-slate-900">
      {/* Top Header Navigation */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          {/* Lodge Branding */}
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center font-bold text-lg shadow-md shadow-purple-500/30">
              L
            </div>
            <div>
              <span className="font-bold text-slate-900 text-base tracking-tight leading-tight block">
                Lodge Booking
              </span>
              <span className="text-[10px] text-purple-600 font-semibold uppercase tracking-wider block">
                Hospitality &amp; Stay
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-8">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `text-sm font-semibold transition-colors ${
                  isActive ? 'text-purple-600 font-bold' : 'text-slate-600 hover:text-slate-900'
                }`
              }
            >
              Home
            </NavLink>
            <NavLink
              to="/rooms"
              className={({ isActive }) =>
                `text-sm font-semibold transition-colors ${
                  isActive ? 'text-purple-600 font-bold' : 'text-slate-600 hover:text-slate-900'
                }`
              }
            >
              Browse Rooms
            </NavLink>
          </nav>

          {/* User Auth Controls */}
          <div className="hidden md:flex items-center gap-3">
            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                {user?.role === 'ADMIN' ? (
                  <Link to="/admin">
                    <Button type="button" className="text-xs py-1.5 px-3">
                      Admin Portal
                    </Button>
                  </Link>
                ) : (
                  <Link to="/profile">
                    <span className="text-xs font-semibold text-slate-700 hover:underline">
                      My Profile ({user?.name})
                    </span>
                  </Link>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleLogout}
                  className="text-xs py-1.5 px-3"
                >
                  Sign Out
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login">
                  <Button type="button" variant="secondary" className="text-xs py-1.5 px-3">
                    Sign In
                  </Button>
                </Link>
                <Link to="/register">
                  <Button type="button" className="text-xs py-1.5 px-3">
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
            className="md:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg focus:outline-none"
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
          <div className="md:hidden border-b border-slate-200 bg-white px-4 pt-2 pb-4 space-y-3">
            <NavLink
              to="/"
              end
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-semibold text-slate-700 hover:text-purple-600 py-1"
            >
              Home
            </NavLink>
            <NavLink
              to="/rooms"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-semibold text-slate-700 hover:text-purple-600 py-1"
            >
              Browse Rooms
            </NavLink>
            <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
              {isAuthenticated ? (
                <>
                  {user?.role === 'ADMIN' && (
                    <Link to="/admin" onClick={() => setMobileMenuOpen(false)}>
                      <Button type="button" className="w-full text-xs">
                        Admin Portal
                      </Button>
                    </Link>
                  )}
                  <Button type="button" variant="secondary" onClick={handleLogout} className="w-full text-xs">
                    Sign Out ({user?.name})
                  </Button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                    <Button type="button" variant="secondary" className="w-full text-xs justify-center">
                      Sign In
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                    <Button type="button" className="w-full text-xs justify-center">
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
      <footer className="bg-slate-900 text-slate-400 border-t border-slate-800 text-xs py-10 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg bg-purple-600 text-white flex items-center justify-center font-bold text-sm">
                L
              </div>
              <span className="font-bold text-white text-base">Lodge Booking</span>
            </div>
            <p className="text-slate-400 leading-relaxed max-w-sm">
              Providing comfortable, premium physical room stays with verified amenities and transparent policies.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-white text-sm uppercase tracking-wider mb-3">Quick Links</h4>
            <ul className="space-y-2">
              <li>
                <Link to="/" className="hover:text-white transition-colors">
                  Lodge Information &amp; Amenities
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

          <div>
            <h4 className="font-bold text-white text-sm uppercase tracking-wider mb-3">Contact &amp; Location</h4>
            <p className="text-slate-400 leading-relaxed">
              Have questions or special requests? Reach out to our front desk team.
            </p>
            <p className="text-purple-400 font-semibold mt-2">© {new Date().getFullYear()} Lodge Booking System.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
