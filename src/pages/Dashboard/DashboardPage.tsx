import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { format } from 'date-fns';
import {
  Users,
  UserCheck,
  UserX,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  Zap,
  AlertCircle,
  Eye,
  Calendar,
  CalendarCheck,
  CalendarDays,
  Flame,
  Target,
  ChevronRight,
  Pencil,
} from 'lucide-react';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { MobilePunchCard } from '../../components/MobilePunchCard';
import { SetUserHoursModal } from '../../components/SetUserHoursModal';
import { RequestRegularizationModal } from '../../components/RequestRegularizationModal';
import { RequestLeaveModal } from '../../components/RequestLeaveModal';
import { EditAttendanceModal } from '../../components/EditAttendanceModal';
import { attendanceService } from '../../services/attendance.service';
import { AttendanceRecord } from '../../types';
import { formatMinutes, formatTime } from '../../utils/format';
import { useAuthStore } from '../../store/auth.store';
import { Link } from 'react-router-dom';

export default function DashboardPage() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const queryClient = useQueryClient();

  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [showHoursModal, setShowHoursModal] = useState(false);
  const [showRegModal, setShowRegModal] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);

  // Employee Mobile Home aggregated endpoint
  const {
    data: mobileHome,
    isLoading: mobileLoading,
    isError: mobileError,
    refetch: refetchMobileHome,
  } = useQuery({
    queryKey: ['mobile-home', user?.employeeId],
    queryFn: () => attendanceService.getMobileHome(),
    enabled: !isAdmin,
    refetchInterval: 30_000,
  });

  // Admin queries
  const {
    data: summary,
    isLoading: summaryLoading,
    isError: summaryError,
    refetch: refetchSummary,
  } = useQuery({
    queryKey: ['attendance-summary', selectedDate],
    queryFn: () => attendanceService.getSummary(selectedDate),
    enabled: isAdmin,
    refetchInterval: 30_000,
  });

  const {
    data: dailyRecords,
    isLoading: recordsLoading,
    isError: recordsError,
    refetch: refetchRecords,
  } = useQuery({
    queryKey: ['attendance-daily', selectedDate],
    queryFn: () => attendanceService.getDaily(selectedDate),
    enabled: isAdmin,
    refetchInterval: 30_000,
  });

  // ───────────────────────────────────────────────────────────────────────────
  // EMPLOYEE MOBILE-FIRST DASHBOARD VIEW
  // ───────────────────────────────────────────────────────────────────────────
  if (!isAdmin) {
    if (mobileLoading) {
      return (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-brand-600" />
        </div>
      );
    }

    return (
      <div className="space-y-4 sm:space-y-6">
        {mobileError && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 flex items-center justify-between gap-3">
            <span>Could not load your attendance summary.</span>
            <button className="font-semibold underline shrink-0" onClick={() => void refetchMobileHome()}>
              Retry
            </button>
          </div>
        )}

        {/* 1-Tap Mobile Punch Card */}
        <MobilePunchCard
          employeeId={mobileHome?.employee?.id || user?.employeeId || undefined}
          employeeName={mobileHome?.employee?.name || user?.name}
          employeeCode={mobileHome?.employee?.employeeCode}
          presenceStatus={mobileHome?.presenceStatus || 'NOT_IN_YET'}
          todayRecord={mobileHome?.todayRecord || null}
          usualTimeIn={user?.usualTimeIn}
          usualTimeOut={user?.usualTimeOut}
          onPunched={() => {
            void refetchMobileHome();
            void queryClient.invalidateQueries({ queryKey: ['attendance-employee'] });
          }}
          onOpenHours={() => setShowHoursModal(true)}
          onOpenRegularize={() => setShowRegModal(true)}
          onOpenLeave={() => setShowLeaveModal(true)}
        />

        {/* Punctuality & Month Highlights */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="card p-3.5 flex items-center gap-3 bg-gradient-to-br from-amber-50 to-orange-50/60 border-amber-200/70">
            <div className="p-2 rounded-lg bg-amber-500 text-white shrink-0">
              <Flame size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-amber-800 uppercase">Streak</p>
              <p className="text-lg font-extrabold text-gray-900 truncate">
                {mobileHome?.punctuality?.currentStreak ?? 0}d
              </p>
            </div>
          </div>

          <div className="card p-3.5 flex items-center gap-3 bg-gradient-to-br from-emerald-50 to-teal-50/60 border-emerald-200/70">
            <div className="p-2 rounded-lg bg-emerald-600 text-white shrink-0">
              <Target size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-emerald-800 uppercase">On-Time</p>
              <p className="text-lg font-extrabold text-gray-900 truncate">
                {mobileHome?.punctuality?.onTimePercent ?? 100}%
              </p>
            </div>
          </div>

          <div className="card p-3.5 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-brand-600 text-white shrink-0">
              <UserCheck size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-gray-500 uppercase">Present (Mo)</p>
              <p className="text-lg font-extrabold text-gray-900 truncate">
                {mobileHome?.punctuality?.presentDays ?? 0}d
              </p>
            </div>
          </div>

          <div className="card p-3.5 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-purple-600 text-white shrink-0">
              <Zap size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-gray-500 uppercase">Overtime</p>
              <p className="text-lg font-extrabold text-gray-900 truncate">
                {formatMinutes(mobileHome?.punctuality?.totalOvertimeMinutes ?? 0)}
              </p>
            </div>
          </div>
        </div>

        {/* Preallocated Leaves Preview Strip */}
        <div className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-purple-50/70 to-brand-50/50 border-purple-200/70">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <CalendarCheck size={16} className="text-purple-600 shrink-0" />
              <h2 className="text-sm font-bold text-gray-900">Preallocated Planned Leaves</h2>
            </div>
            {mobileHome?.upcomingPreallocatedLeaves?.length ? (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {mobileHome.upcomingPreallocatedLeaves.slice(0, 4).map((lv) => (
                  <span
                    key={lv.id}
                    className="inline-flex items-center px-2 py-0.5 rounded-full bg-white border border-purple-200 text-[11px] font-semibold text-purple-800"
                  >
                    {format(new Date(`${lv.date.slice(0, 10)}T00:00:00`), 'MMM d')} • {lv.type.replace(/_LEAVE$/, '')}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-500">
                Schedule upcoming leave days in advance to receive automatic leave-day Telegram DMs.
              </p>
            )}
          </div>
          <Link
            to="/planned-leaves"
            className="btn-secondary text-xs py-2 px-3 bg-white border border-purple-200 text-purple-800 hover:bg-purple-50 font-semibold shrink-0 inline-flex items-center justify-center gap-1.5"
          >
            <span>Manage Planned Leaves</span>
            <ChevronRight size={14} />
          </Link>
        </div>

        {/* Recent 7-Day Activity */}
        <div className="card p-0 overflow-hidden">
          <div className="p-4 border-b border-gray-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-gray-900">Recent 7 Days</h2>
              <p className="text-xs text-gray-500">Your latest check-ins and hours worked</p>
            </div>
            <Link
              to="/attendance"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              <span>Full History</span>
              <ChevronRight size={14} />
            </Link>
          </div>

          {!mobileHome?.recentRecords?.length ? (
            <div className="p-8 text-center text-sm text-gray-400">
              No attendance records yet. Tap <strong>Punch In Now</strong> above to start!
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {mobileHome.recentRecords.map((r) => {
                const recDate = new Date(r.date);
                return (
                  <div key={r.id} className="p-3.5 sm:px-5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-gray-900">
                          {format(recDate, 'EEE, MMM d')}
                        </span>
                        <StatusBadge status={r.status} />
                      </div>
                      <p className="text-xs text-gray-500 font-mono mt-1">
                        In: {formatTime(r.firstCheckIn)} • Out: {formatTime(r.lastCheckOut)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-sm font-bold text-gray-900 block">
                        {r.workingMinutes != null ? formatMinutes(r.workingMinutes) : '—'}
                      </span>
                      {r.lateMinutes > 0 && (
                        <span className="text-[11px] font-semibold text-red-600">
                          +{r.lateMinutes}m late
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <SetUserHoursModal
          isOpen={showHoursModal}
          onClose={() => setShowHoursModal(false)}
          onSuccess={() => void refetchMobileHome()}
        />
        <RequestRegularizationModal
          isOpen={showRegModal}
          onClose={() => setShowRegModal(false)}
          onSuccess={() => void refetchMobileHome()}
          employeeId={mobileHome?.employee?.id}
        />
        <RequestLeaveModal
          isOpen={showLeaveModal}
          onClose={() => setShowLeaveModal(false)}
          onSuccess={() => void refetchMobileHome()}
          employeeId={mobileHome?.employee?.id}
        />
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // ADMIN / MANAGER EXECUTIVE DASHBOARD VIEW
  // ───────────────────────────────────────────────────────────────────────────
  if (summaryLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-brand-600" />
      </div>
    );
  }

  const isToday = selectedDate === format(new Date(), 'yyyy-MM-dd');

  return (
    <div className="space-y-5 sm:space-y-6">
      {(summaryError || recordsError) && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 flex items-center justify-between gap-3">
          <span>Attendance could not be loaded from the API. Check the backend URL and your sign-in session.</span>
          <button className="font-semibold underline shrink-0" onClick={() => { void refetchSummary(); void refetchRecords(); }}>
            Retry
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            {isToday ? format(new Date(), 'EEEE, MMMM d, yyyy') : format(new Date(selectedDate + 'T00:00:00'), 'EEEE, MMMM d, yyyy')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 flex-1 sm:flex-none">
            <Calendar size={16} className="text-gray-400 shrink-0" />
            <input
              type="date"
              className="input w-full sm:w-auto text-sm"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
            {!isToday && (
              <button
                onClick={() => setSelectedDate(format(new Date(), 'yyyy-MM-dd'))}
                className="text-xs bg-brand-50 text-brand-700 px-3 py-2 rounded-lg font-medium hover:bg-brand-100 shrink-0"
              >
                Today
              </button>
            )}
          </div>
          {summary?.reviewQueuePending && summary.reviewQueuePending > 0 ? (
            <Link
              to="/admin-review"
              className="flex items-center gap-2 px-3.5 py-2 bg-amber-50 border border-amber-200
                         rounded-xl text-amber-700 text-xs sm:text-sm font-medium hover:bg-amber-100 transition-colors"
            >
              <AlertCircle size={15} />
              <span>{summary.reviewQueuePending} pending AI reviews</span>
            </Link>
          ) : null}
          <Link
            to="/strength-calendar"
            className="flex items-center gap-2 px-3.5 py-2 bg-brand-50 border border-brand-200
                       rounded-xl text-brand-700 text-xs sm:text-sm font-semibold hover:bg-brand-100 transition-colors"
          >
            <CalendarDays size={15} />
            <span>Strength Calendar</span>
          </Link>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          title="Total Employees"
          value={summary?.totalEmployees ?? '-'}
          icon={<Users size={20} />}
          colorClass="bg-brand-600"
        />
        <StatCard
          title="Present"
          value={summary?.present ?? '-'}
          icon={<UserCheck size={20} />}
          colorClass="bg-green-500"
          subtitle={summary && summary.totalEmployees > 0 ? `${Math.round((summary.present / summary.totalEmployees) * 100)}%` : undefined}
        />
        <StatCard
          title="Absent"
          value={summary?.absent ?? '-'}
          icon={<UserX size={20} />}
          colorClass="bg-red-500"
        />
        <StatCard
          title="On Leave"
          value={summary?.onLeave ?? '-'}
          icon={<Clock size={20} />}
          colorClass="bg-yellow-500"
        />
        <StatCard
          title="Late Arrivals"
          value={summary?.lateArrivals ?? '-'}
          icon={<ArrowUpRight size={20} />}
          colorClass="bg-orange-500"
        />
        <StatCard
          title="Early Departures"
          value={summary?.earlyDepartures ?? '-'}
          icon={<ArrowDownLeft size={20} />}
          colorClass="bg-pink-500"
        />
        <StatCard
          title="Overtime"
          value={summary?.overtime ?? '-'}
          icon={<Zap size={20} />}
          colorClass="bg-purple-500"
        />
        <StatCard
          title="Pending"
          value={summary?.pending ?? '-'}
          icon={<Eye size={20} />}
          colorClass="bg-gray-500"
        />
      </div>

      {/* Daily attendance view (Mobile Cards + Desktop Table) */}
      <div className="card p-0 overflow-hidden">
        <div className="p-4 sm:px-6 border-b border-gray-100">
          <h2 className="text-base sm:text-lg font-semibold text-gray-900">
            {isToday ? "Today's Attendance" : `Attendance for ${selectedDate}`}
          </h2>
        </div>

        {recordsLoading ? (
          <div className="text-center py-8 text-gray-400">Loading...</div>
        ) : !dailyRecords?.length ? (
          <div className="text-center py-8 px-4 text-gray-400">
            No records for this date yet.
            {isToday && <p className="text-xs mt-1">Records appear as employees punch in on web or Telegram.</p>}
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-gray-100">
              {dailyRecords.map((r) => (
                <div key={r.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900 truncate">{r.employee?.name}</p>
                      <p className="text-xs text-gray-500">
                        {r.employee?.employeeCode} {r.employee?.department ? `• ${r.employee.department}` : ''}
                      </p>
                    </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusBadge status={r.status} />
                        <button
                          type="button"
                          onClick={() => setEditingRecord(r)}
                          className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-brand-50 hover:text-brand-700 hover:border-brand-300 transition"
                          aria-label={`Edit attendance for ${r.employee?.name}`}
                        >
                          <Pencil size={13} />
                        </button>
                      </div>
                    </div>
                  <div className="grid grid-cols-3 gap-2 text-xs bg-gray-50 rounded-lg p-2.5">
                    <div>
                      <span className="text-gray-400 block">In</span>
                      <span className="font-mono font-semibold text-gray-800">
                        {r.firstCheckIn ? formatTime(r.firstCheckIn) : (r.hasMissingIn ? <span className="text-red-500">Missing</span> : '—')}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Out</span>
                      <span className="font-mono font-semibold text-gray-800">
                        {r.lastCheckOut ? formatTime(r.lastCheckOut) : (r.hasMissingOut ? <span className="text-orange-500">Missing</span> : '—')}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Worked</span>
                      <span className="font-semibold text-gray-800">
                        {r.workingMinutes != null ? formatMinutes(r.workingMinutes) : '—'}
                      </span>
                    </div>
                  </div>
                  {(r.lateMinutes > 0 || r.earlyDepartureMinutes > 0 || r.overtimeMinutes > 0) && (
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {r.lateMinutes > 0 && <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 font-medium">Late {r.lateMinutes}m</span>}
                      {r.earlyDepartureMinutes > 0 && <span className="px-2 py-0.5 rounded bg-orange-50 text-orange-700 font-medium">Early {r.earlyDepartureMinutes}m</span>}
                      {r.overtimeMinutes > 0 && <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-medium">OT {r.overtimeMinutes}m</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50">
                    {['Employee', 'Dept', 'Status', 'Check In', 'Check Out', 'Working Hours', 'Late', 'Early Out', 'OT', 'Edit'].map((h) => (
                      <th key={h} className="text-left py-3 px-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {dailyRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                      <td className="py-3 px-3">
                        <div className="font-medium text-gray-900">{r.employee?.name}</div>
                        <div className="text-xs text-gray-400">{r.employee?.employeeCode}</div>
                      </td>
                      <td className="py-3 px-3 text-gray-500">{r.employee?.department ?? '—'}</td>
                      <td className="py-3 px-3"><StatusBadge status={r.status} /></td>
                      <td className="py-3 px-3 text-gray-700">
                        {r.firstCheckIn ? formatTime(r.firstCheckIn) : (r.hasMissingIn ? <span className="text-red-500">Missing</span> : '—')}
                      </td>
                      <td className="py-3 px-3 text-gray-700">
                        {r.lastCheckOut ? formatTime(r.lastCheckOut) : (r.hasMissingOut ? <span className="text-orange-500">Missing</span> : '—')}
                      </td>
                      <td className="py-3 px-3 text-gray-700">
                        {r.workingMinutes != null ? formatMinutes(r.workingMinutes) : '—'}
                      </td>
                      <td className="py-3 px-3">
                        {r.lateMinutes > 0 ? (
                          <span className="text-red-600 font-medium">{r.lateMinutes}m</span>
                        ) : <span className="text-gray-300">—</span>}
                      </td>
                      <td className="py-3 px-3">
                        {r.earlyDepartureMinutes > 0 ? (
                          <span className="text-orange-600 font-medium">{r.earlyDepartureMinutes}m</span>
                        ) : <span className="text-gray-300">—</span>}
                      </td>
                      <td className="py-3 px-3">
                        {r.overtimeMinutes > 0 ? (
                          <span className="text-purple-600 font-medium">{r.overtimeMinutes}m</span>
                        ) : <span className="text-gray-300">—</span>}
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => setEditingRecord(r)}
                          className="px-2.5 py-1 rounded-lg border border-gray-200 hover:border-brand-300 hover:bg-brand-50 text-xs font-semibold text-gray-700 hover:text-brand-700 inline-flex items-center gap-1 transition"
                        >
                          <Pencil size={12} />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <EditAttendanceModal
        record={editingRecord}
        onClose={() => setEditingRecord(null)}
        onSuccess={() => {
          void refetchSummary();
          void refetchRecords();
        }}
      />
    </div>
  );
}
