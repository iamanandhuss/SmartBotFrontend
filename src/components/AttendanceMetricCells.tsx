import { AttendanceRecord } from '../types';
import { formatMinutes, formatTime } from '../utils/format';
import { SpeechBubbleIcon } from './ui/SpeechBubbleIcon';

export function CheckInPointCell({ record }: { record: AttendanceRecord }) {
  return (
    <div className="space-y-1">
      <div className="font-mono text-xs font-semibold text-gray-800">
        {record.firstCheckIn ? (
          formatTime(record.firstCheckIn)
        ) : record.hasMissingIn ? (
          <span className="text-red-500">Missing</span>
        ) : (
          '—'
        )}
      </div>
      {record.inStatus === 'LATE' && record.lateMinutes > 0 && (
        <span className="inline-block px-1.5 py-0.5 rounded bg-red-50 text-red-700 text-[10px] font-semibold">
          +{record.lateMinutes}m Late
        </span>
      )}
      {record.inStatus === 'EARLY' && (record.earlyInMinutes ?? 0) > 0 && (
        <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
          -{record.earlyInMinutes}m Early
        </span>
      )}
      {record.inStatus === 'ON_TIME' && (
        <span className="inline-block px-1.5 py-0.5 rounded bg-green-50 text-green-700 text-[10px] font-medium">
          On Time
        </span>
      )}
    </div>
  );
}

export function CheckOutPointCell({ record }: { record: AttendanceRecord }) {
  return (
    <div className="space-y-1">
      <div className="font-mono text-xs font-semibold text-gray-800">
        {record.lastCheckOut ? (
          formatTime(record.lastCheckOut)
        ) : record.hasMissingOut ? (
          <span className="text-orange-500">Missing</span>
        ) : (
          '—'
        )}
      </div>
      {record.outStatus === 'EARLY' && record.earlyDepartureMinutes > 0 && (
        <span className="inline-block px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 text-[10px] font-semibold">
          -{record.earlyDepartureMinutes}m Early
        </span>
      )}
      {record.outStatus === 'OVERTIME' && (record.lateOutMinutes ?? 0) > 0 && (
        <span className="inline-block px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-semibold">
          +{record.lateOutMinutes}m Overtime
        </span>
      )}
      {record.outStatus === 'ON_TIME' && (
        <span className="inline-block px-1.5 py-0.5 rounded bg-green-50 text-green-700 text-[10px] font-medium">
          On Time
        </span>
      )}
    </div>
  );
}

export function OverallSummaryCell({ record }: { record: AttendanceRecord }) {
  const label = record.overallLabel || record.status;
  let badgeClass = 'bg-gray-100 text-gray-600';

  if (label.startsWith('Extra') || label.startsWith('Off-Day Extra')) {
    badgeClass = 'bg-purple-50 text-purple-700 border border-purple-200';
  } else if (label === 'Full Shift') {
    badgeClass = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
  } else if (label.startsWith('Short')) {
    badgeClass = 'bg-amber-50 text-amber-800 border border-amber-200';
  } else if (label === 'Checked In') {
    badgeClass = 'bg-sky-50 text-sky-700 border border-sky-200';
  } else if (label === 'Absent') {
    badgeClass = 'bg-red-50 text-red-700 border border-red-200';
  } else if (label === 'On Leave' || label === 'Permission') {
    badgeClass = 'bg-amber-50 text-amber-700 border border-amber-200';
  }

  return (
    <div className="space-y-1">
      <div className="font-semibold text-xs text-gray-900">
        {record.workingMinutes != null ? formatMinutes(record.workingMinutes) : '—'}
      </div>
      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${badgeClass}`}>
        {label}
      </span>
    </div>
  );
}

export function RemarkButton({
  record,
  canEdit,
  onClick,
}: {
  record: AttendanceRecord;
  canEdit: boolean;
  onClick: () => void;
}) {
  const hasNote = Boolean(record.note && record.note.trim());

  if (!hasNote && !canEdit) {
    return (
      <span
        className="inline-flex items-center text-gray-300"
        title="No remark"
      >
        <SpeechBubbleIcon size={17} />
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={hasNote ? record.note : 'Add remark'}
      aria-label={hasNote ? `View remark: ${record.note}` : 'Add remark'}
      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs transition max-w-[160px] ${
        hasNote
          ? 'bg-brand-50/70 border-brand-200 text-brand-800 hover:bg-brand-100 font-medium'
          : 'bg-white border-gray-200 text-gray-600 hover:text-gray-900 hover:border-gray-300 hover:bg-gray-50'
      }`}
    >
      <SpeechBubbleIcon size={16} className="shrink-0" />
      {hasNote && <span className="truncate text-[11px]">{record.note}</span>}
    </button>
  );
}
