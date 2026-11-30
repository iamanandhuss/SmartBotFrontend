import { apiGet, apiPost } from './api.client';
import { DashboardSummary, AttendanceRecord, AttendanceEvent } from '../types';

export const attendanceService = {
  getSummary: (date?: string) =>
    apiGet<DashboardSummary>('/attendance/summary', date ? { date } : {}),

  getDaily: (date?: string) =>
    apiGet<AttendanceRecord[]>('/attendance/daily', date ? { date } : {}),

  getEmployeeHistory: (
    employeeId: string,
    params?: { startDate?: string; endDate?: string; page?: number; limit?: number }
  ) => apiGet<AttendanceRecord[]>(`/attendance/employee/${employeeId}`, params),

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
