import React, { useEffect, useState, useCallback } from 'react';
import { Warehouse, Plus, ArrowRightLeft, Eye, PackagePlus } from 'lucide-react';
import { apiRequest } from '../utils/api.js';
import { formatINR, formatNumber, formatDateTimeIN, hasAnyRole } from '../utils/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import KpiCard from '../components/ui/KpiCard.jsx';
import DataTable from '../components/ui/DataTable.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Modal from '../components/ui/Modal.jsx';

export default function CnfManagementPage() {
  const { user } = useAuth();
  const [cnfs, setCnfs] = useState([]);
  const [ssList, setSsList] = useState([]);
  const [products, setProducts] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [details, setDetails] = useState(null);
  const [showRegister, setShowRegister] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showInward, setShowInward] = useState(false);
  const [feedback, setFeedback] = useState('');

  const [form, setForm] = useState({
    code: '', name: '', business_name: '', gstin: '', contact_person: '', mobile: '',
    email: '', address: '', city: '', state: '', pin_code: '', territory: '', warehouse_area_sqft: 30000, capacity_cartons: 45000,
  });
  const [transferForm, setTransferForm] = useState({
    from_location_id: '', to_location_id: '', product_id: '', quantity: 50, vehicle_no: 'MH-04-DK-9910', driver_name: 'Rajesh Yadav', remarks: 'C&F to SS FEFO Dispatch',
  });
  const [inwardForm, setInwardForm] = useState({
    location_id: '', product_id: '', batch_number: '', quantity: 100, source_type: 'DIRECT_PURCHASE', remarks: 'C&F Depot Stock Receipt',
  });

  const load = useCallback(async () => {
    const [cnfRes, ssRes, prodRes, trnRes] = await Promise.all([
      apiRequest(`/locations/cnf?search=${encodeURIComponent(search)}`),
      apiRequest('/locations/ss'),
      apiRequest('/inventory/products'),
      apiRequest('/inventory/transfers'),
    ]);
    const cList = cnfRes.cnfs || [];
    setCnfs(cList);
    setSsList(ssRes.superStockists || []);
    setProducts(prodRes.products || []);
    setTransfers(trnRes.transfers || []);
    if (!selectedId && cList.length > 0) {
      const preferred = cList.find((c) => c.id === user?.location_id) || cList[0];
      setSelectedId(preferred.id);
    }
  }, [search, selectedId, user?.location_id]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  useEffect(() => {
    if (!selectedId) return;
    apiRequest(`/locations/${selectedId}/details`).then(setDetails).catch(() => {});
  }, [selectedId]);

  const handleRegister = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/locations/cnf', { method: 'POST', body: form });
      setShowRegister(false);
      setFeedback('New C&F Depot registered.');
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/inventory/transfers', { method: 'POST', body: transferForm });
      setShowTransfer(false);
      setFeedback(`Transfer ${res.transfer.transfer_number} dispatched (FEFO batches deducted & marked IN_TRANSIT).`);
      load();
      if (selectedId) apiRequest(`/locations/${selectedId}/details`).then(setDetails);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleInward = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/inventory/inward', { method: 'POST', body: inwardForm });
      setShowInward(false);
      setFeedback('C&F Stock Receipt recorded in Central Inventory Engine & Ledger.');
      load();
      if (selectedId) apiRequest(`/locations/${selectedId}/details`).then(setDetails);
    } catch (err) {
      alert(err.message);
    }
  };

  const canWrite = hasAnyRole(user, ['INVENTORY_MANAGER', 'CNF_MANAGER']);
  const totalValue = cnfs.reduce((s, c) => s + Number(c.stock_value || 0), 0);
  const totalUnits = cnfs.reduce((s, c) => s + Number(c.available_units || 0), 0);
  const pendingOutward = transfers.filter((t) => t.status === 'IN_TRANSIT').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="C&F Management (Carrying & Forwarding Depots)"
        subtitle="Regional C&F master registry, product-wise depot stock, inward receipts, outward SS transfers & ledger."
        actions={
          canWrite && (
            <>
              <button
                onClick={() => {
                  setInwardForm((f) => ({ ...f, location_id: selectedId || cnfs[0]?.id || '', product_id: products[0]?.id || '' }));
                  setShowInward(true);
                }}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <PackagePlus className="h-3.5 w-3.5" /> C&amp;F Stock Receipt
              </button>
              <button
                onClick={() => {
                  setTransferForm((f) => ({ ...f, from_location_id: selectedId || cnfs[0]?.id || '', to_location_id: ssList[0]?.id || '', product_id: products[0]?.id || '' }));
                  setShowTransfer(true);
                }}
                className="inline-flex items-center gap-1.5 rounded border border-navy-700 bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" /> Transfer to SS (FEFO)
              </button>
              <button
                onClick={() => setShowRegister(true)}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" /> Register C&amp;F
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
        <KpiCard label="Total C&F Depots" value={cnfs.length} sublabel="Pan-India zones" icon={Warehouse} />
        <KpiCard label="Available C&F Stock" value={formatNumber(totalUnits)} sublabel="Ready for SS allocation" tone="success" />
        <KpiCard label="C&F Inventory Value" value={formatINR(totalValue)} sublabel="At distributor rate" />
        <KpiCard label="In-Transit Dispatches" value={pendingOutward} sublabel="Awaiting SS receipt" tone="warning" />
      </div>

      {/* C&F Directory */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">C&amp;F Depot Master</h2>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter C&F by code, city or name..."
            className="w-64 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-navy-700 focus:outline-none"
          />
        </div>

        <DataTable
          rows={cnfs}
          onRowClick={(r) => setSelectedId(r.id)}
          columns={[
            { key: 'code', label: 'C&F Code', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.code}</span> },
            { key: 'name', label: 'Depot Name', render: (r) => <div><p className="font-semibold text-slate-900">{r.name}</p><p className="text-[11px] text-slate-500">{r.business_name}</p></div> },
            { key: 'city', label: 'Location', render: (r) => `${r.city}, ${r.state} (${r.pin_code})` },
            { key: 'contact_person', label: 'Manager', render: (r) => <div><p>{r.contact_person}</p><p className="text-[11px] text-slate-500">{r.mobile}</p></div> },
            { key: 'mapped_ss_count', label: 'Mapped SS', align: 'right' },
            { key: 'available_units', label: 'Available Units', align: 'right', render: (r) => formatNumber(r.available_units) },
            { key: 'stock_value', label: 'Stock Value', align: 'right', render: (r) => <span className="font-semibold">{formatINR(r.stock_value)}</span> },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'action', label: '', align: 'right', render: (r) => (
                <button
                  onClick={(e) => { e.stopPropagation(); setSelectedId(r.id); }}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold ${
                    selectedId === r.id ? 'bg-navy-900 text-white' : 'border border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Eye className="h-3 w-3" /> Inspect
                </button>
              ),
            },
          ]}
        />
      </div>

      {/* Selected C&F Operational Workspace */}
      {details && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-1">
              Product-wise Stock — {details.location.name} ({details.location.code})
            </h3>
            <p className="text-xs text-slate-500 mb-3">
              Warehouse: {formatNumber(details.location.warehouse_area_sqft)} sq.ft • Capacity: {formatNumber(details.location.capacity_cartons)} cartons • GSTIN: {details.location.gstin}
            </p>
            <DataTable
              keyField="product_id"
              rows={details.stock}
              columns={[
                { key: 'sku', label: 'SKU', render: (r) => <span className="font-mono">{r.sku}</span> },
                { key: 'product_name', label: 'Product' },
                { key: 'available_qty', label: 'Available', align: 'right', render: (r) => <span className="font-semibold text-emerald-700">{formatNumber(r.available_qty)}</span> },
                { key: 'reserved_qty', label: 'Reserved', align: 'right' },
                { key: 'blocked_qty', label: 'Hold/Dmg', align: 'right' },
              ]}
            />
          </div>

          <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-2">C&amp;F Inventory Ledger &amp; Movements</h3>
              <DataTable
                rows={details.ledger.slice(0, 8)}
                columns={[
                  { key: 'created_at', label: 'Date', render: (r) => formatDateTimeIN(r.created_at) },
                  { key: 'movement_type', label: 'Type', render: (r) => <StatusBadge status={r.movement_type} /> },
                  { key: 'product_name', label: 'Product' },
                  { key: 'quantity_change', label: 'Qty Δ', align: 'right', render: (r) => <span className={r.quantity_change >= 0 ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>{r.quantity_change > 0 ? `+${r.quantity_change}` : r.quantity_change}</span> },
                  { key: 'reference_code', label: 'Ref' },
                ]}
              />
            </div>

            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-2">Recent Outward / Inward Transfers</h3>
              <DataTable
                rows={details.transfers.slice(0, 5)}
                columns={[
                  { key: 'transfer_number', label: 'Transfer #', render: (r) => <span className="font-mono font-semibold">{r.transfer_number}</span> },
                  { key: 'to_name', label: 'Destination' },
                  { key: 'vehicle_no', label: 'Vehicle' },
                  { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Register C&F */}
      <Modal open={showRegister} onClose={() => setShowRegister(false)} title="Register New C&F Depot">
        <form onSubmit={handleRegister} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <input required placeholder="C&F Code (e.g. CNF-HYD-06)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Depot Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Legal Business Name" value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="GSTIN" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Contact Person" value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Mobile" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="sm:col-span-2 rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="PIN Code" value={form.pin_code} onChange={(e) => setForm({ ...form, pin_code: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Territory" value={form.territory} onChange={(e) => setForm({ ...form, territory: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowRegister(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Save C&amp;F</button>
          </div>
        </form>
      </Modal>

      {/* Modal: C&F Stock Receipt */}
      <Modal open={showInward} onClose={() => setShowInward(false)} title="C&F Stock Receipt (Inward)">
        <form onSubmit={handleInward} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">C&amp;F Depot</label>
            <select required value={inwardForm.location_id} onChange={(e) => setInwardForm({ ...inwardForm, location_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
              {cnfs.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Product</label>
            <select required value={inwardForm.product_id} onChange={(e) => setInwardForm({ ...inwardForm, product_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
              {products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Batch Number</label>
              <input placeholder="Auto if empty" value={inwardForm.batch_number} onChange={(e) => setInwardForm({ ...inwardForm, batch_number: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Quantity (Units)</label>
              <input type="number" min="1" required value={inwardForm.quantity} onChange={(e) => setInwardForm({ ...inwardForm, quantity: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Remarks</label>
            <input value={inwardForm.remarks} onChange={(e) => setInwardForm({ ...inwardForm, remarks: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowInward(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Post Receipt</button>
          </div>
        </form>
      </Modal>

      {/* Modal: Transfer C&F -> SS */}
      <Modal open={showTransfer} onClose={() => setShowTransfer(false)} title="Stock Transfer: C&F → Super Stockist (FEFO)">
        <form onSubmit={handleTransfer} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">From C&amp;F Depot</label>
              <select required value={transferForm.from_location_id} onChange={(e) => setTransferForm({ ...transferForm, from_location_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
                {cnfs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">To Super Stockist (SS)</label>
              <select required value={transferForm.to_location_id} onChange={(e) => setTransferForm({ ...transferForm, to_location_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
                {ssList.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.city})</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Product</label>
              <select required value={transferForm.product_id} onChange={(e) => setTransferForm({ ...transferForm, product_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
                {products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Quantity (FEFO Auto-Pick)</label>
              <input type="number" min="1" required value={transferForm.quantity} onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="Vehicle No" value={transferForm.vehicle_no} onChange={(e) => setTransferForm({ ...transferForm, vehicle_no: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
            <input placeholder="Driver Name" value={transferForm.driver_name} onChange={(e) => setTransferForm({ ...transferForm, driver_name: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowTransfer(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Dispatch Transfer</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
