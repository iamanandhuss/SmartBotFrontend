import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, useMemo } from 'react';
import { Search, PlusCircle, CheckCircle, XCircle, X, Clock, Edit2, KeyRound, RefreshCw, Tag, UserCog } from 'lucide-react';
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

const DEFAULT_GROUP_SUGGESTIONS = [
  'General',
  'Engineering',
  'Operations',
  'Sales',
  'Support',
  'Field Team',
  'Morning Shift',
  'Evening Shift',
];

function generateShortPasskey(length = 4): string {
  const digits = '0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += digits[Math.floor(Math.random() * digits.length)];
  }
  return result;
}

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
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);

  // Schedule editor modal state
  const [editingScheduleEmployee, setEditingScheduleEmployee] = useState<Employee | null>(null);
  const [bulkInTime, setBulkInTime] = useState('09:00');
  const [bulkOutTime, setBulkOutTime] = useState('18:00');
  const [bulkGrace, setBulkGrace] = useState(5);
  const [scheduleDraft, setScheduleDraft] = useState<EditableDaySchedule[]>([]);

  // Passkey modal state
  const [passkeyEmployee, setPasskeyEmployee] = useState<Employee | null>(null);
  const [newPasskeyValue, setNewPasskeyValue] = useState('');

  // Edit profile / classification modal state
  const [editingProfileEmployee, setEditingProfileEmployee] = useState<Employee | null>(null);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editPosition, setEditPosition] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editTelegramId, setEditTelegramId] = useState('');
  const [editTelegramUsername, setEditTelegramUsername] = useState('');
  const [editAnnualLeaveQuota, setEditAnnualLeaveQuota] = useState('');

  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['employees', search, isActive],
    queryFn: () =>
      apiGet<{ data: Employee[]; meta: any }>('/employees', {
        search: search || undefined,
        isActive: isActive,
        limit: 100,
      }),
    staleTime: 30_000,
  });

  const allEmployees = useMemo(() => {
    return (data as unknown as Employee[]) ?? [];
  }, [data]);

  const availableGroups = useMemo(() => {
    const groups = new Set<string>();
    allEmployees.forEach((emp) => {
      if (emp.department && emp.department.trim()) {
        groups.add(emp.department.trim());
      }
    });
    return Array.from(groups).sort((a, b) => a.localeCompare(b));
  }, [allEmployees]);

  const groupSuggestions = useMemo(() => {
    return Array.from(new Set([...availableGroups, ...DEFAULT_GROUP_SUGGESTIONS]));
  }, [availableGroups]);

  const employees = useMemo(() => {
    if (departmentFilter === 'ALL') return allEmployees;
    return allEmployees.filter(
      (emp) => (emp.department?.trim() || 'General') === departmentFilter
    );
  }, [allEmployees, departmentFilter]);

  // Form State for Add Employee
  const [name, setName] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [passkey, setPasskey] = useState('');
  const [showTelegramLink, setShowTelegramLink] = useState(false);
  const [telegramId, setTelegramId] = useState('');
  const [telegramUsername, setTelegramUsername] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('General');
  const [position, setPosition] = useState('Staff');
  const [annualLeaveQuota, setAnnualLeaveQuota] = useState('');
  const [inTime, setInTime] = useState('09:00');
  const [outTime, setOutTime] = useState('18:00');
  const [graceMinutes, setGraceMinutes] = useState(5);

  const suggestNextEmployeeCode = () => {
    let maxNum = 0;
    allEmployees.forEach((emp) => {
      const m = /^EMP(\d+)$/i.exec(emp.employeeCode || '');
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    return `EMP${String(maxNum + 1).padStart(3, '0')}`;
  };

  const openAddEmployeeModal = () => {
    resetForm();
    setEmployeeCode(suggestNextEmployeeCode());
    setPasskey(generateShortPasskey(4));
    setShowAddModal(true);
  };

  const createMutation = useMutation({
    mutationFn: (newEmp: any) => apiPost('/employees', newEmp),
    onSuccess: (_res, variables) => {
      toast.success(`Employee created! Code: ${variables.employeeCode} • Passkey: ${variables.passkey}`);
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      setShowAddModal(false);
      resetForm();
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.error?.message || 'Failed to create employee';
      toast.error(msg);
    },
  });

  const setPasskeyMutation = useMutation({
    mutationFn: ({ id, passkey }: { id: string; passkey: string }) =>
      apiPatch(`/employees/${id}/passkey`, { passkey }),
    onSuccess: (_, variables) => {
      toast.success(`Passkey updated for ${passkeyEmployee?.employeeCode}!`);
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      if (selectedEmployee && selectedEmployee.id === variables.id) {
        setSelectedEmployee({ ...selectedEmployee, hasPasskey: true });
      }
      setPasskeyEmployee(null);
      setNewPasskeyValue('');
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.error?.message || 'Failed to update passkey';
      toast.error(msg);
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) =>
      apiPatch(`/employees/${id}`, payload),
    onSuccess: (updated: any) => {
      toast.success('Employee profile & classification updated!');
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      if (selectedEmployee && updated && selectedEmployee.id === updated.id) {
        setSelectedEmployee(updated);
      }
      setEditingProfileEmployee(null);
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.error?.message || 'Failed to update employee';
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
    setPasskey('');
    setShowTelegramLink(false);
    setTelegramId('');
    setTelegramUsername('');
    setEmail('');
    setDepartment('General');
    setPosition('Staff');
    setAnnualLeaveQuota('');
    setInTime('09:00');
    setOutTime('18:00');
    setGraceMinutes(5);
  };

  const openPasskeyModal = (emp: Employee) => {
    setPasskeyEmployee(emp);
    setNewPasskeyValue(generateShortPasskey(4));
  };

  const openProfileEditor = (emp: Employee) => {
    setEditingProfileEmployee(emp);
    setEditName(emp.name);
    setEditCode(emp.employeeCode);
    setEditDepartment(emp.department || 'General');
    setEditPosition(emp.position || 'Staff');
    setEditEmail(emp.email || '');
    setEditTelegramId(emp.telegramId || '');
    setEditTelegramUsername(emp.telegramUsername || '');
    setEditAnnualLeaveQuota(
      emp.annualLeaveQuota !== undefined && emp.annualLeaveQuota !== null
        ? String(emp.annualLeaveQuota)
        : ''
    );
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !employeeCode.trim()) {
      toast.error('Please enter Full Name and Employee Code');
      return;
    }
    if (passkey.trim().length < 4) {
      toast.error('Short Passkey must be at least 4 characters');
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
      name: name.trim(),
      employeeCode: employeeCode.trim(),
      passkey: passkey.trim(),
      telegramId: telegramId.trim() || undefined,
      telegramUsername: telegramUsername.trim() || undefined,
      email: email.trim() || undefined,
      department: department.trim() || 'General',
      position: position.trim() || 'Staff',
      annualLeaveQuota: annualLeaveQuota.trim() ? Number(annualLeaveQuota.trim()) : null,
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
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Employees, Groups &amp; Passkeys</h1>
          <p className="text-xs sm:text-sm text-gray-500">
            Classify users by group, assign Employee Codes &amp; short Passkeys, and manage Time In / Time Out schedules
          </p>
        </div>
        <button
          onClick={openAddEmployeeModal}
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
              placeholder="Search by name, code, or group..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="input w-full sm:w-auto"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
          >
            <option value="ALL">All Groups / Classifications</option>
            {availableGroups.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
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
                        <span className="font-mono text-[11px] bg-gray-100 text-gray-800 px-1.5 py-0.5 rounded font-semibold">
                          {emp.employeeCode}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5 truncate">
                        {emp.department || 'General'} {emp.position ? `• ${emp.position}` : ''}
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
                    {emp.hasPasskey ? (
                      <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-1 rounded font-medium inline-flex items-center gap-1">
                        <KeyRound size={11} /> Passkey Set
                      </span>
                    ) : (
                      <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2 py-1 rounded font-medium inline-flex items-center gap-1">
                        <KeyRound size={11} /> No Passkey
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <button
                      onClick={() => openPasskeyModal(emp)}
                      className="py-2 px-2 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <KeyRound size={12} />
                      Passkey
                    </button>
                    <button
                      onClick={() => openScheduleEditor(emp)}
                      className="py-2 px-2 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <Edit2 size={12} />
                      Hours
                    </button>
                    <button
                      onClick={() => setSelectedEmployee(emp)}
                      className="py-2 px-2 rounded-lg bg-gray-100 text-gray-700 text-xs font-semibold text-center"
                    >
                      Details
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
                    {['Code', 'Name', 'Group / Classification', 'Passkey', 'Regular Time In / Out', 'Status', 'Actions'].map((h) => (
                      <th key={h} className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {employees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4 font-mono text-xs text-gray-800 font-bold">{emp.employeeCode}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-gray-900">{emp.name}</div>
                        {emp.email && <div className="text-xs text-gray-400">{emp.email}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded text-xs font-medium">
                          <Tag size={11} />
                          {emp.department || 'General'}
                        </div>
                        {emp.position && (
                          <div className="text-[11px] text-gray-400 mt-0.5">{emp.position}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          {emp.hasPasskey ? (
                            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-xs font-medium inline-flex items-center gap-1">
                              <KeyRound size={11} /> Active
                            </span>
                          ) : (
                            <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded text-xs font-medium">
                              Not Set
                            </span>
                          )}
                          <button
                            onClick={() => openPasskeyModal(emp)}
                            className="text-xs font-semibold text-brand-600 hover:underline"
                          >
                            {emp.hasPasskey ? 'Reset' : 'Set'}
                          </button>
                        </div>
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
                            onClick={() => openProfileEditor(emp)}
                            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                          >
                            <UserCog size={12} />
                            Edit
                          </button>
                          <button
                            onClick={() => openScheduleEditor(emp)}
                            className="text-xs font-semibold text-brand-600 hover:text-brand-800 flex items-center gap-1"
                          >
                            <Edit2 size={12} />
                            Hours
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
          MODAL 2: ADD EMPLOYEE MODAL (Code, Classification & Short Passkey)
         ────────────────────────────────────────────────────────────────────────── */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Add Team Member</h3>
                <p className="text-xs text-gray-500">Create a classified user with Employee Code &amp; Short Passkey</p>
              </div>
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
                    className="input text-sm font-mono uppercase"
                    placeholder="e.g. EMP002 or DEV01"
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                  />
                </div>
              </div>

              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                    <KeyRound size={13} /> Short Sign-In Passkey *
                  </label>
                  <button
                    type="button"
                    onClick={() => setPasskey(generateShortPasskey(4))}
                    className="text-[11px] font-semibold text-amber-800 hover:text-amber-950 inline-flex items-center gap-1"
                  >
                    <RefreshCw size={11} /> Generate PIN
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={32}
                  className="input text-sm font-mono tracking-widest bg-white"
                  placeholder="Min 4 chars (e.g. 4829)"
                  value={passkey}
                  onChange={(e) => setPasskey(e.target.value)}
                />
                <p className="text-[11px] text-amber-800">
                  Share this Code (<strong>{employeeCode || 'CODE'}</strong>) and Passkey with the user to sign in.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Group / Classification</label>
                  <input
                    type="text"
                    list="group-classifications"
                    className="input text-sm"
                    placeholder="e.g. Sales, Team A, Shift 1"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                  />
                  <datalist id="group-classifications">
                    {groupSuggestions.map((g) => (
                      <option key={g} value={g} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Category / Position</label>
                  <input
                    type="text"
                    className="input text-sm"
                    placeholder="e.g. Staff, Lead"
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Email Address (Optional)</label>
                  <input
                    type="email"
                    className="input text-sm"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Annual Leave Quota (Optional)</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    className="input text-sm"
                    placeholder="Unlimited if blank (e.g. 12)"
                    value={annualLeaveQuota}
                    onChange={(e) => setAnnualLeaveQuota(e.target.value)}
                  />
                </div>
              </div>

              {/* Optional Telegram link for Group Check-ins */}
              <div className="border rounded-lg p-3 bg-gray-50">
                <button
                  type="button"
                  onClick={() => setShowTelegramLink((v) => !v)}
                  className="text-xs font-semibold text-gray-600 hover:text-gray-900 flex items-center justify-between w-full"
                >
                  <span>Optional: Link Telegram (for group check-in messages)</span>
                  <span>{showTelegramLink ? 'Hide' : 'Add'}</span>
                </button>
                {showTelegramLink && (
                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <div>
                      <label className="block text-[11px] text-gray-500 mb-1">Telegram User ID</label>
                      <input
                        type="text"
                        className="input text-xs font-mono bg-white"
                        placeholder="e.g. 7990298975"
                        value={telegramId}
                        onChange={(e) => setTelegramId(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-gray-500 mb-1">Telegram @username</label>
                      <input
                        type="text"
                        className="input text-xs font-mono bg-white"
                        placeholder="e.g. anandhu_dev"
                        value={telegramUsername}
                        onChange={(e) => setTelegramUsername(e.target.value)}
                      />
                    </div>
                  </div>
                )}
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
                <span className="text-gray-400 block">Employee Code:</span>
                <span className="font-mono font-bold text-gray-900">{selectedEmployee.employeeCode}</span>
              </div>
              <div>
                <span className="text-gray-400 block">Sign-In Passkey:</span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className={selectedEmployee.hasPasskey ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                    {selectedEmployee.hasPasskey ? 'Configured' : 'Not Set'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openPasskeyModal(selectedEmployee)}
                    className="text-brand-600 hover:underline font-semibold"
                  >
                    {selectedEmployee.hasPasskey ? 'Reset' : 'Set Passkey'}
                  </button>
                </div>
              </div>
              <div>
                <span className="text-gray-400 block">Group / Classification:</span>
                <span className="font-medium text-gray-800">{selectedEmployee.department || 'General'}</span>
              </div>
              <div>
                <span className="text-gray-400 block">Status:</span>
                <span className={selectedEmployee.isActive ? 'text-green-600 font-semibold' : 'text-red-600 font-semibold'}>
                  {selectedEmployee.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div>
                <span className="text-gray-400 block">Email:</span>
                <span className="text-gray-800">{selectedEmployee.email || '—'}</span>
              </div>
              <div>
                <span className="text-gray-400 block">Telegram Link:</span>
                <span className="font-mono text-gray-800">
                  {selectedEmployee.telegramId
                    ? `${selectedEmployee.telegramId}${selectedEmployee.telegramUsername ? ` (@${selectedEmployee.telegramUsername})` : ''}`
                    : selectedEmployee.telegramUsername
                      ? `@${selectedEmployee.telegramUsername}`
                      : 'Not linked'}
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
            <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t">
              <div className="flex items-center gap-2">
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
                  {selectedEmployee.isActive ? 'Deactivate' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const emp = selectedEmployee;
                    setSelectedEmployee(null);
                    openProfileEditor(emp);
                  }}
                  className="text-xs px-3 py-1.5 rounded font-medium border border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                >
                  Edit Classification / Profile
                </button>
              </div>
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

      {/* ──────────────────────────────────────────────────────────────────────────
          MODAL 4: SET / RESET SHORT PASSKEY
         ────────────────────────────────────────────────────────────────────────── */}
      {passkeyEmployee && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-1.5">
                  <KeyRound size={17} className="text-amber-600" />
                  Set Staff Passkey
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {passkeyEmployee.name} ({passkeyEmployee.employeeCode})
                </p>
              </div>
              <button
                onClick={() => setPasskeyEmployee(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newPasskeyValue.trim().length < 4) {
                  toast.error('Passkey must be at least 4 characters');
                  return;
                }
                setPasskeyMutation.mutate({
                  id: passkeyEmployee.id,
                  passkey: newPasskeyValue.trim(),
                });
              }}
              className="space-y-4"
            >
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-gray-700">New Short Passkey *</label>
                  <button
                    type="button"
                    onClick={() => setNewPasskeyValue(generateShortPasskey(4))}
                    className="text-xs font-semibold text-brand-600 hover:underline inline-flex items-center gap-1"
                  >
                    <RefreshCw size={11} /> Random 4-Digit
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={32}
                  className="input text-center text-lg font-mono font-bold tracking-widest"
                  value={newPasskeyValue}
                  onChange={(e) => setNewPasskeyValue(e.target.value)}
                  autoFocus
                />
                <p className="text-[11px] text-gray-500 mt-1.5">
                  The employee signs in at <code>/login</code> using code{' '}
                  <strong className="font-mono">{passkeyEmployee.employeeCode}</strong> and this passkey.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setPasskeyEmployee(null)}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={setPasskeyMutation.isPending}
                  className="btn-primary text-xs"
                >
                  {setPasskeyMutation.isPending ? 'Saving...' : 'Save Passkey'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          MODAL 5: EDIT PROFILE & CLASSIFICATION
         ────────────────────────────────────────────────────────────────────────── */}
      {editingProfileEmployee && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">Edit Employee &amp; Classification</h3>
                <p className="text-xs text-gray-500 mt-0.5">{editingProfileEmployee.name}</p>
              </div>
              <button
                onClick={() => setEditingProfileEmployee(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateProfileMutation.mutate({
                  id: editingProfileEmployee.id,
                  payload: {
                    name: editName.trim(),
                    employeeCode: editCode.trim(),
                    department: editDepartment.trim() || 'General',
                    position: editPosition.trim() || 'Staff',
                    email: editEmail.trim(),
                    telegramId: editTelegramId.trim(),
                    telegramUsername: editTelegramUsername.trim(),
                    annualLeaveQuota: editAnnualLeaveQuota.trim()
                      ? Number(editAnnualLeaveQuota.trim())
                      : null,
                  },
                });
              }}
              className="space-y-3.5"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    className="input text-sm"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Employee Code *</label>
                  <input
                    type="text"
                    required
                    className="input text-sm font-mono uppercase"
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Group / Classification</label>
                  <input
                    type="text"
                    list="edit-group-classifications"
                    className="input text-sm"
                    value={editDepartment}
                    onChange={(e) => setEditDepartment(e.target.value)}
                  />
                  <datalist id="edit-group-classifications">
                    {groupSuggestions.map((g) => (
                      <option key={g} value={g} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Category / Position</label>
                  <input
                    type="text"
                    className="input text-sm"
                    value={editPosition}
                    onChange={(e) => setEditPosition(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    className="input text-sm"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Annual Leave Quota (Days)</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    placeholder="Unlimited if blank"
                    className="input text-sm"
                    value={editAnnualLeaveQuota}
                    onChange={(e) => setEditAnnualLeaveQuota(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Telegram ID (Optional)</label>
                  <input
                    type="text"
                    className="input text-xs font-mono"
                    value={editTelegramId}
                    onChange={(e) => setEditTelegramId(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Telegram @username</label>
                  <input
                    type="text"
                    className="input text-xs font-mono"
                    value={editTelegramUsername}
                    onChange={(e) => setEditTelegramUsername(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setEditingProfileEmployee(null)}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateProfileMutation.isPending}
                  className="btn-primary text-xs"
                >
                  {updateProfileMutation.isPending ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
