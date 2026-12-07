import React, { useEffect, useState, useCallback } from 'react';
import { UserCheck, Plus, Calendar, Check, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../utils/api.js';
import { formatDateIN, formatDateTimeIN, hasAnyRole } from '../utils/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import KpiCard from '../components/ui/KpiCard.jsx';
import DataTable from '../components/ui/DataTable.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Modal from '../components/ui/Modal.jsx';

export default function HrmsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('attendance');
  const [employees, setEmployees] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [dateFilter, setDateFilter] = useState(new Date().toISOString().slice(0, 10));
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState('');

  const [showEmpModal, setShowEmpModal] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);

  const [empForm, setEmpForm] = useState({
    employee_code: '', full_name: '', department: 'Sales', category: 'Sales Executive',
    designation: 'Territory Sales Executive', mobile: '', email: '', assigned_territory: '', state: '', city: '',
  });
  const [leaveForm, setLeaveForm] = useState({
    employee_id: '', leave_type: 'CASUAL', start_date: new Date().toISOString().slice(0, 10), end_date: new Date().toISOString().slice(0, 10), days_count: 1, reason: '',
  });

  const load = useCallback(async () => {
    const [eRes, aRes, lRes] = await Promise.all([
      apiRequest(`/hrms/employees?search=${encodeURIComponent(search)}&category=${encodeURIComponent(categoryFilter)}`),
      apiRequest(`/hrms/attendance?date=${dateFilter}`),
      apiRequest('/hrms/leaves'),
    ]);
    setEmployees(eRes.employees || []);
    setAttendance(aRes.attendance || []);
    setLeaves(lRes.leaves || []);
  }, [search, categoryFilter, dateFilter]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleAddEmployee = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/hrms/employees', { method: 'POST', body: empForm });
      setShowEmpModal(false);
      setFeedback('Employee added to HRMS directory.');
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleApplyLeave = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/hrms/leaves', { method: 'POST', body: leaveForm });
      setShowLeaveModal(false);
      setFeedback('Leave application submitted.');
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleLeaveAction = async (id, status) => {
    try {
      await apiRequest(`/hrms/leaves/${id}`, { method: 'PATCH', body: { status } });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const presentCount = attendance.filter((a) => ['PRESENT', 'LATE', 'MISSED_PUNCH_OUT'].includes(a.attendance_status)).length;
  const lateCount = attendance.filter((a) => a.late_arrival).length;
  const pendingLeaves = leaves.filter((l) => l.status === 'PENDING').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="HRMS — Workforce & Attendance Management"
        subtitle="Pan-India employee master, daily & monthly attendance logs, late arrivals, working hours & leave workflow."
        actions={
          <>
            <button
              onClick={() => navigate('/face-attendance')}
              className="rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Open Face &amp; GPS Punch
            </button>
            <button
              onClick={() => {
                setLeaveForm((f) => ({ ...f, employee_id: user?.employee_id || employees[0]?.id || '' }));
                setShowLeaveModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Calendar className="h-3.5 w-3.5" /> Apply Leave
            </button>
            {hasAnyRole(user, ['HR_MANAGER']) && (
              <button
                onClick={() => setShowEmpModal(true)}
                className="inline-flex items-center gap-1.5 rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
              >
                <Plus className="h-3.5 w-3.5" /> Add Employee
              </button>
            )}
          </>
        }
      />

      {feedback && (
        <div className="rounded border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiCard label="Total Employees" value={employees.length} sublabel="Sales, Mktg, HR & Admin" icon={UserCheck} />
        <KpiCard label="Present (Selected Date)" value={presentCount} sublabel={dateFilter || 'All dates'} tone="success" />
        <KpiCard label="Late Arrivals" value={lateCount} sublabel="After 09:45 AM IST" tone="warning" />
        <KpiCard label="Pending Leave Requests" value={pendingLeaves} sublabel="Awaiting HR/Manager" />
      </div>

      {/* Tabs & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex gap-1.5">
          {[
            { id: 'attendance', label: 'Daily / Monthly Attendance' },
            { id: 'employees', label: `Employee Directory (${employees.length})` },
            { id: 'leaves', label: `Leave Management (${leaves.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded px-3 py-1.5 text-xs font-semibold ${
                tab === t.id ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {tab === 'attendance' && (
            <>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                onClick={() => setDateFilter('')}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Full Month
              </button>
            </>
          )}
          {tab === 'employees' && (
            <>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">All Categories</option>
                {['Sales Executive', 'Sales Manager', 'Marketing Executive', 'Marketing Manager', 'HR', 'Administration', 'Operations'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee..."
                className="w-48 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </>
          )}
        </div>
      </div>

      {tab === 'attendance' && (
        <DataTable
          rows={attendance}
          columns={[
            { key: 'attendance_date', label: 'Date', render: (r) => formatDateIN(r.attendance_date) },
            { key: 'full_name', label: 'Employee', render: (r) => <div><p className="font-semibold text-slate-900">{r.full_name}</p><p className="text-[11px] font-mono text-slate-500">{r.employee_code} • {r.category}</p></div> },
            { key: 'assigned_territory', label: 'Territory / City', render: (r) => `${r.assigned_territory || ''} (${r.city || ''})` },
            { key: 'punch_in_at', label: 'Punch In', render: (r) => formatDateTimeIN(r.punch_in_at) },
            { key: 'punch_out_at', label: 'Punch Out', render: (r) => formatDateTimeIN(r.punch_out_at) },
            { key: 'working_hours', label: 'Hours', align: 'right', render: (r) => (r.working_hours ? `${r.working_hours}h` : '—') },
            { key: 'gps', label: 'GPS Checkpoint', render: (r) => (r.latitude ? <span className="font-mono text-[11px]">{Number(r.latitude).toFixed(4)}, {Number(r.longitude).toFixed(4)}</span> : '—') },
            { key: 'verification_status', label: 'Verification', render: (r) => <StatusBadge status={r.verification_status} /> },
            { key: 'attendance_status', label: 'Status', render: (r) => <StatusBadge status={r.attendance_status} /> },
          ]}
        />
      )}

      {tab === 'employees' && (
        <DataTable
          rows={employees}
          columns={[
            { key: 'employee_code', label: 'Emp ID', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.employee_code}</span> },
            {
              key: 'full_name', label: 'Employee', render: (r) => (
                <div className="flex items-center gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-100 text-[11px] font-bold text-navy-900">
                    {r.full_name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">{r.full_name}</p>
                    <p className="text-[11px] text-slate-500">{r.email}</p>
                  </div>
                </div>
              ),
            },
            { key: 'category', label: 'Category' },
            { key: 'designation', label: 'Designation' },
            { key: 'reporting_manager_name', label: 'Reporting Mgr', render: (r) => r.reporting_manager_name || 'Board / HQ' },
            { key: 'assigned_territory', label: 'Territory', render: (r) => `${r.assigned_territory} (${r.state})` },
            { key: 'joining_date', label: 'Joined', render: (r) => formatDateIN(r.joining_date) },
            { key: 'employment_status', label: 'Status', render: (r) => <StatusBadge status={r.employment_status} /> },
          ]}
        />
      )}

      {tab === 'leaves' && (
        <DataTable
          rows={leaves}
          columns={[
            { key: 'full_name', label: 'Employee', render: (r) => <div><p className="font-semibold">{r.full_name}</p><p className="text-[11px] text-slate-500">{r.department}</p></div> },
            { key: 'leave_type', label: 'Type' },
            { key: 'dates', label: 'Duration', render: (r) => `${formatDateIN(r.start_date)} → ${formatDateIN(r.end_date)} (${r.days_count}d)` },
            { key: 'reason', label: 'Reason' },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'act', label: '', align: 'right', render: (r) =>
                r.status === 'PENDING' && hasAnyRole(user, ['HR_MANAGER', 'SALES_MANAGER']) ? (
                  <div className="flex justify-end gap-1">
                    <button onClick={() => handleLeaveAction(r.id, 'APPROVED')} className="rounded bg-emerald-700 p-1 text-white" title="Approve"><Check className="h-3.5 w-3.5" /></button>
                    <button onClick={() => handleLeaveAction(r.id, 'REJECTED')} className="rounded bg-red-600 p-1 text-white" title="Reject"><X className="h-3.5 w-3.5" /></button>
                  </div>
                ) : null,
            },
          ]}
        />
      )}

      {/* Modal: Add Employee */}
      <Modal open={showEmpModal} onClose={() => setShowEmpModal(false)} title="Add Employee to HRMS">
        <form onSubmit={handleAddEmployee} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <input required placeholder="Employee Code (e.g. EMP-021)" value={empForm.employee_code} onChange={(e) => setEmpForm({ ...empForm, employee_code: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Full Name" value={empForm.full_name} onChange={(e) => setEmpForm({ ...empForm, full_name: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <select value={empForm.category} onChange={(e) => setEmpForm({ ...empForm, category: e.target.value })} className="rounded border border-slate-300 px-3 py-2">
            {['Sales Executive', 'Sales Manager', 'Marketing Executive', 'Marketing Manager', 'HR', 'Administration'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input required placeholder="Designation" value={empForm.designation} onChange={(e) => setEmpForm({ ...empForm, designation: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Mobile" value={empForm.mobile} onChange={(e) => setEmpForm({ ...empForm, mobile: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required type="email" placeholder="Corporate Email" value={empForm.email} onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Territory" value={empForm.assigned_territory} onChange={(e) => setEmpForm({ ...empForm, assigned_territory: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="State" value={empForm.state} onChange={(e) => setEmpForm({ ...empForm, state: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowEmpModal(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Create Employee</button>
          </div>
        </form>
      </Modal>

      {/* Modal: Apply Leave */}
      <Modal open={showLeaveModal} onClose={() => setShowLeaveModal(false)} title="Apply for Leave">
        <form onSubmit={handleApplyLeave} className="space-y-3 text-xs">
          <select value={leaveForm.employee_id} onChange={(e) => setLeaveForm({ ...leaveForm, employee_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {employees.map((em) => <option key={em.id} value={em.id}>{em.full_name} ({em.employee_code})</option>)}
          </select>
          <select value={leaveForm.leave_type} onChange={(e) => setLeaveForm({ ...leaveForm, leave_type: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {['CASUAL', 'SICK', 'EARNED', 'FIELD_COMP_OFF'].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input type="date" required value={leaveForm.start_date} onChange={(e) => setLeaveForm({ ...leaveForm, start_date: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
            <input type="date" required value={leaveForm.end_date} onChange={(e) => setLeaveForm({ ...leaveForm, end_date: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          </div>
          <textarea required rows="2" placeholder="Reason for leave" value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowLeaveModal(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Submit Leave</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
