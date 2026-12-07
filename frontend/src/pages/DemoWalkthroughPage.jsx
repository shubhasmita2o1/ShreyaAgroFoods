import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlayCircle, CheckCircle2, ArrowRight, RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';

const WALKTHROUGH_STEPS = [
  {
    step: 1,
    title: 'Master Admin Dashboard',
    role: 'SUPER_ADMIN',
    path: '/dashboard',
    summary: 'Review live Pan-India KPIs: Inventory value, SKU counts, C&F/SS/Distributor footprint, monthly sales, attendance & field visits.',
  },
  {
    step: 2,
    title: 'C&F Stock Receipt (Inward)',
    role: 'CNF_MANAGER',
    path: '/cnf',
    summary: 'Switch to C&F Manager, open C&F Stock Receipt, and post a tracked batch into the Central Inventory Engine & Ledger.',
  },
  {
    step: 3,
    title: 'SS Stock Transfer (FEFO Dispatch & Receipt)',
    role: 'CNF_MANAGER',
    path: '/cnf',
    summary: 'Transfer stock from C&F Depot to a Super Stockist (auto-picks earliest expiry FEFO batch), then receive it under SS Manager.',
  },
  {
    step: 4,
    title: 'Distributor Sales Order',
    role: 'DISTRIBUTOR',
    path: '/sales',
    summary: 'Switch to Distributor, place a Sales Order from the product catalogue, and observe real-time credit limit validation.',
  },
  {
    step: 5,
    title: 'Dispatch & FEFO Stock Deduction',
    role: 'SS_MANAGER',
    path: '/sales',
    summary: 'Approve & Reserve FEFO stock, dispatch (full or partial), confirm Delivery POD, generate GST Invoice & settle payment.',
  },
  {
    step: 6,
    title: 'Employee Face Attendance Demo',
    role: 'SALES_EXECUTIVE',
    path: '/face-attendance',
    summary: 'Review explicit consent notice, capture camera preview (simulated face verification), and verify attendance state.',
  },
  {
    step: 7,
    title: 'Browser GPS Punch-In',
    role: 'SALES_EXECUTIVE',
    path: '/face-attendance',
    summary: 'Grant browser Geolocation permission, preview coordinates on OpenStreetMap, and persist Punch-In timestamp.',
  },
  {
    step: 8,
    title: 'Customer Shop Visit Recording',
    role: 'SALES_EXECUTIVE',
    path: '/field-force',
    summary: 'Start a field customer visit with GPS checkpoint, record sales pitch details, and close visit with order value.',
  },
  {
    step: 9,
    title: 'Manager Field Activity Dashboard & Map',
    role: 'SALES_MANAGER',
    path: '/field-force',
    summary: 'Inspect executive visit sequences on the Leaflet OpenStreetMap view, click markers, and view checkpoint distances.',
  },
  {
    step: 10,
    title: 'Final Business Analytics & CSV Export',
    role: 'HR_MANAGER',
    path: '/reports',
    summary: 'Filter HR & Sales productivity reports by state/territory/manager and export real CSV reports for executive sign-off.',
  },
];

export default function DemoWalkthroughPage() {
  const { demoSwitch, resetDemoData } = useAuth();
  const navigate = useNavigate();
  const [completed, setCompleted] = useState([]);
  const [busy, setBusy] = useState(false);

  const launchStep = async (item) => {
    setBusy(true);
    try {
      await demoSwitch(item.role);
      setCompleted((prev) => (prev.includes(item.step) ? prev : [...prev, item.step]));
      navigate(item.path);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm('Reset all demo database records to initial seed baseline?')) return;
    setBusy(true);
    try {
      await resetDemoData();
      setCompleted([]);
      alert('Demo dataset reset cleanly.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Client Demonstration Walkthrough — Shreya Agro Foods Ltd."
        subtitle="Guided 10-step interactive business workflow showcase. Click 'Launch Step' to switch into the corresponding role and open the live module."
        actions={
          <button
            onClick={handleReset}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
          </button>
        }
      />

      <div className="rounded-md border border-navy-200 bg-navy-50 px-4 py-3 text-xs text-navy-900">
        <strong>Value Proposition:</strong> &quot;One integrated platform to manage inventory, distribution, workforce attendance and field sales operations across India.&quot;
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {WALKTHROUGH_STEPS.map((item) => {
          const done = completed.includes(item.step);
          return (
            <div
              key={item.step}
              className={`flex flex-col justify-between rounded-md border p-4 shadow-sm ${
                done ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-200 bg-white'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-navy-900">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-[11px] text-white">
                      {item.step}
                    </span>
                    {item.title}
                  </span>
                  {done && <CheckCircle2 className="h-4 w-4 text-emerald-700" />}
                </div>
                <p className="mt-2 text-xs text-slate-600">{item.summary}</p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                <span className="text-[11px] font-mono text-slate-500">Role: {item.role}</span>
                <button
                  disabled={busy}
                  onClick={() => launchStep(item)}
                  className="inline-flex items-center gap-1 rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  Launch Step
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
