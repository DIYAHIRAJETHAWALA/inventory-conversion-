import React, { useEffect, useRef, useState } from 'react';
import { Bell, AlertTriangle, CheckCircle2, Plus } from 'lucide-react';
import { RawMaterial } from '../types';

interface NotificationBellProps {
  materials: RawMaterial[];
  orderedMaterialIds?: number[];
  onRestockClick?: (mat: RawMaterial) => void;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  materials,
  orderedMaterialIds = [],
  onRestockClick,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const orderedSet = new Set(orderedMaterialIds);
  const lowStockMaterials = materials.filter((m) => m.is_low_stock && !orderedSet.has(m.id));

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={
          lowStockMaterials.length > 0
            ? `${lowStockMaterials.length} low stock alert(s)`
            : 'All stock healthy'
        }
        className="relative p-2 rounded-lg border border-neutral-200 bg-white text-neutral-600 hover:text-black hover:bg-neutral-50 transition-colors"
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {lowStockMaterials.length > 0 && (
          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-black text-white text-[10px] font-bold flex items-center justify-center">
            {lowStockMaterials.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white border border-neutral-200 rounded-xl shadow-lg z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-black">
              Low Stock Alerts ({lowStockMaterials.length})
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs text-neutral-500 hover:text-black"
            >
              Close
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-neutral-200">
            {lowStockMaterials.length === 0 ? (
              <div className="p-5 text-center text-xs text-neutral-500 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-black" />
                <span>All raw materials are adequately stocked.</span>
              </div>
            ) : (
              lowStockMaterials.map((m) => (
                <div key={m.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-neutral-50">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-black flex items-center gap-1.5 truncate">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{m.name}</span>
                    </div>
                    <div className="text-[11px] text-neutral-500 mt-0.5">
                      Available: <strong className="text-black">{m.display_primary}</strong> · Min:{' '}
                      {m.min_stock_display}
                    </div>
                  </div>
                  {onRestockClick && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onRestockClick(m);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-black text-white text-[11px] font-medium hover:bg-neutral-800 shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      Add
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
