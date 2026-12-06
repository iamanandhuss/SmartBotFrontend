import { AttendanceRecord, Weekday, WorkSchedule } from '../types';
import { formatMinutes } from './format';

export type InPointStatus = 'EARLY' | 'LATE' | 'ON_TIME' | null;
export type OutPointStatus = 'EARLY' | 'OVERTIME' | 'ON_TIME' | null;

export interface ResolvedEndpointMetrics {
  inStatus: InPointStatus;
  earlyInMinutes: number;
  lateInMinutes: number;
  outStatus: OutPointStatus;
  lateOutMinutes: number;
  earlyOutMinutes: number;
  overallNetMinutes: number | null;
  overallLabel: string;
}

const WEEKDAYS: Weekday[] = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

function parseDateYmdToUtcMidnight(dateStr: string): Date {
  const ymd = dateStr.slice(0, 10);
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}

function combineUtcDateAndTime(utcMidnight: Date, timeStr: string): Date | null {
  const [h, m] = timeStr.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const out = new Date(utcMidnight.getTime());
  out.setUTCHours(h, m, 0, 0);
  return out;
}

function diffMinutes(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / 60000);
}

function deriveOverallLabel(opts: {
  status: AttendanceRecord['status'];
  hasIn: boolean;
  hasOut: boolean;
  workingMinutes?: number | null;
  scheduledMinutes?: number | null;
  grace: number;
  isWorkday: boolean;
}): { overallNetMinutes: number | null; overallLabel: string } {
  if (opts.status === 'LEAVE') {
    return { overallNetMinutes: null, overallLabel: 'On Leave' };
  }
  if (opts.status === 'HOLIDAY') {
    return { overallNetMinutes: null, overallLabel: 'Holiday' };
  }
  if (opts.status === 'WEEKEND' && !opts.hasIn) {
    return { overallNetMinutes: null, overallLabel: 'Weekend / Off' };
  }
  if (opts.status === 'ABSENT') {
    return { overallNetMinutes: null, overallLabel: 'Absent' };
  }
  if (opts.hasIn && !opts.hasOut) {
    return { overallNetMinutes: null, overallLabel: 'Checked In' };
  }

  if (!opts.isWorkday && opts.hasIn && opts.hasOut) {
    const worked = opts.workingMinutes ?? 0;
    return {
      overallNetMinutes: worked,
      overallLabel: worked > 0 ? `Off-Day Extra (+${formatMinutes(worked)})` : 'Off-Day Work',
    };
  }

  if (opts.workingMinutes != null && opts.scheduledMinutes != null) {
    const net = opts.workingMinutes - opts.scheduledMinutes;
    if (net > 0) {
      return { overallNetMinutes: net, overallLabel: `Extra (+${formatMinutes(net)})` };
    }
    if (net < -opts.grace) {
      return { overallNetMinutes: net, overallLabel: `Short (-${formatMinutes(Math.abs(net))})` };
    }
    return { overallNetMinutes: net, overallLabel: 'Full Shift' };
  }

  if (opts.status === 'PERMISSION') {
    return { overallNetMinutes: null, overallLabel: 'Permission' };
  }

  return { overallNetMinutes: null, overallLabel: 'Pending' };
}

/**
 * Use backend-computed endpoint metrics when present, falling back seamlessly
 * to matching client-side calculation from schedules and record punches.
 */
