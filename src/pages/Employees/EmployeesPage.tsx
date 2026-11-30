import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, useMemo } from 'react';
import { Search, PlusCircle, CheckCircle, XCircle, X, Clock, Edit2 } from 'lucide-react';
import { apiGet, apiPost, apiPatch } from '../../services/api.client';
import { Employee, Weekday, WorkSchedule } from '../../types';
import toast from 'react-hot-toast';

const WEEKDAYS: Weekday[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

interface EditableDaySchedule {
  weekday: Weekday;
  isWorkday: boolean;
  scheduledInTime: string;
  scheduledOutTime: string;
  graceMinutes: number;
  isOvernightShift: boolean;
}

export default function EmployeesPage() {
  const [search, setSearch] = useState('');
  const [isActive, setIsActive] = useState<string>('true');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);

  // Schedule editor modal state
  const [editingScheduleEmployee, setEditingScheduleEmployee] = useState<Employee | null>(null);
  const [bulkInTime, setBulkInTime] = useState('09:00');
  const [bulkOutTime, setBulkOutTime] = useState('18:00');
  const [bulkGrace, setBulkGrace] = useState(5);
  const [scheduleDraft, setScheduleDraft] = useState<EditableDaySchedule[]>([]);

  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['employees', search, isActive],
    queryFn: () =>
      apiGet<{ data: Employee[]; meta: any }>('/employees', {
        search: search || undefined,
        isActive: isActive,
        limit: 50,
      }),
    staleTime: 30_000,
  });

  const employees = useMemo(() => {
    return (data as unknown as Employee[]) ?? [];
  }, [data]);

  // Form State for Add Employee
  const [name, setName] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [telegramId, setTelegramId] = useState('');
  const [telegramUsername, setTelegramUsername] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [position, setPosition] = useState('Staff');
  const [inTime, setInTime] = useState('09:00');
  const [outTime, setOutTime] = useState('18:00');
  const [graceMinutes, setGraceMinutes] = useState(5);

  const createMutation = useMutation({
    mutationFn: (newEmp: any) => apiPost('/employees', newEmp),
    onSuccess: () => {
      toast.success('Employee created successfully!');
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      setShowAddModal(false);
      resetForm();
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.error?.message || 'Failed to create employee';
      toast.error(msg);
    },
  });

  const updateScheduleMutation = useMutation({
    mutationFn: ({ id, schedule }: { id: string; schedule: EditableDaySchedule[] }) =>
      apiPatch(`/employees/${id}`, { schedule }),
    onSuccess: (_, variables) => {
      toast.success('Regular Time In & Time Out updated successfully!');
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-employee'] });
      setEditingScheduleEmployee(null);

      // Also update selectedEmployee if open
      if (selectedEmployee && selectedEmployee.id === variables.id) {
        setSelectedEmployee({
          ...selectedEmployee,
          workSchedules: variables.schedule as unknown as WorkSchedule[],
        });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.error?.message || 'Failed to update schedule';
      toast.error(msg);
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      apiPatch(`/employees/${id}/${active ? 'activate' : 'deactivate'}`),
    onSuccess: () => {
      toast.success('Status updated');
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      if (selectedEmployee) {
        setSelectedEmployee({
          ...selectedEmployee,
          isActive: !selectedEmployee.isActive,
        });
      }
    },
    onError: () => toast.error('Failed to update employee status'),
  });

  const resetForm = () => {
    setName('');
    setEmployeeCode('');
    setTelegramId('');
    setTelegramUsername('');
    setEmail('');
    setDepartment('Engineering');
    setPosition('Staff');
    setInTime('09:00');
    setOutTime('18:00');
    setGraceMinutes(5);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !employeeCode) {
      toast.error('Please fill in required fields');
      return;
    }

    const schedule = WEEKDAYS.map((day) => ({
      weekday: day,
      isWorkday: day !== 'SATURDAY' && day !== 'SUNDAY',
      scheduledInTime: inTime,
      scheduledOutTime: outTime,
      graceMinutes: Number(graceMinutes),
      isOvernightShift: false,
    }));

    createMutation.mutate({
      name,
      employeeCode,
      telegramId: telegramId || undefined,
      telegramUsername: telegramUsername || undefined,
      email: email || undefined,
      department,
      position,
      schedule,
    });
  };

  // Open schedule editor for an employee
  const openScheduleEditor = (emp: Employee) => {
    setEditingScheduleEmployee(emp);

    // Find default workday in/out if available
    const existingWorkday = emp.workSchedules?.find((s) => s.isWorkday);
    const defaultIn = existingWorkday?.scheduledInTime || '09:00';
    const defaultOut = existingWorkday?.scheduledOutTime || '18:00';
    const defaultGrace = existingWorkday?.graceMinutes ?? 5;

    setBulkInTime(defaultIn);
    setBulkOutTime(defaultOut);
    setBulkGrace(defaultGrace);

    // Build draft for all 7 days
    const draft: EditableDaySchedule[] = WEEKDAYS.map((day) => {
      const match = emp.workSchedules?.find((s) => s.weekday === day);
      if (match) {
        return {
          weekday: day,
          isWorkday: match.isWorkday,
          scheduledInTime: match.scheduledInTime,
          scheduledOutTime: match.scheduledOutTime,
          graceMinutes: match.graceMinutes,
          isOvernightShift: match.isOvernightShift ?? false,
        };
      }
      return {
        weekday: day,
        isWorkday: day !== 'SATURDAY' && day !== 'SUNDAY',
        scheduledInTime: defaultIn,
        scheduledOutTime: defaultOut,
        graceMinutes: defaultGrace,
        isOvernightShift: false,
      };
    });

    setScheduleDraft(draft);
  };

  // Bulk apply regular in/out to workdays
  const applyBulkSchedule = (toAllDays = false) => {
    setScheduleDraft((prev) =>
      prev.map((day) => {
        if (toAllDays || day.isWorkday) {
          return {
            ...day,
            scheduledInTime: bulkInTime,
            scheduledOutTime: bulkOutTime,
            graceMinutes: bulkGrace,
          };
        }
        return day;
      })
    );
    toast.success(
      toAllDays
        ? `Applied ${bulkInTime} - ${bulkOutTime} to all 7 days`
        : `Applied ${bulkInTime} - ${bulkOutTime} to workdays`
    );
  };

  // Save regular schedule mutation
  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingScheduleEmployee) return;

    updateScheduleMutation.mutate({
      id: editingScheduleEmployee.id,
      schedule: scheduleDraft,
    });
  };

  const getScheduleSummary = (emp: Employee) => {
    if (!emp.workSchedules || emp.workSchedules.length === 0) return 'No schedule';
    const workday = emp.workSchedules.find((s) => s.isWorkday);
    if (!workday) return 'All Days Off';
    const count = emp.workSchedules.filter((s) => s.isWorkday).length;
    return `${workday.scheduledInTime} - ${workday.scheduledOutTime} (${count}d/wk)`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Employees & Work Schedules</h1>
          <p className="text-xs sm:text-sm text-gray-500">
            Configure employee profiles, Telegram accounts, and regular Time In / Time Out schedules
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="btn-primary flex items-center justify-center gap-2 w-full sm:w-auto text-sm"
        >
          <PlusCircle size={16} />
          Add Employee
        </button>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              className="input pl-9"
              placeholder="Search by name, code, or username..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="input w-full sm:w-auto"
            value={isActive}
            onChange={(e) => setIsActive(e.target.value)}
          >
            <option value="true">Active Only</option>
            <option value="false">Inactive Only</option>
          </select>
        </div>
      </div>

      {/* List / Table */}
      <div className="card p-0 overflow-hidden">
        {isLoading ? (
          <div className="text-center py-16 text-gray-400">Loading employees...</div>
        ) : employees.length === 0 ? (
          <div className="text-center py-16 text-gray-400">No employees found.</div>
        ) : (
          <>
            {/* Mobile Cards (< md) */}
            <div className="md:hidden divide-y divide-gray-100">
              {employees.map((emp) => (
                <div key={emp.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-gray-900 text-sm">{emp.name}</span>
                        <span className="font-mono text-[11px] bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded font-semibold">
                          {emp.employeeCode}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5 truncate">
                        {emp.department || 'General'} {emp.email ? `• ${emp.email}` : ''}
                      </p>
                    </div>
                    {emp.isActive ? (
                      <span className="inline-flex items-center gap-1 text-green-700 bg-green-50 px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0">
                        <CheckCircle size={11} /> Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0">
                        <XCircle size={11} /> Inactive
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-gray-800 bg-gray-100 px-2 py-1 rounded">
                      ⏱ {getScheduleSummary(emp)}
                    </span>
                    {emp.telegramId ? (
                      <span className="bg-blue-50 text-blue-700 px-2 py-1 rounded font-mono font-medium">
                        TG: {emp.telegramId}
                      </span>
                    ) : (
                      <span className="text-gray-400 italic">TG Not Linked</span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      onClick={() => openScheduleEditor(emp)}
                      className="py-2 px-3 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Edit2 size={13} />
                      Set Hours
                    </button>
                    <button
                      onClick={() => setSelectedEmployee(emp)}
                      className="py-2 px-3 rounded-lg bg-gray-100 text-gray-700 text-xs font-semibold text-center"
                    >
                      View Details
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {['Code', 'Name', 'Department', 'Telegram ID', 'Regular Time In / Out', 'Status', 'Actions'].map((h) => (
                      <th key={h} className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {employees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4 font-mono text-xs text-gray-700 font-semibold">{emp.employeeCode}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-gray-900">{emp.name}</div>
                        {emp.email && <div className="text-xs text-gray-400">{emp.email}</div>}
                      </td>
                      <td className="py-3 px-4 text-gray-600">{emp.department ?? '—'}</td>
                      <td className="py-3 px-4 font-mono text-xs text-gray-500">
                        {emp.telegramId ? (
                          <span className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded font-medium">
                            {emp.telegramId}
                          </span>
                        ) : (
                          <span className="text-gray-400 italic">Not Linked</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-gray-800 bg-gray-100 px-2 py-1 rounded">
                            {getScheduleSummary(emp)}
                          </span>
                          <button
                            onClick={() => openScheduleEditor(emp)}
                            className="text-brand-600 hover:text-brand-800 p-1 rounded hover:bg-brand-50"
                            title="Edit Regular Time In & Out"
                          >
                            <Clock size={14} />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {emp.isActive ? (
                          <span className="flex items-center gap-1 text-green-600 text-xs font-medium">
                            <CheckCircle size={12} /> Active
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-gray-400 text-xs font-medium">
                            <XCircle size={12} /> Inactive
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => openScheduleEditor(emp)}
                            className="text-xs font-semibold text-brand-600 hover:text-brand-800 flex items-center gap-1"
                          >
                            <Edit2 size={12} />
                            Set Hours
                          </button>
                          <button
                            onClick={() => setSelectedEmployee(emp)}
                            className="text-gray-500 hover:text-gray-700 text-xs font-medium"
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* ──────────────────────────────────────────────────────────────────────────
          MODAL 1: EDIT REGULAR TIME IN & TIME OUT (SCHEDULE MANAGER)
         ────────────────────────────────────────────────────────────────────────── */}
      {editingScheduleEmployee && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <Clock size={20} className="text-brand-600" />
                  Set Regular Time In & Time Out
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Configure designated working hours for{' '}
                  <span className="font-semibold text-gray-800">{editingScheduleEmployee.name}</span> (
                  {editingScheduleEmployee.employeeCode})
                </p>
              </div>
              <button
                onClick={() => setEditingScheduleEmployee(null)}
                className="text-gray-400 hover:text-gray-600 p-1"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveSchedule} className="space-y-5">
              {/* Quick / Regular Hours Banner */}
              <div className="bg-brand-50 border border-brand-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-brand-800">
                    Quick Regular Schedule Setup
                  </h4>
                  <span className="text-[11px] text-brand-600 font-medium">
                    Apply standardized hours across days
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Regular Time IN
                    </label>
                    <input
                      type="time"
                      className="input text-sm font-mono font-semibold"
                      value={bulkInTime}
                      onChange={(e) => setBulkInTime(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Regular Time OUT
                    </label>
                    <input
                      type="time"
                      className="input text-sm font-mono font-semibold"
                      value={bulkOutTime}
                      onChange={(e) => setBulkOutTime(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Late Grace (mins)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      className="input text-sm font-mono"
                      value={bulkGrace}
                      onChange={(e) => setBulkGrace(Number(e.target.value))}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => applyBulkSchedule(false)}
                    className="text-xs bg-brand-600 text-white font-medium px-3 py-1.5 rounded-lg hover:bg-brand-700 transition"
                  >
                    Apply to Workdays (Mon - Fri)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyBulkSchedule(true)}
                    className="text-xs bg-white text-brand-700 border border-brand-300 font-medium px-3 py-1.5 rounded-lg hover:bg-brand-100 transition"
                  >
                    Apply to All 7 Days
                  </button>
                </div>
              </div>

              {/* Day-by-Day Customized Schedule */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                    Weekly Schedule Detail (Per-Day Customization)
                  </h4>
                  <span className="text-[11px] text-gray-400">
                    Check or uncheck Workday to set days off
                  </span>
                </div>

                <div className="border rounded-xl overflow-x-auto">
                  <div className="min-w-[500px] divide-y divide-gray-100">
                    <div className="grid grid-cols-12 bg-gray-50 text-[11px] font-semibold text-gray-500 uppercase px-3 py-2">
                      <span className="col-span-3">Weekday</span>
                      <span className="col-span-2">Workday?</span>
                      <span className="col-span-3">Regular IN</span>
                      <span className="col-span-3">Regular OUT</span>
                      <span className="col-span-1 text-center">Grace</span>
                    </div>

                    {scheduleDraft.map((item, idx) => (
                      <div
                        key={item.weekday}
                        className={`grid grid-cols-12 items-center px-3 py-2 text-xs gap-2 transition ${
                          item.isWorkday ? 'bg-white' : 'bg-gray-50/60 text-gray-400'
                        }`}
                      >
                        <span className="col-span-3 font-semibold text-gray-800">
                          {item.weekday.slice(0, 3)}
                          <span className="hidden sm:inline">{item.weekday.slice(3).toLowerCase()}</span>
                        </span>

                        <div className="col-span-2">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.isWorkday}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setScheduleDraft((prev) =>
                                  prev.map((d, i) => (i === idx ? { ...d, isWorkday: checked } : d))
                                );
                              }}
                              className="rounded text-brand-600 focus:ring-brand-500"
                            />
                            <span className={item.isWorkday ? 'text-green-600 font-semibold' : 'text-gray-400'}>
                              {item.isWorkday ? 'Active' : 'Off'}
                            </span>
                          </label>
                        </div>

                        <div className="col-span-3">
                          <input
                            type="time"
                            disabled={!item.isWorkday}
                            value={item.scheduledInTime}
                            onChange={(e) => {
                              const val = e.target.value;
                              setScheduleDraft((prev) =>
                                prev.map((d, i) => (i === idx ? { ...d, scheduledInTime: val } : d))
                              );
                            }}
                            className="input py-1 px-2 text-xs font-mono disabled:opacity-40"
                            required={item.isWorkday}
                          />
                        </div>

                        <div className="col-span-3">
                          <input
                            type="time"
                            disabled={!item.isWorkday}
                            value={item.scheduledOutTime}
                            onChange={(e) => {
                              const val = e.target.value;
                              setScheduleDraft((prev) =>
                                prev.map((d, i) => (i === idx ? { ...d, scheduledOutTime: val } : d))
                              );
                            }}
                            className="input py-1 px-2 text-xs font-mono disabled:opacity-40"
                            required={item.isWorkday}
                          />
                        </div>

                        <div className="col-span-1 text-center">
                          <input
                            type="number"
                            min={0}
                            max={60}
                            disabled={!item.isWorkday}
                            value={item.graceMinutes}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setScheduleDraft((prev) =>
                                prev.map((d, i) => (i === idx ? { ...d, graceMinutes: val } : d))
                              );
                            }}
                            className="input py-1 px-1 text-center text-xs font-mono disabled:opacity-40"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setEditingScheduleEmployee(null)}
                  className="btn-secondary text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateScheduleMutation.isPending}
                  className="btn-primary text-sm flex items-center gap-1.5"
                >
                  {updateScheduleMutation.isPending ? 'Saving Schedule...' : 'Save Regular Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          MODAL 2: ADD EMPLOYEE MODAL
         ────────────────────────────────────────────────────────────────────────── */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-lg font-bold text-gray-900">Add New Employee</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    className="input text-sm"
                    placeholder="e.g. Anandhu"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Employee Code *</label>
                  <input
                    type="text"
                    required
                    className="input text-sm font-mono"
                    placeholder="e.g. EMP002"
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Telegram User ID</label>
                  <input
                    type="text"
                    className="input text-sm font-mono"
                    placeholder="e.g. 7990298975"
                    value={telegramId}
                    onChange={(e) => setTelegramId(e.target.value)}
                  />
                  <span className="text-[10px] text-gray-400">Unique numeric Telegram sender ID</span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Telegram Username</label>
                  <input
                    type="text"
                    className="input text-sm font-mono"
                    placeholder="e.g. anandhu_dev"
                    value={telegramUsername}
                    onChange={(e) => setTelegramUsername(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Department</label>
                  <input
                    type="text"
                    className="input text-sm"
                    placeholder="e.g. Engineering"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Position</label>
                  <input
                    type="text"
                    className="input text-sm"
                    placeholder="e.g. Developer"
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Email Address</label>
                <input
                  type="email"
                  className="input text-sm"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              {/* Regular Schedule Settings */}
              <div className="border-t pt-3 space-y-2">
                <h4 className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Initial Regular Schedule (Mon - Fri)
                </h4>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-gray-500 mb-1">Regular Time IN</label>
                    <input
                      type="time"
                      className="input text-sm font-mono"
                      value={inTime}
                      onChange={(e) => setInTime(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-gray-500 mb-1">Regular Time OUT</label>
                    <input
                      type="time"
                      className="input text-sm font-mono"
                      value={outTime}
                      onChange={(e) => setOutTime(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-gray-500 mb-1">Grace (mins)</label>
                    <input
                      type="number"
                      className="input text-sm font-mono"
                      min={0}
                      max={60}
                      value={graceMinutes}
                      onChange={(e) => setGraceMinutes(Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="btn-secondary text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="btn-primary text-sm"
                >
                  {createMutation.isPending ? 'Saving...' : 'Create Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          MODAL 3: VIEW EMPLOYEE DETAILS
         ────────────────────────────────────────────────────────────────────────── */}
      {selectedEmployee && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl max-w-xl w-full p-4 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold">
                  {selectedEmployee.name.charAt(0)}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">{selectedEmployee.name}</h3>
                  <p className="text-xs text-gray-500">
                    {selectedEmployee.employeeCode} • {selectedEmployee.department || 'General'} •{' '}
                    {selectedEmployee.position || 'Staff'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedEmployee(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={20} />
              </button>
            </div>

            {/* Employee Details Grid */}
            <div className="grid grid-cols-2 gap-4 text-xs bg-gray-50 p-3 rounded-lg">
              <div>
                <span className="text-gray-400 block">Telegram ID:</span>
                <span className="font-mono font-medium text-gray-800">
                  {selectedEmployee.telegramId || 'Not linked'}
                </span>
              </div>
              <div>
                <span className="text-gray-400 block">Telegram Username:</span>
                <span className="font-mono font-medium text-gray-800">
                  {selectedEmployee.telegramUsername ? `@${selectedEmployee.telegramUsername}` : 'None'}
                </span>
              </div>
              <div>
                <span className="text-gray-400 block">Email:</span>
                <span className="text-gray-800">{selectedEmployee.email || '—'}</span>
              </div>
              <div>
                <span className="text-gray-400 block">Status:</span>
                <span className={selectedEmployee.isActive ? 'text-green-600 font-semibold' : 'text-red-600 font-semibold'}>
                  {selectedEmployee.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
            </div>

            {/* Weekly Schedule Preview */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Configured Work Schedule
                </h4>
                <button
                  onClick={() => {
                    const emp = selectedEmployee;
                    setSelectedEmployee(null);
                    openScheduleEditor(emp);
                  }}
                  className="text-xs text-brand-600 hover:underline font-semibold flex items-center gap-1"
                >
                  <Clock size={12} /> Edit Regular Times
                </button>
              </div>

              <div className="border rounded-lg overflow-x-auto text-xs">
                <table className="min-w-full divide-y divide-gray-100">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium text-gray-500">Day</th>
                      <th className="px-3 py-2 text-left font-medium text-gray-500">Status</th>
                      <th className="px-3 py-2 text-left font-medium text-gray-500">Time IN</th>
                      <th className="px-3 py-2 text-left font-medium text-gray-500">Time OUT</th>
                      <th className="px-3 py-2 text-left font-medium text-gray-500">Grace</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50 font-mono">
                    {selectedEmployee.workSchedules?.map((s) => (
                      <tr key={s.id} className={s.isWorkday ? 'bg-white' : 'bg-gray-50 text-gray-400'}>
                        <td className="px-3 py-1.5 font-sans font-medium text-gray-800">{s.weekday}</td>
                        <td className="px-3 py-1.5">
                          {s.isWorkday ? (
                            <span className="text-green-600 font-semibold">Workday</span>
                          ) : (
                            <span className="text-gray-400">Off</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5">{s.isWorkday ? s.scheduledInTime : '—'}</td>
                        <td className="px-3 py-1.5">{s.isWorkday ? s.scheduledOutTime : '—'}</td>
                        <td className="px-3 py-1.5">{s.isWorkday ? `${s.graceMinutes}m` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex justify-between items-center pt-3 border-t">
              <button
                type="button"
                onClick={() =>
                  toggleStatusMutation.mutate({
                    id: selectedEmployee.id,
                    active: !selectedEmployee.isActive,
                  })
                }
                className={`text-xs px-3 py-1.5 rounded font-medium border ${
                  selectedEmployee.isActive
                    ? 'border-red-200 text-red-600 hover:bg-red-50'
                    : 'border-green-200 text-green-600 hover:bg-green-50'
                }`}
              >
                {selectedEmployee.isActive ? 'Deactivate Employee' : 'Activate Employee'}
              </button>
              <button
                onClick={() => setSelectedEmployee(null)}
                className="btn-secondary text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
