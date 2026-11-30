import { Outlet, Navigate } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { useAuthStore } from '../../store/auth.store';

export function AppLayout() {
  const { isAuthenticated } = useAuthStore();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen md:h-screen flex flex-col md:flex-row md:overflow-hidden bg-gray-50">
      <Sidebar />
      <main className="flex-1 md:overflow-y-auto">
        <div className="max-w-7xl mx-auto px-3.5 py-4 pb-24 md:px-6 md:py-6 md:pb-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
