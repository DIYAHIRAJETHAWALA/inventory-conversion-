import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  AlertTriangle,
  IndianRupee,
  ShoppingCart,
  ChefHat,
  Truck,
  ArrowRight,
  Layers,
  Plus,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/unitConversion';
import { StatusBadge } from '../components/StatusBadge';
import { RawMaterial, StockTransaction } from '../types';

export const Dashboard: React.FC = () => {
  const [data, setData] = useState<{
    kpis: any;
    low_stock_materials: RawMaterial[];
    recent_transactions: StockTransaction[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getDashboard()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 bg-slate-100 rounded animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-slate-50 border border-[#E5E7EB] rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const { kpis, low_stock_materials, recent_transactions } = data;

  const cards = [
    {
      label: 'Total Raw Materials',
      value: kpis.total_materials,
      sub: `${kpis.active_materials} Active`,
      icon: <Package className="w-5 h-5 text-[#17213B]" />,
      link: '/raw-materials',
    },
    {
      label: 'Inventory Valuation',
      value: formatCurrency(kpis.total_inventory_value, 'INR'),
      sub: `${kpis.total_batches} Active Batches`,
      icon: <IndianRupee className="w-5 h-5 text-emerald-600" />,
      link: '/inventory',
    },
    {
      label: 'Low Stock Alerts',
      value: kpis.low_stock_count,
      sub: 'Below Minimum Threshold',
      icon: <AlertTriangle className="w-5 h-5 text-[#D3541B]" />,
      link: '/reports/low-stock',
    },
    {
      label: 'Open Purchase Orders',
      value: kpis.open_purchase_orders,
      sub: `${kpis.total_suppliers} Active Suppliers`,
      icon: <ShoppingCart className="w-5 h-5 text-sky-600" />,
      link: '/purchase-orders',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#17213B]">Executive Inventory Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time raw material stock, unit conversions, purchase batches, and recipe costing.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/purchase-orders"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E5E7EB] bg-white text-sm font-medium text-[#17213B] hover:bg-slate-50 transition-colors"
          >
            <ShoppingCart className="w-4 h-4" />
            Purchase Orders
          </Link>
          <Link
            to="/raw-materials/new"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D3541B] text-white text-sm font-medium hover:bg-[#b94715] transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add Raw Material
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <Link
            key={c.label}
            to={c.link}
            className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-xs hover:border-slate-300 transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">{c.label}</span>
              <div className="p-2 rounded-lg bg-slate-50 border border-[#E5E7EB]">{c.icon}</div>
            </div>
            <div className="mt-3 text-2xl font-bold text-[#17213B]">{c.value}</div>
            <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
              <span>{c.sub}</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-[#D3541B]" />
            </div>
          </Link>
        ))}
      </div>

      {/* Two-Column Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Low Stock Alerts */}
        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D3541B]" />
              <h2 className="text-sm font-semibold text-[#17213B]">Low Stock Action Required</h2>
            </div>
            <Link to="/reports/low-stock" className="text-xs font-medium text-[#D3541B] hover:underline">
              View All
            </Link>
          </div>
          <div className="divide-y divide-[#E5E7EB]">
            {low_stock_materials.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">All materials are above minimum stock.</div>
            ) : (
              low_stock_materials.map((m) => (
                <div key={m.id} className="p-4 flex items-center justify-between hover:bg-slate-50/70">
                  <div>
                    <div className="text-sm font-semibold text-[#17213B]">{m.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Available: <span className="font-medium text-rose-600">{m.display_primary}</span> · Min:{' '}
                      {m.min_stock_display}
                    </div>
                  </div>
                  <StatusBadge status="Low Stock" variant="warning" />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Stock Ledger */}
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#17213B]" />
              <h2 className="text-sm font-semibold text-[#17213B]">Recent Stock Ledger Activity</h2>
            </div>
            <Link to="/stock-transactions" className="text-xs font-medium text-[#D3541B] hover:underline">
              Full Ledger
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-[#E5E7EB]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Material</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Input</th>
                  <th className="px-4 py-3 font-semibold">Base Delta</th>
                  <th className="px-4 py-3 font-semibold">Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {recent_transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-[#17213B]">{tx.raw_material_name}</td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={tx.tx_type}
                        variant={tx.base_qty_delta >= 0 ? 'success' : 'warning'}
                      />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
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
                    <td className="px-4 py-3 text-xs text-slate-500">{tx.reference || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Quick Shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          to="/master/recipes"
          className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex items-center gap-4 hover:border-[#D3541B] transition-colors"
        >
          <div className="p-3 rounded-lg bg-orange-50 text-[#D3541B]">
            <ChefHat className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[#17213B]">Recipe Costing Engine</div>
            <div className="text-xs text-slate-500">{kpis.total_recipes} active recipes with auto ingredient cost</div>
          </div>
        </Link>
        <Link
          to="/suppliers"
          className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex items-center gap-4 hover:border-[#D3541B] transition-colors"
        >
          <div className="p-3 rounded-lg bg-slate-100 text-[#17213B]">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[#17213B]">Supplier Directory</div>
            <div className="text-xs text-slate-500">{kpis.total_suppliers} verified vendors &amp; GST profiles</div>
          </div>
        </Link>
        <Link
          to="/raw-materials"
          className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex items-center gap-4 hover:border-[#D3541B] transition-colors"
        >
          <div className="p-3 rounded-lg bg-emerald-50 text-emerald-700">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[#17213B]">Raw Material Barrel</div>
            <div className="text-xs text-slate-500">Two-panel stock &amp; conversion management</div>
          </div>
        </Link>
      </div>
    </div>
  );
};
