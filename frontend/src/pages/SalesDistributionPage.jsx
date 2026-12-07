import React, { useEffect, useState, useCallback } from 'react';
import { ShoppingCart, Plus, CheckCircle2, Truck, CreditCard, PackageCheck } from 'lucide-react';
import { apiRequest } from '../utils/api.js';
import { formatINR, formatDateIN, hasAnyRole } from '../utils/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import DataTable from '../components/ui/DataTable.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Modal from '../components/ui/Modal.jsx';

export default function SalesDistributionPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [dispatches, setDispatches] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [returns, setReturns] = useState([]);
  const [geoReports, setGeoReports] = useState({ byState: [], byTerritory: [] });
  const [distributors, setDistributors] = useState([]);
  const [products, setProducts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [feedback, setFeedback] = useState('');

  const [showOrderModal, setShowOrderModal] = useState(false);
  const [orderForm, setOrderForm] = useState({ distributor_id: '', product_id: '', ordered_qty: 20, notes: '' });

  const load = useCallback(async () => {
    const [oRes, dRes, iRes, rRes, gRes, distRes, prodRes] = await Promise.all([
      apiRequest(`/sales/orders?status=${statusFilter}`),
      apiRequest('/sales/dispatches'),
      apiRequest('/sales/invoices'),
      apiRequest('/sales/returns'),
      apiRequest('/sales/reports/geo'),
      apiRequest('/locations/distributors'),
      apiRequest('/inventory/products'),
    ]);
    setOrders(oRes.orders || []);
    setDispatches(dRes.dispatches || []);
    setInvoices(iRes.invoices || []);
    setReturns(rRes.returns || []);
    setGeoReports(gRes || { byState: [], byTerritory: [] });
    setDistributors(distRes.distributors || []);
    setProducts(prodRes.products || []);
  }, [statusFilter]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/sales/orders', {
        method: 'POST',
        body: {
          distributor_id: Number(orderForm.distributor_id),
          notes: orderForm.notes,
          items: [{ product_id: Number(orderForm.product_id), ordered_qty: Number(orderForm.ordered_qty) }],
        },
      });
      setShowOrderModal(false);
      setFeedback(`Sales Order ${res.order.order_number} created (Credit Check: ${res.order.credit_check_status}).`);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleApproveReserve = async (order) => {
    try {
      await apiRequest(`/sales/orders/${order.id}/approve-reserve`, {
        method: 'POST',
        body: { override_credit: order.credit_check_status === 'HOLD' },
      });
      setFeedback(`Order ${order.order_number} approved & stock reserved using FEFO (earliest expiry batches picked first).`);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDispatch = async (order, partial = false) => {
    try {
      const itemQuantities = {};
      if (partial && order.items?.length) {
        order.items.forEach((it) => {
          const pending = it.ordered_qty - it.dispatched_qty;
          itemQuantities[it.id] = Math.max(1, Math.floor(pending / 2));
        });
      }
      const res = await apiRequest(`/sales/orders/${order.id}/dispatch`, {
        method: 'POST',
        body: { item_quantities: partial ? itemQuantities : undefined },
      });
      setFeedback(`Dispatched ${res.dispatch.dispatch_number} & generated GST Invoice ${res.invoice.invoice_number}.`);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handlePod = async (dsp) => {
    try {
      await apiRequest(`/sales/dispatches/${dsp.id}/pod`, {
        method: 'POST',
        body: { pod_signed_by: dsp.distributor_name, pod_remarks: 'Delivered & signed (POD verified)' },
      });
      setFeedback(`Delivery confirmed (POD) for ${dsp.dispatch_number}.`);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handlePayInvoice = async (inv) => {
    try {
      const remaining = Number(inv.total_amount) - Number(inv.paid_amount);
      await apiRequest(`/sales/invoices/${inv.id}/payments`, {
        method: 'POST',
        body: { amount: remaining, payment_mode: 'DEMO_SETTLEMENT' },
      });
      setFeedback(`Simulated payment recorded for ${inv.invoice_number}. Distributor outstanding updated.`);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const canCreate = hasAnyRole(user, ['DISTRIBUTOR', 'SALES_EXECUTIVE', 'SALES_MANAGER', 'SS_MANAGER']);
  const canApprove = hasAnyRole(user, ['SALES_MANAGER', 'SS_MANAGER', 'CNF_MANAGER', 'INVENTORY_MANAGER']);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales & Distribution (Order-to-Delivery Workflow)"
        subtitle="End-to-end O2C pipeline: Sales Order → Credit Validation → FEFO Stock Reservation → Dispatch → POD → Invoice → Payment."
        actions={
          canCreate && (
            <button
              onClick={() => {
                setOrderForm({
                  distributor_id: user?.distributor_id || distributors[0]?.id || '',
                  product_id: products[0]?.id || '',
                  ordered_qty: 20,
                  notes: 'Demo secondary sales order',
                });
                setShowOrderModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
            >
              <Plus className="h-3.5 w-3.5" /> Create Sales Order
            </button>
          )
        }
      />

      {/* O2C Pipeline Visual */}
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2.5 text-[11px] font-semibold text-slate-700">
        {['1. Order Placed', '2. Credit Check', '3. FEFO Stock Reserve', '4. Dispatch & Deduction', '5. Delivery POD', '6. GST Invoice & Payment'].map((step, i) => (
          <React.Fragment key={step}>
            <span className="rounded bg-navy-50 px-2 py-1 text-navy-900">{step}</span>
            {i < 5 && <span className="text-slate-400">→</span>}
          </React.Fragment>
        ))}
      </div>

      {feedback && (
        <div className="rounded border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'orders', label: `Sales Orders (${orders.length})` },
            { id: 'dispatches', label: `Dispatches & POD (${dispatches.length})` },
            { id: 'invoices', label: `Invoices & Payments (${invoices.length})` },
            { id: 'returns', label: `Returns & Credit Notes (${returns.length})` },
            { id: 'geo', label: 'State & Territory Sales' },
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

        {tab === 'orders' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">All Order Statuses</option>
            {['PENDING_APPROVAL', 'RESERVED', 'PARTIALLY_DISPATCHED', 'DISPATCHED', 'DELIVERED'].map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
            ))}
          </select>
        )}
      </div>

      {tab === 'orders' && (
        <DataTable
          rows={orders}
          columns={[
            { key: 'order_number', label: 'Order #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.order_number}</span> },
            { key: 'distributor_name', label: 'Distributor', render: (r) => <div><p className="font-semibold text-slate-900">{r.distributor_name}</p><p className="text-[11px] text-slate-500">{r.city}, {r.state}</p></div> },
            { key: 'fulfilling_location_name', label: 'Fulfilling SS/C&F' },
            {
              key: 'items', label: 'SKUs / FEFO Batches', render: (r) => (
                <div className="space-y-0.5">
                  {(r.items || []).map((it) => (
                    <p key={it.id} className="text-[11px]">
                      {it.product_name} × <strong>{it.ordered_qty}</strong>
                      {it.fefo_allocations?.length > 0 && (
                        <span className="ml-1 text-emerald-700 font-mono">
                          [{it.fefo_allocations.map((a) => `${a.batchNumber}:${a.qty}`).join(', ')}]
                        </span>
                      )}
                    </p>
                  ))}
                </div>
              ),
            },
            { key: 'total_amount', label: 'Total (INR)', align: 'right', render: (r) => <span className="font-bold">{formatINR(r.total_amount)}</span> },
            { key: 'credit_check_status', label: 'Credit', render: (r) => <StatusBadge status={r.credit_check_status} /> },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'actions', label: 'Workflow Action', align: 'right', render: (r) => (
                <div className="flex justify-end gap-1.5">
                  {r.status === 'PENDING_APPROVAL' && canApprove && (
                    <button
                      onClick={() => handleApproveReserve(r)}
                      className="inline-flex items-center gap-1 rounded bg-navy-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-navy-800"
                    >
                      <CheckCircle2 className="h-3 w-3" /> Reserve (FEFO)
                    </button>
                  )}
                  {['RESERVED', 'PARTIALLY_DISPATCHED'].includes(r.status) && canApprove && (
                    <>
                      <button
                        onClick={() => handleDispatch(r, false)}
                        className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                      >
                        <Truck className="h-3 w-3" /> Dispatch
                      </button>
                      {r.status === 'RESERVED' && (
                        <button
                          onClick={() => handleDispatch(r, true)}
                          className="rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Partial
                        </button>
                      )}
                    </>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      {tab === 'dispatches' && (
        <DataTable
          rows={dispatches}
          columns={[
            { key: 'dispatch_number', label: 'Dispatch #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.dispatch_number}</span> },
            { key: 'order_number', label: 'Sales Order', render: (r) => <span className="font-mono">{r.order_number}</span> },
            { key: 'distributor_name', label: 'Distributor' },
            { key: 'from_location_name', label: 'Dispatched From' },
            { key: 'vehicle_number', label: 'Vehicle / LR', render: (r) => `${r.vehicle_number} (${r.lr_number})` },
            { key: 'expected_delivery_date', label: 'ETA', render: (r) => formatDateIN(r.expected_delivery_date) },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'pod', label: 'POD', align: 'right', render: (r) =>
                r.status !== 'DELIVERED' ? (
                  <button
                    onClick={() => handlePod(r)}
                    className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white"
                  >
                    <PackageCheck className="h-3 w-3" /> Confirm POD
                  </button>
                ) : (
                  <span className="text-[11px] text-emerald-700 font-medium">Signed: {r.pod_signed_by}</span>
                ),
            },
          ]}
        />
      )}

      {tab === 'invoices' && (
        <DataTable
          rows={invoices}
          columns={[
            { key: 'invoice_number', label: 'Invoice #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.invoice_number}</span> },
            { key: 'order_number', label: 'Order #', render: (r) => <span className="font-mono">{r.order_number}</span> },
            { key: 'distributor_name', label: 'Distributor' },
            { key: 'due_date', label: 'Due Date', render: (r) => formatDateIN(r.due_date) },
            { key: 'total_amount', label: 'Invoice Amt', align: 'right', render: (r) => formatINR(r.total_amount) },
            { key: 'paid_amount', label: 'Paid', align: 'right', render: (r) => formatINR(r.paid_amount) },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'pay', label: '', align: 'right', render: (r) =>
                r.status !== 'PAID' ? (
                  <button
                    onClick={() => handlePayInvoice(r)}
                    className="inline-flex items-center gap-1 rounded bg-navy-900 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    <CreditCard className="h-3 w-3" /> Settle (Demo)
                  </button>
                ) : null,
            },
          ]}
        />
      )}

      {tab === 'returns' && (
        <DataTable
          rows={returns}
          columns={[
            { key: 'return_number', label: 'Return #', render: (r) => <span className="font-mono font-semibold">{r.return_number}</span> },
            { key: 'distributor_name', label: 'Distributor' },
            { key: 'product_name', label: 'Product' },
            { key: 'quantity', label: 'Qty', align: 'right' },
            { key: 'reason', label: 'Reason' },
            { key: 'credit_note_number', label: 'Credit Note #', render: (r) => r.credit_note_number || 'Pending' },
            { key: 'credit_amount', label: 'Credit Amt', align: 'right', render: (r) => formatINR(r.credit_amount) },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      )}

      {tab === 'geo' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 text-sm font-bold text-slate-900">State-wise Sales Report</h3>
            <DataTable
              keyField="state"
              rows={geoReports.byState}
              columns={[
                { key: 'state', label: 'State', render: (r) => <span className="font-semibold">{r.state}</span> },
                { key: 'distributor_count', label: 'Distributors', align: 'right' },
                { key: 'order_count', label: 'Orders', align: 'right' },
                { key: 'total_sales', label: 'Sales Value', align: 'right', render: (r) => <span className="font-bold">{formatINR(r.total_sales)}</span> },
                { key: 'outstanding', label: 'Outstanding', align: 'right', render: (r) => formatINR(r.outstanding) },
              ]}
            />
          </div>
          <div>
            <h3 className="mb-2 text-sm font-bold text-slate-900">Top Territory Sales Performance</h3>
            <DataTable
              keyField="territory"
              rows={geoReports.byTerritory}
              columns={[
                { key: 'territory', label: 'Territory', render: (r) => <span className="font-semibold">{r.territory}</span> },
                { key: 'state', label: 'State' },
                { key: 'order_count', label: 'Orders', align: 'right' },
                { key: 'total_sales', label: 'Sales Value', align: 'right', render: (r) => <span className="font-bold">{formatINR(r.total_sales)}</span> },
              ]}
            />
          </div>
        </div>
      )}

      {/* Modal: Create Sales Order */}
      <Modal open={showOrderModal} onClose={() => setShowOrderModal(false)} title="Create Distributor Sales Order">
        <form onSubmit={handleCreateOrder} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Distributor</label>
            <select
              required
              disabled={user?.role === 'DISTRIBUTOR'}
              value={orderForm.distributor_id}
              onChange={(e) => setOrderForm({ ...orderForm, distributor_id: e.target.value })}
              className="w-full rounded border border-slate-300 px-3 py-2"
            >
              {distributors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.business_name} ({d.city}) — Credit Avail: {formatINR(Number(d.credit_limit) - Number(d.outstanding_balance))}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Product SKU</label>
            <select
              required
              value={orderForm.product_id}
              onChange={(e) => setOrderForm({ ...orderForm, product_id: e.target.value })}
              className="w-full rounded border border-slate-300 px-3 py-2"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name} ({formatINR(p.distributor_price, 2)}/unit)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Order Quantity</label>
            <input
              type="number"
              min="1"
              required
              value={orderForm.ordered_qty}
              onChange={(e) => setOrderForm({ ...orderForm, ordered_qty: e.target.value })}
              className="w-full rounded border border-slate-300 px-3 py-2"
            />
          </div>
          <input
            value={orderForm.notes}
            onChange={(e) => setOrderForm({ ...orderForm, notes: e.target.value })}
            placeholder="Order notes"
            className="w-full rounded border border-slate-300 px-3 py-2"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowOrderModal(false)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold">Cancel</button>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded bg-navy-900 px-4 py-1.5 font-semibold text-white">
              <ShoppingCart className="h-3.5 w-3.5" /> Submit Order
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
