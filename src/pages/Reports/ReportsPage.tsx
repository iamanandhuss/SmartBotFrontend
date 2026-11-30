import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { format } from 'date-fns';
import { Download } from 'lucide-react';
import { reportsService } from '../../services/attendance.service';
import { formatMinutes } from '../../utils/format';
import toast from 'react-hot-toast';

export default function ReportsPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const { data: monthly, isLoading, isError, refetch } = useQuery({
    queryKey: ['monthly-report', year, month],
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
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Monthly Reports & Payroll</h1>
          <p className="text-sm text-gray-500">View and export attendance timesheets and payroll hours</p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={async () => {
              try {
                await reportsService.downloadPayrollExcel(year, month);
                toast.success('Payroll summary Excel downloaded');
              } catch {
                toast.error('Failed to download payroll summary');
              }
            }}
            className="btn-secondary flex items-center gap-2 bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 font-semibold text-xs py-2 px-3 rounded-lg"
          >
            <Download size={14} className="text-emerald-600" />
            Export Payroll (Excel)
          </button>
          <button onClick={handleDownload} className="btn-primary flex items-center gap-2 text-xs py-2 px-3">
            <Download size={14} />
            Export Raw Attendance
          </button>
        </div>
      </div>

      {isError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 flex items-center justify-between gap-3">
          <span>The report could not be loaded from the API. Check the backend URL, server status, and your sign-in session.</span>
          <button className="font-semibold underline" onClick={() => void refetch()}>Retry</button>
        </div>
      )}

      {/* Period selector */}
      <div className="card">
        <div className="flex gap-4 items-end">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Year</label>
            <select className="input w-28" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {[2023, 2024, 2025, 2026].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Month</label>
            <select className="input w-36" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {format(new Date(2024, m - 1, 1), 'MMMM')}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Summary table */}
      <div className="card p-0 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">
            {format(new Date(year, month - 1, 1), 'MMMM yyyy')} Summary
          </h2>
        </div>
        {isLoading ? (
          <div className="text-center py-16 text-gray-400">Loading...</div>
        ) : summaries.length === 0 ? (
          <div className="text-center py-16 text-gray-400">No data for this period.</div>
        ) : (
          <div className="overflow-x-auto">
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
        )}
      </div>
    </div>
  );
}
