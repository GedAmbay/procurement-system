"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { MoreHorizontal } from "lucide-react";

interface ExpandablePurposeCellProps {
  text?: string | null;
  fallback?: string;
  maxWidth?: string;
  className?: string;
}

export default function ExpandablePurposeCell({
  text,
  fallback = "—",
  maxWidth = "600px",
  className = "",
}: ExpandablePurposeCellProps) {
  const [expanded, setExpanded] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const textRef = useRef<HTMLDivElement>(null);

  const displayText = text?.trim() ? text : fallback;

  const checkTruncation = useCallback(() => {
    const el = textRef.current;
    if (!el || expanded) return;
    setIsTruncated(el.scrollWidth > el.clientWidth + 1);
  }, [expanded]);

  useEffect(() => {
    checkTruncation();
    const el = textRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      checkTruncation();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [displayText, checkTruncation]);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setExpanded((prev) => !prev);
  };

  return (
    <div
      className={`group/purpose relative w-full text-left ${className}`}
      style={{ maxWidth }}
    >
      <div
        ref={textRef}
        title={!expanded && isTruncated ? displayText : undefined}
        className={`text-sm text-slate-700 ${
          expanded
            ? "whitespace-normal break-words leading-relaxed"
            : "whitespace-nowrap overflow-hidden text-ellipsis"
        }`}
      >
        {displayText}
      </div>

      {(isTruncated || expanded) && (
        <button
          type="button"
          onClick={handleToggle}
          onDoubleClick={(e) => e.stopPropagation()}
          aria-expanded={expanded}
          aria-label={expanded ? "Collapse purpose" : "Expand purpose"}
          title={expanded ? "Collapse purpose" : "Expand purpose"}
          className={`inline-flex items-center justify-center h-5 px-1.5 rounded-md border text-slate-600 transition-all duration-150 cursor-pointer ${
            expanded
              ? "mt-1 bg-slate-100/90 hover:bg-blue-50 border-slate-200 hover:border-blue-300 hover:text-blue-700 opacity-70 group-hover/purpose:opacity-100"
              : "absolute right-0 top-1/2 -translate-y-1/2 bg-white/95 hover:bg-blue-50 border-slate-200 hover:border-blue-300 hover:text-blue-700 shadow-sm opacity-0 pointer-events-none group-hover/purpose:opacity-100 group-hover/purpose:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto"
          }`}
        >
          <MoreHorizontal size={14} />
        </button>
      )}
    </div>
  );
}
