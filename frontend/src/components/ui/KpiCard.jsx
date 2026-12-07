import React from 'react';

const TONE_MAP = {
  navy: 'border-slate-200 bg-white',
  success: 'border-emerald-200 bg-emerald-50/40',
  warning: 'border-amber-200 bg-amber-50/40',
  danger: 'border-red-200 bg-red-50/40',
};

const ICON_MAP = {
  navy: 'bg-navy-50 text-navy-800',
  success: 'bg-emerald-100 text-emerald-700',
  warning: 'bg-amber-100 text-amber-700',
  danger: 'bg-red-100 text-red-700',
};

export default function KpiCard({ label, value, sublabel, icon: Icon, tone = 'navy', onClick }) {
  return (
    <div
      onClick={onClick}
      className={`rounded-md border p-3.5 shadow-sm transition-colors ${TONE_MAP[tone] || TONE_MAP.navy} ${
        onClick ? 'cursor-pointer hover:border-navy-600' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {label}
          </p>
          <p className="mt-1 text-xl font-bold tracking-tight text-slate-900 tabular-nums">
            {value}
          </p>
          {sublabel && <p className="mt-0.5 truncate text-xs text-slate-500">{sublabel}</p>}
        </div>
        {Icon && (
          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded ${ICON_MAP[tone] || ICON_MAP.navy}`}>
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
    </div>
  );
}
