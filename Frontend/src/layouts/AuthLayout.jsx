import { Outlet, Link } from 'react-router-dom';

export default function AuthLayout() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#151D1A] flex flex-col justify-center py-12 sm:px-6 lg:px-8 transition-colors duration-200">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link to="/" className="inline-flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-[#F4F1EA] tracking-tight">
          <span className="w-10 h-10 rounded-lg bg-[#23473D] dark:bg-[#6EAA8D] text-white dark:text-[#101A16] flex items-center justify-center font-extrabold text-xl shadow-md">
            L
          </span>
          <span>Lodge Booking</span>
        </Link>
        <p className="mt-2 text-sm text-slate-600 dark:text-[#B8C4BB]">
          Book your ideal stay effortlessly
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white dark:bg-[#202B26] py-8 px-4 shadow-xl shadow-slate-200/50 dark:shadow-none sm:rounded-xl sm:px-10 border border-slate-100 dark:border-[#394940]">
          <Outlet />
        </div>
        <p className="mt-6 text-center text-xs text-slate-500 dark:text-[#B8C4BB]/70">
          &copy; {new Date().getFullYear()} Lodge Booking System. All rights reserved.
        </p>
      </div>
    </div>
  );
}
