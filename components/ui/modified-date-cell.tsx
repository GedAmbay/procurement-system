"use client";

import { User } from "lucide-react";

interface ModifiedDateCellProps {
  date: string | Date;
  modifiedBy?: string | null;
}

/**
 * Renders the formatted modification date alongside a user icon that reveals
 * the modifier's name in a tooltip on hover.
 */
export default function ModifiedDateCell({ date, modifiedBy }: ModifiedDateCellProps) {
  const formattedDate = new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const name = modifiedBy?.trim();

  return (
    <div className="inline-flex items-center gap-2 text-xs text-slate-600 whitespace-nowrap">
      <span>{formattedDate}</span>
      {name && (
        <span
          className="relative group/user inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-slate-500 group-hover/row:bg-blue-100/80 group-hover/row:text-blue-600 hover:bg-blue-100 hover:text-blue-700 transition-colors"
          aria-label={`Modified by ${name}`}
          title={name}
        >
          <User size={13} className="shrink-0" />
          <span
            role="tooltip"
            className="pointer-events-none opacity-0 invisible group-hover/user:opacity-100 group-hover/user:visible transition-all duration-150 absolute right-full top-1/2 -translate-y-1/2 mr-2 z-50 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg"
          >
            {name}
          </span>
        </span>
      )}
    </div>
  );
}
