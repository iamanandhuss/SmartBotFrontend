import clsx from 'clsx';
import { AttendanceStatus } from '../../types';

const STATUS_CONFIG: Record<AttendanceStatus, { label: string; classes: string }> = {
  PRESENT:    { label: 'Present',    classes: 'bg-green-100 text-green-800' },
  ABSENT:     { label: 'Absent',     classes: 'bg-red-100 text-red-800' },
  LEAVE:      { label: 'Leave',      classes: 'bg-yellow-100 text-yellow-800' },
  PERMISSION: { label: 'Permission', classes: 'bg-blue-100 text-blue-800' },
  HOLIDAY:    { label: 'Holiday',    classes: 'bg-purple-100 text-purple-800' },
  WEEKEND:    { label: 'Weekend',    classes: 'bg-gray-100 text-gray-600' },
  PENDING:    { label: 'Pending',    classes: 'bg-orange-100 text-orange-800' },
};

export function StatusBadge({ status }: { status: AttendanceStatus }) {
  const { label, classes } = STATUS_CONFIG[status] ?? { label: status, classes: 'bg-gray-100 text-gray-700' };
  return (
    <span className={clsx('badge', classes)}>
      {label}
    </span>
  );
}
