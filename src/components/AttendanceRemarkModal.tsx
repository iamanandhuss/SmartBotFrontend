import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { Save, Trash2, X } from 'lucide-react';
import { attendanceService } from '../services/attendance.service';
import { AttendanceRecord } from '../types';
import { SpeechBubbleIcon } from './ui/SpeechBubbleIcon';
import { formatTime } from '../utils/format';

interface AttendanceRemarkModalProps {
  record: AttendanceRecord | null;
  canEdit: boolean;
  employeeFallback?: { name?: string; employeeCode?: string };
  onClose: () => void;
  onSuccess?: () => void;
}

export function AttendanceRemarkModal({
  record,
  canEdit,
  employeeFallback,
  onClose,
  onSuccess,
}: AttendanceRemarkModalProps) {
  const queryClient = useQueryClient();
  const [remark, setRemark] = useState('');

  useEffect(() => {
    setRemark(record?.note || '');
  }, [record]);

  const mutation = useMutation({
    mutationFn: (nextNote: string | null) => {
      if (!record) throw new Error('No attendance record selected');
      return attendanceService.updateAttendanceRemark(record.id, nextNote);
    },
    onSuccess: (_res, nextNote) => {
      toast.success(nextNote ? 'Remark saved' : 'Remark cleared');
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['attendance-daily'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-employee'] }),
        queryClient.invalidateQueries({ queryKey: ['mobile-home'] }),
      ]);
      if (onSuccess) onSuccess();
      onClose();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message || 'Failed to save remark');
    },
  });

  if (!record) return null;

  const empName = record.employee?.name || employeeFallback?.name || 'Employee';
  const empCode = record.employee?.employeeCode || employeeFallback?.employeeCode || '';
  const dateDisplay = record.date
    ? format(new Date(`${record.date.slice(0, 10)}T00:00:00`), 'EEEE, MMM d, yyyy')
    : '—';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-md shadow-2xl border border-gray-100 overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-brand-800 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-white/15 shrink-0">
              <SpeechBubbleIcon size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base truncate">Attendance Remark</h3>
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

        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate(remark.trim() ? remark.trim() : null);
          }}
          className="p-5 space-y-4"
        >
          <div className="grid grid-cols-3 gap-2 text-xs bg-gray-50 border border-gray-100 rounded-xl p-3">
            <div>
              <span className="text-gray-400 block">First IN</span>
              <span className="font-mono font-bold text-gray-800">{formatTime(record.firstCheckIn)}</span>
            </div>
            <div>
              <span className="text-gray-400 block">Last OUT</span>
              <span className="font-mono font-bold text-gray-800">{formatTime(record.lastCheckOut)}</span>
            </div>
            <div>
              <span className="text-gray-400 block">Overall</span>
              <span className="font-semibold text-gray-800">{record.overallLabel || record.status}</span>
            </div>
          </div>

          {canEdit ? (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Remark / Note
              </label>
              <textarea
                rows={3}
                maxLength={300}
                placeholder="Add a remark for this day (e.g. client visit, approved early leave, late reason)..."
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                className="input text-sm resize-none"
                autoFocus
              />
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-700 min-h-[72px]">
              {record.note || <span className="text-gray-400 italic">No remark recorded for this date.</span>}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
            {canEdit && record.note ? (
              <button
                type="button"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate(null)}
                className="px-3 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Trash2 size={14} />
                <span>Clear</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                {canEdit ? 'Cancel' : 'Close'}
              </button>
              {canEdit && (
                <button
                  type="submit"
                  disabled={mutation.isPending}
                  className="btn-primary px-4 py-2 text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <Save size={15} />
                  <span>{mutation.isPending ? 'Saving...' : 'Save Remark'}</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