export function resolveEndpointMetrics(
  record: AttendanceRecord,
  schedules?: WorkSchedule[]
): ResolvedEndpointMetrics {
  const hasBackendMetrics =
    record.overallLabel != null &&
    record.inStatus !== undefined &&
    record.outStatus !== undefined;

  if (hasBackendMetrics) {
    return {
      inStatus: record.inStatus ?? null,
      earlyInMinutes: record.earlyInMinutes ?? 0,
      lateInMinutes:
        record.inStatus === 'LATE'
          ? (record.lateInMinutes && record.lateInMinutes > 0
              ? record.lateInMinutes
              : record.lateMinutes > 0
              ? record.lateMinutes
              : 1)
          : 0,
      outStatus: record.outStatus ?? null,
      lateOutMinutes: record.lateOutMinutes ?? 0,
      earlyOutMinutes:
        record.outStatus === 'EARLY'
          ? (record.earlyOutMinutes && record.earlyOutMinutes > 0
              ? record.earlyOutMinutes
              : record.earlyDepartureMinutes > 0
              ? record.earlyDepartureMinutes
              : 1)
          : 0,
      overallNetMinutes: record.overallNetMinutes ?? null,
      overallLabel: record.overallLabel || record.status,
    };
  }

  const availableSchedules = schedules ?? record.employee?.workSchedules ?? [];
  const utcMidnight = parseDateYmdToUtcMidnight(record.date);
  const weekday = WEEKDAYS[utcMidnight.getUTCDay()];
  const schedule = availableSchedules.find((s) => s.weekday === weekday);

  const firstInDate = record.firstCheckIn ? new Date(record.firstCheckIn) : null;
  const lastOutDate = record.lastCheckOut ? new Date(record.lastCheckOut) : null;
  const validIn = firstInDate && !Number.isNaN(firstInDate.getTime()) ? firstInDate : null;
  const validOut = lastOutDate && !Number.isNaN(lastOutDate.getTime()) ? lastOutDate : null;

  if (!schedule) {
    const grace = 5;
    const overall = deriveOverallLabel({
      status: record.status,
      hasIn: Boolean(validIn),
      hasOut: Boolean(validOut),
      workingMinutes: record.workingMinutes,
      scheduledMinutes: record.scheduledMinutes,
      grace,
      isWorkday: record.status !== 'WEEKEND',
    });

    return {
      inStatus: record.lateMinutes > 0 ? 'LATE' : validIn ? 'ON_TIME' : null,
      earlyInMinutes: 0,
      lateInMinutes: record.lateMinutes > 0 ? record.lateMinutes : 0,
      outStatus:
        record.earlyDepartureMinutes > 0
          ? 'EARLY'
          : record.overtimeMinutes > 0
          ? 'OVERTIME'
          : validOut
          ? 'ON_TIME'
          : null,
      lateOutMinutes: record.overtimeMinutes > 0 ? record.overtimeMinutes : 0,
      earlyOutMinutes: record.earlyDepartureMinutes > 0 ? record.earlyDepartureMinutes : 0,
      ...overall,
    };
  }

  const grace = schedule.graceMinutes ?? 5;

  if (!schedule.isWorkday) {
    const worked = record.workingMinutes ?? 0;
    const overall = deriveOverallLabel({
      status: record.status,
      hasIn: Boolean(validIn),
      hasOut: Boolean(validOut),
      workingMinutes: record.workingMinutes,
      scheduledMinutes: 0,
      grace,
      isWorkday: false,
    });

    return {
      inStatus: validIn ? 'ON_TIME' : null,
      earlyInMinutes: 0,
      lateInMinutes: 0,
      outStatus: validOut && worked > 0 ? 'OVERTIME' : null,
      lateOutMinutes: validOut && worked > 0 ? worked : 0,
      earlyOutMinutes: 0,
      ...overall,
    };
  }

  const scheduledIn = combineUtcDateAndTime(utcMidnight, schedule.scheduledInTime);
  const scheduledOut = combineUtcDateAndTime(utcMidnight, schedule.scheduledOutTime);
  if (scheduledOut && schedule.isOvernightShift) {
    scheduledOut.setUTCDate(scheduledOut.getUTCDate() + 1);
  }

  let earlyInMinutes = 0;
  let lateInMinutes = 0;
  let inStatus: InPointStatus = null;
  if (validIn && scheduledIn) {
    const rawInDiff = diffMinutes(validIn, scheduledIn);
    if (rawInDiff < 0) {
      earlyInMinutes = Math.abs(rawInDiff);
      inStatus = 'EARLY';
    } else if (rawInDiff > grace) {
      lateInMinutes = Math.max(record.lateMinutes, rawInDiff - grace);
      inStatus = 'LATE';
    } else {
      inStatus = 'ON_TIME';
    }
  }

  let lateOutMinutes = 0;
  let earlyOutMinutes = 0;
  let outStatus: OutPointStatus = null;
  if (validOut && scheduledOut) {
    const rawOutDiff = diffMinutes(validOut, scheduledOut);
    if (rawOutDiff < -grace) {
      earlyOutMinutes = Math.max(record.earlyDepartureMinutes, Math.abs(rawOutDiff) - grace);
      outStatus = 'EARLY';
    } else if (rawOutDiff > 0) {
      lateOutMinutes = rawOutDiff;
      outStatus = 'OVERTIME';
    } else {
      outStatus = 'ON_TIME';
    }
  }

  const scheduledMins =
    record.scheduledMinutes ??
    (scheduledIn && scheduledOut ? diffMinutes(scheduledOut, scheduledIn) : null);

  const overall = deriveOverallLabel({
    status: record.status,
    hasIn: Boolean(validIn),
    hasOut: Boolean(validOut),
    workingMinutes: record.workingMinutes,
    scheduledMinutes: scheduledMins,
    grace,
    isWorkday: true,
  });

  return {
    inStatus,
    earlyInMinutes,
    lateInMinutes,
    outStatus,
    lateOutMinutes,
    earlyOutMinutes,
    ...overall,
  };
}
