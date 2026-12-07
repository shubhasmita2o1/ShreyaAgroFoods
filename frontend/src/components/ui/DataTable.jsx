import React from 'react';
import EmptyState from './EmptyState.jsx';
import { Inbox } from 'lucide-react';

export default function DataTable({ columns, rows, keyField = 'id', emptyTitle = 'No records found', emptyDesc = 'Try adjusting your filters or create a new record.', onRowClick }) {
  if (!rows || rows.length === 0) {
    return <EmptyState icon={Inbox} title={emptyTitle} description={emptyDesc} />;
  }

  return (
    <div className="overflow-x-auto rounded-md border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
        <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
          <tr>
            {columns.map((col) => (
              <th key={col.key} className={`whitespace-nowrap px-3.5 py-2.5 ${col.align === 'right' ? 'text-right' : ''}`}>
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {rows.map((row, idx) => (
            <tr
              key={row[keyField] ?? idx}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`${onRowClick ? 'cursor-pointer hover:bg-slate-50' : 'hover:bg-slate-50/60'}`}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-3.5 py-2.5 text-slate-700 ${col.align === 'right' ? 'text-right tabular-nums' : ''} ${col.className || ''}`}
                >
                  {col.render ? col.render(row) : row[col.key] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
