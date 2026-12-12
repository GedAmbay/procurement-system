"use client";

import React, { useRef, useEffect, useCallback } from "react";

interface FormattedTextInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  rows?: number;
}

const FORMAT_REGEX =
  /(\*\*\*[^\s*](?:[\s\S]*?[^\s*])?\*\*\*|\*\*[^\s*](?:[\s\S]*?[^\s*])?\*\*|\*[^\s*](?:[\s\S]*?[^\s*])?\*|\n)/g;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function markdownToHtml(text: string): string {
  if (!text) return "";
  const parts = text.split(FORMAT_REGEX);
  return parts
    .map((part) => {
      if (!part) return "";
      if (part === "\n") return "<br>";
      if (part.startsWith("***") && part.endsWith("***") && part.length >= 6) {
        return `<strong><em>${escapeHtml(part.slice(3, -3)).replace(/\n/g, "<br>")}</em></strong>`;
      }
      if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
        return `<strong>${escapeHtml(part.slice(2, -2)).replace(/\n/g, "<br>")}</strong>`;
      }
      if (part.startsWith("*") && part.endsWith("*") && !part.startsWith("**") && part.length >= 2) {
        return `<em>${escapeHtml(part.slice(1, -1)).replace(/\n/g, "<br>")}</em>`;
      }
      return escapeHtml(part);
    })
    .join("");
}

function serializeNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || "").replace(/\u00A0/g, " ");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";

  const el = node as HTMLElement;
  const tag = el.tagName.toUpperCase();

  if (tag === "BR") return "\n";

  let inner = "";
  el.childNodes.forEach((child) => {
    inner += serializeNode(child);
  });

  if (tag === "STRONG" || tag === "B") {
    if (!inner.trim()) return inner;
    return `**${inner}**`;
  }
  if (tag === "EM" || tag === "I") {
    if (!inner.trim()) return inner;
    return `*${inner}*`;
  }
  if (tag === "DIV" || tag === "P") {
    return inner ? `\n${inner}` : "\n";
  }
  return inner;
}

function htmlToMarkdown(container: HTMLElement): string {
  let result = "";
  container.childNodes.forEach((child, idx) => {
    const chunk = serializeNode(child);
    if (idx === 0 && (child as HTMLElement).tagName?.match(/^(DIV|P)$/i) && chunk.startsWith("\n")) {
      result += chunk.slice(1);
    } else {
      result += chunk;
    }
  });
  return result.replace(/\n+$/, "");
}

export default function FormattedTextInput({
  value,
  onChange,
  placeholder = "",
  disabled = false,
  className = "form-input text-sm",
  rows = 2,
}: FormattedTextInputProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastValueRef = useRef<string>(value || "");

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const normalized = value || "";
    if (normalized !== lastValueRef.current || el.innerHTML === "" && normalized !== "") {
      el.innerHTML = markdownToHtml(normalized);
      lastValueRef.current = normalized;
    } else if (normalized === "" && el.innerHTML !== "") {
      el.innerHTML = "";
      lastValueRef.current = "";
    }
  }, [value]);

  const emitChange = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const md = htmlToMarkdown(el);
    lastValueRef.current = md;
    onChange(md);
  }, [onChange]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "b" || e.key.toLowerCase() === "i")) {
      e.preventDefault();
      document.execCommand(e.key.toLowerCase() === "b" ? "bold" : "italic");
      emitChange();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    document.execCommand("insertText", false, text);
    emitChange();
  };

  const minHeight = `${Math.max(rows, 1) * 1.45 + 1.1}rem`;

  return (
    <div
      ref={editorRef}
      contentEditable={!disabled}
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-disabled={disabled}
      data-placeholder={placeholder}
      onInput={emitChange}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      style={{
        minHeight,
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
        opacity: disabled ? 0.65 : 1,
        cursor: disabled ? "not-allowed" : "text",
      }}
      className={`${className} empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 empty:before:pointer-events-none`}
    />
  );
}
