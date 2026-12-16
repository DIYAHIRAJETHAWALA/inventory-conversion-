import React, { useEffect, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/unitConversion';
import { RawMaterial, StockTransaction } from '../types';
import { StatusBadge } from '../components/StatusBadge';

export const StockTransactionsPage: React.FC = () => {
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);
  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [typeFilter, setTypeFilter] = useState('All');
  const [materialFilter, setMaterialFilter] = useState('');

  useEffect(() => {
    api.getRawMaterials().then(setMaterials);
  }, []);

  useEffect(() => {
    api
      .getTransactions({
        type: typeFilter !== 'All' ? typeFilter : undefined,
        materialId: materialFilter ? Number(materialFilter) : undefined,
      })
      .then(setTransactions);
  }, [typeFilter, materialFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#17213B]">Stock Transactions Ledger</h1>
        <p className="text-sm text-slate-500 mt-1">
          Complete immutable audit trail of all purchases, adjustments, consumption, and wastage.
        </p>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#17213B]">
            <ArrowLeftRight className="w-4 h-4 text-[#D3541B]" />
            Ledger Entries ({transactions.length})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm bg-white"
            >
              <option value="All">All Types</option>
              <option value="PURCHASE">PURCHASE</option>
              <option value="ADJUSTMENT_IN">ADJUSTMENT_IN</option>
              <option value="CONSUMPTION">CONSUMPTION</option>
              <option value="ADJUSTMENT_OUT">ADJUSTMENT_OUT</option>
              <option value="WASTAGE">WASTAGE</option>
            </select>
            <select
              value={materialFilter}
              onChange={(e) => setMaterialFilter(e.target.value)}
              className="px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm bg-white"
            >
              <option value="">All Materials</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-[#E5E7EB]">
              <tr>
                <th className="px-4 py-3">Date / Time</th>
                <th className="px-4 py-3">Raw Material</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Input Qty</th>
                <th className="px-4 py-3">Base Delta</th>
                <th className="px-4 py-3">Balance After</th>
                <th className="px-4 py-3">Total Cost</th>
                <th className="px-4 py-3">Reference / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {transactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{tx.created_at}</td>
                  <td className="px-4 py-3 font-semibold text-[#17213B]">{tx.raw_material_name}</td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      status={tx.tx_type}
                      variant={tx.base_qty_delta >= 0 ? 'success' : 'warning'}
                    />
                  </td>
                  <td className="px-4 py-3">
                    {tx.input_qty} {tx.input_unit}
                  </td>
                  <td
                    className={`px-4 py-3 font-semibold ${
                      tx.base_qty_delta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {tx.base_qty_delta >= 0 ? '+' : ''}
                    {tx.base_qty_delta} {tx.conversion_unit}
                  </td>
                  <td className="px-4 py-3 font-medium text-[#17213B]">
                    {tx.balance_after_base} {tx.conversion_unit}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {tx.total_cost > 0 ? formatCurrency(tx.total_cost, tx.currency) : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{tx.notes || tx.reference || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
