import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { format } from 'date-fns';
import {
  Users, UserCheck, UserX, Clock, ArrowUpRight,
  ArrowDownLeft, Zap, AlertCircle, Eye, Calendar,
} from 'lucide-react';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { attendanceService } from '../../services/attendance.service';
import { formatMinutes, formatTime } from '../../utils/format';
import { Link } from 'react-router-dom';

export default function DashboardPage() {
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  const { data: summary, isLoading: summaryLoading, isError: summaryError, refetch: refetchSummary } = useQuery({
    queryKey: ['attendance-summary', selectedDate],
    queryFn: () => attendanceService.getSummary(selectedDate),
    refetchInterval: 30_000,
  });

  const { data: dailyRecords, isLoading: recordsLoading, isError: recordsError, refetch: refetchRecords } = useQuery({
    queryKey: ['attendance-daily', selectedDate],
    queryFn: () => attendanceService.getDaily(selectedDate),
    refetchInterval: 30_000,
  });

  if (summaryLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-brand-600" />
      </div>
    );
  }

  const isToday = selectedDate === format(new Date(), 'yyyy-MM-dd');

  return (
    <div className="space-y-6">
      {(summaryError || recordsError) && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 flex items-center justify-between gap-3">
          <span>Attendance could not be loaded from the API. Check the backend URL, server status, and your sign-in session.</span>
          <button className="font-semibold underline" onClick={() => { void refetchSummary(); void refetchRecords(); }}>Retry</button>
        </div>
      )}
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {isToday ? format(new Date(), 'EEEE, MMMM d, yyyy') : format(new Date(selectedDate + 'T00:00:00'), 'EEEE, MMMM d, yyyy')}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* Date picker */}
          <div className="flex items-center gap-2">
            <Calendar size={16} className="text-gray-400" />
            <input
              type="date"
              className="input w-auto text-sm"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
            {!isToday && (
              <button
                onClick={() => setSelectedDate(format(new Date(), 'yyyy-MM-dd'))}
                className="text-xs bg-brand-50 text-brand-700 px-3 py-1.5 rounded-lg font-medium hover:bg-brand-100"
              >
                Today
              </button>
            )}
          </div>
          {summary?.reviewQueuePending && summary.reviewQueuePending > 0 ? (
            <Link
              to="/admin-review"
              className="flex items-center gap-2 px-4 py-2 bg-amber-50 border border-amber-200
                         rounded-lg text-amber-700 text-sm font-medium hover:bg-amber-100 transition-colors"
            >
              <AlertCircle size={16} />
              {summary.reviewQueuePending} pending AI reviews
            </Link>
          ) : null}
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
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

      {/* Daily attendance table */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          {isToday ? "Today's Attendance" : `Attendance for ${selectedDate}`}
        </h2>
        {recordsLoading ? (
          <div className="text-center py-8 text-gray-400">Loading...</div>
        ) : !dailyRecords?.length ? (
          <div className="text-center py-8 text-gray-400">
            No records for this date yet.
            {isToday && <p className="text-xs mt-1">Records appear as employees send messages in the Telegram group.</p>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100">
                  {['Employee', 'Dept', 'Status', 'Check In', 'Check Out', 'Working Hours', 'Late', 'Early Out', 'OT'].map((h) => (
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
