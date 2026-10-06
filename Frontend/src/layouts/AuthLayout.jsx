import { Outlet, Link } from 'react-router-dom';

export default function AuthLayout() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link to="/" className="inline-flex items-center gap-2 text-2xl font-bold text-slate-900 tracking-tight">
          <span className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-extrabold text-xl shadow-md">
            L
          </span>
          <span>Lodge Booking</span>
        </Link>
        <p className="mt-2 text-sm text-slate-600">
          Book your ideal stay effortlessly
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow-xl shadow-slate-200/50 sm:rounded-xl sm:px-10 border border-slate-100">
          <Outlet />
        </div>
        <p className="mt-6 text-center text-xs text-slate-500">
          &copy; {new Date().getFullYear()} Lodge Booking System. All rights reserved.
        </p>
      </div>
    </div>
  );
}
