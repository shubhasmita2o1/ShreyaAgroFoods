import React, { useEffect, useState, useCallback } from 'react';
import { Factory, Plus, CheckCircle2, FileCheck2 } from 'lucide-react';
import { apiRequest } from '../utils/api.js';
import { formatINR, formatNumber, formatDateIN, hasAnyRole } from '../utils/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import KpiCard from '../components/ui/KpiCard.jsx';
import DataTable from '../components/ui/DataTable.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Modal from '../components/ui/Modal.jsx';

export default function ProcurementPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('direct');
  const [suppliers, setSuppliers] = useState([]);
  const [prs, setPrs] = useState([]);
  const [pos, setPos] = useState([]);
  const [grns, setGrns] = useState([]);
  const [boms, setBoms] = useState([]);
  const [prodOrders, setProdOrders] = useState([]);
  const [jobOrders, setJobOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [locations, setLocations] = useState([]);
  const [feedback, setFeedback] = useState('');

  const [showPoModal, setShowPoModal] = useState(false);
  const [showGrnModal, setShowGrnModal] = useState(false);
  const [showMfgModal, setShowMfgModal] = useState(false);
  const [showJwModal, setShowJwModal] = useState(false);

  const [poForm, setPoForm] = useState({ supplier_id: '', destination_location_id: '', product_id: '', ordered_qty: 200, unit_price: 150, remarks: '' });
  const [grnForm, setGrnForm] = useState({ po_id: '', supplier_id: '', location_id: '', product_id: '', batch_number: '', received_qty: 200, accepted_qty: 200, qc_status: 'PASSED' });
  const [mfgForm, setMfgForm] = useState({ bom_id: '', product_id: '', plant_location_id: '', planned_qty: 500 });
  const [jwForm, setJwForm] = useState({ supplier_id: '', product_id: '', destination_location_id: '', material_issued: 'Raw Grain + Pouches', material_qty_kg: 1000, ordered_units: 2000, job_charge_per_unit: 8.5 });

  const load = useCallback(async () => {
    const [supRes, prRes, poRes, grnRes, mfgRes, jwRes, prodRes, locRes] = await Promise.all([
      apiRequest('/procurement/suppliers'),
      apiRequest('/procurement/purchase-requests'),
      apiRequest('/procurement/purchase-orders'),
      apiRequest('/procurement/grns'),
      apiRequest('/procurement/manufacturing'),
      apiRequest('/procurement/job-work'),
      apiRequest('/inventory/products'),
      apiRequest('/locations/all-warehouses'),
    ]);
    setSuppliers(supRes.suppliers || []);
    setPrs(prRes.purchaseRequests || []);
    setPos(poRes.purchaseOrders || []);
    setGrns(grnRes.grns || []);
    setBoms(mfgRes.boms || []);
    setProdOrders(mfgRes.productionOrders || []);
    setJobOrders(jwRes.jobWorkOrders || []);
    setProducts(prodRes.products || []);
    setLocations(locRes.locations || []);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const canWrite = hasAnyRole(user, ['INVENTORY_MANAGER', 'CNF_MANAGER']);
  const cnfLocs = locations.filter((l) => l.type === 'CNF');
  const plantLocs = locations.filter((l) => l.type === 'PLANT');

  const handleCreatePo = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/procurement/purchase-orders', {
        method: 'POST',
        body: {
          supplier_id: poForm.supplier_id,
          destination_location_id: poForm.destination_location_id,
          remarks: poForm.remarks,
          items: [{ product_id: poForm.product_id, ordered_qty: poForm.ordered_qty, unit_price: poForm.unit_price }],
        },
      });
      setShowPoModal(false);
      setFeedback('Purchase Order created & approved.');
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleCreateGrn = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/procurement/grns', { method: 'POST', body: grnForm });
      setShowGrnModal(false);
      setFeedback('GRN posted — accepted stock added directly into Central Inventory Engine.');
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleCreateMfg = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/procurement/manufacturing/orders', { method: 'POST', body: mfgForm });
      setShowMfgModal(false);
      setFeedback('Self-Manufacturing production order started.');
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleReceiveMfg = async (order) => {
    try {
      const targetLoc = cnfLocs[0]?.id || order.plant_location_id;
      await apiRequest(`/procurement/manufacturing/orders/${order.id}/receive`, {
        method: 'POST',
        body: { produced_qty: order.planned_qty, target_location_id: targetLoc },
      });
      setFeedback(`Production ${order.prod_order_number} finished goods received into C&F inventory.`);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleCreateJw = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/procurement/job-work', { method: 'POST', body: jwForm });
      setShowJwModal(false);
      setFeedback('Third-Party Job Work order issued.');
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleReceiveJw = async (jw) => {
    try {
      await apiRequest(`/procurement/job-work/${jw.id}/receive`, {
        method: 'POST',
        body: { received_units: jw.ordered_units },
      });
      setFeedback(`Job work ${jw.jw_number} finished goods received into Central Inventory Engine.`);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Procurement & Sourcing (3 Sourcing Models)"
        subtitle="Unified sourcing across Direct Finished Goods Purchase, Self-Manufacturing (BOM), and Third-Party Job Work — all feeding the Central Inventory Engine."
        actions={
          canWrite && (
            <>
              <button
                onClick={() => {
                  setGrnForm({
                    po_id: pos[0]?.id || '',
                    supplier_id: suppliers[0]?.id || '',
                    location_id: cnfLocs[0]?.id || locations[0]?.id || '',
                    product_id: products[0]?.id || '',
                    batch_number: `BCH-GRN-${Date.now().toString().slice(-4)}`,
                    received_qty: 200,
                    accepted_qty: 200,
                    qc_status: 'PASSED',
                  });
                  setShowGrnModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <FileCheck2 className="h-3.5 w-3.5" /> Record GRN to Stock
              </button>
              <button
                onClick={() => {
                  setPoForm({
                    supplier_id: suppliers.find((s) => s.supplier_type === 'FINISHED_GOODS')?.id || suppliers[0]?.id || '',
                    destination_location_id: cnfLocs[0]?.id || '',
                    product_id: products[0]?.id || '',
                    ordered_qty: 250,
                    unit_price: products[0]?.distributor_price || 150,
                    remarks: 'Direct FG procurement',
                  });
                  setShowPoModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
              >
                <Plus className="h-3.5 w-3.5" /> Create PO
              </button>
            </>
          )
        }
      />

      {feedback && (
        <div className="rounded border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiCard label="1. Direct Purchase POs" value={pos.length} sublabel={`${grns.length} GRNs posted`} icon={FileCheck2} />
        <KpiCard label="2. Self Manufacturing" value={prodOrders.length} sublabel="Indore Plant BOM runs" icon={Factory} />
        <KpiCard label="3. Job Work Orders" value={jobOrders.length} sublabel="3rd-party co-packers" />
        <KpiCard label="Approved Vendors" value={suppliers.length} sublabel="RM, Job Work & FG" tone="success" />
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {[
          { id: 'direct', label: '1. Direct FG Purchase & GRN' },
          { id: 'manufacturing', label: '2. Self Manufacturing (BOM & Production)' },
          { id: 'jobwork', label: '3. Third-Party Job Work' },
          { id: 'suppliers', label: 'Supplier Comparison & Performance' },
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

      {tab === 'direct' && (
        <div className="space-y-5">
          <div>
            <h3 className="mb-2 text-sm font-bold text-slate-900">Purchase Orders</h3>
            <DataTable
              rows={pos}
              columns={[
                { key: 'po_number', label: 'PO #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.po_number}</span> },
                { key: 'supplier_name', label: 'Supplier' },
                { key: 'destination_name', label: 'Destination Depot' },
                { key: 'order_date', label: 'Order Date', render: (r) => formatDateIN(r.order_date) },
                { key: 'total_amount', label: 'PO Value', align: 'right', render: (r) => formatINR(r.total_amount) },
                { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-bold text-slate-900">Goods Receipt Notes (GRN) &amp; QC</h3>
              <DataTable
                rows={grns}
                columns={[
                  { key: 'grn_number', label: 'GRN #', render: (r) => <span className="font-mono font-semibold">{r.grn_number}</span> },
                  { key: 'source_type', label: 'Source', render: (r) => r.source_type.replace(/_/g, ' ') },
                  { key: 'location_name', label: 'Depot' },
                  { key: 'qc_status', label: 'QC', render: (r) => <StatusBadge status={r.qc_status} /> },
                  { key: 'received_by', label: 'Received By' },
                ]}
              />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-bold text-slate-900">Purchase Requests</h3>
              <DataTable
                rows={prs}
                columns={[
                  { key: 'pr_number', label: 'PR #', render: (r) => <span className="font-mono font-semibold">{r.pr_number}</span> },
                  { key: 'product_name', label: 'Product' },
                  { key: 'location_name', label: 'Depot' },
                  { key: 'requested_qty', label: 'Qty', align: 'right' },
                  { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {tab === 'manufacturing' && (
        <div className="space-y-5">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-900">Production Orders (Self-Manufacturing)</h3>
            {canWrite && (
              <button
                onClick={() => {
                  setMfgForm({
                    bom_id: boms[0]?.id || '',
                    product_id: boms[0]?.product_id || products[0]?.id || '',
                    plant_location_id: plantLocs[0]?.id || locations[0]?.id || '',
                    planned_qty: 500,
                  });
                  setShowMfgModal(true);
                }}
                className="rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white"
              >
                + Start Production Order
              </button>
            )}
          </div>
          <DataTable
            rows={prodOrders}
            columns={[
              { key: 'prod_order_number', label: 'Order #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.prod_order_number}</span> },
              { key: 'product_name', label: 'Finished Product' },
              { key: 'plant_name', label: 'Plant' },
              { key: 'batch_number', label: 'Batch #', render: (r) => <span className="font-mono">{r.batch_number}</span> },
              { key: 'planned_qty', label: 'Planned', align: 'right' },
              { key: 'produced_qty', label: 'Produced', align: 'right' },
              { key: 'wastage_qty', label: 'Wastage', align: 'right' },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 'act', label: '', align: 'right', render: (r) =>
                  r.status !== 'RECEIVED_TO_INVENTORY' && canWrite ? (
                    <button
                      onClick={() => handleReceiveMfg(r)}
                      className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white"
                    >
                      <CheckCircle2 className="h-3 w-3" /> Post FG to Stock
                    </button>
                  ) : null,
              },
            ]}
          />

          <div>
            <h3 className="mb-2 text-sm font-bold text-slate-900">Bill of Materials (BOM)</h3>
            <DataTable
              rows={boms}
              columns={[
                { key: 'bom_code', label: 'BOM Code', render: (r) => <span className="font-mono font-semibold">{r.bom_code}</span> },
                { key: 'product_name', label: 'Finished Product' },
                { key: 'standard_batch_qty', label: 'Std Batch Qty', align: 'right' },
                { key: 'expected_wastage_pct', label: 'Std Wastage %', align: 'right' },
                { key: 'raw_materials', label: 'Raw Materials', render: (r) => (r.raw_materials || []).map((m) => `${m.material} (${m.qty_kg || m.qty_units})`).join(' + ') },
              ]}
            />
          </div>
        </div>
      )}

      {tab === 'jobwork' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-900">Third-Party Job Work Orders</h3>
            {canWrite && (
              <button
                onClick={() => {
                  const jwSup = suppliers.find((s) => s.supplier_type === 'JOB_WORK') || suppliers[0];
                  setJwForm({
                    supplier_id: jwSup?.id || '',
                    product_id: products[23]?.id || products[0]?.id || '',
                    destination_location_id: cnfLocs[0]?.id || '',
                    material_issued: 'Besan + Spices + Laminated Pouches',
                    material_qty_kg: 1200,
                    ordered_units: 2500,
                    job_charge_per_unit: 9.2,
                  });
                  setShowJwModal(true);
                }}
                className="rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white"
              >
                + Issue Job Work Order
              </button>
            )}
          </div>
          <DataTable
            rows={jobOrders}
            columns={[
              { key: 'jw_number', label: 'JW #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.jw_number}</span> },
              { key: 'supplier_name', label: 'Job Work Vendor' },
              { key: 'product_name', label: 'Finished SKU' },
              { key: 'material_issued', label: 'Material Issued', render: (r) => `${r.material_issued} (${r.material_qty_kg} kg)` },
              { key: 'ordered_units', label: 'Ordered', align: 'right', render: (r) => formatNumber(r.ordered_units) },
              { key: 'received_units', label: 'Received', align: 'right', render: (r) => formatNumber(r.received_units) },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 'act', label: '', align: 'right', render: (r) =>
                  r.status !== 'RECEIVED_TO_INVENTORY' && canWrite ? (
                    <button
                      onClick={() => handleReceiveJw(r)}
                      className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white"
                    >
                      <CheckCircle2 className="h-3 w-3" /> Receive FG
                    </button>
                  ) : null,
              },
            ]}
          />
        </div>
      )}

      {tab === 'suppliers' && (
        <DataTable
          rows={suppliers}
          columns={[
            { key: 'code', label: 'Code', render: (r) => <span className="font-mono font-semibold">{r.code}</span> },
            { key: 'name', label: 'Supplier Name' },
            { key: 'supplier_type', label: 'Category', render: (r) => <StatusBadge status="RESERVED" label={r.supplier_type.replace(/_/g, ' ')} /> },
            { key: 'city', label: 'Location', render: (r) => `${r.city}, ${r.state}` },
            { key: 'monthly_capacity_units', label: 'Capacity/Mo', align: 'right', render: (r) => formatNumber(r.monthly_capacity_units) },
            { key: 'on_time_rate', label: 'On-Time %', align: 'right', render: (r) => `${r.on_time_rate}%` },
            { key: 'rating', label: 'Rating', align: 'right', render: (r) => `${r.rating} / 5.0` },
            { key: 'total_spend', label: 'PO Spend', align: 'right', render: (r) => formatINR(r.total_spend) },
          ]}
        />
      )}

      {/* Modal: Create PO */}
      <Modal open={showPoModal} onClose={() => setShowPoModal(false)} title="Create Direct Purchase Order">
        <form onSubmit={handleCreatePo} className="space-y-3 text-xs">
          <select required value={poForm.supplier_id} onChange={(e) => setPoForm({ ...poForm, supplier_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.supplier_type})</option>)}
          </select>
          <select required value={poForm.destination_location_id} onChange={(e) => setPoForm({ ...poForm, destination_location_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {cnfLocs.map((c) => <option key={c.id} value={c.id}>Destination: {c.name}</option>)}
          </select>
          <select required value={poForm.product_id} onChange={(e) => setPoForm({ ...poForm, product_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input type="number" min="1" required value={poForm.ordered_qty} onChange={(e) => setPoForm({ ...poForm, ordered_qty: e.target.value })} className="rounded border border-slate-300 px-3 py-2" placeholder="Qty" />
            <input type="number" min="1" required value={poForm.unit_price} onChange={(e) => setPoForm({ ...poForm, unit_price: e.target.value })} className="rounded border border-slate-300 px-3 py-2" placeholder="Unit Price" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowPoModal(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Issue PO</button>
          </div>
        </form>
      </Modal>

      {/* Modal: Record GRN */}
      <Modal open={showGrnModal} onClose={() => setShowGrnModal(false)} title="Record GRN (Feeds Central Inventory Engine)">
        <form onSubmit={handleCreateGrn} className="space-y-3 text-xs">
          <select value={grnForm.po_id} onChange={(e) => setGrnForm({ ...grnForm, po_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            <option value="">Direct GRN (No PO linked)</option>
            {pos.map((p) => <option key={p.id} value={p.id}>Against {p.po_number} — {p.supplier_name}</option>)}
          </select>
          <select required value={grnForm.location_id} onChange={(e) => setGrnForm({ ...grnForm, location_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {cnfLocs.map((c) => <option key={c.id} value={c.id}>Receiving Depot: {c.name}</option>)}
          </select>
          <select required value={grnForm.product_id} onChange={(e) => setGrnForm({ ...grnForm, product_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
          </select>
          <div className="grid grid-cols-3 gap-2">
            <input required value={grnForm.batch_number} onChange={(e) => setGrnForm({ ...grnForm, batch_number: e.target.value })} className="rounded border border-slate-300 px-2.5 py-2" placeholder="Batch #" />
            <input type="number" min="1" required value={grnForm.received_qty} onChange={(e) => setGrnForm({ ...grnForm, received_qty: e.target.value, accepted_qty: e.target.value })} className="rounded border border-slate-300 px-2.5 py-2" placeholder="Received" />
            <select value={grnForm.qc_status} onChange={(e) => setGrnForm({ ...grnForm, qc_status: e.target.value })} className="rounded border border-slate-300 px-2.5 py-2">
              <option value="PASSED">QC PASSED</option>
              <option value="PENDING">QC HOLD</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowGrnModal(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-emerald-700 px-4 py-1.5 font-semibold text-white">Post GRN to Inventory</button>
          </div>
        </form>
      </Modal>

      {/* Modal: Production Order */}
      <Modal open={showMfgModal} onClose={() => setShowMfgModal(false)} title="Create Self-Manufacturing Order">
        <form onSubmit={handleCreateMfg} className="space-y-3 text-xs">
          <select value={mfgForm.bom_id} onChange={(e) => setMfgForm({ ...mfgForm, bom_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {boms.map((b) => <option key={b.id} value={b.id}>{b.bom_code} — {b.product_name}</option>)}
          </select>
          <select required value={mfgForm.product_id} onChange={(e) => setMfgForm({ ...mfgForm, product_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
          </select>
          <input type="number" min="50" required value={mfgForm.planned_qty} onChange={(e) => setMfgForm({ ...mfgForm, planned_qty: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" placeholder="Planned Production Qty" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowMfgModal(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Start Production</button>
          </div>
        </form>
      </Modal>

      {/* Modal: Job Work */}
      <Modal open={showJwModal} onClose={() => setShowJwModal(false)} title="Issue Third-Party Job Work Order">
        <form onSubmit={handleCreateJw} className="space-y-3 text-xs">
          <select required value={jwForm.supplier_id} onChange={(e) => setJwForm({ ...jwForm, supplier_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.supplier_type})</option>)}
          </select>
          <select required value={jwForm.product_id} onChange={(e) => setJwForm({ ...jwForm, product_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
          </select>
          <select required value={jwForm.destination_location_id} onChange={(e) => setJwForm({ ...jwForm, destination_location_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {cnfLocs.map((c) => <option key={c.id} value={c.id}>Receiving C&amp;F: {c.name}</option>)}
          </select>
          <input required value={jwForm.material_issued} onChange={(e) => setJwForm({ ...jwForm, material_issued: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" placeholder="Raw Material Issued" />
          <div className="grid grid-cols-2 gap-3">
            <input type="number" required value={jwForm.material_qty_kg} onChange={(e) => setJwForm({ ...jwForm, material_qty_kg: e.target.value })} className="rounded border border-slate-300 px-3 py-2" placeholder="Material Kg" />
            <input type="number" required value={jwForm.ordered_units} onChange={(e) => setJwForm({ ...jwForm, ordered_units: e.target.value })} className="rounded border border-slate-300 px-3 py-2" placeholder="Expected Units" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowJwModal(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Issue Job Work</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
