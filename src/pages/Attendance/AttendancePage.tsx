import { useQuery } from '@tanstack/react-query';
import { useState, useMemo } from 'react';
import { format, startOfMonth, subDays } from 'date-fns';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { attendanceService, reportsService } from '../../services/attendance.service';
import { apiGet, PaginationMeta } from '../../services/api.client';
import { formatMinutes, formatTime } from '../../utils/format';
import { useAuthStore } from '../../store/auth.store';
import {
  Calendar,
  Clock,
  MessageSquare,
  ShieldCheck,
  User,
  CheckCircle,
  AlertTriangle,
  Zap,
  Flame,
  Target,
  Activity,
  FileSpreadsheet,
  PlusCircle,
  Check,
  X,
  FileText,
  CalendarPlus,
  Pencil,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  Employee,
  LeavePermissionRecord,
  TelegramMessageItem,
  AttendanceRecord,
  AttendanceEvent,
  LivePresenceItem,
  RegularizationRequest,
  PunctualityStats,
  MobileHomeResponse,
} from '../../types';
import { SetUserHoursModal } from '../../components/SetUserHoursModal';
import { RequestRegularizationModal } from '../../components/RequestRegularizationModal';
import { RequestLeaveModal } from '../../components/RequestLeaveModal';
import { EditAttendanceModal } from '../../components/EditAttendanceModal';
import { EditEventModal } from '../../components/EditEventModal';
import { AttendanceRemarkModal } from '../../components/AttendanceRemarkModal';
import {
  CheckInPointCell,
  CheckOutPointCell,
  OverallSummaryCell,
  RemarkButton,
} from '../../components/AttendanceMetricCells';
import { MobilePunchCard } from '../../components/MobilePunchCard';
import { resolveEndpointMetrics } from '../../utils/attendanceMetrics';

type TabType = 'daily' | 'user-wise' | 'presence' | 'regularizations' | 'leaves' | 'events' | 'messages';

