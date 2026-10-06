import { useAuth } from '../../hooks/useAuth.js';
import { useNavigate } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6">
      <div className="max-w-md w-full bg-white p-8 rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 space-y-6">
        <div className="text-center">
          <div className="w-16 h-16 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-2xl mx-auto mb-3 shadow-md shadow-indigo-200">
            {user?.name?.[0]?.toUpperCase() || 'U'}
          </div>
          <h1 className="text-xl font-bold text-slate-900">{user?.name || 'User Profile'}</h1>
          <p className="text-xs font-semibold inline-block px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 mt-1 uppercase tracking-wide">
            {user?.role || 'CUSTOMER'}
          </p>
        </div>

        <div className="border-t border-b border-slate-100 py-4 space-y-3 text-sm text-slate-600">
          <div className="flex justify-between">
            <span className="font-medium text-slate-500">Email:</span>
            <span className="font-semibold text-slate-900">{user?.email}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-medium text-slate-500">Phone:</span>
            <span className="font-semibold text-slate-900">{user?.phone || 'Not provided'}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-medium text-slate-500">Email Verified:</span>
            <span className="font-semibold text-emerald-600">
              {user?.isVerified ? 'Yes' : 'No'}
            </span>
          </div>
        </div>

        <div className="flex gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate('/')}
            className="flex-1"
          >
            Home
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleLogout}
            className="flex-1"
          >
            Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
}
