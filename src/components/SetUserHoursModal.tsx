import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/auth.store';
import { Clock, Check, X, Shield, Calendar, Sparkles } from 'lucide-react';

interface SetUserHoursModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const PRESETS = [
  { label: '09:00 - 18:00 (Standard 9-6)', inTime: '09:00', outTime: '18:00' },
  { label: '08:30 - 17:30 (Early 8:30-5:30)', inTime: '08:30', outTime: '17:30' },
  { label: '09:30 - 18:30 (Flexi 9:30-6:30)', inTime: '09:30', outTime: '18:30' },
  { label: '10:00 - 19:00 (Late 10-7)', inTime: '10:00', outTime: '19:00' },
];

const WEEKDAYS = [
  { key: 'MONDAY', label: 'Mon' },
  { key: 'TUESDAY', label: 'Tue' },
  { key: 'WEDNESDAY', label: 'Wed' },
  { key: 'THURSDAY', label: 'Thu' },
  { key: 'FRIDAY', label: 'Fri' },
  { key: 'SATURDAY', label: 'Sat' },
  { key: 'SUNDAY', label: 'Sun' },
];

export function SetUserHoursModal({ isOpen, onClose, onSuccess }: SetUserHoursModalProps) {
  const { user, updateMySchedule } = useAuthStore();

  const [usualTimeIn, setUsualTimeIn] = useState('09:00');
  const [usualTimeOut, setUsualTimeOut] = useState('18:00');
  const [graceMinutes, setGraceMinutes] = useState(5);
  const [selectedWorkdays, setSelectedWorkdays] = useState<string[]>([
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Initialize from current user or employee schedule
  useEffect(() => {
    if (user?.usualTimeIn) setUsualTimeIn(user.usualTimeIn);
    if (user?.usualTimeOut) setUsualTimeOut(user.usualTimeOut);
    if (user?.graceMinutes !== undefined && user?.graceMinutes !== null) {
      setGraceMinutes(user.graceMinutes);
    } else if (user?.employee?.workSchedules && user.employee.workSchedules.length > 0) {
      const firstWorkday = user.employee.workSchedules.find((s) => s.isWorkday);
      if (firstWorkday) {
        setUsualTimeIn(firstWorkday.scheduledInTime);
        setUsualTimeOut(firstWorkday.scheduledOutTime);
        setGraceMinutes(firstWorkday.graceMinutes ?? 5);
      }
      const activeDays = user.employee.workSchedules.filter((s) => s.isWorkday).map((s) => s.weekday);
      if (activeDays.length > 0) setSelectedWorkdays(activeDays);
    }
  }, [user, isOpen]);

  if (!isOpen) return null;

  const toggleDay = (day: string) => {
    if (selectedWorkdays.includes(day)) {
      if (selectedWorkdays.length === 1) {
        toast.error('You must select at least one workday');
        return;
      }
      setSelectedWorkdays(selectedWorkdays.filter((d) => d !== day));
    } else {
      setSelectedWorkdays([...selectedWorkdays, day]);
    }
  };

  const applyPreset = (inTime: string, outTime: string) => {
    setUsualTimeIn(inTime);
    setUsualTimeOut(outTime);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usualTimeIn || !usualTimeOut) {
      toast.error('Please enter both Usual Time In and Usual Time Out');
      return;
    }

    setIsSubmitting(true);
    try {
      await updateMySchedule({
        usualTimeIn,
        usualTimeOut,
        graceMinutes: Number(graceMinutes),
        workdays: selectedWorkdays,
      });

      toast.success('Your usual hours have been saved to the database!');
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message ?? 'Failed to update schedule');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-gradient-to-r from-brand-700 to-brand-800 p-5 text-white flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
              <Clock className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Set Your Usual Work Hours</h2>
              <p className="text-xs text-brand-100 mt-0.5">
                Saved in your User DB profile & applied to your attendance calculations
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Presets */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Sparkles size={13} className="text-amber-500" />
              Quick Presets
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PRESETS.map((preset) => {
                const isSelected = usualTimeIn === preset.inTime && usualTimeOut === preset.outTime;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset.inTime, preset.outTime)}
                    className={`text-xs py-2 px-2.5 rounded-lg border font-medium text-left transition-all ${
                      isSelected
                        ? 'border-brand-600 bg-brand-50 text-brand-700 shadow-sm'
                        : 'border-gray-200 hover:border-brand-300 hover:bg-gray-50 text-gray-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time Inputs */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Usual Time IN (Start)
              </label>
              <input
                type="time"
                value={usualTimeIn}
                onChange={(e) => setUsualTimeIn(e.target.value)}
                required
                className="input text-base font-semibold py-2 text-center"
              />
              <span className="text-[11px] text-gray-500 mt-1 block">Expected arrival time</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Usual Time OUT (End)
              </label>
              <input
                type="time"
                value={usualTimeOut}
                onChange={(e) => setUsualTimeOut(e.target.value)}
                required
                className="input text-base font-semibold py-2 text-center"
              />
              <span className="text-[11px] text-gray-500 mt-1 block">Expected departure time</span>
            </div>
          </div>

          {/* Grace Period */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-gray-700">
                Grace Period Before Late (Minutes)
              </label>
              <span className="text-xs font-bold text-brand-600">{graceMinutes} mins</span>
            </div>
            <div className="flex items-center gap-2">
              {[0, 5, 10, 15, 30].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setGraceMinutes(mins)}
                  className={`flex-1 py-1.5 text-xs rounded-lg font-semibold border transition-all ${
                    graceMinutes === mins
                      ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {mins === 0 ? 'Strict (0m)' : `${mins}m`}
                </button>
              ))}
            </div>
          </div>

          {/* Workdays */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-2 flex items-center gap-1.5">
              <Calendar size={13} className="text-brand-600" />
              Active Working Days
            </label>
            <div className="flex items-center gap-1.5">
              {WEEKDAYS.map(({ key, label }) => {
                const isActive = selectedWorkdays.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleDay(key)}
                    className={`flex-1 py-2 text-xs font-bold rounded-lg border transition-all ${
                      isActive
                        ? 'bg-brand-700 text-white border-brand-700 shadow-sm'
                        : 'bg-gray-50 text-gray-400 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* DB Persistence Indicator */}
          <div className="bg-sky-50 border border-sky-100 rounded-xl p-3 flex items-start gap-2.5">
            <Shield size={16} className="text-sky-600 shrink-0 mt-0.5" />
            <div className="text-xs text-sky-800">
              <p className="font-semibold">Stored in User DB</p>
              <p className="text-sky-700 mt-0.5 leading-relaxed">
                Your usual hours will be stored under <code>users.usual_time_in</code> &amp;{' '}
                <code>users.usual_time_out</code>, and synchronized with your employee attendance records.
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="btn-secondary text-sm py-2 px-4"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary text-sm py-2 px-5 flex items-center gap-2"
            >
              <Check size={16} />
              {isSubmitting ? 'Saving to Database...' : 'Save My Usual Hours'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
