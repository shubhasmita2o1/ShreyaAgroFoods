import React from 'react';

const STYLE_MAP = {
  // Positive / Healthy
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PASSED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DELIVERED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RECEIVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RECEIVED_TO_INVENTORY: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PRESENT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ORDER_GENERATED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SIMULATED_FACE_VERIFIED: 'bg-emerald-50 text-emerald-700 border-emerald-200',

  // Navy / In Progress / Reserved
  RESERVED: 'bg-navy-50 text-navy-800 border-navy-100',
  IN_TRANSIT: 'bg-navy-50 text-navy-800 border-navy-100',
  DISPATCHED: 'bg-navy-50 text-navy-800 border-navy-100',
  IN_PROGRESS: 'bg-navy-50 text-navy-800 border-navy-100',
  IN_PRODUCTION: 'bg-navy-50 text-navy-800 border-navy-100',
  OPEN: 'bg-navy-50 text-navy-800 border-navy-100',
  DEMO_COMPLETED: 'bg-navy-50 text-navy-800 border-navy-100',

  // Amber / Warning / Pending
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  PENDING_APPROVAL: 'bg-amber-50 text-amber-800 border-amber-200',
  PARTIALLY_DISPATCHED: 'bg-amber-50 text-amber-800 border-amber-200',
  PARTIAL: 'bg-amber-50 text-amber-800 border-amber-200',
  QUALITY_HOLD: 'bg-amber-50 text-amber-800 border-amber-200',
  WARNING_LIMIT: 'bg-amber-50 text-amber-800 border-amber-200',
  LATE: 'bg-amber-50 text-amber-800 border-amber-200',
  FOLLOW_UP_REQUIRED: 'bg-amber-50 text-amber-800 border-amber-200',
  ON_LEAVE: 'bg-slate-100 text-slate-700 border-slate-300',
  MISSED_PUNCH_OUT: 'bg-amber-50 text-amber-800 border-amber-200',

  // Red / Critical / Expired / Hold
  EXPIRED: 'bg-red-50 text-red-700 border-red-200',
  DAMAGED: 'bg-red-50 text-red-700 border-red-200',
  HOLD: 'bg-red-50 text-red-700 border-red-200',
  FAILED: 'bg-red-50 text-red-700 border-red-200',
  DELAYED: 'bg-red-50 text-red-700 border-red-200',
  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  CRITICAL: 'bg-red-50 text-red-700 border-red-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function StatusBadge({ status, label }) {
  const key = String(status || '').toUpperCase();
  const cls = STYLE_MAP[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  const text = label || key.replace(/_/g, ' ');
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${cls}`}>
      {text}
    </span>
  );
}
