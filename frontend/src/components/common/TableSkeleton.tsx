import React from 'react';

export function TableSkeleton({ rows = 5, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex gap-4">
        {Array.from({ length: columns }).map((_, idx) => (
          <div key={idx} className="h-3.5 flex-1 rounded bg-slate-200/80 animate-pulse" />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div key={rowIdx} className="px-4 py-3.5 flex gap-4 items-center">
            {Array.from({ length: columns }).map((__, colIdx) => (
              <div key={colIdx} className="h-3.5 flex-1 rounded bg-slate-100 animate-pulse" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
