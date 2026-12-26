import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { User, Calendar, LogOut, LogIn, UserPlus, Shield, ChevronDown, ConciergeBell } from 'lucide-react';
import { ROLE_LABELS, isReceptionist, isStaff } from '../../utils/roles.js';

export default function AccountDropdown({ className = '' }) {
  const { user, isAuthenticated, logout } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen]);

  // Handle keyboard events (Escape, ArrowUp, ArrowDown)
  useEffect(() => {
    function handleKeyDown(event) {
      if (!isOpen) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        buttonRef.current?.focus();
        return;
      }

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const focusableElements = menuRef.current?.querySelectorAll('[role="menuitem"]:not([disabled])');
        if (!focusableElements || focusableElements.length === 0) return;

        const currentActive = document.activeElement;
        const currentIndex = Array.from(focusableElements).indexOf(currentActive);

        let nextIndex;
        if (event.key === 'ArrowDown') {
          nextIndex = currentIndex < focusableElements.length - 1 ? currentIndex + 1 : 0;
        } else {
          nextIndex = currentIndex > 0 ? currentIndex - 1 : focusableElements.length - 1;
        }
        focusableElements[nextIndex]?.focus();
      }
    }

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleLogout = async () => {
    setIsOpen(false);
    await logout();
    navigate('/login');
  };

  const handleItemClick = () => {
    setIsOpen(false);
  };

  const userInitial = user?.name ? user.name.charAt(0).toUpperCase() : 'U';

  return (
    <div ref={dropdownRef} className={`relative inline-block text-left ${className}`}>
      {/* Account Dropdown Trigger Button */}
      <button
        ref={buttonRef}
        type="button"
        id="account-menu-button"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={isAuthenticated ? `Account menu for ${user?.name || 'user'}` : 'Account menu'}
        title={isAuthenticated ? user?.name || 'Account' : 'Account menu'}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-1.5 p-1 sm:p-1.5 rounded-lg border border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#101A20] hover:bg-[#F0EBE4] dark:hover:bg-[#1B2A32] transition-colors focus:outline-none focus:ring-2 focus:ring-[#B77952]/40 cursor-pointer shadow-xs"
      >
        {isAuthenticated ? (
          <div className="w-7 h-7 sm:w-7.5 sm:h-7.5 rounded-full bg-[#1F3442] dark:bg-[#B77952] text-white dark:text-[#101A20] font-bold text-xs flex items-center justify-center shrink-0">
            {userInitial}
          </div>
        ) : (
          <div className="w-7 h-7 sm:w-7.5 sm:h-7.5 rounded-full bg-[#F0EBE4] dark:bg-[#243640] text-[#1F3442] dark:text-[#D79B72] flex items-center justify-center shrink-0">
            <User className="w-4 h-4" />
          </div>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#38444B] dark:text-[#CDD5D8] transition-transform duration-200 mr-0.5 ${
            isOpen ? 'rotate-180 text-[#B77952]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {/* Dropdown Menu Overlay */}
      {isOpen && (
        <div
          ref={menuRef}
          role="menu"
          aria-orientation="vertical"
          aria-labelledby="account-menu-button"
          className="absolute right-0 mt-2 w-56 sm:w-64 rounded-xl bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] shadow-xl py-1.5 z-50 text-xs focus:outline-none animate-in fade-in zoom-in-95 duration-100"
        >
          {isAuthenticated ? (
            <>
              {/* Authenticated User Header */}
              <div className="px-3.5 py-2.5 border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60">
                <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] truncate max-w-[200px]" title={user?.name}>
                  {user?.name || 'Guest User'}
                </p>
                <p className="text-[11px] text-[#38444B]/80 dark:text-[#CDD5D8]/80 truncate max-w-[200px]" title={user?.email}>
                  {user?.email}
                </p>
                {isStaff(user) && (
                  <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#B77952]/15 text-[#B77952] dark:text-[#D79B72] uppercase tracking-wider">
                    {ROLE_LABELS[user.role]}
                  </span>
                )}
              </div>

              {/* Navigation Items */}
              <div className="py-1">
                <Link
                  to="/profile"
                  role="menuitem"
                  tabIndex={0}
                  onClick={handleItemClick}
                  className="flex items-center gap-2.5 px-3.5 py-2 text-[#1F3442] dark:text-[#F7F5F0] hover:bg-[#F0EBE4] dark:hover:bg-[#243640] hover:text-[#B77952] dark:hover:text-[#D79B72] font-medium transition-colors"
                >
                  <User className="w-4 h-4 text-[#B77952] shrink-0" aria-hidden="true" />
                  <span>My Profile</span>
                </Link>

                {!isReceptionist(user) && (
                  <Link
                    to="/my-bookings"
                    role="menuitem"
                    tabIndex={0}
                    onClick={handleItemClick}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-[#1F3442] dark:text-[#F7F5F0] hover:bg-[#F0EBE4] dark:hover:bg-[#243640] hover:text-[#B77952] dark:hover:text-[#D79B72] font-medium transition-colors"
                  >
                    <Calendar className="w-4 h-4 text-[#B77952] shrink-0" aria-hidden="true" />
                    <span>My Bookings</span>
                  </Link>
                )}

                {isReceptionist(user) && (
                  <Link
                    to="/admin/front-desk"
                    role="menuitem"
                    tabIndex={0}
                    onClick={handleItemClick}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-[#1F3442] dark:text-[#F7F5F0] hover:bg-[#F0EBE4] dark:hover:bg-[#243640] hover:text-[#B77952] dark:hover:text-[#D79B72] font-medium transition-colors"
                  >
                    <ConciergeBell className="w-4 h-4 text-[#B77952] shrink-0" aria-hidden="true" />
                    <span>Front Desk</span>
                  </Link>
                )}

                {user?.role === 'ADMIN' && (
                  <Link
                    to="/admin"
                    role="menuitem"
                    tabIndex={0}
                    onClick={handleItemClick}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-[#1F3442] dark:text-[#F7F5F0] hover:bg-[#F0EBE4] dark:hover:bg-[#243640] hover:text-[#B77952] dark:hover:text-[#D79B72] font-medium transition-colors"
                  >
                    <Shield className="w-4 h-4 text-[#B77952] shrink-0" aria-hidden="true" />
                    <span>Admin Portal</span>
                  </Link>
                )}
              </div>

              {/* Divider & Sign Out */}
              <div className="pt-1 border-t border-[#DCD7CF]/60 dark:border-[#40515A]/60">
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={0}
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 font-medium transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Visitor Options */}
              <div className="py-1">
                <Link
                  to="/login"
                  state={{ from: location }}
                  role="menuitem"
                  tabIndex={0}
                  onClick={handleItemClick}
                  className="flex items-center gap-2.5 px-3.5 py-2.5 text-[#1F3442] dark:text-[#F7F5F0] hover:bg-[#F0EBE4] dark:hover:bg-[#243640] hover:text-[#B77952] dark:hover:text-[#D79B72] font-medium transition-colors"
                >
                  <LogIn className="w-4 h-4 text-[#B77952] shrink-0" aria-hidden="true" />
                  <span>Sign In / Login</span>
                </Link>

                <Link
                  to="/register"
                  state={{ from: location }}
                  role="menuitem"
                  tabIndex={0}
                  onClick={handleItemClick}
                  className="flex items-center gap-2.5 px-3.5 py-2.5 text-[#1F3442] dark:text-[#F7F5F0] hover:bg-[#F0EBE4] dark:hover:bg-[#243640] hover:text-[#B77952] dark:hover:text-[#D79B72] font-medium transition-colors"
                >
                  <UserPlus className="w-4 h-4 text-[#B77952] shrink-0" aria-hidden="true" />
                  <span>Create Account</span>
                </Link>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
