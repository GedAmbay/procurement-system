"use client";

import React, { useState } from "react";
import { formatNumberPlain } from "@/lib/dv-tax";

interface FormattedAmountInputProps {
  value: number;
  onChange: (val: number) => void;
  disabled?: boolean;
  className?: string;
}

export function FormattedAmountInput({
  value,
  onChange,
  disabled = false,
  className = "",
}: FormattedAmountInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");

  const displayValue = focused ? draft : formatNumberPlain(value);

  return (
    <input
      type="text"
      inputMode="decimal"
      value={displayValue}
      disabled={disabled}
      readOnly={disabled}
      onFocus={() => {
        setFocused(true);
        setDraft(value ? String(value) : "");
      }}
      onBlur={() => {
        setFocused(false);
        const parsed = parseFloat(draft.replace(/,/g, ""));
        onChange(isNaN(parsed) ? 0 : parsed);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const parsed = parseFloat(raw.replace(/,/g, ""));
        if (!isNaN(parsed)) {
          onChange(parsed);
        }
      }}
      className={`min-w-0 bg-transparent outline-none transition-colors px-1 py-0.5 rounded-[2px] print:rounded-none text-right tabular-nums border border-transparent print:!border-transparent ${
        !disabled
          ? "cursor-text hover:bg-blue-50/50 hover:border-blue-400 focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-400 print:!bg-transparent print:!ring-0"
          : "cursor-default"
      } print:bg-transparent ${className}`}
      style={{
        fontFamily: "inherit",
        fontSize: "inherit",
        fontWeight: "inherit",
        lineHeight: "inherit",
        color: "inherit",
      }}
    />
  );
}
