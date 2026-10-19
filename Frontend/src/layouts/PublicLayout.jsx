import { Link, Outlet, useNavigate, useLocation } from 'react-router-dom';
import PublicNavbar from '../components/navigation/PublicNavbar.jsx';
import { Hotel } from 'lucide-react';

export default function PublicLayout() {
  const navigate = useNavigate();
  const location = useLocation();

  const scrollToSection = (sectionId) => {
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
      <PublicNavbar />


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
