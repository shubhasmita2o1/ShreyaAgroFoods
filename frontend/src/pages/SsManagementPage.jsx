import React, { useEffect, useState, useCallback } from 'react';
import { Store, Plus, RefreshCw, CheckCircle2, Eye } from 'lucide-react';
import { apiRequest } from '../utils/api.js';
import { formatINR, formatNumber, hasAnyRole } from '../utils/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import KpiCard from '../components/ui/KpiCard.jsx';
import DataTable from '../components/ui/DataTable.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Modal from '../components/ui/Modal.jsx';

export default function SsManagementPage() {
  const { user } = useAuth();
  const [ssList, setSsList] = useState([]);
  const [cnfs, setCnfs] = useState([]);
  const [products, setProducts] = useState([]);
  const [replenishments, setReplenishments] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [details, setDetails] = useState(null);
  const [search, setSearch] = useState('');
  const [showRegister, setShowRegister] = useState(false);
  const [showReqModal, setShowReqModal] = useState(false);
  const [feedback, setFeedback] = useState('');

  const [ssForm, setSsForm] = useState({
    code: '', name: '', business_name: '', gstin: '', contact_person: '', mobile: '',
    address: '', city: '', state: '', pin_code: '', territory: '', parent_cnf_id: '', credit_limit: 1500000,
  });
  const [reqForm, setReqForm] = useState({
    ss_location_id: '', cnf_location_id: '', product_id: '', requested_qty: 120, notes: 'Weekly replenishment request',
  });

  const load = useCallback(async () => {
    const [ssRes, cnfRes, prodRes, repRes, trnRes] = await Promise.all([
      apiRequest(`/locations/ss?search=${encodeURIComponent(search)}`),
      apiRequest('/locations/cnf'),
      apiRequest('/inventory/products'),
      apiRequest('/locations/ss/replenishments'),
      apiRequest('/inventory/transfers'),
    ]);
    const list = ssRes.superStockists || [];
    setSsList(list);
    setCnfs(cnfRes.cnfs || []);
    setProducts(prodRes.products || []);
    setReplenishments(repRes.requests || []);
    setTransfers(trnRes.transfers || []);
    if (!selectedId && list.length > 0) {
      const preferred = list.find((s) => s.id === user?.location_id) || list[0];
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
      await apiRequest('/locations/ss', { method: 'POST', body: ssForm });
      setShowRegister(false);
      setFeedback('Super Stockist registered successfully.');
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleCreateRep = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/locations/ss/replenishments', { method: 'POST', body: reqForm });
      setShowReqModal(false);
      setFeedback('Replenishment request submitted to parent C&F.');
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleReceiveTransfer = async (transferId) => {
    try {
      await apiRequest(`/inventory/transfers/${transferId}/receive`, { method: 'POST' });
      setFeedback('In-transit C&F shipment received into SS Available Stock.');
      load();
      if (selectedId) apiRequest(`/locations/${selectedId}/details`).then(setDetails);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleApproveRep = async (id, status) => {
    try {
      await apiRequest(`/locations/ss/replenishments/${id}`, { method: 'PATCH', body: { status } });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const canRegister = hasAnyRole(user, ['INVENTORY_MANAGER', 'SS_MANAGER', 'CNF_MANAGER']);
  const totalOutstanding = ssList.reduce((s, r) => s + Number(r.outstanding_balance || 0), 0);
  const totalStockValue = ssList.reduce((s, r) => s + Number(r.stock_value || 0), 0);
  const inTransitCount = transfers.filter((t) => t.status === 'IN_TRANSIT').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Super Stockist (SS) Management"
        subtitle="SS territory mapping, parent C&F inward receipts, replenishment requests, stock allocation & outstanding tracking."
        actions={
          <>
            {hasAnyRole(user, ['SS_MANAGER', 'INVENTORY_MANAGER']) && (
              <button
                onClick={() => {
                  const activeSs = ssList.find((s) => s.id === selectedId) || ssList[0];
                  setReqForm({
                    ss_location_id: activeSs?.id || '',
                    cnf_location_id: activeSs?.parent_cnf_id || cnfs[0]?.id || '',
                    product_id: products[0]?.id || '',
                    requested_qty: 120,
                    notes: 'Replenishment against low safety stock',
                  });
                  setShowReqModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Request Replenishment
              </button>
            )}
            {canRegister && (
              <button
                onClick={() => {
                  setSsForm((f) => ({ ...f, parent_cnf_id: cnfs[0]?.id || '' }));
                  setShowRegister(true);
                }}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" /> Register SS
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
        <KpiCard label="Active Super Stockists" value={ssList.length} sublabel="Across Indian states" icon={Store} />
        <KpiCard label="Total SS Stock Value" value={formatINR(totalStockValue)} sublabel="On-hand inventory" tone="success" />
        <KpiCard label="SS Outstanding Balance" value={formatINR(totalOutstanding)} sublabel="Receivables from SS" tone="warning" />
        <KpiCard label="Incoming Shipments" value={inTransitCount} sublabel="In-transit from C&F" />
      </div>

      {/* SS Directory */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Super Stockist Master &amp; Territory Mapping</h2>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SS code, city, territory..."
            className="w-64 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-navy-700 focus:outline-none"
          />
        </div>

        <DataTable
          rows={ssList}
          onRowClick={(r) => setSelectedId(r.id)}
          columns={[
            { key: 'code', label: 'SS Code', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.code}</span> },
            { key: 'name', label: 'Super Stockist', render: (r) => <div><p className="font-semibold text-slate-900">{r.name}</p><p className="text-[11px] text-slate-500">{r.business_name}</p></div> },
            { key: 'territory', label: 'Territory', render: (r) => <div><p>{r.territory}</p><p className="text-[11px] text-slate-500">{r.city}, {r.state}</p></div> },
            { key: 'parent_cnf_name', label: 'Parent C&F', render: (r) => r.parent_cnf_name || '—' },
            { key: 'distributor_count', label: 'Distributors', align: 'right' },
            { key: 'available_units', label: 'Avail. Stock', align: 'right', render: (r) => formatNumber(r.available_units) },
            { key: 'outstanding_balance', label: 'Outstanding', align: 'right', render: (r) => <span className="font-semibold text-amber-800">{formatINR(r.outstanding_balance)}</span> },
            {
              key: 'action', label: '', align: 'right', render: (r) => (
                <button
                  onClick={(e) => { e.stopPropagation(); setSelectedId(r.id); }}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold ${
                    selectedId === r.id ? 'bg-navy-900 text-white' : 'border border-slate-300 text-slate-700'
                  }`}
                >
                  <Eye className="h-3 w-3" /> Stock
                </button>
              ),
            },
          ]}
        />
      </div>

      {/* Incoming C&F -> SS Transfers + Replenishment Requests */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-2">C&amp;F → SS Stock Transfers (Receive Inward)</h3>
          <DataTable
            rows={transfers}
            columns={[
              { key: 'transfer_number', label: 'Transfer #', render: (r) => <span className="font-mono font-semibold">{r.transfer_number}</span> },
              { key: 'route', label: 'Route', render: (r) => `${r.from_location_code} → ${r.to_location_code}` },
              { key: 'items', label: 'Items', render: (r) => r.items.map((i) => `${i.product_name} (${i.quantity})`).join(', ') },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 'act', label: '', align: 'right', render: (r) =>
                  r.status === 'IN_TRANSIT' && hasAnyRole(user, ['SS_MANAGER', 'INVENTORY_MANAGER']) ? (
                    <button
                      onClick={() => handleReceiveTransfer(r.id)}
                      className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                    >
                      <CheckCircle2 className="h-3 w-3" /> Receive
                    </button>
                  ) : null,
              },
            ]}
          />
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-2">SS Replenishment Requests</h3>
          <DataTable
            rows={replenishments}
            columns={[
              { key: 'request_number', label: 'Req #', render: (r) => <span className="font-mono font-semibold">{r.request_number}</span> },
              { key: 'ss_name', label: 'SS Location' },
              { key: 'product_name', label: 'Product' },
              { key: 'requested_qty', label: 'Qty', align: 'right' },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 'act', label: '', align: 'right', render: (r) =>
                  r.status === 'PENDING' && hasAnyRole(user, ['CNF_MANAGER', 'INVENTORY_MANAGER']) ? (
                    <button
                      onClick={() => handleApproveRep(r.id, 'APPROVED')}
                      className="rounded bg-navy-900 px-2 py-1 text-[11px] font-semibold text-white"
                    >
                      Approve
                    </button>
                  ) : null,
              },
            ]}
          />
        </div>
      </div>

      {/* Selected SS Stock */}
      {details && (
        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-2">
            Product Allocation &amp; On-Hand Stock — {details.location.name} ({details.location.code})
          </h3>
          <DataTable
            keyField="product_id"
            rows={details.stock}
            columns={[
              { key: 'sku', label: 'SKU', render: (r) => <span className="font-mono">{r.sku}</span> },
              { key: 'product_name', label: 'Product' },
              { key: 'category', label: 'Category' },
              { key: 'available_qty', label: 'Available', align: 'right', render: (r) => <span className={r.available_qty < 80 ? 'font-bold text-red-700' : 'font-semibold text-emerald-700'}>{formatNumber(r.available_qty)}</span> },
              { key: 'reserved_qty', label: 'Reserved', align: 'right' },
              { key: 'in_transit_qty', label: 'In Transit', align: 'right' },
            ]}
          />
        </div>
      )}

      {/* Modal: Register SS */}
      <Modal open={showRegister} onClose={() => setShowRegister(false)} title="Register Super Stockist (SS)">
        <form onSubmit={handleRegister} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <input required placeholder="SS Code (e.g. SS-BLR-11)" value={ssForm.code} onChange={(e) => setSsForm({ ...ssForm, code: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="SS Name" value={ssForm.name} onChange={(e) => setSsForm({ ...ssForm, name: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Business Name" value={ssForm.business_name} onChange={(e) => setSsForm({ ...ssForm, business_name: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="GSTIN" value={ssForm.gstin} onChange={(e) => setSsForm({ ...ssForm, gstin: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Contact Person" value={ssForm.contact_person} onChange={(e) => setSsForm({ ...ssForm, contact_person: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Mobile" value={ssForm.mobile} onChange={(e) => setSsForm({ ...ssForm, mobile: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Address" value={ssForm.address} onChange={(e) => setSsForm({ ...ssForm, address: e.target.value })} className="sm:col-span-2 rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="City" value={ssForm.city} onChange={(e) => setSsForm({ ...ssForm, city: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="State" value={ssForm.state} onChange={(e) => setSsForm({ ...ssForm, state: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="PIN Code" value={ssForm.pin_code} onChange={(e) => setSsForm({ ...ssForm, pin_code: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Territory" value={ssForm.territory} onChange={(e) => setSsForm({ ...ssForm, territory: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <select value={ssForm.parent_cnf_id} onChange={(e) => setSsForm({ ...ssForm, parent_cnf_id: e.target.value })} className="sm:col-span-2 rounded border border-slate-300 px-3 py-2">
            {cnfs.map((c) => <option key={c.id} value={c.id}>Parent C&amp;F: {c.name}</option>)}
          </select>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowRegister(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Save SS</button>
          </div>
        </form>
      </Modal>

      {/* Modal: Replenishment Request */}
      <Modal open={showReqModal} onClose={() => setShowReqModal(false)} title="Submit SS Replenishment Request">
        <form onSubmit={handleCreateRep} className="space-y-3 text-xs">
          <select required value={reqForm.ss_location_id} onChange={(e) => setReqForm({ ...reqForm, ss_location_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {ssList.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
          </select>
          <select required value={reqForm.cnf_location_id} onChange={(e) => setReqForm({ ...reqForm, cnf_location_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {cnfs.map((c) => <option key={c.id} value={c.id}>Parent C&amp;F: {c.name}</option>)}
          </select>
          <select required value={reqForm.product_id} onChange={(e) => setReqForm({ ...reqForm, product_id: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2">
            {products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
          </select>
          <input type="number" min="1" required value={reqForm.requested_qty} onChange={(e) => setReqForm({ ...reqForm, requested_qty: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" placeholder="Requested Quantity" />
          <input value={reqForm.notes} onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2" placeholder="Notes" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowReqModal(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Submit Request</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
