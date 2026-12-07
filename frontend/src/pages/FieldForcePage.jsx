import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import { MapPin, Navigation, Plus, CheckCircle2, Store, IndianRupee } from 'lucide-react';
import { apiRequest } from '../utils/api.js';
import { formatINR, formatDateTimeIN } from '../utils/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import KpiCard from '../components/ui/KpiCard.jsx';
import DataTable from '../components/ui/DataTable.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Modal from '../components/ui/Modal.jsx';

const EMP_COLORS = [
  '#0f2942', '#15803d', '#b45309', '#b91c1c', '#1d4ed8',
  '#7e22ce', '#0f766e', '#be185d', '#4338ca', '#334155',
];

export default function FieldForcePage() {
  const { user } = useAuth();
  const mapRef = useRef(null);
  const mapObjRef = useRef(null);
  const layerGroupRef = useRef(null);

  const [dateFilter, setDateFilter] = useState(new Date().toISOString().slice(0, 10));
  const [empFilter, setEmpFilter] = useState('');
  const [summary, setSummary] = useState(null);
  const [feedback, setFeedback] = useState('');

  const [showStartModal, setShowStartModal] = useState(false);
  const [showEndModal, setShowEndModal] = useState(false);
  const [activeVisit, setActiveVisit] = useState(null);

  const [startForm, setStartForm] = useState({
    employee_id: '', customer_name: '', shop_address: '', city: 'New Delhi', state: 'Delhi',
    territory: 'Delhi NCR', purpose: 'Order Collection', sales_pitch: 'Shreya Gold Chakki Atta & Mustard Oil combo scheme',
    visit_notes: '', latitude: 28.635, longitude: 77.224,
  });
  const [endForm, setEndForm] = useState({
    outcome: 'ORDER_GENERATED', order_value: 28500, sales_pitch: '', visit_notes: '',
  });

  const load = useCallback(async () => {
    const res = await apiRequest(`/field-force/summary?date=${dateFilter}&employeeId=${empFilter}`);
    setSummary(res);
  }, [dateFilter, empFilter]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  // Render Leaflet map with actual recorded punch-ins and visit checkpoints
  useEffect(() => {
    if (!summary || !mapRef.current) return;
    if (!mapObjRef.current) {
      mapObjRef.current = L.map(mapRef.current).setView([22.5, 78.9], 5);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(mapObjRef.current);
      layerGroupRef.current = L.layerGroup().addTo(mapObjRef.current);
    }

    const group = layerGroupRef.current;
    group.clearLayers();

    const bounds = [];
    const empColorMap = new Map();
    (summary.employeeMetrics || []).forEach((em, idx) => {
      empColorMap.set(em.id, EMP_COLORS[idx % EMP_COLORS.length]);
    });

    // Plot punch-in checkpoints
    (summary.punchCheckpoints || []).forEach((p) => {
      if (empFilter && String(p.employee_id) !== empFilter) return;
      if (!p.latitude || !p.longitude) return;
      const latlng = [Number(p.latitude), Number(p.longitude)];
      bounds.push(latlng);
      const color = empColorMap.get(p.employee_id) || '#0f2942';
      L.circleMarker(latlng, {
        radius: 6,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.9,
      })
        .addTo(group)
        .bindPopup(`<strong>Punch-In: ${p.full_name}</strong><br/>${p.assigned_territory}<br/>${formatDateTimeIN(p.punch_in_at)}`);
    });

    // Group visits by employee for polyline sequence
    const byEmp = new Map();
    (summary.visits || []).forEach((v) => {
      if (!v.latitude || !v.longitude) return;
      if (!byEmp.has(v.employee_id)) byEmp.set(v.employee_id, []);
      byEmp.get(v.employee_id).push(v);
    });

    byEmp.forEach((empVisits, empId) => {
      const color = empColorMap.get(empId) || '#0f2942';
      const lineCoords = [];
      const punch = (summary.punchCheckpoints || []).find((p) => p.employee_id === empId);
      if (punch?.latitude && punch?.longitude) {
        lineCoords.push([Number(punch.latitude), Number(punch.longitude)]);
      }

      empVisits.forEach((v) => {
        const latlng = [Number(v.latitude), Number(v.longitude)];
        bounds.push(latlng);
        lineCoords.push(latlng);

        const icon = L.divIcon({
          className: 'custom-seq-marker',
          html: `<div style="background:${color};color:#fff;border:2px solid #fff;border-radius:9999px;width:24px;height:24px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,0.35)">${v.visit_sequence}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });

        L.marker(latlng, { icon })
          .addTo(group)
          .bindPopup(
            `<div style="font-size:12px;min-width:190px">
              <strong>#${v.visit_sequence} ${v.customer_name}</strong><br/>
              <span>Exec: ${v.employee_name}</span><br/>
              <span>${v.shop_address}</span><br/>
              <span>Purpose: ${v.purpose}</span><br/>
              <span>Outcome: <strong>${v.outcome.replace(/_/g, ' ')}</strong></span>
              ${Number(v.order_value) > 0 ? `<br/><span>Order: <strong>${formatINR(v.order_value)}</strong></span>` : ''}
            </div>`
          );
      });

      if (lineCoords.length > 1) {
        L.polyline(lineCoords, { color, weight: 2.5, dashArray: '5,5', opacity: 0.75 }).addTo(group);
      }
    });

    if (bounds.length > 0) {
      mapObjRef.current.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
    }
  }, [summary, empFilter]);

  const captureVisitGps = () => {
    if (!navigator.geolocation) {
      alert('Geolocation unavailable; using current demo coordinates.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setStartForm((f) => ({
          ...f,
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        }));
      },
      () => {
        alert('Browser location permission denied; retaining editable demo coordinates.');
      }
    );
  };

  const handleStartVisit = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/field-force/visits/start', { method: 'POST', body: startForm });
      setShowStartModal(false);
      setFeedback(`Field visit ${res.visit.visit_code} started at ${res.visit.customer_name} (GPS checkpoint logged).`);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleEndVisit = async (e) => {
    e.preventDefault();
    try {
      await apiRequest(`/field-force/visits/${activeVisit.id}/end`, { method: 'POST', body: endForm });
      setShowEndModal(false);
      setFeedback(`Visit ${activeVisit.visit_code} completed (${endForm.outcome.replace(/_/g, ' ')}).`);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const kpis = summary?.kpis || {};
  const employees = summary?.employeeMetrics || [];
  const visits = summary?.visits || [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Field Sales Force Tracking & Visit Checkpoints"
        subtitle="Recorded punch-in & customer visit GPS checkpoints, visit sequence mapping, pitch outcomes & checkpoint-to-checkpoint distance."
        actions={
          <button
            onClick={() => {
              const defEmp = user?.employee_id && employees.some((e) => e.id === user.employee_id)
                ? user.employee_id
                : employees[0]?.id || '';
              setStartForm((f) => ({ ...f, employee_id: defEmp }));
              setShowStartModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
          >
            <Plus className="h-3.5 w-3.5" /> Start Customer Visit
          </button>
        }
      />

      {feedback && (
        <div className="rounded border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {/* Manager KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard label="Field Sales Execs" value={kpis.totalFieldForce || 0} sublabel="Pan-India territories" icon={Navigation} />
        <KpiCard label="Punched In Today" value={kpis.punchedInCount || 0} sublabel={`${kpis.onFieldActiveCount || 0} currently active`} tone="success" />
        <KpiCard label="Total Visits" value={kpis.total_visits || 0} sublabel="Recorded checkpoints" icon={MapPin} />
        <KpiCard label="Completed / Pending" value={`${kpis.completed_visits || 0} / ${kpis.pending_visits || 0}`} sublabel="Shop visits" />
        <KpiCard label="Orders Generated" value={kpis.orders_generated || 0} sublabel="From field pitches" icon={Store} tone="success" />
        <KpiCard label="Field Order Value" value={formatINR(kpis.totalOrderValue || 0)} sublabel="Secondary bookings" icon={IndianRupee} />
      </div>

      {/* Filters + Leaflet Map */}
      <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Recorded Visit Checkpoints &amp; Sequence Map</h3>
            <p className="text-[11px] text-slate-500">
              Displays actual recorded punch-in &amp; shop visit coordinates only (no fabricated continuous GPS tracking). Click markers for visit details.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <select
              value={empFilter}
              onChange={(e) => setEmpFilter(e.target.value)}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              <option value="">All Sales Executives</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.full_name} ({e.assigned_territory})</option>
              ))}
            </select>
          </div>
        </div>

        <div ref={mapRef} className="h-[420px] w-full rounded border border-slate-200 bg-slate-100" />
      </div>

      {/* Executive Daily Activity & Checkpoint Distance */}
      <div>
        <h3 className="mb-2 text-sm font-bold text-slate-900">
          Sales Executive Daily Summary &amp; Checkpoint-to-Checkpoint Distance
        </h3>
        <DataTable
          rows={employees}
          columns={[
            {
              key: 'full_name', label: 'Sales Executive', render: (r, idx) => (
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: EMP_COLORS[(employees.indexOf(r)) % EMP_COLORS.length] }} />
                  <div><p className="font-semibold text-slate-900">{r.full_name}</p><p className="text-[11px] text-slate-500">{r.assigned_territory}</p></div>
                </div>
              ),
            },
            { key: 'punched_in', label: 'Attendance', render: (r) => <StatusBadge status={r.punched_in ? 'PRESENT' : 'PENDING'} label={r.punched_in ? 'Punched In' : 'Not Punched'} /> },
            { key: 'visit_count', label: 'Visits', align: 'right' },
            { key: 'completed_count', label: 'Completed', align: 'right' },
            { key: 'orders_generated', label: 'Orders', align: 'right' },
            { key: 'order_value', label: 'Order Value', align: 'right', render: (r) => <span className="font-semibold">{formatINR(r.order_value)}</span> },
            {
              key: 'checkpoint_distance_km', label: 'Checkpoint Distance', align: 'right', render: (r) => (
                <span title="Calculated strictly from recorded punch-in and visit coordinates">
                  {r.checkpoint_distance_km} km ({r.checkpoint_samples} pts)
                </span>
              ),
            },
          ]}
        />
      </div>

      {/* Detailed Customer Visit Log */}
      <div>
        <h3 className="mb-2 text-sm font-bold text-slate-900">Customer &amp; Shop Visit Log</h3>
        <DataTable
          rows={visits}
          columns={[
            { key: 'visit_code', label: 'Visit #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.visit_code} (#{r.visit_sequence})</span> },
            { key: 'employee_name', label: 'Sales Executive' },
            { key: 'customer_name', label: 'Shop / Customer', render: (r) => <div><p className="font-semibold">{r.customer_name}</p><p className="text-[11px] text-slate-500">{r.shop_address}</p></div> },
            { key: 'purpose', label: 'Purpose & Pitch', render: (r) => <div><p className="font-medium">{r.purpose}</p><p className="text-[11px] text-slate-500 line-clamp-1">{r.sales_pitch}</p></div> },
            { key: 'outcome', label: 'Outcome', render: (r) => <StatusBadge status={r.outcome} /> },
            { key: 'order_value', label: 'Order Value', align: 'right', render: (r) => (Number(r.order_value) > 0 ? <span className="font-bold text-emerald-700">{formatINR(r.order_value)}</span> : '—') },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'act', label: '', align: 'right', render: (r) =>
                r.status === 'ACTIVE' ? (
                  <button
                    onClick={() => {
                      setActiveVisit(r);
                      setEndForm({
                        outcome: 'ORDER_GENERATED',
                        order_value: 25000,
                        sales_pitch: r.sales_pitch || '',
                        visit_notes: r.visit_notes || 'Retailer confirmed order',
                      });
                      setShowEndModal(true);
                    }}
                    className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    <CheckCircle2 className="h-3 w-3" /> End Visit
                  </button>
                ) : null,
            },
          ]}
        />
      </div>

      {/* Modal: Start Visit */}
      <Modal open={showStartModal} onClose={() => setShowStartModal(false)} title="Start Field Customer Visit (GPS Checkpoint)">
        <form onSubmit={handleStartVisit} className="space-y-3 text-xs">
          <select required value={startForm.employee_id} onChange={(e) => setStartForm({ ...startForm, employee_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name} — {e.assigned_territory}</option>)}
          </select>
          <input required placeholder="Customer / Shop Name" value={startForm.customer_name} onChange={(e) => setStartForm({ ...startForm, customer_name: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Shop Address" value={startForm.shop_address} onChange={(e) => setStartForm({ ...startForm, shop_address: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" />
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="City" value={startForm.city} onChange={(e) => setStartForm({ ...startForm, city: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
            <select value={startForm.purpose} onChange={(e) => setStartForm({ ...startForm, purpose: e.target.value })} className="rounded border border-slate-300 px-3 py-2">
              {['Order Collection', 'New SKU Pitch', 'Stock Audit & Follow-up', 'New Retailer Onboarding', 'Payment Follow-up'].map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <textarea rows="2" placeholder="Sales Pitch Details" value={startForm.sales_pitch} onChange={(e) => setStartForm({ ...startForm, sales_pitch: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" />
          <div className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 p-2.5">
            <span className="font-mono text-[11px]">GPS: {startForm.latitude}, {startForm.longitude}</span>
            <button type="button" onClick={captureVisitGps} className="rounded border border-navy-700 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy-900">
              Capture Browser GPS
            </button>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowStartModal(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Start Visit</button>
          </div>
        </form>
      </Modal>

      {/* Modal: End Visit */}
      <Modal open={showEndModal} onClose={() => setShowEndModal(false)} title={`Complete Visit — ${activeVisit?.customer_name || ''}`}>
        <form onSubmit={handleEndVisit} className="space-y-3 text-xs">
          <select value={endForm.outcome} onChange={(e) => setEndForm({ ...endForm, outcome: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {['ORDER_GENERATED', 'FOLLOW_UP_REQUIRED', 'DEMO_COMPLETED', 'NO_REQUIREMENT'].map((o) => <option key={o} value={o}>{o.replace(/_/g, ' ')}</option>)}
          </select>
          <input type="number" min="0" placeholder="Order Value (INR)" value={endForm.order_value} onChange={(e) => setEndForm({ ...endForm, order_value: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" />
          <textarea rows="2" placeholder="Visit Notes & Next Steps" value={endForm.visit_notes} onChange={(e) => setEndForm({ ...endForm, visit_notes: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowEndModal(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-emerald-700 px-4 py-1.5 font-semibold text-white">End Visit &amp; Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
