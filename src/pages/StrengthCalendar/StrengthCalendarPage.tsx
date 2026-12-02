import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  Check,
  X,
} from 'lucide-react';
import { attendanceService } from '../../services/attendance.service';
import { StrengthCalendarDay } from '../../types';

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getStrengthColorClasses(percent: number | null, scheduledStaff: number): {
  badge: string;
  bar: string;
  cellTint: string;
} {
  if (scheduledStaff === 0 || percent === null) {
    return {
      badge: 'bg-gray-100 text-gray-500 border-gray-200',
      bar: 'bg-gray-300',
      cellTint: 'bg-gray-50/70',
    };
  }
  if (percent >= 85) {
    return {
      badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      bar: 'bg-emerald-500',
      cellTint: 'bg-white',
    };
  }
  if (percent >= 65) {
    return {
      badge: 'bg-amber-50 text-amber-800 border-amber-200',
      bar: 'bg-amber-500',
      cellTint: 'bg-amber-50/25',
    };
  }
  return {
    badge: 'bg-rose-50 text-rose-800 border-rose-200',
    bar: 'bg-rose-500',
    cellTint: 'bg-rose-50/35',
  };
}

export default function StrengthCalendarPage() {
  const queryClient = useQueryClient();
  const now = new Date();
  const todayStr = format(now, 'yyyy-MM-dd');

  const [yearMonth, setYearMonth] = useState({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  });
  const [department, setDepartment] = useState<string>('ALL');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [rosterTab, setRosterTab] = useState<'available' | 'leave' | 'off'>('available');

  const {
    data: calendar,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['strength-calendar', yearMonth.year, yearMonth.month, department],
    queryFn: () =>
      attendanceService.getStrengthCalendar({
        year: yearMonth.year,
        month: yearMonth.month,
        department: department !== 'ALL' ? department : undefined,
      }),
    refetchInterval: 60_000,
  });

  // Keep selectedDate inside currently displayed month
  useEffect(() => {
    if (!calendar?.days?.length) return;
    const exists = calendar.days.some((d) => d.date === selectedDate);
    if (!exists) {
      const todayInMonth = calendar.days.find((d) => d.date === todayStr);
      setSelectedDate(todayInMonth ? todayInMonth.date : calendar.days[0].date);
    }
  }, [calendar, selectedDate, todayStr]);

  const removeLeaveMutation = useMutation({
    mutationFn: (id: string) => attendanceService.deletePreallocatedLeave(id),
    onSuccess: () => {
      toast.success('Preallocated leave removed');
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['strength-calendar'] }),
        queryClient.invalidateQueries({ queryKey: ['preallocated-leaves'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-daily'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-summary'] }),
      ]);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message || 'Failed to remove leave');
    },
  });

  const reviewLeaveMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'APPROVE' | 'REJECT' }) =>
      attendanceService.reviewLeave(id, action),
    onSuccess: (_res, vars) => {
      toast.success(vars.action === 'APPROVE' ? 'Leave approved' : 'Leave rejected');
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['strength-calendar'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-leaves'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-daily'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-summary'] }),
      ]);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message || 'Could not review leave');
    },
  });

  const shiftMonth = (delta: number) => {
    setYearMonth((prev) => {
      const next = new Date(Date.UTC(prev.year, prev.month - 1 + delta, 1));
      return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1 };
    });
  };

  const jumpToCurrentMonth = () => {
    const d = new Date();
    setYearMonth({ year: d.getFullYear(), month: d.getMonth() + 1 });
    setSelectedDate(format(d, 'yyyy-MM-dd'));
  };

  const gridCells = useMemo(() => {
    if (!calendar?.days?.length) return [] as Array<StrengthCalendarDay | null>;
    const firstDate = new Date(Date.UTC(calendar.year, calendar.month - 1, 1));
    const mondayOffset = (firstDate.getUTCDay() + 6) % 7;
    const cells: Array<StrengthCalendarDay | null> = [];
    for (let i = 0; i < mondayOffset; i++) cells.push(null);
    for (const day of calendar.days) cells.push(day);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [calendar]);

  const selectedDay = useMemo(() => {
    return calendar?.days?.find((d) => d.date === selectedDate) || null;
  }, [calendar, selectedDate]);

  const monthTitle = format(new Date(yearMonth.year, yearMonth.month - 1, 1), 'MMMM yyyy');

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <CalendarDays className="text-brand-600" size={24} />
            <span>Active Strength Calendar</span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            Track daily available headcount, preallocated employee leaves, and shift coverage across the month.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-2.5 py-1.5">
            <Filter size={14} className="text-gray-400" />
            <select
              className="text-xs sm:text-sm font-medium text-gray-700 bg-transparent focus:outline-none"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            >
              <option value="ALL">All Groups</option>
              {(calendar?.departments ?? []).map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center bg-white border border-gray-200 rounded-xl p-1 gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-700"
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-2.5 text-xs sm:text-sm font-bold text-gray-900 min-w-[125px] text-center">
              {monthTitle}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-700"
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <button
            type="button"
            onClick={jumpToCurrentMonth}
            className="px-3 py-2 rounded-xl bg-brand-50 text-brand-700 hover:bg-brand-100 text-xs font-semibold transition"
          >
            Today
          </button>
        </div>
      </div>

      {/* Month Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="card p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-brand-600 text-white shrink-0">
            <Users size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-gray-500 uppercase">Active Staff</p>
            <p className="text-xl font-extrabold text-gray-900">{calendar?.totalEmployees ?? 0}</p>
            <p className="text-[11px] text-gray-400 truncate">
              {department === 'ALL' ? 'All groups' : department}
            </p>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-600 text-white shrink-0">
            <UserCheck size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-gray-500 uppercase">Avg Strength</p>
            <p className="text-xl font-extrabold text-emerald-700">
              {calendar?.summary?.avgStrengthPercent ?? 100}%
            </p>
            <p className="text-[11px] text-gray-400">Across scheduled days</p>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500 text-white shrink-0">
            <ShieldAlert size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-gray-500 uppercase">Lowest Strength</p>
            <p className="text-xl font-extrabold text-gray-900">
              {calendar?.summary?.minStrengthDate
                ? `${calendar.summary.minActiveStrength} active`
                : '—'}
            </p>
            <p className="text-[11px] text-gray-400 truncate">
              {calendar?.summary?.minStrengthDate || 'No scheduled days'}
            </p>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-purple-600 text-white shrink-0">
            <UserMinus size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-gray-500 uppercase">Preallocated Leaves</p>
            <p className="text-xl font-extrabold text-purple-700">
              {calendar?.summary?.totalPreallocatedLeavesInMonth ?? 0}d
            </p>
            <p className="text-[11px] text-gray-400 truncate">
              {calendar?.summary?.peakLeaveDate
                ? `Peak: ${calendar.summary.peakLeaveDate} (${calendar.summary.peakLeaveCount})`
                : 'None this month'}
            </p>
          </div>
        </div>
      </div>

      {isError && (
        <div className="card p-4 bg-red-50 border-red-200 text-red-700 text-sm flex items-center justify-between">
          <span>Could not load strength calendar.</span>
          <button onClick={() => void refetch()} className="underline font-semibold">
            Retry
          </button>
        </div>
      )}

      {/* Calendar + Side Day Roster */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Monthly Grid */}
        <div className="xl:col-span-8 card p-3 sm:p-5 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-gray-100 text-[11px] text-gray-500">
            <span className="font-semibold text-gray-700">Click any day to view roster breakdown</span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> ≥85% Strength
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> 65–84%
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> &lt;65%
              </span>
            </div>
          </div>

          {isLoading ? (
            <div className="py-20 text-center text-sm text-gray-400">
              Loading strength calendar...
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {WEEKDAY_HEADERS.map((w) => (
                <div
                  key={w}
                  className="text-center text-[11px] sm:text-xs font-bold uppercase tracking-wider text-gray-400 pb-1.5"
                >
                  {w}
                </div>
              ))}

              {gridCells.map((day, idx) => {
                if (!day) {
                  return (
                    <div
                      key={`pad-${idx}`}
                      className="min-h-[68px] sm:min-h-[96px] rounded-xl bg-gray-50/40 border border-dashed border-gray-100"
                    />
                  );
                }

                const isToday = day.date === todayStr;
                const isSelected = day.date === selectedDate;
                const colors = getStrengthColorClasses(day.strengthPercent, day.scheduledStaff);

                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => {
                      setSelectedDate(day.date);
                      if (day.onLeaveList.length > 0 && rosterTab === 'off') {
                        setRosterTab('leave');
                      }
                    }}
                    className={`min-h-[68px] sm:min-h-[96px] p-1.5 sm:p-2 rounded-xl border text-left transition flex flex-col justify-between ${
                      colors.cellTint
                    } ${
                      isSelected
                        ? 'ring-2 ring-brand-600 border-brand-600 shadow-sm'
                        : isToday
                        ? 'border-sky-400 ring-1 ring-sky-300'
                        : 'border-gray-200 hover:border-brand-300'
                    }`}
                  >
                    {/* Date & Pending dot */}
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-xs sm:text-sm font-bold leading-none ${
                          isToday
                            ? 'px-1.5 py-0.5 rounded-md bg-brand-600 text-white'
                            : 'text-gray-800'
                        }`}
                      >
                        {day.dayOfMonth}
                      </span>
                      {day.pendingLeaveCount > 0 && (
                        <span
                          title={`${day.pendingLeaveCount} pending request(s)`}
                          className="w-2 h-2 rounded-full bg-amber-500"
                        />
                      )}
                    </div>

                    {/* Active Strength Pill */}
                    {day.scheduledStaff === 0 ? (
                      <div className="mt-1">
                        <span className="inline-block w-full text-center px-1 py-0.5 rounded border text-[10px] font-medium bg-gray-100 text-gray-500 border-gray-200 truncate">
                          Off
                        </span>
                      </div>
                    ) : (
                      <div className="mt-1 space-y-1">
                        <div
                          className={`px-1 sm:px-1.5 py-0.5 rounded-md border text-[10px] sm:text-[11px] font-bold flex items-center justify-between gap-1 ${colors.badge}`}
                        >
                          <span className="truncate">
                            {day.activeStrength}/{day.scheduledStaff}
                          </span>
                          <span className="hidden sm:inline font-semibold opacity-80">
                            {day.strengthPercent}%
                          </span>
                        </div>

                        {day.onLeaveCount > 0 && (
                          <div className="text-[10px] font-semibold text-purple-700 bg-purple-50 border border-purple-200 rounded px-1 py-0.5 truncate">
                            {day.onLeaveCount} leave
                          </div>
                        )}
                        {day.onLeaveCount === 0 && day.presentCount > 0 && (
                          <div className="hidden sm:block text-[10px] text-gray-500 truncate px-0.5">
                            {day.presentCount} checked in
                          </div>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Day Details Panel */}
        <div className="xl:col-span-4 card p-0 overflow-hidden">
          {!selectedDay ? (
            <div className="p-8 text-center text-sm text-gray-400">
              Select a date on the calendar to inspect team strength.
            </div>
          ) : (
            <>
              <div className="p-4 bg-gradient-to-r from-brand-800 to-slate-900 text-white space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-brand-200 font-semibold">
                      Selected Day Roster
                    </p>
                    <h2 className="text-base sm:text-lg font-bold">
                      {format(new Date(`${selectedDay.date}T00:00:00`), 'EEEE, MMM d, yyyy')}
                    </h2>
                  </div>
                  {selectedDay.strengthPercent !== null && (
                    <span className="px-2.5 py-1 rounded-full bg-white/15 text-xs font-extrabold">
                      {selectedDay.strengthPercent}%
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="bg-white/10 rounded-lg py-1.5 px-2">
                    <span className="text-[10px] text-brand-200 block">Active Strength</span>
                    <span className="text-sm font-extrabold">
                      {selectedDay.activeStrength}/{selectedDay.scheduledStaff}
                    </span>
                  </div>
                  <div className="bg-white/10 rounded-lg py-1.5 px-2">
                    <span className="text-[10px] text-brand-200 block">On Leave</span>
                    <span className="text-sm font-extrabold text-amber-200">
                      {selectedDay.onLeaveCount}
                    </span>
                  </div>
                  <div className="bg-white/10 rounded-lg py-1.5 px-2">
                    <span className="text-[10px] text-brand-200 block">Off / Wknd</span>
                    <span className="text-sm font-extrabold text-gray-200">
                      {selectedDay.offDayList.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* Roster Subtabs */}
              <div className="grid grid-cols-3 border-b border-gray-200 bg-gray-50 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setRosterTab('available')}
                  className={`py-2.5 text-center border-b-2 transition ${
                    rosterTab === 'available'
                      ? 'border-brand-600 text-brand-700 bg-white'
                      : 'border-transparent text-gray-500 hover:text-gray-800'
                  }`}
                >
                  Active ({selectedDay.availableList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRosterTab('leave')}
                  className={`py-2.5 text-center border-b-2 transition ${
                    rosterTab === 'leave'
                      ? 'border-brand-600 text-brand-700 bg-white'
                      : 'border-transparent text-gray-500 hover:text-gray-800'
                  }`}
                >
                  Leaves ({selectedDay.onLeaveList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRosterTab('off')}
                  className={`py-2.5 text-center border-b-2 transition ${
                    rosterTab === 'off'
                      ? 'border-brand-600 text-brand-700 bg-white'
                      : 'border-transparent text-gray-500 hover:text-gray-800'
                  }`}
                >
                  Off-Day ({selectedDay.offDayList.length})
                </button>
              </div>

              <div className="max-h-[460px] overflow-y-auto divide-y divide-gray-100">
                {rosterTab === 'available' &&
                  (selectedDay.availableList.length === 0 ? (
                    <div className="p-8 text-center text-xs text-gray-400">
                      No employees scheduled to work on this day.
                    </div>
                  ) : (
                    selectedDay.availableList.map((emp) => (
                      <div key={emp.employeeId} className="p-3.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-900 truncate">{emp.name}</p>
                          <p className="text-[11px] text-gray-500 truncate">
                            {emp.employeeCode} • {emp.department || 'General'}
                            {emp.position ? ` (${emp.position})` : ''}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-mono font-semibold shrink-0">
                          <Clock size={11} />
                          {emp.scheduledInTime}-{emp.scheduledOutTime}
                        </span>
                      </div>
                    ))
                  ))}

                {rosterTab === 'leave' &&
                  (selectedDay.onLeaveList.length === 0 ? (
                    <div className="p-8 text-center text-xs text-gray-400">
                      Zero leaves or permissions recorded on this date.
                    </div>
                  ) : (
                    selectedDay.onLeaveList.map((lv) => (
                      <div key={lv.id} className="p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-900 truncate">{lv.name}</p>
                            <p className="text-[11px] text-gray-500">
                              {lv.employeeCode} • {lv.department || 'General'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 flex-wrap justify-end">
                            {lv.isPreallocated && (
                              <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                                Preallocated
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                lv.status === 'PENDING'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-green-100 text-green-700'
                              }`}
                            >
                              {lv.status === 'AUTO_APPROVED' ? 'ACTIVE' : lv.status}
                            </span>
                          </div>
                        </div>

                        <div className="text-xs bg-gray-50 rounded-lg p-2 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-gray-700">
                              {lv.type.replace(/_/g, ' ')}
                            </span>
                            <span className="text-[11px] text-gray-500">
                              {lv.isFullDay ? 'Full Day' : `${lv.startTime || ''}-${lv.endTime || ''}`}
                            </span>
                          </div>
                          {lv.description && <p className="text-gray-600 text-[11px]">{lv.description}</p>}
                        </div>

                        {lv.status === 'PENDING' && (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => reviewLeaveMutation.mutate({ id: lv.id, action: 'APPROVE' })}
                              className="py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1"
                            >
                              <Check size={12} /> Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => reviewLeaveMutation.mutate({ id: lv.id, action: 'REJECT' })}
                              className="py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center justify-center gap-1"
                            >
                              <X size={12} /> Reject
                            </button>
                          </div>
                        )}

                        {lv.isPreallocated && (
                          <button
                            type="button"
                            disabled={removeLeaveMutation.isPending}
                            onClick={() => removeLeaveMutation.mutate(lv.id)}
                            className="text-[11px] text-red-600 hover:underline font-semibold inline-flex items-center gap-1"
                          >
                            <Trash2 size={11} /> Remove preallocated leave
                          </button>
                        )}
                      </div>
                    ))
                  ))}

                {rosterTab === 'off' &&
                  (selectedDay.offDayList.length === 0 ? (
                    <div className="p-8 text-center text-xs text-gray-400">
                      Everyone is scheduled to work on this weekday.
                    </div>
                  ) : (
                    selectedDay.offDayList.map((emp) => (
                      <div key={emp.employeeId} className="p-3.5 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-gray-800">{emp.name}</p>
                          <p className="text-[11px] text-gray-400">
                            {emp.employeeCode} • {emp.department || 'General'}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600 text-[11px] font-medium">
                          Scheduled Off
                        </span>
                      </div>
                    ))
                  ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
