import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Clock,
  FileText,
  AlertTriangle,
  CalendarCheck,
  CalendarDays,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useState } from 'react';
import clsx from 'clsx';
import { useAuthStore } from '../../store/auth.store';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { to: '/attendance', label: 'Attendance', shortLabel: 'Attendance', icon: Clock },
  { to: '/planned-leaves', label: 'Planned Leaves', shortLabel: 'Leaves', icon: CalendarCheck },
  { to: '/strength-calendar', label: 'Strength Calendar', shortLabel: 'Calendar', icon: CalendarDays },
  { to: '/employees', label: 'Employees', shortLabel: 'Staff', icon: Users },
  { to: '/reports', label: 'Reports', shortLabel: 'Reports', icon: FileText },
  { to: '/admin-review', label: 'AI Review', shortLabel: 'Review', icon: AlertTriangle },
];

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const isManagerOrAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const visibleNavItems = NAV_ITEMS.filter(({ to }) => {
    if (to === '/admin-review' || to === '/employees' || to === '/strength-calendar') {
      return isManagerOrAdmin;
    }
    return true;
  });

  const handleLogout = () => {
    setMobileOpen(false);
    logout();
    navigate('/login');
  };

  const renderProfileCard = () => (
    <div className="mb-3">
      <p className="text-sm font-semibold text-white truncate">{user?.name}</p>
      <p className="text-xs text-brand-300 truncate">
        {user?.employee?.employeeCode ? `${user.employee.employeeCode} • ` : ''}
        {user?.email}
      </p>
      <div className="flex flex-wrap gap-1 mt-1.5">
        <span className="inline-block px-2 py-0.5 bg-brand-700 rounded text-[11px] font-medium text-brand-200">
          {user?.role === 'VIEWER' && user?.employeeId ? 'STAFF' : user?.role}
        </span>
        {user?.employee?.department && (
          <span className="inline-block px-1.5 py-0.5 bg-indigo-900/60 border border-indigo-500/40 rounded text-[10px] text-indigo-200 font-medium">
            {user.employee.department}
          </span>
        )}
      </div>
      {user?.usualTimeIn && user?.usualTimeOut && (
        <p className="text-[11px] text-brand-200 mt-2 font-mono flex items-center gap-1 bg-brand-800/80 px-2 py-1 rounded">
          <span>
            ⏱️ Usual: {user.usualTimeIn} - {user.usualTimeOut}
          </span>
        </p>
      )}
    </div>
  );

  return (
    <>
      {/* ─── MOBILE TOP HEADER BAR (< md) ─────────────────────────────────── */}
      <header className="md:hidden sticky top-0 z-30 bg-brand-900 text-white px-4 py-3 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-brand-700 flex items-center justify-center shrink-0">
            <Clock size={18} className="text-sky-300" />
          </div>
          <div className="min-w-0">
            <span className="font-bold text-base tracking-tight block leading-tight">
              AttendanceAI
            </span>
            <span className="text-[11px] text-brand-200 truncate block">
              {user?.name} {user?.employee?.employeeCode ? `(${user.employee.employeeCode})` : ''}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open menu"
          className="p-2 rounded-lg bg-brand-800 hover:bg-brand-700 active:scale-95 transition"
        >
          <Menu size={20} />
        </button>
      </header>

      {/* ─── MOBILE SLIDE-OVER DRAWER (< md) ──────────────────────────────── */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-brand-900 text-white flex flex-col shadow-2xl">
            <div className="flex items-center justify-between p-4 border-b border-brand-700">
              <span className="font-bold text-lg tracking-tight">AttendanceAI</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="p-1.5 rounded-lg hover:bg-brand-700 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <nav className="flex-1 py-4 space-y-1 px-3 overflow-y-auto">
              {visibleNavItems.map(({ to, label, icon: Icon }) => {
                const displayLabel =
                  to === '/attendance' && !isManagerOrAdmin ? 'My Attendance' : label;
                return (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      clsx(
                        'flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-brand-700 text-white'
                          : 'text-brand-200 hover:bg-brand-800 hover:text-white'
                      )
                    }
                  >
                    <Icon size={18} className="shrink-0" />
                    <span>{displayLabel}</span>
                  </NavLink>
                );
              })}
            </nav>

            <div className="p-4 border-t border-brand-700">
              {renderProfileCard()}
              <button
                onClick={handleLogout}
                className="flex items-center gap-3 px-3.5 py-2.5 w-full rounded-xl text-brand-200
                           hover:bg-brand-800 hover:text-white transition-colors text-sm font-medium"
              >
                <LogOut size={18} className="shrink-0" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* ─── DESKTOP SIDEBAR (>= md) ──────────────────────────────────────── */}
      <aside
        className={clsx(
          'hidden md:flex h-screen bg-brand-900 text-white flex-col transition-all duration-300 shrink-0',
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
            aria-label="Toggle sidebar"
          >
            {collapsed ? <Menu size={18} /> : <X size={18} />}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-4 space-y-1 px-2">
          {visibleNavItems.map(({ to, label, icon: Icon }) => {
            const displayLabel =
              to === '/attendance' && !isManagerOrAdmin ? 'My Attendance' : label;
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
          {!collapsed && renderProfileCard()}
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

      {/* ─── STICKY MOBILE BOTTOM NAVIGATION BAR (< md) ───────────────────── */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-gray-200 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] pb-safe"
      >
        <div className="flex items-center justify-around h-16 px-1">
          {visibleNavItems.slice(0, 4).map(({ to, shortLabel, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                clsx(
                  'flex flex-col items-center justify-center gap-1 flex-1 py-1.5 text-[11px] font-semibold transition-colors',
                  isActive ? 'text-brand-700' : 'text-gray-500 hover:text-gray-800'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <div
                    className={clsx(
                      'px-3 py-1 rounded-full transition-colors',
                      isActive ? 'bg-brand-50 text-brand-700' : ''
                    )}
                  >
                    <Icon size={18} />
                  </div>
                  <span className="truncate max-w-[68px]">{shortLabel}</span>
                </>
              )}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center justify-center gap-1 flex-1 py-1.5 text-[11px] font-semibold text-gray-500 hover:text-gray-800"
          >
            <div className="px-3 py-1">
              <Menu size={18} />
            </div>
            <span>More</span>
          </button>
        </div>
      </nav>
    </>
  );
}
