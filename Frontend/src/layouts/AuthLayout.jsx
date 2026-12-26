import ThemeToggle from '../components/ui/ThemeToggle.jsx';
import { Outlet, Link } from 'react-router-dom';
import { Hotel } from 'lucide-react';

export default function AuthLayout() {
  return (
    <div className="relative min-h-screen bg-[#F7F5F0] dark:bg-[#101A20] flex flex-col justify-center py-12 sm:px-6 lg:px-8 text-[#1F3442] dark:text-[#F7F5F0] transition-colors duration-200">
      <div className="absolute top-2 right-3 sm:top-4 sm:right-5">
        <ThemeToggle />
      </div>
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link to="/" className="inline-flex items-center gap-2 text-2xl font-bold tracking-tight">
          <span className="w-10 h-10 rounded-lg bg-[#1F3442] dark:bg-primary text-white dark:text-[#101A20] flex items-center justify-center font-extrabold text-xl shadow-xs">
            <Hotel className="w-5 h-5" />
          </span>
          <span className="text-[#1F3442] dark:text-[#F7F5F0]">City Lodge</span>
        </Link>
        <p className="mt-2 text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8]">
          Urban Boutique Stays — Welcome
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="bg-white dark:bg-[#1B2A32] py-8 px-6 shadow-md sm:rounded-xl sm:px-10 border border-[#DCD7CF] dark:border-[#40515A]">
          <Outlet />
        </div>
        <p className="mt-6 text-center text-xs text-[#38444B] dark:text-[#CDD5D8]">
          &copy; {new Date().getFullYear()} City Lodge. All rights reserved.
        </p>
      </div>
    </div>
  );
}
