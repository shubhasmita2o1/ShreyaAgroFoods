import React, { useEffect, useState, useCallback } from 'react';
import { Bell, CheckCheck, Shield } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../utils/api.js';
import { formatDateTimeIN } from '../utils/format.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import DataTable from '../components/ui/DataTable.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';

export default function GovernancePage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('notifications');
  const [notifications, setNotifications] = useState([]);
  const [logs, setLogs] = useState([]);
  const [moduleFilter, setModuleFilter] = useState('');

  const load = useCallback(async () => {
    const [nRes, lRes] = await Promise.all([
      apiRequest('/governance/notifications'),
      apiRequest(`/governance/audit-logs?module=${moduleFilter}`),
    ]);
    setNotifications(nRes.notifications || []);
    setLogs(lRes.logs || []);
  }, [moduleFilter]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const markAllRead = async () => {
    await apiRequest('/governance/notifications/read-all', { method: 'POST' });
    load();
  };

  const markRead = async (id, path) => {
    await apiRequest(`/governance/notifications/${id}/read`, { method: 'PATCH' });
    if (path) navigate(path);
    else load();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notification Center & Compliance Audit Logs"
        subtitle="Real-time alerts across inventory, dispatch, attendance & field sales, plus immutable mutation audit trails."
        actions={
          tab === 'notifications' && (
            <button
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
            </button>
          )
        }
      />

      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <div className="flex gap-1.5">
          <button
            onClick={() => setTab('notifications')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold ${
              tab === 'notifications' ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <Bell className="h-3.5 w-3.5" /> Alerts ({notifications.filter((n) => !n.is_read).length} unread)
          </button>
          <button
            onClick={() => setTab('audit')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold ${
              tab === 'audit' ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <Shield className="h-3.5 w-3.5" /> Audit Logs ({logs.length})
          </button>
        </div>

        {tab === 'audit' && (
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">All Modules</option>
            {['AUTH', 'INVENTORY', 'PROCUREMENT', 'SALES', 'HRMS', 'FIELD_FORCE', 'CNF', 'SS', 'DISTRIBUTOR', 'DEMO'].map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        )}
      </div>

      {tab === 'notifications' ? (
        <DataTable
          rows={notifications}
          columns={[
            { key: 'severity', label: 'Severity', render: (r) => <StatusBadge status={r.severity} /> },
            { key: 'category', label: 'Category', render: (r) => r.category.replace(/_/g, ' ') },
            { key: 'title', label: 'Alert Title', render: (r) => <span className={r.is_read ? 'text-slate-500' : 'font-semibold text-slate-900'}>{r.title}</span> },
            { key: 'message', label: 'Details' },
            { key: 'created_at', label: 'Time', render: (r) => formatDateTimeIN(r.created_at) },
            {
              key: 'act', label: '', align: 'right', render: (r) => (
                <button
                  onClick={() => markRead(r.id, r.link_path)}
                  className="rounded border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-slate-100"
                >
                  {r.link_path ? 'Inspect' : 'Acknowledge'}
                </button>
              ),
            },
          ]}
        />
      ) : (
        <DataTable
          rows={logs}
          columns={[
            { key: 'created_at', label: 'Timestamp', render: (r) => formatDateTimeIN(r.created_at) },
            { key: 'user_name', label: 'User', render: (r) => <div><p className="font-semibold">{r.user_name}</p><p className="text-[10px] text-slate-500">{r.user_role}</p></div> },
            { key: 'module', label: 'Module', render: (r) => <StatusBadge status="RESERVED" label={r.module} /> },
            { key: 'action', label: 'Action', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.action}</span> },
            { key: 'previous_value', label: 'Previous Value', render: (r) => <span className="font-mono text-[10px] text-slate-500">{r.previous_value ? JSON.stringify(r.previous_value) : '—'}</span> },
            { key: 'updated_value', label: 'Updated Value', render: (r) => <span className="font-mono text-[10px] text-slate-700">{r.updated_value ? JSON.stringify(r.updated_value).slice(0, 90) : '—'}</span> },
          ]}
        />
      )}
    </div>
  );
}
