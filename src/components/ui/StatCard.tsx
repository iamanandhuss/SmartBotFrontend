import React from 'react';
import clsx from 'clsx';

interface StatCardProps {
  title: string;
  value: number | string;
  icon: React.ReactNode;
  colorClass?: string;
  subtitle?: string;
}

export function StatCard({ title, value, icon, colorClass = 'bg-brand-500', subtitle }: StatCardProps) {
  return (
    <div className="card flex items-center gap-4">
      <div className={clsx('p-3 rounded-lg text-white shrink-0', colorClass)}>
        {icon}
      </div>
      <div>
        <p className="text-sm font-medium text-gray-500">{title}</p>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
      </div>
    </div>
  );
}
