import React, { useEffect, useState } from 'react';
import { Briefcase, Clock, CheckCircle2, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';

export const BusinessOperation: React.FC = () => {
  const [dashboard, setDashboard] = useState<any>(null);

  useEffect(() => {
    api.getDashboard().then(setDashboard);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#17213B]">Business Operation</h1>
        <p className="text-sm text-slate-500 mt-1">
          Central kitchen shift schedules, procurement SLA compliance, and inventory control policies.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-500">
            <Clock className="w-4 h-4 text-[#D3541B]" />
            Kitchen Operating Window
          </div>
          <div className="mt-3 text-xl font-bold text-[#17213B]">06:00 AM – 11:00 PM</div>
          <p className="text-xs text-slate-500 mt-1">Morning receiving dock open 05:30 AM – 10:30 AM</p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-500">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            Stock Audit Cadence
          </div>
          <div className="mt-3 text-xl font-bold text-[#17213B]">Daily Closing Count</div>
          <p className="text-xs text-slate-500 mt-1">
            {dashboard ? `${dashboard.kpis.active_materials} active SKUs tracked` : 'Loading...'}
          </p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-500">
            <ShieldCheck className="w-4 h-4 text-[#17213B]" />
            Unit Conversion Policy
          </div>
          <div className="mt-3 text-xl font-bold text-[#17213B]">Strict Family Isolation</div>
          <p className="text-xs text-slate-500 mt-1">Weight, Volume &amp; Count never cross-convert implicitly</p>
        </div>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 shadow-xs">
        <div className="flex items-center gap-2 mb-4">
          <Briefcase className="w-5 h-5 text-[#17213B]" />
          <h2 className="text-base font-semibold text-[#17213B]">Standard Operating Procedures</h2>
        </div>
        <div className="divide-y divide-[#E5E7EB] text-sm">
          {[
            {
              title: 'Goods Receipt & Batch Tagging',
              desc: 'Every received Purchase Order generates a traceable batch ID and converts packaging units (Goon, Bag, Drum) into base units.',
              status: 'Active',
            },
            {
              title: 'Minimum Stock Reorder Trigger',
              desc: 'Materials falling at or below minimum threshold are flagged in the Low Stock Report and Dashboard.',
              status: 'Active',
            },
            {
              title: 'Recipe Costing & Consumption Preview',
              desc: 'Menu recipes compute ingredient cost in consumption units (G, ML, Piece) from weighted average purchase prices.',
              status: 'Active',
            },
          ].map((item) => (
            <div key={item.title} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-[#17213B]">{item.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
              </div>
              <StatusBadge status={item.status} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
