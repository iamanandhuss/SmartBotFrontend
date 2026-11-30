import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { format } from 'date-fns';
import { Download } from 'lucide-react';
import { reportsService } from '../../services/attendance.service';
import { formatMinutes } from '../../utils/format';
import { useAuthStore } from '../../store/auth.store';
import toast from 'react-hot-toast';

export default function ReportsPage() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const { data: monthly, isLoading, isError, refetch } = useQuery({
    queryKey: ['monthly-report', year, month, isAdmin ? 'all' : user?.employeeId],
    queryFn: () => reportsService.getMonthly(year, month) as any,
  });

  const handleDownload = async () => {
    try {
      await reportsService.downloadExcel(year, month);
      toast.success('Excel report downloaded');
    } catch {
      toast.error('Failed to download report');
    }
  };

  const summaries: any[] = monthly?.employeeSummaries ?? [];

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Monthly Reports & Payroll</h1>
          <p className="text-xs sm:text-sm text-gray-500">
            {isAdmin ? 'View and export attendance timesheets and payroll hours' : 'View your monthly attendance summary'}
          </p>
        </div>
        {isAdmin && (
          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <button
              onClick={async () => {
                try {
                  await reportsService.downloadPayrollExcel(year, month);
                  toast.success('Payroll summary Excel downloaded');
                } catch {
                  toast.error('Failed to download payroll summary');
                }
              }}
              className="btn-secondary flex items-center justify-center gap-1.5 bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 font-semibold text-xs py-2.5 sm:py-2 px-3 rounded-xl sm:rounded-lg"
            >
              <Download size={14} className="text-emerald-600 shrink-0" />
              <span className="truncate">Export Payroll</span>
            </button>
            <button
              onClick={handleDownload}
              className="btn-primary flex items-center justify-center gap-1.5 text-xs py-2.5 sm:py-2 px-3"
            >
              <Download size={14} className="shrink-0" />
              <span className="truncate">Export Attendance</span>
            </button>
          </div>
        )}
      </div>

      {isError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 flex items-center justify-between gap-3">
          <span>The report could not be loaded from the API. Check the backend URL and your sign-in session.</span>
          <button className="font-semibold underline shrink-0" onClick={() => void refetch()}>Retry</button>
        </div>
      )}

      {/* Period selector */}
      <div className="card">
        <div className="grid grid-cols-2 sm:flex gap-3 sm:gap-4 items-end">
          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Year</label>
            <select className="input sm:w-28" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {[2023, 2024, 2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Month</label>
            <select className="input sm:w-36" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {format(new Date(2024, m - 1, 1), 'MMMM')}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Summary view */}
      <div className="card p-0 overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">
            {format(new Date(year, month - 1, 1), 'MMMM yyyy')} Summary
          </h2>
        </div>
        {isLoading ? (
          <div className="text-center py-16 text-gray-400">Loading...</div>
        ) : summaries.length === 0 ? (
          <div className="text-center py-16 text-gray-400">No data for this period.</div>
        ) : (
          <>
            {/* Mobile Summary Cards (< md) */}
            <div className="md:hidden divide-y divide-gray-100">
              {summaries.map(({ employee, totals }: any) => (
                <div key={employee.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-gray-900">{employee.name}</p>
                      <p className="text-xs text-gray-500">
                        {employee.employeeCode} {employee.department ? `• ${employee.department}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-brand-700 bg-brand-50 px-2.5 py-1 rounded-full">
                      {formatMinutes(totals.workingMinutes)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs bg-gray-50 p-2.5 rounded-lg">
                    <div>
                      <span className="text-gray-400 block">Present</span>
                      <span className="font-bold text-green-600">{totals.presentDays}d</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Absent</span>
                      <span className="font-bold text-red-600">{totals.absentDays}d</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Leave / Perm</span>
                      <span className="font-bold text-amber-600">{totals.leaveDays + totals.permissionDays}d</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Late</span>
                      <span className="font-semibold text-orange-600">{totals.lateMinutes}m</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Early Out</span>
                      <span className="font-semibold text-pink-600">{totals.earlyDepartureMinutes}m</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Overtime</span>
                      <span className="font-semibold text-purple-600">{totals.overtimeMinutes}m</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {['Employee', 'Department', 'Present', 'Absent', 'Leave', 'Permission',
                      'Working Hours', 'Late (min)', 'Early Out (min)', 'Overtime (min)'].map((h) => (
                      <th key={h} className="text-left py-3 px-3 text-xs font-semibold text-gray-500 uppercase">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {summaries.map(({ employee, totals }: any) => (
                    <tr key={employee.id} className="hover:bg-gray-50">
                      <td className="py-3 px-3">
                        <div className="font-medium text-gray-900">{employee.name}</div>
                        <div className="text-xs text-gray-400">{employee.employeeCode}</div>
                      </td>
                      <td className="py-3 px-3 text-gray-500">{employee.department ?? '—'}</td>
                      <td className="py-3 px-3 text-green-600 font-medium">{totals.presentDays}</td>
                      <td className="py-3 px-3 text-red-600 font-medium">{totals.absentDays}</td>
                      <td className="py-3 px-3 text-yellow-600 font-medium">{totals.leaveDays}</td>
                      <td className="py-3 px-3 text-blue-600 font-medium">{totals.permissionDays}</td>
                      <td className="py-3 px-3 text-gray-700">{formatMinutes(totals.workingMinutes)}</td>
                      <td className="py-3 px-3 text-orange-600">{totals.lateMinutes}</td>
                      <td className="py-3 px-3 text-pink-600">{totals.earlyDepartureMinutes}</td>
                      <td className="py-3 px-3 text-purple-600">{totals.overtimeMinutes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
