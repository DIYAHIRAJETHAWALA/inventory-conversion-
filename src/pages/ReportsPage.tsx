import React, { useEffect, useState } from 'react';
import { NavLink, useParams } from 'react-router-dom';
import { FileBarChart2, Receipt, TrendingDown, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/unitConversion';
import { StatusBadge } from '../components/StatusBadge';

export const ReportsPage: React.FC = () => {
  const { reportType = 'purchase' } = useParams<{ reportType: string }>();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const loader =
      reportType === 'stock'
        ? api.getStockReport()
        : reportType === 'consumption'
        ? api.getConsumptionReport()
        : reportType === 'low-stock'
        ? api.getLowStockReport()
        : api.getPurchaseReport();
    loader.then(setData).finally(() => setLoading(false));
  }, [reportType]);

  const tabs = [
    { id: 'purchase', label: 'Purchase Report', icon: <Receipt className="w-4 h-4" /> },
    { id: 'stock', label: 'Raw Material Stock Report', icon: <FileBarChart2 className="w-4 h-4" /> },
    { id: 'consumption', label: 'Consumption Report', icon: <TrendingDown className="w-4 h-4" /> },
    { id: 'low-stock', label: 'Low Stock Report', icon: <AlertTriangle className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#17213B]">Inventory &amp; Procurement Reports</h1>
        <p className="text-sm text-slate-500 mt-1">
          Live analytical reports generated directly from your SQLite stock ledger and purchase batches.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-3">
        {tabs.map((t) => (
          <NavLink
            key={t.id}
            to={`/reports/${t.id}`}
            className={({ isActive }) =>
              `inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                isActive
                  ? 'bg-[#17213B] text-white border-[#17213B]'
                  : 'bg-white text-slate-600 border-[#E5E7EB] hover:bg-slate-50'
              }`
            }
          >
            {t.icon}
            {t.label}
          </NavLink>
        ))}
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Generating report...</div>
        ) : data.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No records found for this report.</div>
        ) : reportType === 'purchase' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-[#E5E7EB]">
                <tr>
                  <th className="px-4 py-3">Batch Code</th>
                  <th className="px-4 py-3">Raw Material</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Purchased</th>
                  <th className="px-4 py-3">Base Qty</th>
                  <th className="px-4 py-3">Total Cost</th>
                  <th className="px-4 py-3">Received At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {data.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-semibold text-[#17213B]">{b.batch_code}</td>
                    <td className="px-4 py-3">{b.raw_material_name}</td>
                    <td className="px-4 py-3 text-slate-600">{b.supplier_name || '—'}</td>
                    <td className="px-4 py-3">
                      {b.purchase_qty} {b.purchase_unit_name}
                    </td>
                    <td className="px-4 py-3">
                      {b.base_qty_received} {b.conversion_unit}
                    </td>
                    <td className="px-4 py-3 font-semibold">{formatCurrency(b.total_cost, b.currency)}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{b.received_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : reportType === 'consumption' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-[#E5E7EB]">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Raw Material</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Consumed Input</th>
                  <th className="px-4 py-3">Base Delta</th>
                  <th className="px-4 py-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {data.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-4 py-3 text-xs text-slate-500">{tx.created_at}</td>
                    <td className="px-4 py-3 font-semibold text-[#17213B]">{tx.raw_material_name}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={tx.tx_type} variant="warning" />
                    </td>
                    <td className="px-4 py-3">
                      {tx.input_qty} {tx.input_unit}
                    </td>
                    <td className="px-4 py-3 font-semibold text-rose-600">
                      {tx.base_qty_delta} {tx.conversion_unit}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{tx.notes || tx.reference || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-[#E5E7EB]">
                <tr>
                  <th className="px-4 py-3">Raw Material</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Available Stock</th>
                  <th className="px-4 py-3">Consumption Eq.</th>
                  <th className="px-4 py-3">Minimum Stock</th>
                  <th className="px-4 py-3">Valuation</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {data.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-semibold text-[#17213B]">{m.name}</td>
                    <td className="px-4 py-3 text-slate-600">{m.category_name || '—'}</td>
                    <td className="px-4 py-3 font-bold text-[#17213B]">{m.display_primary}</td>
                    <td className="px-4 py-3">
                      {m.available_consumption_qty.toLocaleString()} {m.consumption_unit}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{m.min_stock_display}</td>
                    <td className="px-4 py-3 font-semibold">{formatCurrency(m.stock_value, m.currency)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={m.is_low_stock ? 'Low Stock' : 'Healthy'}
                        variant={m.is_low_stock ? 'warning' : 'success'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
