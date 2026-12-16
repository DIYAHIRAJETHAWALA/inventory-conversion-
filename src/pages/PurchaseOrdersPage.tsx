import React, { useEffect, useState } from 'react';
import { ShoppingCart, Plus, CheckCircle2, XCircle, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, roundDec } from '../lib/unitConversion';
import { PurchaseOrder, RawMaterial, Supplier } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';

export const PurchaseOrdersPage: React.FC = () => {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [showCreate, setShowCreate] = useState(false);

  const [form, setForm] = useState({
    supplier_id: '',
    expected_date: '',
    notes: '',
    currency: 'INR' as 'INR' | 'USD',
  });
  const [items, setItems] = useState<{ raw_material_id: number; purchase_qty: number; unit_price: number }[]>([]);

  const load = async () => {
    const [pos, sups, mats] = await Promise.all([
      api.getPurchaseOrders(),
      api.getSuppliers(),
      api.getRawMaterials(),
    ]);
    setOrders(pos);
    setSuppliers(sups);
    setMaterials(mats);
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setForm({
      supplier_id: suppliers[0] ? String(suppliers[0].id) : '',
      expected_date: '',
      notes: '',
      currency: 'INR',
    });
    if (materials.length > 0) {
      setItems([
        {
          raw_material_id: materials[0].id,
          purchase_qty: 5,
          unit_price: materials[0].avg_purchase_price,
        },
      ]);
    }
    setShowCreate(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createPurchaseOrder({
      ...form,
      supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
      items,
    });
    setShowCreate(false);
    load();
  };

  const handleReceive = async (po: PurchaseOrder) => {
    if (!confirm(`Mark ${po.po_number} as Received? This will add purchase batches and update stock.`)) return;
    await api.receivePurchaseOrder(po.id);
    load();
  };

  const handleCancel = async (po: PurchaseOrder) => {
    await api.cancelPurchaseOrder(po.id);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#17213B]">Purchase Orders</h1>
          <p className="text-sm text-slate-500 mt-1">
            Create supplier purchase orders in custom packaging units and receive them into inventory batches.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D3541B] text-white text-sm font-medium hover:bg-[#b94715]"
        >
          <Plus className="w-4 h-4" />
          New Purchase Order
        </button>
      </div>

      <div className="space-y-4">
        {orders.map((po) => (
          <div key={po.id} className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-[#E5E7EB]">
                  <ShoppingCart className="w-5 h-5 text-[#17213B]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#17213B]">{po.po_number}</span>
                    <StatusBadge status={po.status} />
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Supplier: <strong className="text-[#17213B]">{po.supplier_name}</strong> · Expected:{' '}
                    {po.expected_date || 'Immediate'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right mr-2">
                  <div className="text-base font-bold text-[#17213B]">
                    {formatCurrency(po.total_amount, po.currency)}
                  </div>
                  <div className="text-[11px] text-slate-500">{po.items.length} line item(s)</div>
                </div>
                {(po.status === 'Ordered' || po.status === 'Draft') && (
                  <>
                    <button
                      onClick={() => handleReceive(po)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Receive Stock
                    </button>
                    <button
                      onClick={() => handleCancel(po)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs font-medium text-rose-600 hover:bg-rose-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">Raw Material</th>
                    <th className="px-3 py-2">Purchase Qty</th>
                    <th className="px-3 py-2">Equivalent</th>
                    <th className="px-3 py-2">Unit Price</th>
                    <th className="px-3 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {po.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-semibold text-[#17213B]">{it.raw_material_name}</td>
                      <td className="px-3 py-2">
                        {it.purchase_qty} {it.purchase_unit_name}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {roundDec((it.purchase_qty || 0) * (it.conversion_qty || 1), 3)} {it.conversion_unit}
                      </td>
                      <td className="px-3 py-2">{formatCurrency(it.unit_price, po.currency)}</td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {formatCurrency(it.line_total || 0, po.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Purchase Order" maxWidth="max-w-3xl">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Supplier</label>
              <select
                value={form.supplier_id}
                onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm bg-white"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Expected Date</label>
              <input
                type="date"
                value={form.expected_date}
                onChange={(e) => setForm({ ...form, expected_date: e.target.value })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Currency</label>
              <select
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value as 'INR' | 'USD' })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm bg-white"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-[#17213B]">Order Items</span>
              <button
                type="button"
                onClick={() =>
                  materials[0] &&
                  setItems([
                    ...items,
                    {
                      raw_material_id: materials[0].id,
                      purchase_qty: 1,
                      unit_price: materials[0].avg_purchase_price,
                    },
                  ])
                }
                className="text-xs font-medium text-[#D3541B] hover:underline"
              >
                + Add Line Item
              </button>
            </div>
            <div className="border border-[#E5E7EB] rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">Material</th>
                    <th className="px-3 py-2">Qty (Purchase Unit)</th>
                    <th className="px-3 py-2">Unit Price</th>
                    <th className="px-3 py-2">Equivalent</th>
                    <th className="px-3 py-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {items.map((it, idx) => {
                    const mat = materials.find((m) => m.id === it.raw_material_id);
                    return (
                      <tr key={idx}>
                        <td className="px-3 py-2">
                          <select
                            value={it.raw_material_id}
                            onChange={(e) => {
                              const m = materials.find((x) => x.id === Number(e.target.value));
                              setItems((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        raw_material_id: Number(e.target.value),
                                        unit_price: m ? m.avg_purchase_price : r.unit_price,
                                      }
                                    : r
                                )
                              );
                            }}
                            className="w-full px-2 py-1.5 border border-[#E5E7EB] rounded bg-white"
                          >
                            {materials.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({m.purchase_unit_name})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            step="any"
                            min="0.1"
                            value={it.purchase_qty}
                            onChange={(e) =>
                              setItems((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, purchase_qty: Number(e.target.value) } : r
                                )
                              )
                            }
                            className="w-24 px-2 py-1.5 border border-[#E5E7EB] rounded"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={it.unit_price}
                            onChange={(e) =>
                              setItems((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, unit_price: Number(e.target.value) } : r
                                )
                              )
                            }
                            className="w-28 px-2 py-1.5 border border-[#E5E7EB] rounded"
                          />
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {mat
                            ? `${roundDec(it.purchase_qty * mat.conversion_qty, 3)} ${mat.conversion_unit}`
                            : '—'}
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 text-sm border border-[#E5E7EB] rounded-lg"
            >
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm bg-[#D3541B] text-white rounded-lg font-semibold">
              Create PO
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
