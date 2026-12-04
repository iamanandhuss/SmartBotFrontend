import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { Clock, Edit3, Eraser, Save, X } from 'lucide-react';
import { attendanceService } from '../services/attendance.service';
import { AttendanceRecord, AttendanceStatus } from '../types';
import { formatMinutes, formatTime } from '../utils/format';

interface EditAttendanceModalProps {
  record: AttendanceRecord | null;
  employeeFallback?: { id?: string; name?: string; employeeCode?: string; department?: string };
  onClose: () => void;
  onSuccess?: () => void;
}

const STATUS_OPTIONS: Array<{ value: AttendanceStatus | 'AUTO'; label: string }> = [
  { value: 'AUTO', label: 'Auto-calculate from Check-In / Check-Out' },
  { value: 'PRESENT', label: 'PRESENT' },
  { value: 'ABSENT', label: 'ABSENT' },
  { value: 'LEAVE', label: 'LEAVE' },
  { value: 'PERMISSION', label: 'PERMISSION' },
  { value: 'HOLIDAY', label: 'HOLIDAY' },
  { value: 'WEEKEND', label: 'WEEKEND' },
  { value: 'PENDING', label: 'PENDING' },
];

function computePreviewMinutes(inTime: string, outTime: string): number | null {
  if (!inTime || !outTime) return null;
  const [ih, im] = inTime.split(':').map(Number);
  const [oh, om] = outTime.split(':').map(Number);
  if ([ih, im, oh, om].some(Number.isNaN)) return null;
  const diff = oh * 60 + om - (ih * 60 + im);
  return diff >= 0 ? diff : null;
}

export function EditAttendanceModal({
  record,
  employeeFallback,
  onClose,
  onSuccess,
}: EditAttendanceModalProps) {
  const queryClient = useQueryClient();

  const [checkInTime, setCheckInTime] = useState('');
  const [checkOutTime, setCheckOutTime] = useState('');
  const [status, setStatus] = useState<AttendanceStatus | 'AUTO'>('AUTO');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!record) return;
    const rawIn = formatTime(record.firstCheckIn);
    const rawOut = formatTime(record.lastCheckOut);
    setCheckInTime(rawIn === '—' ? '' : rawIn);
    setCheckOutTime(rawOut === '—' ? '' : rawOut);
    setStatus('AUTO');
    setNote(record.note || '');
  }, [record]);

  const mutation = useMutation({
    mutationFn: () => {
      if (!record) throw new Error('No attendance record selected');
      return attendanceService.updateAttendanceRecord(record.id, {
        checkInTime: checkInTime.trim() ? checkInTime.trim() : null,
        checkOutTime: checkOutTime.trim() ? checkOutTime.trim() : null,
        status,
        note: note.trim() ? note.trim() : null,
      });
    },
    onSuccess: () => {
      toast.success('Attendance updated and recalculated');
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['attendance-daily'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-employee'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-employee-events'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-all-events'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-summary'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-live-presence'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-punctuality'] }),
        queryClient.invalidateQueries({ queryKey: ['mobile-home'] }),
        queryClient.invalidateQueries({ queryKey: ['strength-calendar'] }),
      ]);
      if (onSuccess) onSuccess();
      onClose();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message || 'Failed to update attendance');
    },
  });

  if (!record) return null;

  const empName = record.employee?.name || employeeFallback?.name || 'Employee';
  const empCode = record.employee?.employeeCode || employeeFallback?.employeeCode || '';
  const dateDisplay = record.date
    ? format(new Date(`${record.date.slice(0, 10)}T00:00:00`), 'EEEE, MMM d, yyyy')
    : '—';
  const previewMinutes = computePreviewMinutes(checkInTime, checkOutTime);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-2xl border border-gray-100">
        <div className="px-5 py-4 bg-gradient-to-r from-brand-800 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-white/15 shrink-0">
              <Edit3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base truncate">Edit Attendance</h3>
              <p className="text-xs text-brand-200 truncate">
                {empName} {empCode ? `(${empCode})` : ''} • {dateDisplay}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-gray-700">Check In</label>
                {checkInTime && (
                  <button
                    type="button"
                    onClick={() => setCheckInTime('')}
                    className="text-[11px] text-rose-600 hover:underline inline-flex items-center gap-0.5"
                  >
                    <Eraser size={11} /> Clear
                  </button>
                )}
              </div>
              <input
                type="time"
                value={checkInTime}
                onChange={(e) => setCheckInTime(e.target.value)}
                className="input text-sm font-mono"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-gray-700">Check Out</label>
                {checkOutTime && (
                  <button
                    type="button"
                    onClick={() => setCheckOutTime('')}
                    className="text-[11px] text-rose-600 hover:underline inline-flex items-center gap-0.5"
                  >
                    <Eraser size={11} /> Clear
                  </button>
                )}
              </div>
              <input
                type="time"
                value={checkOutTime}
                onChange={(e) => setCheckOutTime(e.target.value)}
                className="input text-sm font-mono"
              />
            </div>
          </div>

          {previewMinutes !== null && (
            <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Clock size={14} /> Preview Duration
              </span>
              <span className="font-bold font-mono">{formatMinutes(previewMinutes)}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Day Status ({record.status} currently)
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as AttendanceStatus | 'AUTO')}
              className="input text-sm"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-gray-400 mt-1">
              Leave on <strong>Auto-calculate</strong> to derive PRESENT / PENDING / LEAVE from punch times & schedule, or pick a status to override.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Admin Note / Correction Reason
            </label>
            <textarea
              rows={2}
              maxLength={300}
              placeholder="e.g. Verified manual sign-in with team lead"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="input text-sm resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="btn-primary px-4 py-2 text-sm font-semibold flex items-center gap-1.5"
            >
              <Save size={15} />
              <span>{mutation.isPending ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
