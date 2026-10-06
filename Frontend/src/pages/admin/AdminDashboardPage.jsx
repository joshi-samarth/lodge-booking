import { useAuth } from '../../hooks/useAuth.js';
import { useNavigate } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';

export default function AdminDashboardPage() {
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
          <div className="w-16 h-16 rounded-full bg-purple-600 text-white flex items-center justify-center font-bold text-2xl mx-auto mb-3 shadow-md shadow-purple-200">
            A
          </div>
          <h1 className="text-xl font-bold text-slate-900">Admin Control Panel</h1>
          <p className="text-xs font-semibold inline-block px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 mt-1 uppercase tracking-wide">
            {user?.role} ACCESS ONLY
          </p>
        </div>

        <div className="border-t border-b border-slate-100 py-4 text-sm text-slate-600 text-center">
          <p className="font-medium">Welcome Admin, <span className="font-semibold text-slate-900">{user?.name}</span>!</p>
          <p className="mt-1 text-xs text-slate-500">
            This is a placeholder page verifying AdminRoute protection in Phase F4. Lodge and room management tools will be integrated in Day 2.
          </p>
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
