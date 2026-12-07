import React, { useEffect, useState, useCallback } from 'react';
import { Boxes, Plus, ArrowUpDown, ClipboardCheck, AlertTriangle, SlidersHorizontal } from 'lucide-react';
import { apiRequest } from '../utils/api.js';
import { formatINR, formatNumber, formatDateIN, formatDateTimeIN, hasAnyRole } from '../utils/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import KpiCard from '../components/ui/KpiCard.jsx';
import DataTable from '../components/ui/DataTable.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Modal from '../components/ui/Modal.jsx';

export default function InventoryEnginePage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('batches');
  const [products, setProducts] = useState([]);
  const [batches, setBatches] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [locationStock, setLocationStock] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [alerts, setAlerts] = useState({ lowStock: [], nearExpiry: [], expired: [] });
  const [locations, setLocations] = useState([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [feedback, setFeedback] = useState('');

  const [showProductModal, setShowProductModal] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState(null);

  const [prodForm, setProdForm] = useState({
    sku: '', name: '', category: 'Staples & Flour', brand: 'Shreya Gold',
    pack_size: '1 kg', uom: 'POUCH', carton_config: '20 Pouches / Carton',
    units_per_carton: 20, distributor_price: 110, wholesale_price: 120, retail_price: 140, minimum_stock: 120,
  });
  const [adjForm, setAdjForm] = useState({ delta_qty: 0, new_status: 'AVAILABLE', remarks: '' });
  const [verifyForm, setVerifyForm] = useState({ batch_id: '', physical_qty: 0, remarks: 'Monthly cycle count' });

  const loadAll = useCallback(async () => {
    const [pRes, bRes, lRes, lsRes, vRes, alRes, wRes] = await Promise.all([
      apiRequest(`/inventory/products?search=${encodeURIComponent(search)}`),
      apiRequest(`/inventory/batches?locationId=${locationFilter}&status=${statusFilter}&search=${encodeURIComponent(search)}`),
      apiRequest(`/inventory/ledger?locationId=${locationFilter}`),
      apiRequest(`/inventory/stock-by-location?locationId=${locationFilter}`),
      apiRequest('/inventory/verifications'),
      apiRequest('/inventory/alerts'),
      apiRequest('/locations/all-warehouses'),
    ]);
    setProducts(pRes.products || []);
    setBatches(bRes.batches || []);
    setLedger(lRes.ledger || []);
    setLocationStock(lsRes.stock || []);
    setVerifications(vRes.verifications || []);
    setAlerts(alRes || { lowStock: [], nearExpiry: [], expired: [] });
    setLocations(wRes.locations || []);
  }, [search, statusFilter, locationFilter]);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  const handleAddProduct = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/inventory/products', { method: 'POST', body: prodForm });
      setShowProductModal(false);
      setFeedback('Product SKU created in Central Product Master.');
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAdjust = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/inventory/adjust', {
        method: 'POST',
        body: { batch_id: selectedBatch.id, ...adjForm },
      });
      setShowAdjustModal(false);
      setFeedback(`Batch ${selectedBatch.batch_number} adjusted & logged.`);
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/inventory/verifications', { method: 'POST', body: verifyForm });
      setShowVerifyModal(false);
      setFeedback('Physical stock verification recorded.');
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleReconcile = async (id) => {
    try {
      await apiRequest(`/inventory/verifications/${id}/reconcile`, { method: 'POST' });
      setFeedback('Stock variance reconciled into Central Inventory Engine.');
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const canEdit = hasAnyRole(user, ['INVENTORY_MANAGER', 'CNF_MANAGER', 'SS_MANAGER']);
  const totalAvailable = batches.filter((b) => b.status === 'AVAILABLE').reduce((s, b) => s + Number(b.free_qty || 0), 0);
  const totalReserved = batches.reduce((s, b) => s + Number(b.reserved_qty || 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Central Inventory Engine (FEFO & Batch Control)"
        subtitle="Unified Pan-India stock engine with FEFO (First Expiry First Out) ordering, batch statuses, ledger & reconciliation."
        actions={
          canEdit && (
            <>
              <button
                onClick={() => {
                  const firstBatch = batches[0];
                  setVerifyForm({ batch_id: firstBatch?.id || '', physical_qty: firstBatch?.quantity || 0, remarks: 'Cycle count verification' });
                  setShowVerifyModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ClipboardCheck className="h-3.5 w-3.5" /> Physical Verification
              </button>
              {hasAnyRole(user, ['INVENTORY_MANAGER']) && (
                <button
                  onClick={() => setShowProductModal(true)}
                  className="inline-flex items-center gap-1.5 rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
                >
                  <Plus className="h-3.5 w-3.5" /> Add SKU
                </button>
              )}
            </>
          )
        }
      />

      {feedback && (
        <div className="rounded border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <KpiCard label="Product SKUs" value={products.length} sublabel="Tracked FMCG catalog" icon={Boxes} />
        <KpiCard label="Free Available Qty" value={formatNumber(totalAvailable)} sublabel="FEFO pickable" tone="success" />
        <KpiCard label="Reserved Qty" value={formatNumber(totalReserved)} sublabel="Allocated to orders" />
        <KpiCard label="Near Expiry (≤30d)" value={alerts.nearExpiry.length} sublabel="FEFO priority" tone="warning" onClick={() => setTab('alerts')} />
        <KpiCard label="Low Stock / Expired" value={`${alerts.lowStock.length} / ${alerts.expired.length}`} sublabel="Action required" tone="danger" onClick={() => setTab('alerts')} />
      </div>

      {/* Filters + Tabs */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'batches', label: 'FEFO Batch Inventory' },
            { id: 'products', label: 'Product Master (30 SKUs)' },
            { id: 'locations', label: 'Location Stock Report' },
            { id: 'ledger', label: 'Movement Ledger' },
            { id: 'verify', label: 'Verification & Reconciliation' },
            { id: 'alerts', label: `Alerts (${alerts.lowStock.length + alerts.nearExpiry.length + alerts.expired.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded px-2.5 py-1.5 text-xs font-semibold ${
                tab === t.id ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">All Locations</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>{l.type} — {l.name}</option>
            ))}
          </select>
          {tab === 'batches' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">All Statuses</option>
              {['AVAILABLE', 'RESERVED', 'QUALITY_HOLD', 'DAMAGED', 'EXPIRED', 'IN_TRANSIT'].map((s) => (
                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
              ))}
            </select>
          )}
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search batch, SKU, product..."
            className="w-48 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      {tab === 'batches' && (
        <DataTable
          rows={batches}
          columns={[
            { key: 'batch_number', label: 'Batch #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.batch_number}</span> },
            { key: 'product_name', label: 'Product', render: (r) => <div><p className="font-semibold text-slate-900">{r.product_name}</p><p className="text-[11px] font-mono text-slate-500">{r.sku}</p></div> },
            { key: 'location_name', label: 'Warehouse', render: (r) => <div><p>{r.location_name}</p><p className="text-[11px] text-slate-500">{r.location_type}</p></div> },
            { key: 'mfg_date', label: 'Mfg Date', render: (r) => formatDateIN(r.mfg_date) },
            {
              key: 'expiry_date', label: 'FEFO Expiry', render: (r) => (
                <div>
                  <span className={r.days_to_expiry < 0 ? 'font-bold text-red-700' : r.days_to_expiry <= 30 ? 'font-bold text-amber-700' : 'text-slate-700'}>
                    {formatDateIN(r.expiry_date)}
                  </span>
                  <p className="text-[10px] text-slate-500">{r.days_to_expiry < 0 ? 'Expired' : `${r.days_to_expiry}d left`}</p>
                </div>
              ),
            },
            { key: 'quantity', label: 'Total Qty', align: 'right' },
            { key: 'reserved_qty', label: 'Reserved', align: 'right' },
            { key: 'free_qty', label: 'Free', align: 'right', render: (r) => <span className="font-bold text-emerald-700">{r.free_qty}</span> },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'act', label: '', align: 'right', render: (r) =>
                canEdit ? (
                  <button
                    onClick={() => {
                      setSelectedBatch(r);
                      setAdjForm({ delta_qty: 0, new_status: r.status, remarks: '' });
                      setShowAdjustModal(true);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold hover:bg-slate-100"
                  >
                    <SlidersHorizontal className="h-3 w-3" /> Adjust
                  </button>
                ) : null,
            },
          ]}
        />
      )}

      {tab === 'products' && (
        <DataTable
          rows={products}
          columns={[
            { key: 'sku', label: 'SKU', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.sku}</span> },
            { key: 'name', label: 'Product Name', render: (r) => <div><p className="font-semibold text-slate-900">{r.name}</p><p className="text-[11px] text-slate-500">{r.brand} • {r.pack_size}</p></div> },
            { key: 'category', label: 'Category' },
            { key: 'carton_config', label: 'Carton Config' },
            { key: 'distributor_price', label: 'Dist. Price', align: 'right', render: (r) => formatINR(r.distributor_price, 2) },
            { key: 'wholesale_price', label: 'Wholesale', align: 'right', render: (r) => formatINR(r.wholesale_price, 2) },
            { key: 'retail_price', label: 'MRP', align: 'right', render: (r) => formatINR(r.retail_price, 2) },
            { key: 'minimum_stock', label: 'Min Stock', align: 'right' },
            { key: 'available_stock', label: 'Available', align: 'right', render: (r) => <span className={r.available_stock < r.minimum_stock ? 'font-bold text-red-700' : 'font-semibold text-emerald-700'}>{formatNumber(r.available_stock)}</span> },
          ]}
        />
      )}

      {tab === 'locations' && (
        <DataTable
          keyField="location_id"
          rows={locationStock.map((r, i) => ({ ...r, uid: `${r.location_id}-${r.product_id}-${i}` }))}
          columns={[
            { key: 'location_name', label: 'Warehouse', render: (r) => <div><p className="font-semibold">{r.location_name}</p><p className="text-[11px] text-slate-500">{r.location_type} • {r.state}</p></div> },
            { key: 'sku', label: 'SKU', render: (r) => <span className="font-mono">{r.sku}</span> },
            { key: 'product_name', label: 'Product' },
            { key: 'available_qty', label: 'Available', align: 'right', render: (r) => <span className="font-semibold text-emerald-700">{formatNumber(r.available_qty)}</span> },
            { key: 'reserved_qty', label: 'Reserved', align: 'right' },
            { key: 'in_transit_qty', label: 'In Transit', align: 'right' },
            { key: 'blocked_qty', label: 'Hold/Dmg/Exp', align: 'right' },
          ]}
        />
      )}

      {tab === 'ledger' && (
        <DataTable
          rows={ledger}
          columns={[
            { key: 'created_at', label: 'Timestamp', render: (r) => formatDateTimeIN(r.created_at) },
            { key: 'movement_type', label: 'Movement', render: (r) => <StatusBadge status={r.movement_type} /> },
            { key: 'location_name', label: 'Location' },
            { key: 'product_name', label: 'Product', render: (r) => <div><p className="font-semibold">{r.product_name}</p><p className="text-[11px] font-mono text-slate-500">{r.batch_number}</p></div> },
            { key: 'quantity_change', label: 'Qty Δ', align: 'right', render: (r) => <span className={r.quantity_change >= 0 ? 'font-bold text-emerald-700' : 'font-bold text-red-700'}>{r.quantity_change > 0 ? `+${r.quantity_change}` : r.quantity_change}</span> },
            { key: 'balance_after', label: 'Balance', align: 'right' },
            { key: 'reference_code', label: 'Reference' },
            { key: 'performed_by', label: 'By' },
          ]}
        />
      )}

      {tab === 'verify' && (
        <DataTable
          rows={verifications}
          emptyTitle="No physical stock verifications recorded yet"
          columns={[
            { key: 'verification_number', label: 'Doc #', render: (r) => <span className="font-mono font-semibold">{r.verification_number}</span> },
            { key: 'location_name', label: 'Warehouse' },
            { key: 'product_name', label: 'Product' },
            { key: 'batch_number', label: 'Batch' },
            { key: 'system_qty', label: 'System Qty', align: 'right' },
            { key: 'physical_qty', label: 'Physical Qty', align: 'right' },
            { key: 'variance_qty', label: 'Variance', align: 'right', render: (r) => <span className={r.variance_qty !== 0 ? 'font-bold text-amber-700' : 'text-emerald-700'}>{r.variance_qty}</span> },
            { key: 'reconciled', label: 'Status', render: (r) => <StatusBadge status={r.reconciled ? 'PASSED' : 'PENDING'} label={r.reconciled ? 'RECONCILED' : 'PENDING'} /> },
            {
              key: 'act', label: '', align: 'right', render: (r) =>
                !r.reconciled && hasAnyRole(user, ['INVENTORY_MANAGER']) ? (
                  <button
                    onClick={() => handleReconcile(r.id)}
                    className="rounded bg-navy-900 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Reconcile
                  </button>
                ) : null,
            },
          ]}
        />
      )}

      {tab === 'alerts' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="rounded-md border border-amber-200 bg-white p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-amber-800 mb-3">
              <AlertTriangle className="h-4 w-4" /> Low-Stock Products ({alerts.lowStock.length})
            </h3>
            <div className="space-y-2 text-xs">
              {alerts.lowStock.map((i) => (
                <div key={i.id} className="flex justify-between border-b border-slate-100 pb-1.5">
                  <div><p className="font-semibold">{i.name}</p><p className="text-[11px] text-slate-500">{i.sku}</p></div>
                  <div className="text-right"><p className="font-bold text-red-700">{i.available_qty}</p><p className="text-[10px] text-slate-500">Min {i.minimum_stock}</p></div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-md border border-amber-200 bg-white p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-amber-800 mb-3">
              <ArrowUpDown className="h-4 w-4" /> Near-Expiry FEFO Batches ({alerts.nearExpiry.length})
            </h3>
            <div className="space-y-2 text-xs">
              {alerts.nearExpiry.map((b) => (
                <div key={b.id} className="flex justify-between border-b border-slate-100 pb-1.5">
                  <div><p className="font-semibold">{b.product_name}</p><p className="text-[11px] text-slate-500">{b.batch_number} • {b.location_name}</p></div>
                  <div className="text-right"><p className="font-bold text-amber-700">{b.days_to_expiry}d left</p><p className="text-[10px] text-slate-500">{b.quantity} units</p></div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-md border border-red-200 bg-white p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-red-800 mb-3">
              <AlertTriangle className="h-4 w-4" /> Expired Stock Batches ({alerts.expired.length})
            </h3>
            <div className="space-y-2 text-xs">
              {alerts.expired.map((b) => (
                <div key={b.id} className="flex justify-between border-b border-slate-100 pb-1.5">
                  <div><p className="font-semibold">{b.product_name}</p><p className="text-[11px] text-slate-500">{b.batch_number} • {b.location_name}</p></div>
                  <div className="text-right"><p className="font-bold text-red-700">{formatDateIN(b.expiry_date)}</p><p className="text-[10px] text-slate-500">{b.quantity} units</p></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add SKU */}
      <Modal open={showProductModal} onClose={() => setShowProductModal(false)} title="Add Product SKU to Central Master">
        <form onSubmit={handleAddProduct} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <input required placeholder="SKU Code (e.g. SAF-SP-031)" value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Product Name" value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Category" value={prodForm.category} onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Brand" value={prodForm.brand} onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Pack Size (e.g. 500 g)" value={prodForm.pack_size} onChange={(e) => setProdForm({ ...prodForm, pack_size: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Carton Config" value={prodForm.carton_config} onChange={(e) => setProdForm({ ...prodForm, carton_config: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input type="number" required placeholder="Distributor Price (INR)" value={prodForm.distributor_price} onChange={(e) => setProdForm({ ...prodForm, distributor_price: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input type="number" required placeholder="Minimum Stock Threshold" value={prodForm.minimum_stock} onChange={(e) => setProdForm({ ...prodForm, minimum_stock: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowProductModal(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Create Product</button>
          </div>
        </form>
      </Modal>

      {/* Modal: Adjust Batch */}
      <Modal open={showAdjustModal} onClose={() => setShowAdjustModal(false)} title={`Adjust Batch ${selectedBatch?.batch_number || ''}`}>
        <form onSubmit={handleAdjust} className="space-y-3 text-xs">
          <p className="text-slate-600">{selectedBatch?.product_name} @ {selectedBatch?.location_name} (Current Qty: {selectedBatch?.quantity})</p>
          <div>
            <label className="block font-semibold mb-1">Quantity Delta (+ / -)</label>
            <input type="number" value={adjForm.delta_qty} onChange={(e) => setAdjForm({ ...adjForm, delta_qty: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Inventory Status</label>
            <select value={adjForm.new_status} onChange={(e) => setAdjForm({ ...adjForm, new_status: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
              {['AVAILABLE', 'QUALITY_HOLD', 'DAMAGED', 'EXPIRED'].map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Adjustment Reason</label>
            <input required value={adjForm.remarks} onChange={(e) => setAdjForm({ ...adjForm, remarks: e.target.value })} placeholder="e.g. QC released / Transit damage" className="w-full rounded border border-slate-300 px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdjustModal(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Save Adjustment</button>
          </div>
        </form>
      </Modal>

      {/* Modal: Physical Verification */}
      <Modal open={showVerifyModal} onClose={() => setShowVerifyModal(false)} title="Record Physical Stock Verification">
        <form onSubmit={handleVerify} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Select Batch</label>
            <select required value={verifyForm.batch_id} onChange={(e) => setVerifyForm({ ...verifyForm, batch_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
              {batches.map((b) => <option key={b.id} value={b.id}>{b.batch_number} — {b.product_name} @ {b.location_code} (Sys: {b.quantity})</option>)}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Physical Counted Quantity</label>
            <input type="number" min="0" required value={verifyForm.physical_qty} onChange={(e) => setVerifyForm({ ...verifyForm, physical_qty: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" />
          </div>
          <input value={verifyForm.remarks} onChange={(e) => setVerifyForm({ ...verifyForm, remarks: e.target.value })} placeholder="Cycle count remarks" className="w-full rounded border border-slate-300 px-3 py-2" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowVerifyModal(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Submit Verification</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
