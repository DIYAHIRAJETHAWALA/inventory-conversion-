import React from 'react';

export const StatusBadge: React.FC<{
  status: string;
  variant?: 'success' | 'warning' | 'danger' | 'neutral' | 'navy';
}> = ({ status, variant }) => {
  const isSolid =
    variant === 'warning' ||
    variant === 'danger' ||
    status === 'Low Stock' ||
    status === 'Inactive' ||
    status === 'Cancelled' ||
    status === 'Out of Stock';

  const cls = isSolid
    ? 'bg-black text-white border-black'
    : 'bg-neutral-100 text-black border-neutral-300';

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}>
      {status}
    </span>
  );
};
