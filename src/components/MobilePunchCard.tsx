import { useState, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  LogIn,
  LogOut,
  Coffee,
  RotateCcw,
  MapPin,
  Clock,
  FileText,
  CalendarPlus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { attendanceService } from '../services/attendance.service';
import { AttendanceRecord, PresenceStatusType } from '../types';
import { formatMinutes, formatTime } from '../utils/format';

interface MobilePunchCardProps {
  employeeId?: string;
  employeeName?: string;
  employeeCode?: string;
  presenceStatus: PresenceStatusType;
  todayRecord: AttendanceRecord | null;
  usualTimeIn?: string | null;
  usualTimeOut?: string | null;
  onPunched?: () => void;
  onOpenHours?: () => void;
  onOpenRegularize?: () => void;
  onOpenLeave?: () => void;
}

export function MobilePunchCard({
  employeeId,
  employeeName,
  employeeCode,
  presenceStatus,
  todayRecord,
  usualTimeIn,
  usualTimeOut,
  onPunched,
  onOpenHours,
  onOpenRegularize,
  onOpenLeave,
}: MobilePunchCardProps) {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(new Date());
  const [useGps, setUseGps] = useState(false);
  const [punchingType, setPunchingType] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<PresenceStatusType>(presenceStatus);
  const [liveRecord, setLiveRecord] = useState<AttendanceRecord | null>(todayRecord);

  useEffect(() => {
    setLiveStatus(presenceStatus);
  }, [presenceStatus]);

  useEffect(() => {
    setLiveRecord(todayRecord);
  }, [todayRecord]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);

  const getStatusMeta = (status: PresenceStatusType) => {
    switch (status) {
      case 'WORKING_NOW':
        return {
          label: 'Checked In',
          dot: 'bg-emerald-400 animate-pulse',
          pill: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
        };
      case 'ON_BREAK':
        return {
          label: 'On Break',
          dot: 'bg-amber-400 animate-pulse',
          pill: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
        };
      case 'DAY_COMPLETED':
        return {
          label: 'Checked Out',
          dot: 'bg-sky-400',
          pill: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
        };
      case 'ON_LEAVE':
        return {
          label: 'On Leave',
          dot: 'bg-purple-400',
          pill: 'bg-purple-500/20 text-purple-200 border-purple-400/40',
        };
      default:
        return {
          label: 'Not Checked In',
          dot: 'bg-gray-300',
          pill: 'bg-white/15 text-white border-white/25',
        };
    }
  };

  const getCoordinates = (): Promise<{ latitude: number; longitude: number } | null> => {
    if (!useGps || !navigator.geolocation) return Promise.resolve(null);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        () => {
          toast.error('Location permission unavailable — checking without GPS');
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    });
  };

  const handlePunch = async (eventType: 'CHECK_IN' | 'CHECK_OUT' | 'BREAK_START' | 'BREAK_END') => {
    setPunchingType(eventType);
    try {
      const coords = await getCoordinates();
      const result = await attendanceService.punch({
        eventType,
        employeeId,
        ...(coords ?? {}),
      });
      if (result?.presenceStatus) {
        setLiveStatus(result.presenceStatus);
      }
      if (result?.todayRecord !== undefined) {
        setLiveRecord(result.todayRecord);
      }
      const labels: Record<string, string> = {
        CHECK_IN: 'Checked in successfully!',
        CHECK_OUT: 'Checked out successfully!',
        BREAK_START: 'Break started!',
        BREAK_END: 'Welcome back from break!',
      };
      toast.success(labels[eventType]);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['mobile-home'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-employee'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-employee-events'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-daily'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance-live-presence'] }),
      ]);
      if (onPunched) onPunched();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Action failed');
    } finally {
      setPunchingType(null);
    }
  };

  const isCheckedIn = liveStatus === 'WORKING_NOW' || liveStatus === 'ON_BREAK';
  const statusMeta = getStatusMeta(liveStatus);

  return (
    <div className="rounded-2xl bg-gradient-to-br from-brand-800 via-brand-900 to-slate-900 text-white p-4 sm:p-6 shadow-xl border border-brand-700/60">
      {/* Top Status & Clock Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${statusMeta.pill}`}>
              <span className={`w-2 h-2 rounded-full ${statusMeta.dot}`} />
              {statusMeta.label}
            </span>
            {employeeCode && (
              <span className="text-[11px] font-mono text-brand-200 bg-white/10 px-2 py-0.5 rounded">
                {employeeCode}
              </span>
            )}
          </div>
          <h2 className="text-lg sm:text-xl font-bold mt-2">
            {employeeName ? `Hi, ${employeeName}` : 'Quick Attendance Punch'}
          </h2>
          <p className="text-xs text-brand-200">
            {format(now, 'EEEE, MMM d, yyyy')} • {format(now, 'h:mm a')}
          </p>
        </div>

        {/* GPS Toggle */}
        <button
          type="button"
          onClick={() => setUseGps((v) => !v)}
          className={`self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
            useGps
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
              : 'bg-white/10 border-white/15 text-brand-100 hover:bg-white/15'
          }`}
        >
          <MapPin size={14} className={useGps ? 'text-emerald-300' : 'text-brand-200'} />
          <span>{useGps ? 'GPS Verification: ON' : 'Attach GPS Location'}</span>
        </button>
      </div>

      {/* Primary Check In / Check Out Toggle Actions */}
      <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {!isCheckedIn ? (
          <button
            type="button"
            disabled={!!punchingType}
            onClick={() => handlePunch('CHECK_IN')}
            className="sm:col-span-2 min-h-[52px] rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 transition disabled:opacity-60"
          >
            <LogIn size={20} />
            <span>{punchingType === 'CHECK_IN' ? 'Checking In...' : 'Check In'}</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={!!punchingType}
              onClick={() => handlePunch('CHECK_OUT')}
              className="min-h-[52px] rounded-xl bg-rose-500 hover:bg-rose-400 active:scale-[0.99] text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shadow-rose-500/25 transition disabled:opacity-60"
            >
              <LogOut size={20} />
              <span>{punchingType === 'CHECK_OUT' ? 'Checking Out...' : 'Check Out'}</span>
            </button>

            {liveStatus === 'WORKING_NOW' ? (
              <button
                type="button"
                disabled={!!punchingType}
                onClick={() => handlePunch('BREAK_START')}
                className="min-h-[52px] rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition disabled:opacity-60"
              >
                <Coffee size={18} />
                <span>{punchingType === 'BREAK_START' ? 'Starting Break...' : 'Start Break'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!!punchingType}
                onClick={() => handlePunch('BREAK_END')}
                className="min-h-[52px] rounded-xl bg-sky-400 hover:bg-sky-300 active:scale-[0.99] text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 transition disabled:opacity-60"
              >
                <RotateCcw size={18} />
                <span>{punchingType === 'BREAK_END' ? 'Resuming...' : 'End Break'}</span>
              </button>
            )}
          </>
        )}
      </div>

      {/* Today's Mini Summary Grid */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 pt-4 border-t border-white/10">
        <div className="bg-white/5 rounded-xl px-3 py-2">
          <span className="text-[10px] uppercase tracking-wider text-brand-200 block">First IN</span>
          <span className="text-sm font-mono font-bold text-white">
            {formatTime(liveRecord?.firstCheckIn)}
          </span>
        </div>
        <div className="bg-white/5 rounded-xl px-3 py-2">
          <span className="text-[10px] uppercase tracking-wider text-brand-200 block">Last OUT</span>
          <span className="text-sm font-mono font-bold text-white">
            {formatTime(liveRecord?.lastCheckOut)}
          </span>
        </div>
        <div className="bg-white/5 rounded-xl px-3 py-2">
          <span className="text-[10px] uppercase tracking-wider text-brand-200 block">Worked</span>
          <span className="text-sm font-bold text-white">
            {liveRecord?.workingMinutes != null ? formatMinutes(liveRecord.workingMinutes) : '0m'}
          </span>
        </div>
        <div className="bg-white/5 rounded-xl px-3 py-2">
          <span className="text-[10px] uppercase tracking-wider text-brand-200 block">Schedule</span>
          <span className="text-xs font-mono font-semibold text-sky-200">
            {usualTimeIn || '09:00'}-{usualTimeOut || '18:00'}
          </span>
        </div>
      </div>

      {/* Quick Mobile Action Chips */}
      {(onOpenHours || onOpenRegularize || onOpenLeave) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {onOpenHours && (
            <button
              type="button"
              onClick={onOpenHours}
              className="flex-1 min-w-[100px] py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium flex items-center justify-center gap-1.5 border border-white/10"
            >
              <Clock size={14} className="text-sky-300" />
              <span>Set Hours</span>
            </button>
          )}
          {onOpenRegularize && (
            <button
              type="button"
              onClick={onOpenRegularize}
              className="flex-1 min-w-[115px] py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium flex items-center justify-center gap-1.5 border border-white/10"
            >
              <FileText size={14} className="text-amber-300" />
              <span>Regularize</span>
            </button>
          )}
          {onOpenLeave && (
            <button
              type="button"
              onClick={onOpenLeave}
              className="flex-1 min-w-[105px] py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium flex items-center justify-center gap-1.5 border border-white/10"
            >
              <CalendarPlus size={14} className="text-emerald-300" />
              <span>Apply Leave</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
