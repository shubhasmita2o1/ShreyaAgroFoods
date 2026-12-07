import React, { useEffect, useState, useCallback } from 'react';
import { Users, Plus, ShoppingBag, Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../utils/api.js';
import { formatINR, formatDateIN, hasAnyRole } from '../utils/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import KpiCard from '../components/ui/KpiCard.jsx';
import DataTable from '../components/ui/DataTable.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Modal from '../components/ui/Modal.jsx';

export default function DistributorManagementPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [distributors, setDistributors] = useState([]);
  const [ssList, setSsList] = useState([]);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [details, setDetails] = useState(null);
  const [showRegister, setShowRegister] = useState(false);
  const [tab, setTab] = useState('directory');
  const [feedback, setFeedback] = useState('');

  const [form, setForm] = useState({
    code: '', business_name: '', gstin: '', contact_person: '', mobile: '',
    address: '', city: '', state: '', pin_code: '', territory: '',
    assigned_ss_id: '', price_tier: 'STANDARD', credit_limit: 500000, payment_terms: '30 Days Credit',
  });

  const load = useCallback(async () => {
    const [dRes, ssRes, pRes] = await Promise.all([
      apiRequest(`/locations/distributors?search=${encodeURIComponent(search)}`),
      apiRequest('/locations/ss'),
      apiRequest('/inventory/products'),
    ]);
    const list = dRes.distributors || [];
    setDistributors(list);
    setSsList(ssRes.superStockists || []);
    setProducts(pRes.products || []);
    if (!selectedId && list.length > 0) {
      const preferred = list.find((d) => d.id === user?.distributor_id) || list[0];
      setSelectedId(preferred.id);
    }
  }, [search, selectedId, user?.distributor_id]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  useEffect(() => {
    if (!selectedId) return;
    apiRequest(`/locations/distributors/${selectedId}/details`).then(setDetails).catch(() => {});
  }, [selectedId]);

  const handleRegister = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/locations/distributors', { method: 'POST', body: form });
      setShowRegister(false);
      setFeedback('Distributor onboarded successfully.');
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const totalCredit = distributors.reduce((s, d) => s + Number(d.credit_limit || 0), 0);
  const totalOutstanding = distributors.reduce((s, d) => s + Number(d.outstanding_balance || 0), 0);
  const totalSales = distributors.reduce((s, d) => s + Number(d.total_sales_value || 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Distributor Management & Price Catalogue"
        subtitle="Distributor onboarding, GSTIN compliance, credit limits, SS/C&F mapping, product price lists & account ledgers."
        actions={
          <>
            <button
              onClick={() => navigate('/sales')}
              className="inline-flex items-center gap-1.5 rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
            >
              <ShoppingBag className="h-3.5 w-3.5" /> Place Distributor Order
            </button>
            {hasAnyRole(user, ['SALES_MANAGER', 'SS_MANAGER', 'INVENTORY_MANAGER']) && (
              <button
                onClick={() => {
                  setForm((f) => ({ ...f, assigned_ss_id: ssList[0]?.id || '' }));
                  setShowRegister(true);
                }}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" /> Register Distributor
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
        <KpiCard label="Registered Distributors" value={distributors.length} sublabel="Pan-India retail feeders" icon={Users} />
        <KpiCard label="Cumulative Sales" value={formatINR(totalSales)} sublabel="Order book value" tone="success" />
        <KpiCard label="Total Credit Sanctioned" value={formatINR(totalCredit)} sublabel="30-day credit terms" />
        <KpiCard label="Total Outstanding" value={formatINR(totalOutstanding)} sublabel="Open receivables" tone="warning" />
      </div>

      {/* Sub-tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        {[
          { id: 'directory', label: 'Distributor Directory & Accounts' },
          { id: 'pricelist', label: 'Distributor Product Price List (30 SKUs)' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`border-b-2 px-3 py-2 text-xs font-semibold ${
              tab === t.id ? 'border-navy-900 text-navy-900' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'directory' ? (
        <>
          <div className="flex justify-end">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search distributor name, code, GSTIN, city..."
              className="w-72 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-navy-700 focus:outline-none"
            />
          </div>

          <DataTable
            rows={distributors}
            onRowClick={(r) => setSelectedId(r.id)}
            columns={[
              { key: 'code', label: 'Code', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.code}</span> },
              { key: 'business_name', label: 'Distributor', render: (r) => <div><p className="font-semibold text-slate-900">{r.business_name}</p><p className="text-[11px] text-slate-500">GSTIN: {r.gstin}</p></div> },
              { key: 'city', label: 'Territory', render: (r) => <div><p>{r.territory}</p><p className="text-[11px] text-slate-500">{r.city}, {r.state}</p></div> },
              { key: 'assigned_ss_name', label: 'Assigned SS', render: (r) => r.assigned_ss_name || '—' },
              { key: 'price_tier', label: 'Tier', render: (r) => <StatusBadge status={r.price_tier === 'GOLD' ? 'APPROVED' : 'RESERVED'} label={r.price_tier} /> },
              { key: 'credit_limit', label: 'Credit Limit', align: 'right', render: (r) => formatINR(r.credit_limit) },
              { key: 'outstanding_balance', label: 'Outstanding', align: 'right', render: (r) => <span className={Number(r.outstanding_balance) > Number(r.credit_limit) * 0.8 ? 'font-bold text-red-700' : 'font-semibold'}>{formatINR(r.outstanding_balance)}</span> },
              {
                key: 'act', label: '', align: 'right', render: (r) => (
                  <button
                    onClick={(e) => { e.stopPropagation(); setSelectedId(r.id); }}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold ${
                      selectedId === r.id ? 'bg-navy-900 text-white' : 'border border-slate-300 text-slate-700'
                    }`}
                  >
                    <Eye className="h-3 w-3" /> Profile
                  </button>
                ),
              },
            ]}
          />

          {details && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
                <h3 className="text-sm font-bold text-slate-900 mb-1">
                  {details.distributor.business_name} ({details.distributor.code})
                </h3>
                <p className="text-xs text-slate-500 mb-3">
                  Contact: {details.distributor.contact_person} ({details.distributor.mobile}) • Terms: {details.distributor.payment_terms}
                </p>
                <DataTable
                  rows={details.orders}
                  emptyTitle="No sales orders yet"
                  columns={[
                    { key: 'order_number', label: 'Order #', render: (r) => <span className="font-mono font-semibold">{r.order_number}</span> },
                    { key: 'order_date', label: 'Date', render: (r) => formatDateIN(r.order_date) },
                    { key: 'total_amount', label: 'Amount', align: 'right', render: (r) => formatINR(r.total_amount) },
                    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
                  ]}
                />
              </div>

              <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 mb-2">Invoices &amp; Receivables</h3>
                  <DataTable
                    rows={details.invoices}
                    emptyTitle="No invoices generated"
                    columns={[
                      { key: 'invoice_number', label: 'Invoice #', render: (r) => <span className="font-mono font-semibold">{r.invoice_number}</span> },
                      { key: 'due_date', label: 'Due Date', render: (r) => formatDateIN(r.due_date) },
                      { key: 'total_amount', label: 'Total', align: 'right', render: (r) => formatINR(r.total_amount) },
                      { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
                    ]}
                  />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 mb-2">Returns &amp; Credit Notes</h3>
                  <DataTable
                    rows={details.returns}
                    emptyTitle="No returns filed"
                    columns={[
                      { key: 'return_number', label: 'Return #', render: (r) => <span className="font-mono">{r.return_number}</span> },
                      { key: 'product_name', label: 'Product' },
                      { key: 'quantity', label: 'Qty', align: 'right' },
                      { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
                    ]}
                  />
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        <DataTable
          rows={products}
          columns={[
            { key: 'sku', label: 'SKU', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.sku}</span> },
            { key: 'name', label: 'Product Name' },
            { key: 'brand', label: 'Brand' },
            { key: 'pack_size', label: 'Pack' },
            { key: 'carton_config', label: 'Carton Config' },
            { key: 'distributor_price', label: 'Distributor Rate', align: 'right', render: (r) => <span className="font-semibold text-navy-900">{formatINR(r.distributor_price, 2)}</span> },
            { key: 'wholesale_price', label: 'Wholesale Rate', align: 'right', render: (r) => formatINR(r.wholesale_price, 2) },
            { key: 'retail_price', label: 'MRP', align: 'right', render: (r) => formatINR(r.retail_price, 2) },
            { key: 'available_stock', label: 'Pan-India Stock', align: 'right' },
          ]}
        />
      )}

      {/* Modal: Register Distributor */}
      <Modal open={showRegister} onClose={() => setShowRegister(false)} title="Onboard New Distributor">
        <form onSubmit={handleRegister} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <input required placeholder="Distributor Code (e.g. DST-031)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Business Name" value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="GSTIN (15-digit)" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Contact Person" value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Mobile" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Territory" value={form.territory} onChange={(e) => setForm({ ...form, territory: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="sm:col-span-2 rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input required placeholder="PIN Code" value={form.pin_code} onChange={(e) => setForm({ ...form, pin_code: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <input type="number" required placeholder="Credit Limit (INR)" value={form.credit_limit} onChange={(e) => setForm({ ...form, credit_limit: e.target.value })} className="rounded border border-slate-300 px-3 py-2" />
          <select value={form.assigned_ss_id} onChange={(e) => setForm({ ...form, assigned_ss_id: e.target.value })} className="sm:col-span-2 rounded border border-slate-300 px-3 py-2">
            {ssList.map((s) => <option key={s.id} value={s.id}>Assigned SS: {s.name} ({s.city})</option>)}
          </select>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowRegister(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">Onboard Distributor</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
