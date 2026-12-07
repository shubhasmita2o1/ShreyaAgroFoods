import React, { useEffect, useState, useCallback } from 'react';
import { Download } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { apiRequest } from '../utils/api.js';
import { formatINR } from '../utils/format.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import DataTable from '../components/ui/DataTable.jsx';

export default function ReportsPage() {
  const [data, setData] = useState({ employeeProductivity: [], territoryCoverage: [], pitchOutcomes: [], states: [] });
  const [employees, setEmployees] = useState([]);
  const [filters, setFilters] = useState({
    fromDate: '', toDate: '', employeeId: '', department: '', state: '', territory: '', managerId: '',
  });

  const load = useCallback(async () => {
    const qs = new URLSearchParams(
      Object.entries(filters).filter(([, v]) => v !== '')
    ).toString();
    const [repRes, empRes] = await Promise.all([
      apiRequest(`/reports/hr-sales?${qs}`),
      apiRequest('/hrms/employees'),
    ]);
    setData(repRes);
    setEmployees(empRes.employees || []);
  }, [filters]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleExportCsv = async (type) => {
    try {
      const csvText = await apiRequest(`/reports/export?type=${type}`);
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shreya-agro-${type}-report.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message);
    }
  };

  const managers = employees.filter((e) => e.category.includes('Manager') || e.category === 'Administration');

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manager & HR Analytical Reports"
        subtitle="Attendance, working hours, late arrivals, missed punch-outs, field visits, pitch outcomes, territory coverage & CSV exports."
        actions={
          <>
            <button
              onClick={() => handleExportCsv('productivity')}
              className="inline-flex items-center gap-1.5 rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
            >
              <Download className="h-3.5 w-3.5" /> Export Productivity CSV
            </button>
            <button
              onClick={() => handleExportCsv('attendance')}
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> Attendance CSV
            </button>
            <button
              onClick={() => handleExportCsv('visits')}
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> Visits CSV
            </button>
          </>
        }
      />

      {/* Multi-Filter Bar */}
      <div className="grid grid-cols-2 gap-2.5 rounded-md border border-slate-200 bg-white p-3.5 shadow-sm sm:grid-cols-4 lg:grid-cols-7 text-xs">
        <input type="date" value={filters.fromDate} onChange={(e) => setFilters({ ...filters, fromDate: e.target.value })} className="rounded border border-slate-300 px-2.5 py-1.5" title="From Date" />
        <input type="date" value={filters.toDate} onChange={(e) => setFilters({ ...filters, toDate: e.target.value })} className="rounded border border-slate-300 px-2.5 py-1.5" title="To Date" />
        <select value={filters.employeeId} onChange={(e) => setFilters({ ...filters, employeeId: e.target.value })} className="rounded border border-slate-300 px-2.5 py-1.5">
          <option value="">All Employees</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
        </select>
        <select value={filters.department} onChange={(e) => setFilters({ ...filters, department: e.target.value })} className="rounded border border-slate-300 px-2.5 py-1.5">
          <option value="">All Departments</option>
          {['Sales', 'Marketing', 'Human Resources', 'Administration', 'Inventory & Supply Chain'].map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select value={filters.state} onChange={(e) => setFilters({ ...filters, state: e.target.value })} className="rounded border border-slate-300 px-2.5 py-1.5">
          <option value="">All States</option>
          {data.states.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={filters.managerId} onChange={(e) => setFilters({ ...filters, managerId: e.target.value })} className="rounded border border-slate-300 px-2.5 py-1.5">
          <option value="">All Managers</option>
          {managers.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </select>
        <input placeholder="Territory filter..." value={filters.territory} onChange={(e) => setFilters({ ...filters, territory: e.target.value })} className="rounded border border-slate-300 px-2.5 py-1.5" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Sales Pitch Outcomes</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.pitchOutcomes}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="outcome" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Visit Count" fill="#0f2942" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Territory Coverage &amp; Field Revenue</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.territoryCoverage.slice(0, 8)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="territory" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v) => formatINR(v)} />
                <Bar dataKey="order_value" name="Order Value" fill="#15803d" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Employee Productivity Table */}
      <div>
        <h3 className="mb-2 text-sm font-bold text-slate-900">Employee Attendance &amp; Sales Productivity Report</h3>
        <DataTable
          keyField="employee_id"
          rows={data.employeeProductivity}
          columns={[
            { key: 'employee_code', label: 'Emp ID', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.employee_code}</span> },
            { key: 'full_name', label: 'Employee', render: (r) => <div><p className="font-semibold">{r.full_name}</p><p className="text-[11px] text-slate-500">{r.department} • {r.assigned_territory}</p></div> },
            { key: 'reporting_manager', label: 'Manager', render: (r) => r.reporting_manager || 'HQ' },
            { key: 'present_days', label: 'Present Days', align: 'right' },
            { key: 'late_arrivals', label: 'Late Arrivals', align: 'right', render: (r) => <span className={r.late_arrivals > 0 ? 'font-semibold text-amber-700' : ''}>{r.late_arrivals}</span> },
            { key: 'missed_punch_outs', label: 'Missed Out', align: 'right', render: (r) => <span className={r.missed_punch_outs > 0 ? 'font-semibold text-red-700' : ''}>{r.missed_punch_outs}</span> },
            { key: 'total_working_hours', label: 'Work Hours', align: 'right', render: (r) => `${r.total_working_hours}h` },
            { key: 'total_visits', label: 'Field Visits', align: 'right' },
            { key: 'productive_visits', label: 'Orders', align: 'right' },
            { key: 'sales_generated', label: 'Sales Generated', align: 'right', render: (r) => <span className="font-bold text-emerald-700">{formatINR(r.sales_generated)}</span> },
          ]}
        />
      </div>
    </div>
  );
}
