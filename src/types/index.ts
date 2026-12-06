// API types matching backend responses

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  meta?: {
    pagination?: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
      hasNext: boolean;
      hasPrev: boolean;
    };
  };
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type UserRole = 'ADMIN' | 'MANAGER' | 'VIEWER';
export type Weekday = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LEAVE' | 'PERMISSION' | 'HOLIDAY' | 'WEEKEND' | 'PENDING';
export type AttendanceEventType =
  | 'CHECK_IN' | 'CHECK_OUT' | 'LEAVE'
  | 'PERMISSION_EARLY_OUT' | 'PERMISSION_LATE_IN' | 'PERMISSION_ABSENCE'
  | 'BREAK_START' | 'BREAK_END' | 'UNKNOWN';
export type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'AUTO_APPROVED';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  telegramId?: string | null;
  employeeId?: string | null;
  usualTimeIn?: string | null;
  usualTimeOut?: string | null;
  graceMinutes?: number | null;
  employee?: {
    id: string;
    name: string;
    employeeCode: string;
    telegramId?: string | null;
    telegramUsername?: string | null;
    department?: string | null;
    position?: string | null;
    annualLeaveQuota?: number | null;
    workSchedules?: WorkSchedule[];
  } | null;
  lastLoginAt?: string;
  createdAt: string;
}

export interface WorkSchedule {
  id: string;
  weekday: Weekday;
  isWorkday: boolean;
  scheduledInTime: string;
  scheduledOutTime: string;
  isOvernightShift: boolean;
  graceMinutes: number;
}

export interface Employee {
  id: string;
  name: string;
  employeeCode: string;
  hasPasskey?: boolean;
  telegramId?: string;
  telegramUsername?: string;
  email?: string;
  phone?: string;
  department?: string;
  position?: string;
  annualLeaveQuota?: number | null;
  isActive: boolean;
  joinedAt: string;
  workSchedules: WorkSchedule[];
}

export interface AttendanceEvent {
  id: string;
  employeeId: string;
  eventType: AttendanceEventType;
  eventTime: string;
  eventDate: string;
  rawTimeText?: string;
  offsetMinutes?: number;
  aiConfidence?: number;
  isManual: boolean;
  note?: string;
  telegramMessage?: {
    text: string;
    messageDate: string;
    username?: string;
  };
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  status: AttendanceStatus;
  firstCheckIn?: string;
  lastCheckOut?: string;
  workingMinutes?: number;
  scheduledMinutes?: number;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  overtimeMinutes: number;
  hasMissingIn: boolean;
  hasMissingOut: boolean;
  note?: string;
  scheduledInTime?: string | null;
  scheduledOutTime?: string | null;
  isWorkday?: boolean;
  earlyInMinutes?: number;
  lateInMinutes?: number;
  inStatus?: 'EARLY' | 'LATE' | 'ON_TIME' | null;
  lateOutMinutes?: number;
  earlyOutMinutes?: number;
  outStatus?: 'EARLY' | 'OVERTIME' | 'ON_TIME' | null;
  overallNetMinutes?: number | null;
  overallLabel?: string;
  employee?: Pick<Employee, 'id' | 'name' | 'employeeCode' | 'department'> & {
    workSchedules?: WorkSchedule[];
  };
}

export interface DashboardSummary {
  date: string;
  totalEmployees: number;
  present: number;
  absent: number;
  onLeave: number;
  onPermission: number;
  pending: number;
  lateArrivals: number;
  earlyDepartures: number;
  overtime: number;
  missingIn: number;
  missingOut: number;
  reviewQueuePending: number;
}

export interface AiReviewItem {
  id: string;
  rawText: string;
  aiResponseJson: Record<string, unknown>;
  aiConfidence: number;
  failReason?: string;
  status: ReviewStatus;
  createdAt: string;
  telegramMessage: {
    text: string;
    messageDate: string;
    username?: string;
    telegramUserId?: string;
    employee?: Pick<Employee, 'id' | 'name' | 'employeeCode'> | null;
  };
  reviewedBy?: { name: string; email: string };
  reviewNote?: string;
  reviewedAt?: string;
}

export type LeaveType =
  | 'ANNUAL_LEAVE'
  | 'SICK_LEAVE'
  | 'EMERGENCY_LEAVE'
  | 'UNPAID_LEAVE'
  | 'COMPENSATORY_LEAVE'
  | 'MATERNITY_LEAVE'
  | 'PATERNITY_LEAVE'
  | 'OTHER';

export interface LeavePermissionRecord {
  id: string;
  employeeId: string;
  attendanceRecordId?: string;
  date: string;
  type: LeaveType;
  description?: string;
  isFullDay: boolean;
  isPreallocated?: boolean;
  startTime?: string;
  endTime?: string;
  status: ReviewStatus;
  approvedBy?: string;
  approvedAt?: string;
  leaveDmSentAt?: string | null;
  createdAt: string;
  employee?: Pick<Employee, 'id' | 'name' | 'employeeCode' | 'department'>;
}

