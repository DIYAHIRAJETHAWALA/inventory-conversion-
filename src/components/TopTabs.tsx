import React from 'react';
import { NavLink } from 'react-router-dom';
import { Package, Boxes } from 'lucide-react';

export const TopTabs: React.FC = () => {
  return (
    <div className="flex items-center gap-2 border-b border-neutral-200 mb-5">
      <NavLink
        to="/raw-materials"
        className={({ isActive }) =>
          `inline-flex items-center gap-2 px-3 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            isActive
              ? 'border-black text-black font-semibold'
              : 'border-transparent text-neutral-500 hover:text-black hover:border-neutral-300'
          }`
        }
      >
        <Package className="w-4 h-4" />
        Raw Material
      </NavLink>
      <NavLink
        to="/inventory"
        className={({ isActive }) =>
          `inline-flex items-center gap-2 px-3 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            isActive
              ? 'border-black text-black font-semibold'
              : 'border-transparent text-neutral-500 hover:text-black hover:border-neutral-300'
          }`
        }
      >
        <Boxes className="w-4 h-4" />
        Inventory
      </NavLink>
    </div>
  );
};
