import { apiGet, apiGetPaginated, apiPost, apiPatch, apiPut, apiDelete, PaginationMeta } from './api.client';
import { DashboardSummary, AttendanceRecord, AttendanceEvent } from '../types';

export const attendanceService = {
  getSummary: (date?: string) =>
    apiGet<DashboardSummary>('/attendance/summary', date ? { date } : {}),

  getDaily: (date?: string) =>
    apiGet<AttendanceRecord[]>('/attendance/daily', date ? { date } : {}),

  getEmployeeHistory: (
    employeeId: string,
    params?: { startDate?: string; endDate?: string; page?: number; limit?: number; includeFuture?: boolean }
  ) => apiGet<AttendanceRecord[]>(`/attendance/employee/${employeeId}`, params),

  getEmployeeHistoryPaginated: (
    employeeId: string,
    params?: { startDate?: string; endDate?: string; page?: number; limit?: number; includeFuture?: boolean }
  ): Promise<{ data: AttendanceRecord[]; pagination: PaginationMeta }> =>
    apiGetPaginated<AttendanceRecord>(`/attendance/employee/${employeeId}`, params),

  getEmployeeEvents: (employeeId: string, date?: string) =>
    apiGet<AttendanceEvent[]>(`/attendance/events/${employeeId}`, date ? { date } : {}),

  getAllEvents: (params?: { date?: string; employeeId?: string; page?: number; limit?: number }) =>
    apiGet<AttendanceEvent[]>('/attendance/all-events', params),

  getLeaves: (params?: { date?: string; employeeId?: string; page?: number; limit?: number }) =>
    apiGet<import('../types').LeavePermissionRecord[]>('/attendance/leaves', params),

  getTelegramMessages: (params?: { page?: number; limit?: number }) =>
    apiGet<import('../types').TelegramMessageItem[]>('/attendance/telegram-messages', params),

  recalculate: (startDate: string, endDate: string) =>
    apiPost('/attendance/recalculate', { startDate, endDate }),

  finalizeAbsences: (date?: string) =>
    apiPost('/attendance/finalize-absences', date ? { date } : {}),

  getLivePresence: () =>
    apiGet<import('../types').LivePresenceItem[]>('/attendance/live-presence'),

  getPunctualityStats: (employeeId?: string) =>
    apiGet<import('../types').PunctualityStats>('/attendance/punctuality-stats', employeeId ? { employeeId } : {}),

  getRegularizations: (params?: { page?: number; limit?: number; status?: string }) =>
    apiGet<import('../types').RegularizationRequest[]>('/attendance/regularizations', params),

  createRegularization: (data: { date: string; requestedIn?: string; requestedOut?: string; reason: string; employeeId?: string }) =>
    apiPost<import('../types').RegularizationRequest>('/attendance/regularize', data),

  reviewRegularization: (id: string, action: 'APPROVE' | 'REJECT', note?: string) =>
    apiPost<import('../types').RegularizationRequest>(`/attendance/regularize/${id}/review`, { action, note }),

  getMobileHome: (employeeId?: string) =>
    apiGet<import('../types').MobileHomeResponse>('/attendance/mobile-home', employeeId ? { employeeId } : {}),

  punch: (data: {
    eventType: 'CHECK_IN' | 'CHECK_OUT' | 'BREAK_START' | 'BREAK_END';
    latitude?: number;
    longitude?: number;
    locationName?: string;
    note?: string;
    employeeId?: string;
  }) => apiPost<import('../types').PunchResponse>('/attendance/punch', data),

  requestLeave: (data: {
    date: string;
    type: import('../types').LeaveType;
    isFullDay: boolean;
    startTime?: string;
    endTime?: string;
    description: string;
    employeeId?: string;
  }) => apiPost<import('../types').LeavePermissionRecord>('/attendance/leave-request', data),

  reviewLeave: (id: string, action: 'APPROVE' | 'REJECT') =>
    apiPost<import('../types').LeavePermissionRecord>(`/attendance/leaves/${id}/review`, { action }),

  getPreallocatedLeaves: (params?: { employeeId?: string; year?: number }) =>
    apiGet<import('../types').PreallocatedLeavesResponse>('/attendance/preallocated-leaves', params),

  createPreallocatedLeaves: (data: {
    dates?: string[];
    startDate?: string;
    endDate?: string;
    type: import('../types').LeaveType;
    description?: string;
    skipNonWorkdays?: boolean;
    employeeId?: string;
  }) => apiPost<import('../types').CreatePreallocatedLeavesResult>('/attendance/preallocated-leaves', data),

  deletePreallocatedLeave: (id: string) =>
    apiDelete<{ deletedId: string; date: string }>(`/attendance/preallocated-leaves/${id}`),

  getStrengthCalendar: (params: { year: number; month: number; department?: string }) =>
    apiGet<import('../types').StrengthCalendarResponse>('/attendance/strength-calendar', params),

  updateAttendanceRecord: (
    id: string,
    data: {
      checkInTime?: string | null;
      checkOutTime?: string | null;
      status?: import('../types').AttendanceStatus | 'AUTO' | null;
      note?: string | null;
    }
  ) => apiPatch<AttendanceRecord>(`/attendance/records/${id}`, data),

  updateAttendanceRemark: (id: string, note: string | null) =>
    apiPatch<AttendanceRecord>(`/attendance/records/${id}`, { note }),

  upsertAttendanceRecord: (data: {
    employeeId: string;
    date: string;
    checkInTime?: string | null;
    checkOutTime?: string | null;
    status?: import('../types').AttendanceStatus | 'AUTO' | null;
    note?: string | null;
  }) => apiPut<AttendanceRecord>('/attendance/records', data),

  createManualEvent: (data: {
    employeeId: string;
    date: string;
    eventType: import('../types').AttendanceEventType;
    time: string;
    note?: string | null;
  }) => apiPost<AttendanceEvent>('/attendance/events', data),

  updateAttendanceEvent: (
    id: string,
    data: {
      eventType?: import('../types').AttendanceEventType;
      time?: string;
      note?: string | null;
    }
  ) => apiPatch<AttendanceEvent>(`/attendance/events/${id}`, data),

  deleteAttendanceEvent: (id: string, reason?: string) =>
    apiDelete<{ deletedId: string }>(`/attendance/events/${id}${reason ? `?reason=${encodeURIComponent(reason)}` : ''}`),
};

export const reportsService = {
  getMonthly: (year: number, month: number, employeeId?: string) =>
    apiGet('/reports/monthly', { year, month, ...(employeeId ? { employeeId } : {}) }),

  getPayrollSummary: (year: number, month: number) =>
    apiGet<{ year: number; month: number; summaries: import('../types').PayrollSummaryItem[] }>('/reports/payroll', { year, month }),

  downloadPayrollExcel: async (year: number, month: number) => {
    const { apiClient } = await import('./api.client');
    const response = await apiClient.get('/reports/export/payroll-excel', {
      params: { year, month },
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `payroll-summary-${year}-${month}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  downloadExcel: async (year: number, month: number) => {
    const { apiClient } = await import('./api.client');
    const response = await apiClient.get('/reports/export/excel', {
      params: { year, month },
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `attendance-${year}-${month}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