export interface TelegramMessageItem {
  id: string;
  messageId: number;
  chatId: string;
  telegramUserId: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  text: string;
  messageDate: string;
  receivedAt: string;
  parseStatus: 'PARSED' | 'REVIEW' | 'IGNORED' | 'FAILED' | 'DUPLICATE';
  parseError?: string;
  employeeId?: string;
  employee?: Pick<Employee, 'id' | 'name' | 'employeeCode'>;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface LoginResponse {
  user: User;
  tokens: AuthTokens;
}

export type RegularizationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface RegularizationRequest {
  id: string;
  employeeId: string;
  date: string;
  requestedIn?: string | null;
  requestedOut?: string | null;
  reason: string;
  status: RegularizationStatus;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  createdAt: string;
  employee?: Pick<Employee, 'id' | 'name' | 'employeeCode' | 'department'>;
}

export interface LivePresenceItem {
  employee: Pick<Employee, 'id' | 'name' | 'employeeCode' | 'department' | 'position'>;
  presenceStatus: 'WORKING_NOW' | 'ON_BREAK' | 'DAY_COMPLETED' | 'ON_LEAVE' | 'NOT_IN_YET';
  status: string;
  firstCheckIn: string | null;
  lastCheckOut: string | null;
  workingMinutes: number;
  lateMinutes: number;
  lastActivity: string | null;
  lastEventType: string | null;
}

export interface PunctualityStats {
  employeeId: string;
  currentStreak: number;
  onTimePercent: number;
  presentDays: number;
  onTimeDays: number;
  totalLateDays: number;
  totalLateMinutes: number;
  totalOvertimeMinutes: number;
}

export interface PayrollSummaryItem {
  employee: { id: string; name: string; employeeCode: string; department?: string; position?: string };
  totalDays: number;
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  permissionDays: number;
  workingMinutes: number;
  scheduledMinutes: number;
  overtimeMinutes: number;
  lateMinutes: number;
  lateCount: number;
  workingHours: number;
  overtimeHours: number;
  scheduledHours: number;
  payableHours: number;
}

export type PresenceStatusType = 'WORKING_NOW' | 'ON_BREAK' | 'DAY_COMPLETED' | 'ON_LEAVE' | 'NOT_IN_YET';

export interface MobileHomeResponse {
  todayDate: string;
  serverTime: string;
  employee: Employee;
  todayRecord: AttendanceRecord | null;
  presenceStatus: PresenceStatusType;
  todayEvents: AttendanceEvent[];
  recentRecords: AttendanceRecord[];
  punctuality: PunctualityStats;
  pendingRegularizationsCount: number;
  pendingLeavesCount: number;
  upcomingPreallocatedLeaves?: LeavePermissionRecord[];
}

export interface LeaveBalanceSummary {
  year: number;
  annualLeaveQuota: number | null;
  usedDays: number;
  pastOrTodayDays: number;
  upcomingDays: number;
  remainingDays: number | null;
}

export interface PreallocatedLeavesResponse {
  balance: LeaveBalanceSummary;
  leaves: (LeavePermissionRecord & {
    employee?: Pick<Employee, 'id' | 'name' | 'employeeCode' | 'department' | 'telegramId' | 'annualLeaveQuota'>;
  })[];
}

export interface CreatePreallocatedLeavesResult {
  created: LeavePermissionRecord[];
  skippedDates: Array<{ date: string; reason: string }>;
  balance: LeaveBalanceSummary;
  includesToday: boolean;
}

export interface StrengthCalendarDay {
  date: string;
  dayOfMonth: number;
  weekday: Weekday;
  totalStaff: number;
  scheduledStaff: number;
  activeStrength: number;
  strengthPercent: number | null;
  onLeaveCount: number;
  preallocatedLeaveCount: number;
  pendingLeaveCount: number;
  partialPermissionCount: number;
  presentCount: number;
  availableList: Array<{
    employeeId: string;
    name: string;
    employeeCode: string;
    department?: string | null;
    position?: string | null;
    scheduledInTime: string;
    scheduledOutTime: string;
  }>;
  onLeaveList: Array<{
    id: string;
    employeeId: string;
    name: string;
    employeeCode: string;
    department?: string | null;
    position?: string | null;
    type: string;
    description?: string | null;
    isFullDay: boolean;
    isPreallocated: boolean;
    startTime?: string | null;
    endTime?: string | null;
    status: string;
    leaveDmSentAt?: string | null;
  }>;
  offDayList: Array<{
    employeeId: string;
    name: string;
    employeeCode: string;
    department?: string | null;
  }>;
}

export interface StrengthCalendarResponse {
  year: number;
  month: number;
  department: string;
  departments: string[];
  totalEmployees: number;
  summary: {
    avgStrengthPercent: number;
    minActiveStrength: number;
    minStrengthDate: string | null;
    peakLeaveDate: string | null;
    peakLeaveCount: number;
    totalPreallocatedLeavesInMonth: number;
  };
  days: StrengthCalendarDay[];
}

export interface PunchResponse {
  event: AttendanceEvent;
  todayRecord: AttendanceRecord | null;
  presenceStatus: PresenceStatusType;
}
