import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, Clock, FileText,
  AlertTriangle, LogOut, Menu, X,
} from 'lucide-react';
import { useState } from 'react';
import clsx from 'clsx';
import { useAuthStore } from '../../store/auth.store';

const NAV_ITEMS = [
  { to: '/',              label: 'Dashboard',     icon: LayoutDashboard },
  { to: '/employees',     label: 'Employees',     icon: Users },
  { to: '/attendance',    label: 'Attendance',    icon: Clock },
  { to: '/reports',       label: 'Reports',       icon: FileText },
  { to: '/admin-review',  label: 'AI Review',     icon: AlertTriangle },
];

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <aside
      className={clsx(
        'h-screen bg-brand-900 text-white flex flex-col transition-all duration-300',
        collapsed ? 'w-16' : 'w-64'
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-brand-700">
        {!collapsed && (
          <span className="font-bold text-lg tracking-tight">AttendanceAI</span>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="p-1.5 rounded-lg hover:bg-brand-700 transition-colors"
        >
          {collapsed ? <Menu size={18} /> : <X size={18} />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 space-y-1 px-2">
        {NAV_ITEMS.filter(({ to }) => {
          const isManagerOrAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER';
          if (to === '/admin-review' || to === '/employees') {
            return isManagerOrAdmin;
          }
          return true;
        }).map(({ to, label, icon: Icon }) => {
          const displayLabel = (to === '/attendance' && !(['ADMIN', 'MANAGER'].includes(user?.role || '')))
            ? 'My Attendance'
            : label;
          return (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-brand-700 text-white'
                    : 'text-brand-200 hover:bg-brand-800 hover:text-white'
                )
              }
            >
              <Icon size={18} className="shrink-0" />
              {!collapsed && <span>{displayLabel}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* User info + Logout */}
      <div className="p-4 border-t border-brand-700">
        {!collapsed && (
          <div className="mb-3">
            <p className="text-sm font-semibold text-white truncate">{user?.name}</p>
            <p className="text-xs text-brand-300 truncate">
              {user?.employee?.employeeCode ? `${user.employee.employeeCode} • ` : ''}{user?.email}
            </p>
            <div className="flex flex-wrap gap-1 mt-1.5">
              <span className="inline-block px-2 py-0.5 bg-brand-700 rounded text-[11px] font-medium text-brand-200">
                {user?.role === 'VIEWER' && user?.employeeId ? 'EMPLOYEE' : user?.role}
              </span>
              {(user?.telegramId || user?.employee?.telegramId) && (
                <span className="inline-block px-1.5 py-0.5 bg-sky-900/60 border border-sky-600/50 rounded text-[10px] text-sky-200 font-mono">
                  TG: {user?.telegramId || user?.employee?.telegramId}
                </span>
              )}
            </div>
            {(user?.usualTimeIn && user?.usualTimeOut) && (
              <p className="text-[11px] text-brand-200 mt-2 font-mono flex items-center gap-1 bg-brand-800/80 px-2 py-1 rounded">
                <span>⏱️ Usual: {user.usualTimeIn} - {user.usualTimeOut}</span>
              </p>
            )}
          </div>
        )}
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2 w-full rounded-lg text-brand-200
                     hover:bg-brand-800 hover:text-white transition-colors text-sm"
        >
          <LogOut size={18} className="shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </aside>
  );
}
