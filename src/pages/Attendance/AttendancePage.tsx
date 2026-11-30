import { useQuery } from '@tanstack/react-query';
import { useState, useMemo } from 'react';
import { format } from 'date-fns';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { attendanceService, reportsService } from '../../services/attendance.service';
import { apiGet } from '../../services/api.client';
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
} from 'lucide-react';
import {
  Employee,
  LeavePermissionRecord,
  TelegramMessageItem,
  AttendanceRecord,
  LivePresenceItem,
  RegularizationRequest,
  PunctualityStats,
} from '../../types';
import { SetUserHoursModal } from '../../components/SetUserHoursModal';
import { RequestRegularizationModal } from '../../components/RequestRegularizationModal';

type TabType = 'daily' | 'user-wise' | 'presence' | 'regularizations' | 'leaves' | 'events' | 'messages';

export default function AttendancePage() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const isEmployee = !isAdmin;
  const loggedInEmployeeId = user?.employeeId;

  const [activeTab, setActiveTab] = useState<TabType>('user-wise');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [showHoursModal, setShowHoursModal] = useState(false);
  const [showRegularizeModal, setShowRegularizeModal] = useState(false);
  const [downloadingPayroll, setDownloadingPayroll] = useState(false);

  // User-wise filter states
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [userStartDate, setUserStartDate] = useState<string>('');
  const [userEndDate, setUserEndDate] = useState<string>('');

  // 0. Fetch all employees for admin selector
  const { data: employeesData } = useQuery({
    queryKey: ['employees', 'all'],
    queryFn: () => apiGet<{ data: Employee[] }>('/employees', { limit: 100 }),
    staleTime: 60_000,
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

  // 2. User-wise attendance history
  const {
    data: userRecords,
    isLoading: userRecordsLoading,
    isError: userRecordsError,
    refetch: refetchUserRecords,
  } = useQuery<AttendanceRecord[]>({
    queryKey: ['attendance-employee', currentEmployeeId, userStartDate, userEndDate],
    queryFn: () =>
      attendanceService.getEmployeeHistory(currentEmployeeId, {
        startDate: userStartDate || undefined,
        endDate: userEndDate || undefined,
        limit: 100,
      }),
    enabled: activeTab === 'user-wise' && !!currentEmployeeId,
  });

  // 3. User-wise attendance events (raw check-ins/check-outs for this user)
  const {
    data: userEvents,
    isLoading: userEventsLoading,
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

  const handleReviewRegularization = async (id: string, action: 'APPROVE' | 'REJECT') => {
    try {
      await attendanceService.reviewRegularization(id, action);
      refetchRegularizations();
      refetchDaily();
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || 'Failed to review request');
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
  const userRecordList: AttendanceRecord[] = (userRecords as any) ?? [];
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
      if (r.lateMinutes > 0) {
        totalLateMinutes += r.lateMinutes;
        lateOccurrences++;
      }
      if (r.overtimeMinutes > 0) {
        totalOvertimeMinutes += r.overtimeMinutes;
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
  }, [userRecordList]);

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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {isEmployee ? 'My Attendance & Timesheet' : 'Admin Attendance Center'}
          </h1>
          <p className="text-sm text-gray-500">
            {isEmployee
              ? 'View your personal attendance history, hours worked, and work schedule'
              : 'View and manage attendance across all employees, daily logs, and leaves'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setShowRegularizeModal(true)}
            className="btn-secondary text-xs py-2 px-3 flex items-center gap-1.5 shadow-sm bg-white border border-gray-300 hover:bg-gray-50 text-gray-700"
          >
            <PlusCircle size={14} className="text-blue-600" />
            <span>Request Regularization</span>
          </button>

          <button
            onClick={() => setShowHoursModal(true)}
            className="btn-primary text-xs py-2 px-3.5 flex items-center gap-1.5 shadow-sm bg-brand-700 hover:bg-brand-800"
          >
            <Clock size={15} />
            <span>Set My Usual Hours</span>
          </button>

          {!isEmployee && (
            <button
              onClick={handleDownloadPayroll}
              disabled={downloadingPayroll}
              className="btn-secondary text-xs py-2 px-3 flex items-center gap-1.5 shadow-sm bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 text-emerald-800 font-semibold"
            >
              <FileSpreadsheet size={15} className="text-emerald-600" />
              <span>{downloadingPayroll ? 'Exporting...' : 'Export Payroll (Excel)'}</span>
            </button>
          )}

          {activeTab === 'daily' && (
            <div className="flex items-center gap-2 ml-1">
              <span className="text-xs text-gray-500 font-medium">Date:</span>
              <input
                type="date"
                className="input w-auto text-sm"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          )}
        </div>
      </div>

      {/* Primary Navigation Tabs */}
      <div className="flex border-b border-gray-200 gap-2 overflow-x-auto">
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
        <div className="space-y-6">
          {/* Punctuality & Streak Gamification Card */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-gradient-to-br from-amber-500/10 to-orange-500/10 border border-amber-200/60 rounded-xl p-3.5 flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-amber-500 text-white shadow-sm">
                <Flame size={20} />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-amber-800 uppercase tracking-wider">On-Time Streak</p>
                <p className="text-xl font-extrabold text-gray-900 mt-0.5">
                  {punctualityData?.currentStreak || 0} <span className="text-xs font-semibold text-gray-500">days</span>
                </p>
              </div>
            </div>

            <div className="bg-gradient-to-br from-emerald-500/10 to-teal-500/10 border border-emerald-200/60 rounded-xl p-3.5 flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-emerald-600 text-white shadow-sm">
                <Target size={20} />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider">Punctuality Rate</p>
                <p className="text-xl font-extrabold text-gray-900 mt-0.5">
                  {punctualityData?.onTimePercent ?? 100}%
                </p>
              </div>
            </div>

            <div className="bg-gradient-to-br from-blue-500/10 to-indigo-500/10 border border-blue-200/60 rounded-xl p-3.5 flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-blue-600 text-white shadow-sm">
                <Clock size={20} />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-blue-800 uppercase tracking-wider">Overtime This Month</p>
                <p className="text-xl font-extrabold text-gray-900 mt-0.5">
                  {formatMinutes(punctualityData?.totalOvertimeMinutes || 0)}
                </p>
              </div>
            </div>

            <div className="bg-gradient-to-br from-purple-500/10 to-pink-500/10 border border-purple-200/60 rounded-xl p-3.5 flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-purple-600 text-white shadow-sm">
                <Zap size={20} />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-purple-800 uppercase tracking-wider">Scheduled Target</p>
                <p className="text-sm font-bold text-gray-900 mt-0.5">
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
                      onChange={(e) => setSelectedEmployeeId(e.target.value)}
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

              {/* Date range filters */}
              <div className="flex items-center gap-2 w-full md:w-auto">
                <div>
                  <label className="block text-[11px] text-gray-500 mb-1">From Date</label>
                  <input
                    type="date"
                    className="input text-xs py-1.5"
                    value={userStartDate}
                    onChange={(e) => setUserStartDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-gray-500 mb-1">To Date</label>
                  <input
                    type="date"
                    className="input text-xs py-1.5"
                    value={userEndDate}
                    onChange={(e) => setUserEndDate(e.target.value)}
                  />
                </div>
                {(userStartDate || userEndDate) && (
                  <button
                    onClick={() => {
                      setUserStartDate('');
                      setUserEndDate('');
                    }}
                    className="mt-4 text-xs text-brand-600 hover:underline"
                  >
                    Clear
                  </button>
                )}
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
                <Zap size={18} /> {userStats.totalOvertimeMinutes}m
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
                  Calculated daily IN / OUT, working hours, late minutes, and leave records
                </p>
              </div>
              <button
                onClick={() => void refetchUserRecords()}
                className="text-xs text-brand-600 hover:underline font-medium"
              >
                Refresh Data
              </button>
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
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      {['Date', 'Day', 'Status', 'First IN', 'Last OUT', 'Working Hours', 'Late (+m)', 'Early Out (-m)', 'Overtime', 'Notes / Issues'].map(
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
                      const recordDate = new Date(r.date);
                      const dayName = format(recordDate, 'EEEE');
                      const dateStr = format(recordDate, 'yyyy-MM-dd');

                      return (
                        <tr key={r.id} className="hover:bg-gray-50">
                          <td className="py-3 px-4 font-mono text-xs font-medium text-gray-900">
                            {dateStr}
                          </td>
                          <td className="py-3 px-4 text-xs text-gray-500">{dayName}</td>
                          <td className="py-3 px-4">
                            <StatusBadge status={r.status} />
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-gray-700">
                            {formatTime(r.firstCheckIn)}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-gray-700">
                            {formatTime(r.lastCheckOut)}
                          </td>
                          <td className="py-3 px-4 font-medium text-gray-900">
                            {r.workingMinutes != null ? formatMinutes(r.workingMinutes) : '—'}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            {r.lateMinutes > 0 ? (
                              <span className="font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded">
                                +{r.lateMinutes}m
                              </span>
                            ) : (
                              <span className="text-gray-300">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            {r.earlyDepartureMinutes > 0 ? (
                              <span className="font-semibold text-orange-600 bg-orange-50 px-2 py-0.5 rounded">
                                -{r.earlyDepartureMinutes}m
                              </span>
                            ) : (
                              <span className="text-gray-300">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            {r.overtimeMinutes > 0 ? (
                              <span className="font-semibold text-purple-600 bg-purple-50 px-2 py-0.5 rounded">
                                +{r.overtimeMinutes}m
                              </span>
                            ) : (
                              <span className="text-gray-300">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            {r.hasMissingIn && (
                              <span className="inline-block bg-red-100 text-red-700 px-1.5 py-0.5 rounded mr-1">
                                No IN
                              </span>
                            )}
                            {r.hasMissingOut && (
                              <span className="inline-block bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded mr-1">
                                No OUT
                              </span>
                            )}
                            {r.note && <span className="text-gray-500 italic">{r.note}</span>}
                            {!r.hasMissingIn && !r.hasMissingOut && !r.note && (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Granular Events Log for Selected User */}
          <div className="card p-0 overflow-hidden">
            <div className="p-4 border-b border-gray-100 bg-gray-50">
              <h3 className="text-sm font-semibold text-gray-900">
                Parsed Telegram Check-In/Out Events ({activeEmployee?.name})
              </h3>
              <p className="text-xs text-gray-500">
                Individual timestamps and message audit records received from this employee's Telegram messages
              </p>
            </div>
            {userEventsLoading ? (
              <div className="text-center py-8 text-gray-400">Loading events...</div>
            ) : userEventList.length === 0 ? (
              <div className="text-center py-8 text-gray-400">No events logged yet for this employee.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      {['Date & Time', 'Event Type', 'Raw Text', 'Offset', 'Confidence', 'Original Telegram Message'].map(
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
                          {format(new Date(evt.eventTime), 'yyyy-MM-dd HH:mm:ss')}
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
                          "{evt.telegramMessage?.text || '—'}"
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {['Employee', 'Status', 'First In', 'Last Out', 'Working Hours', 'Late', 'Early Out', 'Overtime', 'Issues'].map(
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
                  {recordList.map((r: any) => (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4">
                        <div className="font-medium text-gray-900">{r.employee?.name}</div>
                        <div className="text-xs text-gray-400">{r.employee?.employeeCode}</div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="py-3 px-4 text-gray-700 font-mono text-xs">
                        {formatTime(r.firstCheckIn)}
                      </td>
                      <td className="py-3 px-4 text-gray-700 font-mono text-xs">
                        {formatTime(r.lastCheckOut)}
                      </td>
                      <td className="py-3 px-4 text-gray-700">
                        {r.workingMinutes != null ? formatMinutes(r.workingMinutes) : '—'}
                      </td>
                      <td className="py-3 px-4">
                        {r.lateMinutes > 0 ? (
                          <span className="text-red-600 font-medium">+{r.lateMinutes}m</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {r.earlyDepartureMinutes > 0 ? (
                          <span className="text-orange-600 font-medium">-{r.earlyDepartureMinutes}m</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {r.overtimeMinutes > 0 ? (
                          <span className="text-purple-600 font-medium">+{r.overtimeMinutes}m</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {r.hasMissingIn && (
                          <span className="inline-block bg-red-50 text-red-600 px-1.5 py-0.5 rounded mr-1">
                            Missing IN
                          </span>
                        )}
                        {r.hasMissingOut && (
                          <span className="inline-block bg-orange-50 text-orange-600 px-1.5 py-0.5 rounded">
                            Missing OUT
                          </span>
                        )}
                        {!r.hasMissingIn && !r.hasMissingOut && <span className="text-gray-400">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 3: LEAVES & PERMISSIONS TABLE
         ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'leaves' && (
        <div className="card p-0 overflow-hidden">
          <div className="p-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Leaves & Permissions Registry</h3>
              <p className="text-xs text-gray-500">
                Automatically logged whenever employees report leave or time-off in Telegram
              </p>
            </div>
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
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {['Employee', 'Date', 'Type', 'Coverage', 'Message / Reason', 'Status', 'Logged At'].map((h) => (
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
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800">
                          {item.type.replace('_', ' ')}
                        </span>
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
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-400">
                        {format(new Date(item.createdAt), 'MMM d, HH:mm')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {['Employee', 'Event Type', 'Parsed Time', 'Raw Text', 'Offset', 'Confidence', 'Telegram Msg'].map(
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
                        "{e.telegramMessage?.text || '—'}"
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
                Original immutable messages received directly from the Telegram attendance group
              </p>
            </div>
            <button
              onClick={() => void refetchMessages()}
              className="text-xs bg-white border border-gray-300 rounded px-2.5 py-1 text-gray-700 hover:bg-gray-50 font-medium"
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
            <div className="overflow-x-auto">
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
          )}
        </div>
      )}

      {/* Set User Usual Hours Modal */}
      <SetUserHoursModal
        isOpen={showHoursModal}
        onClose={() => setShowHoursModal(false)}
        onSuccess={() => {
          refetchUserRecords();
        }}
      />

      {/* Request Attendance Regularization Modal */}
      <RequestRegularizationModal
        isOpen={showRegularizeModal}
        onClose={() => setShowRegularizeModal(false)}
        onSuccess={() => {
          refetchRegularizations();
          refetchUserRecords();
        }}
        employeeId={currentEmployeeId}
      />
    </div>
  );
}
