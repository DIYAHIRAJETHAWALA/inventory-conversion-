import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  ChefHat,
  Store,
  Boxes,
  ShoppingBag,
  AlertTriangle,
  Layers,
  ArrowRight,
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
        <div className="h-8 w-64 bg-neutral-100 rounded animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-28 bg-neutral-50 border border-neutral-200 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const { kpis, low_stock_materials, recent_transactions } = data;

  const cards = [
    {
      label: 'Total Raw Materials',
      value: kpis.total_materials ?? 0,
      sub: `${kpis.active_materials ?? 0} Active`,
      icon: <Package className="w-5 h-5 text-black" />,
      link: '/raw-materials',
    },
    {
      label: 'Total Factory-Produced Items',
      value: kpis.total_factory_items ?? 0,
      sub: 'With Recipes & Production',
      icon: <ChefHat className="w-5 h-5 text-black" />,
      link: '/inventory',
    },
    {
      label: 'Total Direct Trading Items',
      value: kpis.total_direct_trading_items ?? 0,
      sub: 'External Supplier Products',
      icon: <Store className="w-5 h-5 text-black" />,
      link: '/inventory-trader',
    },
    {
      label: 'Total Available Finished Goods',
      value: kpis.total_finished_goods ?? 0,
      sub: 'Combined Trader Stock Units',
      icon: <Boxes className="w-5 h-5 text-black" />,
      link: '/inventory-trader',
    },
    {
      label: 'Total Franchise Purchases',
      value: kpis.total_franchise_purchases ?? 0,
      sub: formatCurrency(kpis.total_franchise_sales_amount ?? 0, 'INR'),
      icon: <ShoppingBag className="w-5 h-5 text-black" />,
      link: '/reports/franchise-purchases',
    },
    {
      label: 'Low Stock Alerts',
      value: kpis.low_stock_count ?? 0,
      sub: 'Raw Materials Below Min',
      icon: <AlertTriangle className="w-5 h-5 text-black" />,
      link: '/raw-materials',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-neutral-200 pb-4">
        <h1 className="text-2xl font-bold text-black">Inventory Dashboard</h1>
        <p className="text-sm text-neutral-500 mt-1">
          Synchronized overview of Raw Materials, Factory Production, Inventory Trader, and Franchise Purchases.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => (
          <Link
            key={c.label}
            to={c.link}
            className="bg-white border border-neutral-200 rounded-xl p-5 hover:border-black transition-colors group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{c.label}</span>
              <div className="p-2 rounded-lg bg-neutral-100 border border-neutral-200">{c.icon}</div>
            </div>
            <div className="mt-3 text-2xl font-bold text-black">{c.value}</div>
            <div className="mt-1 flex items-center justify-between text-xs text-neutral-500">
              <span>{c.sub}</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-black" />
            </div>
          </Link>
        ))}
      </div>

      {/* Low Stock & Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-black" />
              <h2 className="text-sm font-semibold text-black">Low Stock Alerts</h2>
            </div>
            <Link to="/raw-materials" className="text-xs font-medium text-black underline">
              Manage
            </Link>
          </div>
          <div className="divide-y divide-neutral-200">
            {low_stock_materials.length === 0 ? (
              <div className="p-6 text-center text-sm text-neutral-500">No low stock alerts.</div>
            ) : (
              low_stock_materials.map((m) => (
                <div key={m.id} className="p-4 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-black">{m.name}</div>
                    <div className="text-xs text-neutral-500 mt-0.5">
                      Available: <strong className="text-black">{m.display_primary}</strong> · Min:{' '}
                      {m.min_stock_display}
                    </div>
                  </div>
                  <StatusBadge status="Low Stock" variant="warning" />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-black" />
              <h2 className="text-sm font-semibold text-black">Recent Raw Material Transactions</h2>
            </div>
            <Link to="/reports/raw-material-stock" className="text-xs font-medium text-black underline">
              Reports
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-neutral-50 text-xs uppercase text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Material</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Input</th>
                  <th className="px-4 py-3 font-semibold">Base Delta</th>
                  <th className="px-4 py-3 font-semibold">Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {recent_transactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-neutral-500">
                      No transactions yet.
                    </td>
                  </tr>
                ) : (
                  recent_transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-4 py-3 font-medium text-black">{tx.raw_material_name}</td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={tx.tx_type}
                          variant={tx.base_qty_delta >= 0 ? 'neutral' : 'warning'}
                        />
                      </td>
                      <td className="px-4 py-3 text-neutral-600">
                        {tx.input_qty} {tx.input_unit}
                      </td>
                      <td className="px-4 py-3 font-semibold text-black">
                        {tx.base_qty_delta >= 0 ? '+' : ''}
                        {tx.base_qty_delta} {tx.conversion_unit}
                      </td>
                      <td className="px-4 py-3 text-xs text-neutral-500">{tx.reference || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