export default function AttendancePage() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const isEmployee = !isAdmin;
  const loggedInEmployeeId = user?.employeeId;

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const monthStartStr = format(startOfMonth(new Date()), 'yyyy-MM-dd');

  const [activeTab, setActiveTab] = useState<TabType>('user-wise');
  const [date, setDate] = useState(todayStr);
  const [showHoursModal, setShowHoursModal] = useState(false);
  const [showRegularizeModal, setShowRegularizeModal] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [remarkRecord, setRemarkRecord] = useState<AttendanceRecord | null>(null);
  const [editingEvent, setEditingEvent] = useState<(AttendanceEvent & { employee?: { name: string; employeeCode: string } }) | null>(null);
  const [downloadingPayroll, setDownloadingPayroll] = useState(false);

  // User-wise filter & pagination states (default: Month start to Today, newest/today on top)
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [userStartDate, setUserStartDate] = useState<string>(monthStartStr);
  const [userEndDate, setUserEndDate] = useState<string>(todayStr);
  const [userPage, setUserPage] = useState<number>(1);
  const [userPageSize, setUserPageSize] = useState<number>(10);

  // 0. Fetch all employees for admin selector
  const { data: employeesData } = useQuery({
    queryKey: ['employees', 'all'],
    queryFn: () => apiGet<{ data: Employee[] }>('/employees', { limit: 100 }),
    staleTime: 60_000,
    enabled: isAdmin,
  });

  const employees: Employee[] = useMemo(() => {
    return (employeesData as unknown as Employee[]) ?? [];
  }, [employeesData]);

  // Set default selected employee:
  // For User Side (isEmployee): ALWAYS strictly lock to the logged-in employee ID!
  // For Admin Side (isAdmin): default to selected, or admin's employee ID, or first employee in list
  const currentEmployeeId = isEmployee
    ? (loggedInEmployeeId || '')
    : (selectedEmployeeId || loggedInEmployeeId || (employees.length > 0 ? employees[0].id : ''));

  const activeEmployee = useMemo(() => {
    if (isEmployee && user?.employee) {
      return (user.employee as unknown as Employee);
    }
    return employees.find((e) => e.id === currentEmployeeId);
  }, [employees, currentEmployeeId, isEmployee, user]);

  // 1. Daily attendance records
  const {
    data: records,
    isLoading: recordsLoading,
    isError: recordsError,
    refetch: refetchDaily,
  } = useQuery({
    queryKey: ['attendance-daily', date],
    queryFn: () => attendanceService.getDaily(date),
    enabled: activeTab === 'daily',
  });

  // 2. User-wise attendance history (paginated, future dates hidden, current day first)
  const {
    data: userRecordsPage,
    isLoading: userRecordsLoading,
    isError: userRecordsError,
    refetch: refetchUserRecords,
  } = useQuery<{ data: AttendanceRecord[]; pagination: PaginationMeta }>({
    queryKey: ['attendance-employee', currentEmployeeId, userStartDate, userEndDate, userPage, userPageSize],
    queryFn: () =>
      attendanceService.getEmployeeHistoryPaginated(currentEmployeeId, {
        startDate: userStartDate || undefined,
        endDate: userEndDate || todayStr,
        page: userPage,
        limit: userPageSize,
        includeFuture: false,
      }),
    enabled: activeTab === 'user-wise' && !!currentEmployeeId,
  });

  // 3. User-wise attendance events (raw check-ins/check-outs for this user)
  const {
    data: userEvents,
    isLoading: userEventsLoading,
    refetch: refetchUserEvents,
  } = useQuery({
    queryKey: ['attendance-employee-events', currentEmployeeId],
    queryFn: () => attendanceService.getEmployeeEvents(currentEmployeeId),
    enabled: activeTab === 'user-wise' && !!currentEmployeeId,
  });

  // 4. Leaves & Permissions
  const {
    data: leaves,
    isLoading: leavesLoading,
    isError: leavesError,
    refetch: refetchLeaves,
  } = useQuery<LeavePermissionRecord[]>({
    queryKey: ['attendance-leaves'],
    queryFn: () => attendanceService.getLeaves(),
    enabled: activeTab === 'leaves',
  });

  // 5. All Attendance Events
  const {
    data: events,
    isLoading: eventsLoading,
    isError: eventsError,
    refetch: refetchEvents,
  } = useQuery({
    queryKey: ['attendance-all-events', date],
    queryFn: () => attendanceService.getAllEvents({ date }),
    enabled: activeTab === 'events',
  });

  // 6. Telegram Messages
  const {
    data: telegramMessages,
    isLoading: messagesLoading,
    isError: messagesError,
    refetch: refetchMessages,
  } = useQuery<TelegramMessageItem[]>({
    queryKey: ['attendance-telegram-messages'],
    queryFn: () => attendanceService.getTelegramMessages(),
    enabled: activeTab === 'messages',
  });

  // 7. Punctuality & Streaks
  const { data: punctualityData } = useQuery<PunctualityStats>({
    queryKey: ['attendance-punctuality', currentEmployeeId],
    queryFn: () => attendanceService.getPunctualityStats(currentEmployeeId),
    enabled: !!currentEmployeeId,
  });

  // 8. Live Presence (Auto-refresh every 15s)
  const {
    data: presenceData,
    isLoading: presenceLoading,
    refetch: refetchPresence,
  } = useQuery<LivePresenceItem[]>({
    queryKey: ['attendance-live-presence'],
    queryFn: () => attendanceService.getLivePresence(),
    enabled: activeTab === 'presence' || isAdmin,
    refetchInterval: 15_000,
  });

  // 9. Regularization Requests
  const {
    data: regularizationsData,
    isLoading: regLoading,
    refetch: refetchRegularizations,
  } = useQuery<RegularizationRequest[]>({
    queryKey: ['attendance-regularizations', isEmployee ? currentEmployeeId : 'all'],
    queryFn: () => attendanceService.getRegularizations(),
    enabled: activeTab === 'regularizations',
  });

  // 10. Mobile Home / Quick Punch status for selected or logged-in user
  const { data: mobileHome, refetch: refetchMobileHome } = useQuery<MobileHomeResponse>({
    queryKey: ['mobile-home', currentEmployeeId],
    queryFn: () => attendanceService.getMobileHome(isAdmin ? currentEmployeeId : undefined),
    enabled: activeTab === 'user-wise' && !!currentEmployeeId,
    refetchInterval: 30_000,
  });

  const handleReviewRegularization = async (id: string, action: 'APPROVE' | 'REJECT') => {
    try {
      await attendanceService.reviewRegularization(id, action);
      refetchRegularizations();
      refetchDaily();
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || 'Failed to review request');
    }
  };

  const handleReviewLeave = async (id: string, action: 'APPROVE' | 'REJECT') => {
    try {
      await attendanceService.reviewLeave(id, action);
      refetchLeaves();
      refetchDaily();
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || 'Failed to review leave request');
    }
  };

  const handleDownloadPayroll = async () => {
    setDownloadingPayroll(true);
    try {
      const now = new Date();
      await reportsService.downloadPayrollExcel(now.getFullYear(), now.getMonth() + 1);
    } catch (err: any) {
      alert('Failed to download payroll summary: ' + (err?.message || 'Error'));
    } finally {
      setDownloadingPayroll(false);
    }
  };

  const recordList = (records as any) ?? [];
  const userPagination: PaginationMeta | undefined = userRecordsPage?.pagination;
  const userRecordList: AttendanceRecord[] = useMemo(() => {
    const raw = userRecordsPage?.data ?? [];
    return raw
      .filter((r) => (r.date ? r.date.slice(0, 10) <= todayStr : true))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [userRecordsPage, todayStr]);
  const userEventList = (userEvents as any) ?? [];
  const rawLeaveList = (leaves as any) ?? [];
  const leaveList = isEmployee
    ? rawLeaveList.filter((l: any) => l.employeeId === currentEmployeeId)
    : rawLeaveList;
  const eventList = (events as any) ?? [];
  const messageList = (telegramMessages as any) ?? [];

  // Summary statistics for selected user
  const userStats = useMemo(() => {
    let presentCount = 0;
    let leaveCount = 0;
    let absentCount = 0;
    let totalWorkingMinutes = 0;
    let totalLateMinutes = 0;
    let lateOccurrences = 0;
    let totalOvertimeMinutes = 0;

    userRecordList.forEach((r) => {
      if (r.status === 'PRESENT') presentCount++;
      if (r.status === 'LEAVE' || r.status === 'PERMISSION') leaveCount++;
      if (r.status === 'ABSENT') absentCount++;
      if (r.workingMinutes) totalWorkingMinutes += r.workingMinutes;
      const metrics = resolveEndpointMetrics(r, activeEmployee?.workSchedules);
      if (metrics.inStatus === 'LATE' && metrics.lateInMinutes > 0) {
        totalLateMinutes += metrics.lateInMinutes;
        lateOccurrences++;
      } else if (r.lateMinutes > 0) {
        totalLateMinutes += r.lateMinutes;
        lateOccurrences++;
      }
      const ot = metrics.lateOutMinutes > 0 ? metrics.lateOutMinutes : r.overtimeMinutes ?? 0;
      if (ot > 0) {
        totalOvertimeMinutes += ot;
      }
    });

    const totalDays = userRecordList.length;
    const presentRate = totalDays > 0 ? Math.round((presentCount / totalDays) * 100) : 0;

    return {
      totalDays,
      presentCount,
      leaveCount,
      absentCount,
      presentRate,
      totalWorkingMinutes,
      totalLateMinutes,
      lateOccurrences,
      totalOvertimeMinutes,
    };
  }, [userRecordList, activeEmployee?.workSchedules]);

  // Extract regular schedule summary for selected user
  const regularScheduleSummary = useMemo(() => {
    if (!activeEmployee || !activeEmployee.workSchedules) return 'Schedule not set';
    const workday = activeEmployee.workSchedules.find((s) => s.isWorkday);
    if (!workday) return 'No active workdays';
    const workdaysCount = activeEmployee.workSchedules.filter((s) => s.isWorkday).length;
    return `${workday.scheduledInTime} - ${workday.scheduledOutTime} (${workdaysCount} days/week, ${workday.graceMinutes}m grace)`;
  }, [activeEmployee]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
            {isEmployee ? 'My Attendance & Timesheet' : 'Admin Attendance Center'}
          </h1>
          <p className="text-xs sm:text-sm text-gray-500">
            {isEmployee
              ? 'View your personal attendance history, hours worked, and work schedule'
              : 'View and manage attendance across all employees, daily logs, and leaves'}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <button
            onClick={() => setShowRegularizeModal(true)}
            className="btn-secondary text-xs py-2 px-3 flex items-center justify-center gap-1.5 shadow-sm bg-white border border-gray-300 hover:bg-gray-50 text-gray-700"
          >
            <PlusCircle size={14} className="text-blue-600 shrink-0" />
            <span className="truncate">Regularize</span>
          </button>

          <button
            onClick={() => setShowLeaveModal(true)}
            className="btn-secondary text-xs py-2 px-3 flex items-center justify-center gap-1.5 shadow-sm bg-white border border-gray-300 hover:bg-gray-50 text-gray-700"
          >
            <CalendarPlus size={14} className="text-emerald-600 shrink-0" />
            <span className="truncate">Apply Leave</span>
          </button>

          <button
            onClick={() => setShowHoursModal(true)}
            className="btn-primary text-xs py-2 px-3.5 flex items-center justify-center gap-1.5 shadow-sm bg-brand-700 hover:bg-brand-800"
          >
            <Clock size={14} className="shrink-0" />
            <span className="truncate">Set Usual Hours</span>
          </button>

          {!isEmployee && (
            <button
              onClick={handleDownloadPayroll}
              disabled={downloadingPayroll}
              className="btn-secondary text-xs py-2 px-3 flex items-center justify-center gap-1.5 shadow-sm bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 text-emerald-800 font-semibold"
            >
              <FileSpreadsheet size={14} className="text-emerald-600 shrink-0" />
              <span className="truncate">{downloadingPayroll ? 'Exporting...' : 'Export Payroll'}</span>
            </button>
          )}

          {activeTab === 'daily' && (
            <div className="col-span-2 flex items-center gap-2">
              <span className="text-xs text-gray-500 font-medium shrink-0">Date:</span>
              <input
                type="date"
                className="input w-full sm:w-auto text-sm"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          )}
        </div>
      </div>

      {/* Primary Navigation Tabs */}
      <div className="flex border-b border-gray-200 gap-1 sm:gap-2 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
        <button
          onClick={() => setActiveTab('user-wise')}
          className={`flex items-center gap-2 pb-3 px-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'user-wise'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <User size={16} />
          {isEmployee ? 'My Attendance & Schedule' : 'User-Wise Attendance'}
        </button>

        {!isEmployee && (
          <>
            <button
              onClick={() => setActiveTab('presence')}
              className={`flex items-center gap-2 pb-3 px-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'presence'
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              <Activity size={16} className="text-emerald-500" />
              Live Presence
            </button>

            <button
              onClick={() => setActiveTab('daily')}
              className={`flex items-center gap-2 pb-3 px-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'daily'
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              <Calendar size={16} />
              Daily Attendance
            </button>
          </>
        )}

        <button
          onClick={() => setActiveTab('regularizations')}
          className={`flex items-center gap-2 pb-3 px-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'regularizations'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <FileText size={16} />
          Regularizations
          {((regularizationsData as any)?.length > 0) && (
            <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full font-semibold">
              {(regularizationsData as any).length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('leaves')}
          className={`flex items-center gap-2 pb-3 px-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'leaves'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <ShieldCheck size={16} />
          {isEmployee ? 'My Leaves & Permissions' : 'Leaves & Permissions'}
          {leaveList.length > 0 && (
            <span className="bg-amber-100 text-amber-800 text-xs px-2 py-0.5 rounded-full font-semibold">
              {leaveList.length}
            </span>
          )}
        </button>

        {!isEmployee && (
          <>
            <button
              onClick={() => setActiveTab('events')}
              className={`flex items-center gap-2 pb-3 px-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'events'
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              <Clock size={16} />
              Attendance Events
            </button>

            <button
              onClick={() => setActiveTab('messages')}
              className={`flex items-center gap-2 pb-3 px-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'messages'
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              <MessageSquare size={16} />
              Telegram Group Messages
            </button>
          </>
        )}
      </div>

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 1: USER-WISE ATTENDANCE VIEW
         ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'user-wise' && (
        <div className="space-y-5 sm:space-y-6">
          {/* Phone / Web 1-Tap Quick Punch Card (Employee View) */}
          {isEmployee && (
            <MobilePunchCard
              employeeId={currentEmployeeId || undefined}
              employeeName={activeEmployee?.name || user?.name}
              employeeCode={activeEmployee?.employeeCode}
              presenceStatus={mobileHome?.presenceStatus || 'NOT_IN_YET'}
              todayRecord={mobileHome?.todayRecord || null}
              usualTimeIn={user?.usualTimeIn}
              usualTimeOut={user?.usualTimeOut}
              onPunched={() => {
                void refetchMobileHome();
                void refetchUserRecords();
              }}
              onOpenHours={() => setShowHoursModal(true)}
              onOpenRegularize={() => setShowRegularizeModal(true)}
              onOpenLeave={() => setShowLeaveModal(true)}
            />
          )}

          {/* Punctuality & Streak Gamification Card */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-gradient-to-br from-amber-500/10 to-orange-500/10 border border-amber-200/60 rounded-xl p-3 sm:p-3.5 flex items-center gap-2.5 sm:gap-3">
              <div className="p-2 sm:p-2.5 rounded-lg bg-amber-500 text-white shadow-sm shrink-0">
                <Flame size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold text-amber-800 uppercase tracking-wider truncate">On-Time Streak</p>
                <p className="text-lg sm:text-xl font-extrabold text-gray-900 mt-0.5">
                  {punctualityData?.currentStreak || 0} <span className="text-xs font-semibold text-gray-500">days</span>
                </p>
              </div>
            </div>

            <div className="bg-gradient-to-br from-emerald-500/10 to-teal-500/10 border border-emerald-200/60 rounded-xl p-3 sm:p-3.5 flex items-center gap-2.5 sm:gap-3">
              <div className="p-2 sm:p-2.5 rounded-lg bg-emerald-600 text-white shadow-sm shrink-0">
                <Target size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold text-emerald-800 uppercase tracking-wider truncate">Punctuality Rate</p>
                <p className="text-lg sm:text-xl font-extrabold text-gray-900 mt-0.5">
                  {punctualityData?.onTimePercent ?? 100}%
                </p>
              </div>
            </div>

            <div className="bg-gradient-to-br from-blue-500/10 to-indigo-500/10 border border-blue-200/60 rounded-xl p-3 sm:p-3.5 flex items-center gap-2.5 sm:gap-3">
              <div className="p-2 sm:p-2.5 rounded-lg bg-blue-600 text-white shadow-sm shrink-0">
                <Clock size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold text-blue-800 uppercase tracking-wider truncate">Overtime</p>
                <p className="text-lg sm:text-xl font-extrabold text-gray-900 mt-0.5 truncate">
                  {formatMinutes(punctualityData?.totalOvertimeMinutes || 0)}
                </p>
              </div>
            </div>

            <div className="bg-gradient-to-br from-purple-500/10 to-pink-500/10 border border-purple-200/60 rounded-xl p-3 sm:p-3.5 flex items-center gap-2.5 sm:gap-3">
              <div className="p-2 sm:p-2.5 rounded-lg bg-purple-600 text-white shadow-sm shrink-0">
                <Zap size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold text-purple-800 uppercase tracking-wider truncate">Target</p>
                <p className="text-xs sm:text-sm font-bold text-gray-900 mt-0.5 truncate">
                  {user?.usualTimeIn || '09:00'} - {user?.usualTimeOut || '18:00'}
                </p>
              </div>
            </div>
          </div>
          {/* Employee Selector Bar */}
          <div className="card bg-white p-4">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex-1 w-full md:w-auto">
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1.5">
                  {isEmployee ? 'Your Employee Profile' : 'Select Employee (User-Wise View)'}
                </label>
                <div className="flex items-center gap-2">
                  {isEmployee ? (
                    <div className="flex items-center gap-3 py-1">
                      <div className="w-9 h-9 rounded-full bg-brand-700 text-white flex items-center justify-center font-bold text-sm shadow-sm">
                        {activeEmployee?.name?.charAt(0).toUpperCase() || user?.name?.charAt(0).toUpperCase() || 'U'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-base font-bold text-gray-900">
                            {activeEmployee?.name || user?.name}
                          </span>
                          <span className="text-xs font-semibold text-brand-700 bg-brand-50 px-2 py-0.5 rounded border border-brand-200">
                            {activeEmployee?.employeeCode || 'EMP'}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {activeEmployee?.department ? `${activeEmployee.department} • ` : ''}
                          {activeEmployee?.telegramId ? `Telegram: ${activeEmployee.telegramId}` : ''}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <select
                      className="input text-sm font-medium py-2"
                      value={currentEmployeeId}
                      onChange={(e) => {
                        setSelectedEmployeeId(e.target.value);
                        setUserPage(1);
                      }}
                    >
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} ({emp.employeeCode}) {emp.department ? `• ${emp.department}` : ''} {emp.telegramId ? `• TG: ${emp.telegramId}` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Date range filters + Quick Presets */}
              <div className="flex flex-col gap-2 w-full md:w-auto">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setUserStartDate(format(subDays(new Date(), 6), 'yyyy-MM-dd'));
                      setUserEndDate(todayStr);
                      setUserPage(1);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-brand-50 text-[11px] font-semibold text-gray-700 hover:text-brand-700 transition"
                  >
                    Last 7 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserStartDate(monthStartStr);
                      setUserEndDate(todayStr);
                      setUserPage(1);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-brand-50 text-[11px] font-semibold text-gray-700 hover:text-brand-700 transition"
                  >
                    This Month
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserStartDate(format(subDays(new Date(), 29), 'yyyy-MM-dd'));
                      setUserEndDate(todayStr);
                      setUserPage(1);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-brand-50 text-[11px] font-semibold text-gray-700 hover:text-brand-700 transition"
                  >
                    Last 30 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserStartDate('');
                      setUserEndDate(todayStr);
                      setUserPage(1);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-brand-50 text-[11px] font-semibold text-gray-700 hover:text-brand-700 transition"
                  >
                    All Past
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:flex items-center gap-2">
                  <div>
                    <label className="block text-[11px] text-gray-500 mb-1">From Date</label>
                    <input
                      type="date"
                      max={userEndDate || todayStr}
                      className="input text-xs py-1.5"
                      value={userStartDate}
                      onChange={(e) => {
                        setUserStartDate(e.target.value);
                        setUserPage(1);
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-gray-500 mb-1">To Date</label>
                    <input
                      type="date"
                      min={userStartDate || undefined}
                      max={todayStr}
                      className="input text-xs py-1.5"
                      value={userEndDate}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        setUserEndDate(nextVal && nextVal > todayStr ? todayStr : nextVal);
                        setUserPage(1);
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Active Employee Banner & Details */}
          {activeEmployee && (
            <div className="bg-gradient-to-r from-brand-900 to-brand-800 text-white rounded-xl p-5 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-white/10 flex items-center justify-center text-xl font-bold border border-white/20">
                    {activeEmployee.name.charAt(0)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold">{activeEmployee.name}</h2>
                      <span className="text-xs font-mono bg-white/20 px-2 py-0.5 rounded">
                        {activeEmployee.employeeCode}
                      </span>
                    </div>
                    <p className="text-xs text-brand-200 mt-1">
                      {activeEmployee.department || 'General'} • {activeEmployee.position || 'Employee'} •{' '}
                      {activeEmployee.telegramUsername ? `@${activeEmployee.telegramUsername}` : `Telegram ID: ${activeEmployee.telegramId || 'None'}`}
                    </p>
                  </div>
                </div>

                <div className="text-left sm:text-right bg-black/20 p-3 rounded-lg border border-white/10 flex flex-col sm:items-end gap-2">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider text-brand-200 block">
                      Usual Schedule (User DB)
                    </span>
                    <span className="text-sm font-semibold font-mono text-white">
                      {user?.usualTimeIn && user?.usualTimeOut
                        ? `${user.usualTimeIn} - ${user.usualTimeOut} (${user.graceMinutes ?? 5}m grace)`
                        : regularScheduleSummary}
                    </span>
                  </div>
                  <button
                    onClick={() => setShowHoursModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/20 hover:bg-white/30 text-white rounded-md text-xs font-semibold transition-all border border-white/30"
                  >
                    <Clock size={13} />
                    <span>Change My Hours</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Employee Aggregate Stats */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="card p-4">
              <span className="text-xs text-gray-500 font-medium block">Days Logged</span>
              <span className="text-xl font-bold text-gray-900 mt-1 block">
                {userStats.totalDays}
              </span>
            </div>
            <div className="card p-4">
              <span className="text-xs text-gray-500 font-medium block">Present Days</span>
              <span className="text-xl font-bold text-green-600 mt-1 block flex items-center gap-1">
                <CheckCircle size={18} /> {userStats.presentCount}
              </span>
            </div>
            <div className="card p-4">
              <span className="text-xs text-gray-500 font-medium block">Leaves / Off</span>
              <span className="text-xl font-bold text-amber-600 mt-1 block flex items-center gap-1">
                <ShieldCheck size={18} /> {userStats.leaveCount}
              </span>
            </div>
            <div className="card p-4">
              <span className="text-xs text-gray-500 font-medium block">Total Working Time</span>
              <span className="text-xl font-bold text-brand-600 mt-1 block">
                {formatMinutes(userStats.totalWorkingMinutes)}
              </span>
            </div>
            <div className="card p-4">
              <span className="text-xs text-gray-500 font-medium block">Late Arrivals</span>
              <span className="text-xl font-bold text-red-600 mt-1 block flex items-center gap-1">
                <AlertTriangle size={18} /> {userStats.lateOccurrences}{' '}
                <span className="text-xs text-gray-400 font-normal">({userStats.totalLateMinutes}m)</span>
              </span>
            </div>
            <div className="card p-4">
              <span className="text-xs text-gray-500 font-medium block">Overtime</span>
              <span className="text-xl font-bold text-purple-600 mt-1 block flex items-center gap-1">
                <Zap size={18} /> {formatMinutes(userStats.totalOvertimeMinutes)}
              </span>
            </div>
          </div>

          {/* Full Attendance History for Selected Employee */}
          <div className="card p-0 overflow-hidden">
            <div className="p-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">
                  Attendance Records History for {activeEmployee?.name || 'Selected User'}
                </h3>
                <p className="text-xs text-gray-500">
                  Separate IN / OUT timing analysis, overall shift summary, and remarks (today on top, future dates hidden)
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {userPagination && (
                  <span className="text-xs text-gray-600 bg-gray-100 px-2.5 py-1 rounded-full font-medium">
                    {userPagination.total} {userPagination.total === 1 ? 'record' : 'records'}
                  </span>
                )}
                <button
                  onClick={() => void refetchUserRecords()}
                  className="text-xs text-brand-600 hover:underline font-medium"
                >
                  Refresh Data
                </button>
              </div>
            </div>

            {userRecordsError && (
              <div className="p-4 bg-red-50 text-red-700 text-sm flex justify-between items-center">
                <span>Failed to load user attendance history.</span>
                <button className="underline font-medium" onClick={() => void refetchUserRecords()}>
                  Retry
                </button>
              </div>
            )}

            {userRecordsLoading ? (
              <div className="text-center py-16 text-gray-400">Loading user attendance...</div>
            ) : userRecordList.length === 0 ? (
              <div className="text-center py-16 text-gray-400">
                No attendance records found for this employee yet.
              </div>
            ) : (
              <>
                {/* Mobile Record Cards (< md) */}
                <div className="md:hidden divide-y divide-gray-100">
                  {userRecordList.map((r) => {
                    const dateStr = r.date ? r.date.slice(0, 10) : format(new Date(r.date), 'yyyy-MM-dd');
                    const recordDate = new Date(`${dateStr}T00:00:00`);
                    const isToday = dateStr === todayStr;
                    return (
                      <div key={r.id} className={`p-4 space-y-2.5 ${isToday ? 'bg-brand-50/30' : ''}`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-xs font-bold text-gray-900">{dateStr}</span>
                            {isToday && (
                              <span className="px-1.5 py-0.5 rounded bg-brand-100 text-brand-700 text-[10px] font-bold uppercase tracking-wide">
                                Today
                              </span>
                            )}
                            <span className="text-xs text-gray-500 truncate">{format(recordDate, 'EEEE')}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <StatusBadge status={r.status} />
                            <RemarkButton record={r} canEdit={isAdmin} onClick={() => setRemarkRecord(r)} />
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setEditingRecord(r)}
                                className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-brand-50 hover:text-brand-700 hover:border-brand-300 transition"
                                aria-label={`Edit attendance on ${dateStr}`}
                              >
                                <Pencil size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-xs bg-gray-50 p-2.5 rounded-lg">
                          <div>
                            <span className="text-gray-400 block mb-1">First IN</span>
                            <CheckInPointCell record={r} schedules={activeEmployee?.workSchedules} />
                          </div>
                          <div>
                            <span className="text-gray-400 block mb-1">Last OUT</span>
                            <CheckOutPointCell record={r} schedules={activeEmployee?.workSchedules} />
                          </div>
                          <div>
                            <span className="text-gray-400 block mb-1">Overall</span>
                            <OverallSummaryCell record={r} schedules={activeEmployee?.workSchedules} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      {['Date', 'Day', 'Status', 'First IN', 'Last OUT', 'Overall', 'Remark', ...(isAdmin ? ['Edit'] : [])].map(
                        (h) => (
                          <th
                            key={h}
                            className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider"
                          >
                            {h}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {userRecordList.map((r) => {
                      const dateStr = r.date ? r.date.slice(0, 10) : format(new Date(r.date), 'yyyy-MM-dd');
                      const recordDate = new Date(`${dateStr}T00:00:00`);
                      const dayName = format(recordDate, 'EEEE');
                      const isToday = dateStr === todayStr;

                      return (
                        <tr key={r.id} className={isToday ? 'bg-brand-50/40 hover:bg-brand-50/70' : 'hover:bg-gray-50'}>
                          <td className="py-3 px-4 font-mono text-xs font-medium text-gray-900 whitespace-nowrap">
                            <span>{dateStr}</span>
                            {isToday && (
                              <span className="ml-2 px-1.5 py-0.5 rounded bg-brand-100 text-brand-700 text-[10px] font-bold uppercase tracking-wide">
                                Today
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-gray-500 whitespace-nowrap">{dayName}</td>
                          <td className="py-3 px-4">
                            <StatusBadge status={r.status} />
                          </td>
                          <td className="py-3 px-4">
                            <CheckInPointCell record={r} schedules={activeEmployee?.workSchedules} />
                          </td>
                          <td className="py-3 px-4">
                            <CheckOutPointCell record={r} schedules={activeEmployee?.workSchedules} />
                          </td>
                          <td className="py-3 px-4">
                            <OverallSummaryCell record={r} schedules={activeEmployee?.workSchedules} />
                          </td>
                          <td className="py-3 px-4">
                            <RemarkButton record={r} canEdit={isAdmin} onClick={() => setRemarkRecord(r)} />
                          </td>
                          {isAdmin && (
                            <td className="py-3 px-4">
                              <button
                                type="button"
                                onClick={() => setEditingRecord(r)}
                                className="px-2.5 py-1 rounded-lg border border-gray-200 hover:border-brand-300 hover:bg-brand-50 text-xs font-semibold text-gray-700 hover:text-brand-700 inline-flex items-center gap-1 transition"
                              >
                                <Pencil size={12} />
                                <span>Edit</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>

                {/* Pagination Bar */}
                {userPagination && userPagination.total > 0 && (
                  <div className="px-4 sm:px-5 py-3 border-t border-gray-100 bg-gray-50/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-gray-600">
                    <div>
                      Showing{' '}
                      <span className="font-semibold text-gray-900">
                        {(userPagination.page - 1) * userPagination.limit + 1}
                      </span>
                      –
                      <span className="font-semibold text-gray-900">
                        {Math.min(userPagination.page * userPagination.limit, userPagination.total)}
                      </span>{' '}
                      of <span className="font-semibold text-gray-900">{userPagination.total}</span> records
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                      <label className="inline-flex items-center gap-1.5 text-gray-500">
                        <span>Per page</span>
                        <select
                          value={userPageSize}
                          onChange={(e) => {
                            setUserPageSize(Number(e.target.value));
                            setUserPage(1);
                          }}
                          className="border border-gray-200 bg-white rounded-lg px-2 py-1 text-xs font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
                        >
                          {[10, 15, 25, 50].map((size) => (
                            <option key={size} value={size}>
                              {size}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={!userPagination.hasPrev}
                          onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed font-medium transition"
                        >
                          <ChevronLeft size={14} />
                          <span>Prev</span>
                        </button>
                        <span className="px-2.5 py-1 font-medium text-gray-700">
                          Page {userPagination.page} of {Math.max(1, userPagination.totalPages)}
                        </span>
                        <button
                          type="button"
                          disabled={!userPagination.hasNext}
                          onClick={() => setUserPage((p) => p + 1)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed font-medium transition"
                        >
                          <span>Next</span>
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Granular Events Log for Selected User */}
          <div className="card p-0 overflow-hidden">
            <div className="p-4 border-b border-gray-100 bg-gray-50">
              <h3 className="text-sm font-semibold text-gray-900">
                Parsed Check-In/Out Events ({activeEmployee?.name})
              </h3>
              <p className="text-xs text-gray-500">
                Individual timestamps and audit records from Telegram and Phone Web UI
              </p>
            </div>
            {userEventsLoading ? (
              <div className="text-center py-8 text-gray-400">Loading events...</div>
            ) : userEventList.length === 0 ? (
              <div className="text-center py-8 text-gray-400">No events logged yet for this employee.</div>
            ) : (
              <>
                {/* Mobile Event Cards (< md) */}
                <div className="md:hidden divide-y divide-gray-100">
                  {userEventList.map((evt: any) => (
                    <div key={evt.id} className="p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${
                            evt.eventType === 'CHECK_IN'
                              ? 'bg-green-100 text-green-800'
                              : evt.eventType === 'CHECK_OUT'
                              ? 'bg-blue-100 text-blue-800'
                              : evt.eventType === 'LEAVE'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {evt.eventType}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-gray-800">
                            {evt.eventDate ? evt.eventDate.slice(0, 10) : ''} • {formatTime(evt.eventTime)}
                          </span>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setEditingEvent({ ...evt, employee: activeEmployee })}
                              className="p-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-brand-50 hover:text-brand-700"
                              aria-label="Edit event"
                            >
                              <Pencil size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-gray-600 truncate">
                        {evt.telegramMessage?.text || evt.note || evt.rawTimeText || 'Direct punch'}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      {['Date & Time', 'Event Type', 'Raw Text', 'Offset', 'Confidence', 'Original Telegram Message', ...(isAdmin ? ['Edit'] : [])].map(
                        (h) => (
                          <th
                            key={h}
                            className="text-left py-2.5 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider"
                          >
                            {h}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {userEventList.map((evt: any) => (
                      <tr key={evt.id} className="hover:bg-gray-50">
                        <td className="py-2.5 px-4 font-mono text-xs font-medium text-gray-800">
                          {evt.eventDate ? evt.eventDate.slice(0, 10) : evt.eventTime.slice(0, 10)} {formatTime(evt.eventTime)}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${
                              evt.eventType === 'CHECK_IN'
                                ? 'bg-green-100 text-green-800'
                                : evt.eventType === 'CHECK_OUT'
                                ? 'bg-blue-100 text-blue-800'
                                : evt.eventType === 'LEAVE'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-gray-100 text-gray-800'
                            }`}
                          >
                            {evt.eventType}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs text-gray-600">
                          {evt.rawTimeText || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-xs">
                          {evt.offsetMinutes ? (
                            <span className="font-medium text-blue-600">
                              {evt.offsetMinutes > 0 ? `+${evt.offsetMinutes}m` : `${evt.offsetMinutes}m`}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-xs font-medium text-gray-700">
                          {evt.aiConfidence != null ? `${Math.round(evt.aiConfidence * 100)}%` : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-gray-600 max-w-sm truncate" title={evt.telegramMessage?.text}>
                          "{evt.telegramMessage?.text || evt.note || '—'}"
                        </td>
                        {isAdmin && (
                          <td className="py-2.5 px-4">
                            <button
                              type="button"
                              onClick={() => setEditingEvent({ ...evt, employee: activeEmployee })}
                              className="px-2 py-1 rounded-lg border border-gray-200 hover:border-brand-300 hover:bg-brand-50 text-xs font-semibold text-gray-700 hover:text-brand-700 inline-flex items-center gap-1"
                            >
                              <Pencil size={11} />
                              <span>Edit</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB: LIVE PRESENCE DASHBOARD (REAL-TIME STATUS)
         ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'presence' && (
        <div className="space-y-4">
          <div className="card bg-white p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Company Live Presence Indicator
              </h3>
              <p className="text-xs text-gray-500">
                Real-time activity status across all employees for today. Updates automatically.
              </p>
            </div>
            <button
              onClick={() => void refetchPresence()}
              className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
            >
              <Zap size={14} className="text-amber-500" />
              <span>Refresh Now</span>
            </button>
          </div>

          {presenceLoading ? (
            <div className="card p-12 text-center text-gray-500">Loading live presence...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(presenceData || []).map((item) => {
                let badgeBg = 'bg-gray-100 text-gray-700 border-gray-200';
                let indicatorColor = 'bg-gray-400';
                let label = 'Not In Yet';

                if (item.presenceStatus === 'WORKING_NOW') {
                  badgeBg = 'bg-emerald-50 text-emerald-800 border-emerald-300';
                  indicatorColor = 'bg-emerald-500 animate-pulse';
                  label = 'Working Now';
                } else if (item.presenceStatus === 'ON_BREAK') {
                  badgeBg = 'bg-amber-50 text-amber-800 border-amber-300';
                  indicatorColor = 'bg-amber-500';
                  label = 'On Break';
                } else if (item.presenceStatus === 'DAY_COMPLETED') {
                  badgeBg = 'bg-blue-50 text-blue-800 border-blue-300';
                  indicatorColor = 'bg-blue-500';
                  label = 'Day Completed';
                } else if (item.presenceStatus === 'ON_LEAVE') {
                  badgeBg = 'bg-purple-50 text-purple-800 border-purple-300';
                  indicatorColor = 'bg-purple-500';
                  label = 'On Leave';
                }

                return (
                  <div key={item.employee.id} className="card bg-white p-4 border border-gray-200 hover:shadow-md transition">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-brand-700 text-white flex items-center justify-center font-bold text-sm">
                          {item.employee.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-bold text-gray-900 text-sm">{item.employee.name}</p>
                          <p className="text-xs text-gray-500">
                            {item.employee.employeeCode} {item.employee.department ? `• ${item.employee.department}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${badgeBg}`}>
                        <span className={`w-2 h-2 rounded-full ${indicatorColor}`}></span>
                        {label}
                      </span>
                    </div>

                    <div className="mt-4 pt-3 border-t border-gray-100 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-gray-400 block">Check In:</span>
                        <span className="font-semibold text-gray-800">
                          {item.firstCheckIn ? formatTime(item.firstCheckIn) : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 block">Check Out:</span>
                        <span className="font-semibold text-gray-800">
                          {item.lastCheckOut ? formatTime(item.lastCheckOut) : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 block">Time Worked:</span>
                        <span className="font-semibold text-gray-800">
                          {formatMinutes(item.workingMinutes)}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 block">Late:</span>
                        <span className={item.lateMinutes > 0 ? 'font-semibold text-red-600' : 'text-gray-500'}>
                          {item.lateMinutes > 0 ? `${item.lateMinutes}m` : 'On time'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB: ATTENDANCE REGULARIZATIONS
         ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'regularizations' && (
        <div className="space-y-4">
          <div className="card bg-white p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-gray-900 text-base">Attendance Regularization Requests</h3>
              <p className="text-xs text-gray-500">
                {isEmployee
                  ? 'Track your submitted punch correction and missing punch requests.'
                  : 'Review and approve employee missed punch and time correction requests with 1 click.'}
              </p>
            </div>
            <button
              onClick={() => setShowRegularizeModal(true)}
              className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 shadow-sm"
            >
              <PlusCircle size={14} />
              <span>New Request</span>
            </button>
          </div>

          {regLoading ? (
            <div className="card p-12 text-center text-gray-500">Loading requests...</div>
          ) : (regularizationsData || []).length === 0 ? (
            <div className="card p-12 text-center text-gray-400 text-sm">
              No regularization requests found.
            </div>
          ) : (
            <div className="card p-0 overflow-hidden">
              {/* Mobile Cards (< md) */}
              <div className="md:hidden divide-y divide-gray-100">
                {(regularizationsData || []).map((req) => (
                  <div key={req.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-gray-900 text-sm">{req.employee?.name || 'You'}</p>
                        <p className="text-xs text-gray-500 font-mono">
                          {format(new Date(req.date), 'yyyy-MM-dd')} {req.employee?.employeeCode ? `• ${req.employee.employeeCode}` : ''}
                        </p>
                      </div>
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        req.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : req.status === 'REJECTED'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {req.status}
                      </span>
                    </div>
                    <div className="text-xs bg-gray-50 rounded-lg p-2.5 space-y-1">
                      <p className="font-mono text-gray-700">
                        <span className="font-semibold">In:</span> {req.requestedIn ? formatTime(req.requestedIn) : '—'} •{' '}
                        <span className="font-semibold">Out:</span> {req.requestedOut ? formatTime(req.requestedOut) : '—'}
                      </p>
                      <p className="text-gray-600">{req.reason}</p>
                    </div>
                    {!isEmployee && req.status === 'PENDING' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          onClick={() => handleReviewRegularization(req.id, 'APPROVE')}
                          className="py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1"
                        >
                          <Check size={14} /> Approve
                        </button>
                        <button
                          onClick={() => handleReviewRegularization(req.id, 'REJECT')}
                          className="py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1"
                        >
                          <X size={14} /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Employee</th>
                    <th className="py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Date</th>
                    <th className="py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Requested Times</th>
                    <th className="py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Reason</th>
                    <th className="py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Status</th>
                    <th className="py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Reviewed By</th>
                    {!isEmployee && <th className="py-3 px-4 text-xs font-semibold text-gray-500 uppercase text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(regularizationsData || []).map((req) => (
                    <tr key={req.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-gray-900">{req.employee?.name || 'You'}</div>
                        <div className="text-xs text-gray-400">{req.employee?.employeeCode}</div>
                      </td>
                      <td className="py-3 px-4 font-medium text-gray-800">
                        {format(new Date(req.date), 'yyyy-MM-dd')}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-semibold text-gray-700">In:</span> {req.requestedIn ? formatTime(req.requestedIn) : '—'}{' '}
                        <span className="font-semibold text-gray-700 ml-2">Out:</span> {req.requestedOut ? formatTime(req.requestedOut) : '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-600 max-w-xs truncate">
                        {req.reason}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          req.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'REJECTED'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {req.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-500">
                        {req.reviewedBy ? `${req.reviewedBy} (${format(new Date(req.reviewedAt!), 'MM-dd')})` : '—'}
                      </td>
                      {!isEmployee && (
                        <td className="py-3 px-4 text-right">
                          {req.status === 'PENDING' ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleReviewRegularization(req.id, 'APPROVE')}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded flex items-center gap-1 shadow-sm"
                              >
                                <Check size={13} />
                                <span>Approve</span>
                              </button>
                              <button
                                onClick={() => handleReviewRegularization(req.id, 'REJECT')}
                                className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white text-xs font-medium rounded flex items-center gap-1 shadow-sm"
                              >
                                <X size={13} />
                                <span>Reject</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-gray-400 italic">Resolved</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 2: DAILY ATTENDANCE TABLE (DATE-WISE)
         ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'daily' && (
        <div className="card p-0 overflow-hidden">
          {recordsError && (
            <div className="p-4 bg-red-50 text-red-700 text-sm flex justify-between items-center">
              <span>Could not load daily attendance records.</span>
              <button className="underline font-medium" onClick={() => void refetchDaily()}>
                Retry
              </button>
            </div>
          )}
          {recordsLoading ? (
            <div className="text-center py-16 text-gray-400">Loading daily attendance...</div>
          ) : recordList.length === 0 ? (
            <div className="text-center py-16 text-gray-400">No records for {date}.</div>
          ) : (
            <>
              {/* Mobile Daily Cards (< md) */}
              <div className="md:hidden divide-y divide-gray-100">
                {recordList.map((r: any) => {
                  const empSchedules =
                    employees.find((e) => e.id === r.employeeId)?.workSchedules ??
                    activeEmployee?.workSchedules;
                  return (
                    <div key={r.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-gray-900 text-sm">{r.employee?.name}</p>
                          <p className="text-xs text-gray-500">{r.employee?.employeeCode}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <StatusBadge status={r.status} />
                          <RemarkButton record={r} canEdit={isAdmin} onClick={() => setRemarkRecord(r)} />
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setEditingRecord(r)}
                              className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-brand-50 hover:text-brand-700 hover:border-brand-300 transition"
                              aria-label={`Edit attendance for ${r.employee?.name}`}
                            >
                              <Pencil size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs bg-gray-50 p-2.5 rounded-lg">
                        <div>
                          <span className="text-gray-400 block mb-1">First IN</span>
                          <CheckInPointCell record={r} schedules={empSchedules} />
                        </div>
                        <div>
                          <span className="text-gray-400 block mb-1">Last OUT</span>
                          <CheckOutPointCell record={r} schedules={empSchedules} />
                        </div>
                        <div>
                          <span className="text-gray-400 block mb-1">Overall</span>
                          <OverallSummaryCell record={r} schedules={empSchedules} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {['Employee', 'Status', 'First IN', 'Last OUT', 'Overall', 'Remark', ...(isAdmin ? ['Edit'] : [])].map(
                      (h) => (
                        <th
                          key={h}
                          className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider"
                        >
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {recordList.map((r: any) => {
                    const empSchedules =
                      employees.find((e) => e.id === r.employeeId)?.workSchedules ??
                      activeEmployee?.workSchedules;
                    return (
                      <tr key={r.id} className="hover:bg-gray-50">
                        <td className="py-3 px-4">
                          <div className="font-medium text-gray-900">{r.employee?.name}</div>
                          <div className="text-xs text-gray-400">{r.employee?.employeeCode}</div>
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="py-3 px-4">
                          <CheckInPointCell record={r} schedules={empSchedules} />
                        </td>
                        <td className="py-3 px-4">
                          <CheckOutPointCell record={r} schedules={empSchedules} />
                        </td>
                        <td className="py-3 px-4">
                          <OverallSummaryCell record={r} schedules={empSchedules} />
                        </td>
                        <td className="py-3 px-4">
                          <RemarkButton record={r} canEdit={isAdmin} onClick={() => setRemarkRecord(r)} />
                        </td>
                        {isAdmin && (
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => setEditingRecord(r)}
                              className="px-2.5 py-1 rounded-lg border border-gray-200 hover:border-brand-300 hover:bg-brand-50 text-xs font-semibold text-gray-700 hover:text-brand-700 inline-flex items-center gap-1 transition"
                            >
                              <Pencil size={12} />
                              <span>Edit</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 3: LEAVES & PERMISSIONS TABLE
         ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'leaves' && (
        <div className="card p-0 overflow-hidden">
          <div className="p-4 border-b border-gray-100 bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Leaves & Permissions Registry</h3>
              <p className="text-xs text-gray-500">
                Submitted from Phone Web UI or parsed automatically from Telegram
              </p>
            </div>
            <button
              onClick={() => setShowLeaveModal(true)}
              className="btn-primary text-xs py-1.5 px-3 flex items-center justify-center gap-1.5 w-full sm:w-auto"
            >
              <CalendarPlus size={14} />
              <span>Apply Leave / Permission</span>
            </button>
          </div>
          {leavesError && (
            <div className="p-4 bg-red-50 text-red-700 text-sm flex justify-between items-center">
              <span>Could not load leaves.</span>
              <button className="underline font-medium" onClick={() => void refetchLeaves()}>
                Retry
              </button>
            </div>
          )}
          {leavesLoading ? (
            <div className="text-center py-16 text-gray-400">Loading leave records...</div>
          ) : leaveList.length === 0 ? (
            <div className="text-center py-16 text-gray-400">No leave or permission records logged yet.</div>
          ) : (
            <>
              {/* Mobile Leave Cards (< md) */}
              <div className="md:hidden divide-y divide-gray-100">
                {leaveList.map((item: LeavePermissionRecord) => (
                  <div key={item.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-gray-900 text-sm">{item.employee?.name}</p>
                        <p className="text-xs text-gray-500 font-mono">
                          {item.date ? item.date.slice(0, 10) : '—'} • {item.isFullDay ? 'Full Day' : `${item.startTime || ''}-${item.endTime || ''}`}
                        </p>
                      </div>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                        item.status === 'APPROVED' || item.status === 'AUTO_APPROVED'
                          ? 'bg-green-100 text-green-700'
                          : item.status === 'REJECTED'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {item.status}
                      </span>
                    </div>
                    <div className="text-xs bg-gray-50 p-2.5 rounded-lg space-y-1">
                      <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800">
                        {item.type.replace(/_/g, ' ')}
                      </span>
                      <p className="text-gray-700">{item.description || '—'}</p>
                    </div>
                    {!isEmployee && item.status === 'PENDING' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          onClick={() => handleReviewLeave(item.id, 'APPROVE')}
                          className="py-2 bg-emerald-600 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1"
                        >
                          <Check size={14} /> Approve
                        </button>
                        <button
                          onClick={() => handleReviewLeave(item.id, 'REJECT')}
                          className="py-2 bg-red-600 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1"
                        >
                          <X size={14} /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {['Employee', 'Date', 'Type', 'Coverage', 'Message / Reason', 'Status', 'Logged At', ...(!isEmployee ? ['Actions'] : [])].map((h) => (
                      <th
                        key={h}
                        className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {leaveList.map((item: LeavePermissionRecord) => (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4">
                        <div className="font-medium text-gray-900">{item.employee?.name}</div>
                        <div className="text-xs text-gray-400">{item.employee?.employeeCode}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-gray-700">
                        {item.date ? item.date.slice(0, 10) : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800">
                            {item.type.replace(/_/g, ' ')}
                          </span>
                          {item.isPreallocated && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800">
                              Preallocated
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-600">
                        {item.isFullDay
                          ? 'Full Day'
                          : item.startTime && item.endTime
                          ? `${item.startTime} - ${item.endTime}`
                          : 'Partial Day'}
                      </td>
                      <td className="py-3 px-4 text-gray-800 text-xs max-w-xs truncate" title={item.description || ''}>
                        {item.description || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                          item.status === 'APPROVED' || item.status === 'AUTO_APPROVED'
                            ? 'bg-green-100 text-green-700'
                            : item.status === 'REJECTED'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-400">
                        {format(new Date(item.createdAt), 'MMM d, HH:mm')}
                      </td>
                      {!isEmployee && (
                        <td className="py-3 px-4">
                          {item.status === 'PENDING' ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => handleReviewLeave(item.id, 'APPROVE')}
                                className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs rounded flex items-center gap-1"
                              >
                                <Check size={12} /> Approve
                              </button>
                              <button
                                onClick={() => handleReviewLeave(item.id, 'REJECT')}
                                className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white text-xs rounded flex items-center gap-1"
                              >
                                <X size={12} /> Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-gray-400 italic">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 4: ALL ATTENDANCE EVENTS STREAM
         ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'events' && (
        <div className="card p-0 overflow-hidden">
          <div className="p-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Individual Event Stream</h3>
              <p className="text-xs text-gray-500">
                Detailed granular check-in and check-out events parsed from Telegram
              </p>
            </div>
          </div>
          {eventsError && (
            <div className="p-4 bg-red-50 text-red-700 text-sm flex justify-between items-center">
              <span>Could not load attendance events.</span>
              <button className="underline font-medium" onClick={() => void refetchEvents()}>
                Retry
              </button>
            </div>
          )}
          {eventsLoading ? (
            <div className="text-center py-16 text-gray-400">Loading events...</div>
          ) : eventList.length === 0 ? (
            <div className="text-center py-16 text-gray-400">No events found for {date}.</div>
          ) : (
            <>
              {/* Mobile Event Cards (< md) */}
              <div className="md:hidden divide-y divide-gray-100">
                {eventList.map((e: any) => (
                  <div key={e.id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-gray-900">{e.employee?.name}</span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${
                            e.eventType === 'CHECK_IN'
                              ? 'bg-green-100 text-green-800'
                              : e.eventType === 'CHECK_OUT'
                              ? 'bg-blue-100 text-blue-800'
                              : e.eventType === 'LEAVE'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {e.eventType}
                        </span>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setEditingEvent(e)}
                            className="p-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-brand-50 hover:text-brand-700"
                            aria-label="Edit event"
                          >
                            <Pencil size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span className="font-mono font-semibold text-gray-800">{formatTime(e.eventTime)}</span>
                      <span>{e.aiConfidence != null ? `${Math.round(e.aiConfidence * 100)}% AI` : 'Direct'}</span>
                    </div>
                    <p className="text-xs text-gray-600 truncate">
                      "{e.telegramMessage?.text || e.note || '—'}"
                    </p>
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {['Employee', 'Event Type', 'Parsed Time', 'Raw Text', 'Offset', 'Confidence', 'Telegram Msg', ...(isAdmin ? ['Edit'] : [])].map(
                      (h) => (
                        <th
                          key={h}
                          className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider"
                        >
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {eventList.map((e: any) => (
                    <tr key={e.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4">
                        <div className="font-medium text-gray-900">{e.employee?.name}</div>
                        <div className="text-xs text-gray-400">{e.employee?.employeeCode}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${
                            e.eventType === 'CHECK_IN'
                              ? 'bg-green-100 text-green-800'
                              : e.eventType === 'CHECK_OUT'
                              ? 'bg-blue-100 text-blue-800'
                              : e.eventType === 'LEAVE'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {e.eventType}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-gray-900">
                        {formatTime(e.eventTime)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-gray-500">
                        {e.rawTimeText || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {e.offsetMinutes ? (
                          <span className="font-medium text-blue-600">
                            {e.offsetMinutes > 0 ? `+${e.offsetMinutes}m` : `${e.offsetMinutes}m`}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {e.aiConfidence != null ? (
                          <span className="font-medium text-gray-700">
                            {Math.round(e.aiConfidence * 100)}%
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-600 max-w-xs truncate" title={e.telegramMessage?.text}>
                        "{e.telegramMessage?.text || e.note || '—'}"
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setEditingEvent(e)}
                            className="px-2 py-1 rounded-lg border border-gray-200 hover:border-brand-300 hover:bg-brand-50 text-xs font-semibold text-gray-700 hover:text-brand-700 inline-flex items-center gap-1"
                          >
                            <Pencil size={11} />
                            <span>Edit</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 5: TELEGRAM GROUP MESSAGES AUDIT
         ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'messages' && (
        <div className="card p-0 overflow-hidden">
          <div className="p-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Telegram Audit Trail</h3>
              <p className="text-xs text-gray-500">
                Original immutable messages received directly from Telegram
              </p>
            </div>
            <button
              onClick={() => void refetchMessages()}
              className="text-xs bg-white border border-gray-300 rounded px-2.5 py-1 text-gray-700 hover:bg-gray-50 font-medium shrink-0"
            >
              Refresh
            </button>
          </div>
          {messagesError && (
            <div className="p-4 bg-red-50 text-red-700 text-sm flex justify-between items-center">
              <span>Could not load telegram messages.</span>
              <button className="underline font-medium" onClick={() => void refetchMessages()}>
                Retry
              </button>
            </div>
          )}
          {messagesLoading ? (
            <div className="text-center py-16 text-gray-400">Loading telegram messages...</div>
          ) : messageList.length === 0 ? (
            <div className="text-center py-16 text-gray-400">No messages in database yet.</div>
          ) : (
            <>
              {/* Mobile Message Cards (< md) */}
              <div className="md:hidden divide-y divide-gray-100">
                {messageList.map((m: TelegramMessageItem) => (
                  <div key={m.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-gray-900 truncate">
                          {m.employee?.name || m.firstName || m.username || 'Telegram User'}
                        </p>
                        <p className="text-xs text-gray-500 font-mono">
                          ID: {m.telegramUserId} • {format(new Date(m.messageDate), 'MM-dd HH:mm')}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                          m.parseStatus === 'PARSED'
                            ? 'bg-green-100 text-green-800'
                            : m.parseStatus === 'REVIEW'
                            ? 'bg-amber-100 text-amber-800'
                            : m.parseStatus === 'FAILED'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {m.parseStatus}
                      </span>
                    </div>
                    <p className="bg-gray-100 px-2.5 py-1.5 rounded text-xs font-mono text-gray-800 break-words">
                      {m.text}
                    </p>
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {['Sender', 'Telegram User ID', 'Message Content', 'Timestamp', 'AI Status', 'Linked Employee'].map(
                      (h) => (
                        <th
                          key={h}
                          className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider"
                        >
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {messageList.map((m: TelegramMessageItem) => (
                    <tr key={m.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4">
                        <div className="font-medium text-gray-900">
                          {m.firstName || m.username || 'Telegram User'}
                        </div>
                        {m.username && <div className="text-xs text-gray-400">@{m.username}</div>}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-gray-500">
                        {m.telegramUserId}
                      </td>
                      <td className="py-3 px-4 text-gray-800 font-mono text-xs max-w-sm">
                        <span className="bg-gray-100 px-2 py-1 rounded inline-block">
                          {m.text}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-500">
                        {format(new Date(m.messageDate), 'yyyy-MM-dd HH:mm:ss')}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                            m.parseStatus === 'PARSED'
                              ? 'bg-green-100 text-green-800'
                              : m.parseStatus === 'REVIEW'
                              ? 'bg-amber-100 text-amber-800'
                              : m.parseStatus === 'FAILED'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {m.parseStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        {m.employee ? (
                          <span className="text-brand-600">{m.employee.name}</span>
                        ) : (
                          <span className="text-gray-400 italic">Not Linked</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Set User Usual Hours Modal */}
      <SetUserHoursModal
        isOpen={showHoursModal}
        onClose={() => setShowHoursModal(false)}
        onSuccess={() => {
          refetchUserRecords();
          refetchMobileHome();
        }}
      />

      {/* Request Attendance Regularization Modal */}
      <RequestRegularizationModal
        isOpen={showRegularizeModal}
        onClose={() => setShowRegularizeModal(false)}
        onSuccess={() => {
          refetchRegularizations();
          refetchUserRecords();
          refetchMobileHome();
        }}
        employeeId={currentEmployeeId}
      />

      {/* Request Leave / Permission Modal */}
      <RequestLeaveModal
        isOpen={showLeaveModal}
        onClose={() => setShowLeaveModal(false)}
        onSuccess={() => {
          refetchLeaves();
          refetchUserRecords();
          refetchMobileHome();
        }}
        employeeId={currentEmployeeId}
      />

      <EditAttendanceModal
        record={editingRecord}
        employeeFallback={activeEmployee}
        onClose={() => setEditingRecord(null)}
        onSuccess={() => {
          void refetchDaily();
          void refetchUserRecords();
          void refetchUserEvents();
          void refetchEvents();
          void refetchMobileHome();
        }}
      />

      <EditEventModal
        event={editingEvent}
        onClose={() => setEditingEvent(null)}
        onSuccess={() => {
          void refetchDaily();
          void refetchUserRecords();
          void refetchUserEvents();
          void refetchEvents();
          void refetchMobileHome();
        }}
      />

      <AttendanceRemarkModal
        record={remarkRecord}
        canEdit={isAdmin}
        employeeFallback={activeEmployee}
        onClose={() => setRemarkRecord(null)}
        onSuccess={() => {
          void refetchDaily();
          void refetchUserRecords();
          void refetchMobileHome();
        }}
      />
    </div>
  );
}
