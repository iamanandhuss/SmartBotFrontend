import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Edit3, Save, Trash2, X } from 'lucide-react';
import { attendanceService } from '../services/attendance.service';
import { AttendanceEvent, AttendanceEventType } from '../types';
import { formatTime } from '../utils/format';

interface EditEventModalProps {
  event: (AttendanceEvent & { employee?: { name: string; employeeCode: string } }) | null;
  onClose: () => void;
  onSuccess?: () => void;
}

const EVENT_TYPES: AttendanceEventType[] = [
  'CHECK_IN',
  'CHECK_OUT',
  'BREAK_START',
  'BREAK_END',
  'LEAVE',
  'PERMISSION_LATE_IN',
  'PERMISSION_EARLY_OUT',
  'PERMISSION_ABSENCE',
];

export function EditEventModal({ event, onClose, onSuccess }: EditEventModalProps) {
  const queryClient = useQueryClient();
  const [eventType, setEventType] = useState<AttendanceEventType>('CHECK_IN');
  const [time, setTime] = useState('09:00');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!event) return;
    setEventType(event.eventType);
    const formatted = formatTime(event.eventTime);
    setTime(formatted === '—' ? '09:00' : formatted);
    setNote(event.note || '');
  }, [event]);

  const invalidateAll = () =>
    Promise.all([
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

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!event) throw new Error('No event selected');
      return attendanceService.updateAttendanceEvent(event.id, {
        eventType,
        time,
        note: note.trim() ? note.trim() : null,
      });
    },
    onSuccess: () => {
      toast.success('Attendance event updated');
      void invalidateAll();
      if (onSuccess) onSuccess();
      onClose();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message || 'Failed to update event');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (!event) throw new Error('No event selected');
      return attendanceService.deleteAttendanceEvent(event.id, note.trim() || undefined);
    },
    onSuccess: () => {
      toast.success('Attendance event deleted and record recalculated');
      void invalidateAll();
      if (onSuccess) onSuccess();
      onClose();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message || 'Failed to delete event');
    },
  });

  if (!event) return null;

  const busy = updateMutation.isPending || deleteMutation.isPending;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-md shadow-2xl border border-gray-100 overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-brand-800 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-white/15 shrink-0">
              <Edit3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base truncate">Edit Punch Event</h3>
              <p className="text-xs text-brand-200 truncate">
                {event.employee?.name ? `${event.employee.name} • ` : ''}
                {event.eventDate?.slice(0, 10)}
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
            updateMutation.mutate();
          }}
          className="p-5 space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Event Type</label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as AttendanceEventType)}
                className="input text-sm"
              >
                {EVENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Time (HH:MM)</label>
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="input text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Note / Reason</label>
            <input
              type="text"
              maxLength={250}
              placeholder="Optional edit note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="input text-sm"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              disabled={busy}
              onClick={() => deleteMutation.mutate()}
              className="px-3 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1"
            >
              <Trash2 size={14} />
              <span>Delete Event</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="btn-primary px-4 py-2 text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Save size={15} />
                <span>{updateMutation.isPending ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
