import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import {
  Bell,
  Calendar as CalendarIcon,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Trash2,
} from 'lucide-react';
import { attendanceService } from '../../services/attendance.service';
import { apiGet } from '../../services/api.client';
import { useAuthStore } from '../../store/auth.store';
import { Employee, LeavePermissionRecord, LeaveType } from '../../types';

const LEAVE_TYPES: { value: LeaveType; label: string }[] = [
  { value: 'ANNUAL_LEAVE', label: 'Annual / Planned Leave' },
  { value: 'COMPENSATORY_LEAVE', label: 'Compensatory Off' },
  { value: 'SICK_LEAVE', label: 'Sick Leave' },
  { value: 'EMERGENCY_LEAVE', label: 'Emergency Leave' },
  { value: 'UNPAID_LEAVE', label: 'Unpaid Leave' },
  { value: 'OTHER', label: 'Other Planned Off' },
];

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const JS_WEEKDAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;

function buildCalendarCells(year: number, month: number): Array<string | null> {
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mondayOffset = (firstDay.getUTCDay() + 6) % 7; // Monday = 0 .. Sunday = 6

  const cells: Array<string | null> = [];
  for (let i = 0; i < mondayOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export default function PlannedLeavesPage() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const queryClient = useQueryClient();

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const currentYear = new Date().getFullYear();

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [pickerMode, setPickerMode] = useState<'dates' | 'range'>('dates');
  const [calMonth, setCalMonth] = useState({
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
  });

  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [leaveType, setLeaveType] = useState<LeaveType>('ANNUAL_LEAVE');
  const [description, setDescription] = useState('');
  const [skipNonWorkdays, setSkipNonWorkdays] = useState(true);
  const [listFilter, setListFilter] = useState<'upcoming' | 'all'>('upcoming');

  const { data: employeesData } = useQuery({
    queryKey: ['employees', 'all'],
    queryFn: () => apiGet<Employee[]>('/employees', { limit: 100, isActive: 'true' }),
    enabled: isAdmin,
    staleTime: 60_000,
  });

  const employees = useMemo(() => employeesData ?? [], [employeesData]);

  const targetEmployeeId = isAdmin
    ? selectedEmployeeId || user?.employeeId || employees[0]?.id || ''
    : user?.employeeId || '';

  const targetEmployee = useMemo(() => {
    if (!isAdmin) return user?.employee || null;
    return employees.find((e) => e.id === targetEmployeeId) || user?.employee || null;
  }, [isAdmin, employees, targetEmployeeId, user]);

  const {
    data: preallocatedData,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['preallocated-leaves', targetEmployeeId, selectedYear],
    queryFn: () =>
      attendanceService.getPreallocatedLeaves({
        employeeId: isAdmin && targetEmployeeId ? targetEmployeeId : undefined,
        year: selectedYear,
      }),
    enabled: !!targetEmployeeId,
  });

  const offWeekdays = useMemo(() => {
    const set = new Set<string>();
    targetEmployee?.workSchedules?.forEach((s) => {
      if (!s.isWorkday) set.add(s.weekday);
    });
    return set;
  }, [targetEmployee]);

  const existingDateMap = useMemo(() => {
    const map = new Map<string, LeavePermissionRecord>();
    preallocatedData?.leaves?.forEach((lv) => {
      const key = lv.date.slice(0, 10);
      map.set(key, lv);
    });
    return map;
  }, [preallocatedData]);

  const createMutation = useMutation({
    mutationFn: () =>
      attendanceService.createPreallocatedLeaves({
        ...(pickerMode === 'dates' ? { dates: selectedDates } : { startDate, endDate }),
        type: leaveType,
        description: description.trim() || undefined,
        skipNonWorkdays,
        employeeId: isAdmin && targetEmployeeId ? targetEmployeeId : undefined,
      }),
    onSuccess: (res) => {
      const createdCount = res.created.length;
      const skippedCount = res.skippedDates.length;
      if (skippedCount > 0) {
        toast.success(
          `Scheduled ${createdCount} leave day(s) (${skippedCount} skipped: weekend or already set).`
        );
      } else {
        toast.success(`Scheduled ${createdCount} preallocated leave day(s)!`);
      }
      setSelectedDates([]);
      setDescription('');
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['preallocated-leaves'] }),
        queryClient.invalidateQueries({ queryKey: ['mobile-home'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-leaves'] }),
        queryClient.invalidateQueries({ queryKey: ['strength-calendar'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-daily'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-summary'] }),
      ]);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message || 'Could not schedule preallocated leaves');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => attendanceService.deletePreallocatedLeave(id),
    onSuccess: () => {
      toast.success('Preallocated leave removed');
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['preallocated-leaves'] }),
        queryClient.invalidateQueries({ queryKey: ['mobile-home'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-leaves'] }),
        queryClient.invalidateQueries({ queryKey: ['strength-calendar'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-daily'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-summary'] }),
      ]);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message || 'Could not cancel preallocated leave');
    },
  });

  const calendarCells = useMemo(
    () => buildCalendarCells(calMonth.year, calMonth.month),
    [calMonth.year, calMonth.month]
  );

  const shiftPickerMonth = (delta: number) => {
    setCalMonth((prev) => {
      const d = new Date(Date.UTC(prev.year, prev.month - 1 + delta, 1));
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
    });
  };

  const toggleDate = (dateStr: string) => {
    if (!isAdmin && dateStr < todayStr) return;
    if (existingDateMap.has(dateStr)) {
      toast('Leave is already scheduled on ' + dateStr);
      return;
    }
    setSelectedDates((prev) =>
      prev.includes(dateStr) ? prev.filter((d) => d !== dateStr) : [...prev, dateStr].sort()
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pickerMode === 'dates' && selectedDates.length === 0) {
      toast.error('Tap at least one date on the calendar to preallocate leave');
      return;
    }
    if (pickerMode === 'range' && (!startDate || !endDate || endDate < startDate)) {
      toast.error('Choose a valid start and end date');
      return;
    }
    createMutation.mutate();
  };

  const balance = preallocatedData?.balance;
  const allLeaves = preallocatedData?.leaves ?? [];
  const filteredLeaves = useMemo(() => {
    if (listFilter === 'upcoming') {
      return allLeaves.filter((lv) => lv.date.slice(0, 10) >= todayStr);
    }
    return allLeaves;
  }, [allLeaves, listFilter, todayStr]);

  const telegramLinked = Boolean(targetEmployee?.telegramId);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <CalendarCheck className="text-brand-600" size={24} />
            <span>Preallocated Leaves</span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            Schedule your upcoming leave days in advance. On leave days, the Telegram bot DMs you with your leave details and remaining balance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && employees.length > 0 && (
            <select
              className="input text-xs sm:text-sm py-1.5"
              value={targetEmployeeId}
              onChange={(e) => {
                setSelectedEmployeeId(e.target.value);
                setSelectedDates([]);
              }}
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.employeeCode})
                </option>
              ))}
            </select>
          )}
          <select
            className="input text-xs sm:text-sm py-1.5 w-28"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
          >
            {[currentYear - 1, currentYear, currentYear + 1].map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="card p-4 bg-gradient-to-br from-brand-50 to-sky-50/70 border-brand-200/70">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-700">
            Remaining ({selectedYear})
          </p>
          <p className="text-2xl font-extrabold text-gray-900 mt-1">
            {balance?.annualLeaveQuota !== null && balance?.annualLeaveQuota !== undefined
              ? `${balance.remainingDays} / ${balance.annualLeaveQuota}`
              : 'Unlimited'}
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">
            {balance?.annualLeaveQuota !== null && balance?.annualLeaveQuota !== undefined
              ? 'Days left in annual quota'
              : 'No fixed quota cap set'}
          </p>
        </div>

        <div className="card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
            Allocated ({selectedYear})
          </p>
          <p className="text-2xl font-extrabold text-gray-900 mt-1">
            {balance?.usedDays ?? 0}d
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">Total planned leave days</p>
        </div>

        <div className="card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            Upcoming Scheduled
          </p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">
            {balance?.upcomingDays ?? 0}d
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">Future preallocated days</p>
        </div>

        <div
          className={`card p-4 border ${
            telegramLinked
              ? 'bg-emerald-50/70 border-emerald-200'
              : 'bg-amber-50/70 border-amber-200'
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-600 flex items-center gap-1">
            <Bell size={13} />
            <span>Leave-Day Bot DM</span>
          </p>
          <p
            className={`text-sm font-bold mt-1.5 ${
              telegramLinked ? 'text-emerald-800' : 'text-amber-800'
            }`}
          >
            {telegramLinked ? 'Active on Telegram' : 'Telegram Not Linked'}
          </p>
          <p className="text-[11px] text-gray-600 mt-0.5">
            {telegramLinked
              ? 'Morning DM sent on each leave day'
              : 'Link Telegram ID & tap /start on @Chammandhibot'}
          </p>
        </div>
      </div>

      {isError && (
        <div className="card p-4 bg-red-50 border-red-200 text-red-700 text-sm flex items-center justify-between">
          <span>Could not load your preallocated leaves.</span>
          <button onClick={() => void refetch()} className="underline font-semibold">
            Retry
          </button>
        </div>
      )}

      {/* Main Grid: Picker + Schedule List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Schedule Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-5 card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <CalendarPlus size={18} className="text-brand-600" />
              <span>Set Preallocated Leaves</span>
            </h2>
            <div className="inline-flex rounded-lg bg-gray-100 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setPickerMode('dates')}
                className={`px-2.5 py-1 rounded-md transition ${
                  pickerMode === 'dates' ? 'bg-white text-brand-700 shadow-xs font-semibold' : 'text-gray-600'
                }`}
              >
                Pick Dates
              </button>
              <button
                type="button"
                onClick={() => setPickerMode('range')}
                className={`px-2.5 py-1 rounded-md transition ${
                  pickerMode === 'range' ? 'bg-white text-brand-700 shadow-xs font-semibold' : 'text-gray-600'
                }`}
              >
                Date Range
              </button>
            </div>
          </div>

          {pickerMode === 'dates' ? (
            <div className="border border-gray-200 rounded-xl p-3 bg-gray-50/50 space-y-2.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => shiftPickerMonth(-1)}
                  className="p-1.5 rounded-lg hover:bg-white border border-transparent hover:border-gray-200"
                  aria-label="Previous month"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="text-sm font-bold text-gray-800">
                  {format(new Date(calMonth.year, calMonth.month - 1, 1), 'MMMM yyyy')}
                </span>
                <button
                  type="button"
                  onClick={() => shiftPickerMonth(1)}
                  className="p-1.5 rounded-lg hover:bg-white border border-transparent hover:border-gray-200"
                  aria-label="Next month"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center">
                {WEEKDAY_HEADERS.map((w) => (
                  <div key={w} className="text-[11px] font-semibold text-gray-400 py-1">
                    {w}
                  </div>
                ))}
                {calendarCells.map((cellDate, idx) => {
                  if (!cellDate) return <div key={`empty-${idx}`} />;
                  const dayNum = Number(cellDate.slice(8, 10));
                  const isPast = !isAdmin && cellDate < todayStr;
                  const alreadyScheduled = existingDateMap.has(cellDate);
                  const isSelected = selectedDates.includes(cellDate);
                  const weekdayName = JS_WEEKDAYS[new Date(`${cellDate}T00:00:00Z`).getUTCDay()];
                  const isOffDay = offWeekdays.has(weekdayName);

                  return (
                    <button
                      key={cellDate}
                      type="button"
                      disabled={isPast}
                      onClick={() => toggleDate(cellDate)}
                      title={
                        alreadyScheduled
                          ? 'Already scheduled'
                          : isOffDay
                          ? 'Scheduled off-day'
                          : cellDate
                      }
                      className={`h-9 rounded-lg text-xs font-semibold transition flex flex-col items-center justify-center relative ${
                        alreadyScheduled
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : isSelected
                          ? 'bg-brand-600 text-white shadow-sm'
                          : isPast
                          ? 'text-gray-300 cursor-not-allowed'
                          : isOffDay
                          ? 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                          : 'bg-white text-gray-700 hover:bg-brand-50 border border-gray-200'
                      }`}
                    >
                      <span>{dayNum}</span>
                      {cellDate === todayStr && !isSelected && (
                        <span className="w-1 h-1 rounded-full bg-brand-600 absolute bottom-1" />
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedDates.length > 0 && (
                <div className="pt-1 flex flex-wrap items-center gap-1.5">
                  {selectedDates.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleDate(d)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-100 text-brand-800 text-[11px] font-semibold hover:bg-brand-200"
                    >
                      <span>{d}</span>
                      <span aria-hidden>×</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">From Date</label>
                <input
                  type="date"
                  min={isAdmin ? undefined : todayStr}
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (endDate < e.target.value) setEndDate(e.target.value);
                  }}
                  className="input text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">To Date</label>
                <input
                  type="date"
                  min={startDate || (isAdmin ? undefined : todayStr)}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="input text-sm"
                  required
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Leave Type</label>
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as LeaveType)}
              className="input text-sm"
            >
              {LEAVE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs text-gray-700 bg-gray-50 p-2.5 rounded-lg border border-gray-200 cursor-pointer">
            <input
              type="checkbox"
              checked={skipNonWorkdays}
              onChange={(e) => setSkipNonWorkdays(e.target.checked)}
              className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500"
            />
            <span>Automatically skip weekends / scheduled off-days</span>
          </label>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Note / Reason (Optional)
            </label>
            <input
              type="text"
              maxLength={200}
              placeholder="e.g. Planned vacation, family function..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={createMutation.isPending}
            className="btn-primary w-full py-2.5 flex items-center justify-center gap-2 font-semibold"
          >
            <CalendarPlus size={16} />
            <span>
              {createMutation.isPending
                ? 'Saving Preallocated Leaves...'
                : pickerMode === 'dates'
                ? `Save Preallocated Leave (${selectedDates.length})`
                : 'Save Date Range Leave'}
            </span>
          </button>

          <div className="flex items-start gap-2 text-[11px] text-gray-500 bg-sky-50/70 border border-sky-200/70 rounded-lg p-2.5">
            <Info size={14} className="text-sky-600 shrink-0 mt-0.5" />
            <span>
              Preallocated leaves take effect immediately, update team strength on the Admin calendar, and trigger a morning Telegram DM to you with your remaining leave balance.
            </span>
          </div>
        </form>

        {/* Right: Scheduled Leaves Registry */}
        <div className="lg:col-span-7 card p-0 overflow-hidden flex flex-col">
          <div className="p-4 border-b border-gray-100 bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-gray-900">
                Scheduled Preallocated Leaves
              </h2>
              <p className="text-xs text-gray-500">
                {targetEmployee ? `${targetEmployee.name} (${targetEmployee.employeeCode})` : 'Your planned leave dates'}
              </p>
            </div>
            <div className="inline-flex rounded-lg bg-white border border-gray-200 p-0.5 text-xs font-medium self-start">
              <button
                type="button"
                onClick={() => setListFilter('upcoming')}
                className={`px-3 py-1 rounded-md transition ${
                  listFilter === 'upcoming'
                    ? 'bg-brand-600 text-white font-semibold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Upcoming
              </button>
              <button
                type="button"
                onClick={() => setListFilter('all')}
                className={`px-3 py-1 rounded-md transition ${
                  listFilter === 'all'
                    ? 'bg-brand-600 text-white font-semibold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                All ({selectedYear})
              </button>
            </div>
          </div>

          {isLoading ? (
            <div className="py-16 text-center text-sm text-gray-400">Loading preallocated leaves...</div>
          ) : filteredLeaves.length === 0 ? (
            <div className="py-16 px-6 text-center text-gray-400 space-y-2">
              <CalendarIcon size={32} className="mx-auto text-gray-300" />
              <p className="text-sm font-medium text-gray-500">
                No {listFilter === 'upcoming' ? 'upcoming ' : ''}preallocated leaves for {selectedYear}.
              </p>
              <p className="text-xs">
                Use the calendar or date range form to preallocate your planned leave days.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filteredLeaves.map((item) => {
                const ymd = item.date.slice(0, 10);
                const dateDisplay = format(new Date(`${ymd}T00:00:00`), 'EEE, MMM d, yyyy');
                const canCancel = isAdmin || ymd >= todayStr;
                const isToday = ymd === todayStr;

                return (
                  <div
                    key={item.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-gray-50/70 transition"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-gray-900">{dateDisplay}</span>
                        {isToday && (
                          <span className="px-2 py-0.5 rounded-full bg-brand-100 text-brand-700 text-[11px] font-bold">
                            Today
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[11px] font-semibold">
                          {item.type.replace(/_/g, ' ')}
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-xs text-gray-600 truncate">{item.description}</p>
                      )}
                      <div className="flex items-center gap-2 text-[11px]">
                        {item.leaveDmSentAt ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 size={12} />
                            DM sent {format(new Date(item.leaveDmSentAt), 'MMM d, HH:mm')}
                          </span>
                        ) : ymd >= todayStr ? (
                          <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
                            <Clock size={12} />
                            Bot DM scheduled for {isToday ? 'today' : ymd} (08:00 AM+)
                          </span>
                        ) : (
                          <span className="text-gray-400">Past preallocated leave</span>
                        )}
                      </div>
                    </div>

                    {canCancel && (
                      <button
                        type="button"
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(item.id)}
                        className="self-start sm:self-center px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold flex items-center gap-1.5 transition shrink-0"
                      >
                        <Trash2 size={13} />
                        <span>Cancel Leave</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
