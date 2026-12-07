import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IndianRupee, Package, Boxes, Lock, Truck, AlertTriangle, Clock,
  Warehouse, Store, Users, ClipboardList, Send, TrendingUp,
  UserCheck, Navigation, MapPin, Target, ArrowRight,
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  AreaChart, Area, Legend,
} from 'recharts';
import { apiRequest } from '../utils/api.js';
import { formatINR, formatNumber, formatDateTimeIN, ROLE_META } from '../utils/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import KpiCard from '../components/ui/KpiCard.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiRequest('/dashboard/summary')
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [user?.role]);

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading live Pan-India ERP metrics...</div>;
  }
  if (error) {
    return <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>;
  }
  if (!data) return null;

  const { kpis, charts, recentActivities, criticalAlerts } = data;
  const roleLabel = ROLE_META[user?.role]?.label || user?.role;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Enterprise Operations Command — ${roleLabel}`}
        subtitle="Live Pan-India inventory, channel distribution, order-to-cash & field workforce metrics generated from PostgreSQL."
        actions={
          <>
            <button
              onClick={() => navigate('/sales')}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sales &amp; O2C
            </button>
            <button
              onClick={() => navigate('/field-force')}
              className="rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
            >
              Field Force Live Map
            </button>
          </>
        }
      />

      {/* Row 1: Inventory & Stock Health */}
      <div>
        <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          Central Inventory &amp; Shelf-Life Status
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
          <KpiCard label="Inventory Value" value={formatINR(kpis.totalInventoryValue)} sublabel="Distributor valuation" icon={IndianRupee} onClick={() => navigate('/inventory')} />
          <KpiCard label="Total SKUs" value={formatNumber(kpis.totalSkus)} sublabel="Active FMCG products" icon={Package} onClick={() => navigate('/inventory')} />
          <KpiCard label="Available Stock" value={formatNumber(kpis.availableStock)} sublabel="Unreserved units" icon={Boxes} tone="success" />
          <KpiCard label="Reserved Stock" value={formatNumber(kpis.reservedStock)} sublabel="FEFO allocated" icon={Lock} />
          <KpiCard label="Stock in Transit" value={formatNumber(kpis.stockInTransit)} sublabel="Inter-depot moves" icon={Truck} />
          <KpiCard label="Low-Stock SKUs" value={kpis.lowStockProducts} sublabel="Below safety buffer" icon={AlertTriangle} tone="warning" onClick={() => navigate('/inventory')} />
          <KpiCard label="Near-Expiry Batches" value={kpis.nearExpiryProducts} sublabel={`${kpis.expiredProducts} expired`} icon={Clock} tone="danger" onClick={() => navigate('/inventory')} />
        </div>
      </div>

      {/* Row 2: Distribution & Sales */}
      <div>
        <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          Distribution Network &amp; Order-to-Cash
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <KpiCard label="C&F Locations" value={kpis.totalCnfLocations} sublabel="Regional hubs" icon={Warehouse} onClick={() => navigate('/cnf')} />
          <KpiCard label="Super Stockists (SS)" value={kpis.totalSsLocations} sublabel="Mapped to C&Fs" icon={Store} onClick={() => navigate('/ss')} />
          <KpiCard label="Active Distributors" value={kpis.activeDistributors} sublabel="Pan-India channel" icon={Users} onClick={() => navigate('/distributors')} />
          <KpiCard label="Pending Sales Orders" value={kpis.pendingSalesOrders} sublabel="Awaiting dispatch" icon={ClipboardList} tone="warning" onClick={() => navigate('/sales')} />
          <KpiCard label="Today's Dispatches" value={kpis.todaysDispatches} sublabel="Challan / LR issued" icon={Send} />
          <KpiCard label="Monthly Sales" value={formatINR(kpis.monthlySales)} sublabel={`Pipeline ${formatINR(kpis.totalSalesPipeline)}`} icon={TrendingUp} tone="success" />
        </div>
      </div>

      {/* Row 3: Workforce & Field Sales */}
      <div>
        <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          Workforce Attendance &amp; Field Sales Coverage
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <KpiCard
            label="Employee Attendance"
            value={`${kpis.presentToday} / ${kpis.totalEmployees}`}
            sublabel={`${kpis.lateToday} late arrivals today`}
            icon={UserCheck}
            onClick={() => navigate('/hrms')}
          />
          <KpiCard
            label="Field Staff On Duty"
            value={kpis.fieldEmployeesOnDuty}
            sublabel="Punched in & active"
            icon={Navigation}
            tone="success"
            onClick={() => navigate('/field-force')}
          />
          <KpiCard
            label="Today's Customer Visits"
            value={kpis.todaysCustomerVisits}
            sublabel={`${kpis.completedVisitsToday} completed`}
            icon={MapPin}
            onClick={() => navigate('/field-force')}
          />
          <KpiCard
            label="Sales Area Coverage"
            value={`${kpis.salesAreaCoveragePct}%`}
            sublabel={`${kpis.activeTerritories} of ${kpis.totalTerritories} territories`}
            icon={Target}
          />
        </div>
      </div>

      {/* Analytics Charts Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Monthly Sales Chart */}
        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Daily / Monthly Sales Trend (INR)</h3>
              <p className="text-xs text-slate-500">Order revenue progression across active period</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.monthlySales}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v) => formatINR(v)} />
                <Area type="monotone" dataKey="revenue" name="Sales Value" stroke="#0f2942" fill="#e6eff7" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Inventory Movement Chart */}
        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-slate-900">Inventory Movement (Inward vs Outward Units)</h3>
            <p className="text-xs text-slate-500">Consolidated ledger movements across depots</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.inventoryMovement}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="inward" name="Inward Units" fill="#0f2942" radius={[2, 2, 0, 0]} />
                <Bar dataKey="outward" name="Outward Units" fill="#15803d" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* State-wise Sales Performance */}
        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-slate-900">State-wise Sales Performance</h3>
            <p className="text-xs text-slate-500">Pan-India secondary revenue by state</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.stateSales} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <YAxis dataKey="state" type="category" width={100} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip formatter={(v) => formatINR(v)} />
                <Bar dataKey="sales_value" name="Sales Value" fill="#1e4a73" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Employee Attendance Chart */}
        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-slate-900">Workforce Attendance Trend</h3>
            <p className="text-xs text-slate-500">Daily on-time, late arrivals &amp; leave/missed punch exceptions</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.attendanceTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="present" stackId="a" name="Present" fill="#15803d" />
                <Bar dataKey="late" stackId="a" name="Late Arrival" fill="#d97706" />
                <Bar dataKey="exceptions" stackId="a" name="Leave / Exception" fill="#dc2626" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Distribution Performance + Alerts + Recent Activities */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Distribution Performance */}
        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Top Fulfilling Depots (SS/C&amp;F)</h3>
            <button onClick={() => navigate('/ss')} className="text-xs font-semibold text-navy-700 hover:underline">
              View SS
            </button>
          </div>
          <div className="space-y-2.5">
            {charts.distributionPerformance.map((loc) => (
              <div key={loc.location_name} className="flex items-center justify-between border-b border-slate-100 pb-2 text-xs">
                <div className="min-w-0 pr-2">
                  <p className="truncate font-semibold text-slate-800">{loc.location_name}</p>
                  <p className="text-[11px] text-slate-500">{loc.type} • {loc.order_count} orders</p>
                </div>
                <span className="font-bold text-navy-900 tabular-nums shrink-0">{formatINR(loc.sales_value)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Critical Alerts */}
        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Critical Operational Alerts</h3>
            <button onClick={() => navigate('/governance')} className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:underline">
              All Alerts <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="space-y-2.5">
            {criticalAlerts.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No unread alerts.</p>
            ) : (
              criticalAlerts.slice(0, 6).map((al) => (
                <div
                  key={al.id}
                  onClick={() => al.link_path && navigate(al.link_path)}
                  className="cursor-pointer rounded border border-slate-200 bg-slate-50 p-2.5 hover:border-navy-600"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={al.severity} />
                    <span className="text-[10px] text-slate-500">{al.category.replace(/_/g, ' ')}</span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-900">{al.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-600 line-clamp-2">{al.message}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Activities */}
        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Recent Audit Activities</h3>
            <button onClick={() => navigate('/governance')} className="text-xs font-semibold text-navy-700 hover:underline">
              Audit Trail
            </button>
          </div>
          <div className="space-y-2.5">
            {recentActivities.slice(0, 7).map((act) => (
              <div key={act.id} className="border-b border-slate-100 pb-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-navy-900">{act.action.replace(/_/g, ' ')}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    {act.module}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  {act.user_name} • {formatDateTimeIN(act.created_at)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
