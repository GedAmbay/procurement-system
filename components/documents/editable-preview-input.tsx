"use client";

import React from "react";

interface EditablePreviewInputProps {
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
  className?: string;
  type?: string;
  align?: "left" | "center" | "right";
  underline?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}

export function EditablePreviewInput({
  value,
  onChange,
  disabled = false,
  className = "",
  type = "text",
  align = "left",
  underline = true,
  onKeyDown,
}: EditablePreviewInputProps) {
  const alignClass =
    align === "center" ? "text-center" : align === "right" ? "text-right" : "text-left";

  return (
    <input
      type={type}
      value={value ?? ""}
      disabled={disabled}
      readOnly={disabled}
      placeholder=""
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      className={`min-w-0 bg-transparent outline-none transition-colors px-1 py-0.5 rounded-[2px] print:rounded-none ${alignClass} ${
        underline ? "border-b border-black print:!border-b print:!border-black" : "border border-transparent print:!border-transparent"
      } ${
        !disabled
          ? "cursor-text hover:bg-blue-50/50 hover:border-blue-400 focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-400 focus:shadow-xs print:!bg-transparent print:!ring-0 print:!shadow-none"
          : "cursor-default"
      } print:bg-transparent print:placeholder-transparent ${className}`}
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
