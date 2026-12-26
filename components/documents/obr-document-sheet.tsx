"use client";

import React from "react";
import { EditablePreviewInput } from "@/components/documents/editable-preview-input";
import { FormattedAmountInput } from "@/components/documents/formatted-amount-input";
import { formatNumberPlain } from "@/lib/dv-tax";

export interface ObrDocumentData {
  obrNumber: string;
  payee: string;
  office: string;
  address: string;
  responsibilityCenter: string;
  particulars: string;
  particularsSigName: string;
  particularsSigPosition: string;
  fpp: string;
  accountCode: string;
  amount: number;
  certACharges: boolean;
  certASupporting: boolean;
  certAName: string;
  certAPosition: string;
  certASubPosition: string;
  certADate: string;
  certBName: string;
  certBPosition: string;
  certBSubPosition: string;
  certBDate: string;
}

interface ObrDocumentSheetProps {
  data: ObrDocumentData;
  onChange: <K extends keyof ObrDocumentData>(field: K, value: ObrDocumentData[K]) => void;
  disabled?: boolean;
}

export function ObrDocumentSheet({
  data,
  onChange,
  disabled = false,
}: ObrDocumentSheetProps) {
  const renderCheckbox = (checked: boolean, onToggle: () => void, label: string) => (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      className={`inline-flex items-start gap-1.5 text-left ${
        disabled ? "cursor-default" : "cursor-pointer hover:opacity-80"
      }`}
    >
      <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-black text-[9px] font-bold leading-none bg-white shrink-0 mt-0.5">
        {checked ? "X" : ""}
      </span>
      <span className="leading-snug">{label}</span>
    </button>
  );

  return (
    <div
      className="print-sheet bg-white text-black w-[210mm] min-h-[297mm] p-[12mm] shadow-lg mx-auto box-border text-[10px] leading-tight print:min-h-0"
      style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
    >
      <div className="border-[1.5px] border-black print:break-inside-avoid [&_.grid>*]:min-w-0">
        {/* Header */}
        <div className="relative flex items-center justify-center py-2 px-4 border-b border-black min-h-[62px]">
          <img
            src="/pandan_logo.png"
            alt="Pandan Seal"
            className="w-12 h-12 object-contain absolute left-10 top-1/2 -translate-y-1/2"
          />
          <div className="text-center">
            <div className="text-[10px]">Republic of the Philippines</div>
            <div className="text-[12px] font-bold tracking-wide">
              LOCAL GOVERNMENT OF PANDAN
            </div>
            <div className="text-[10px]">Pandan, Antique</div>
          </div>
        </div>

        {/* Title & OBR No. */}
        <div className="grid grid-cols-[1fr_26%] border-b border-black">
          <div className="flex items-center justify-center py-2 font-bold text-[12px] tracking-wide border-r border-black">
            OBLIGATION REQUEST
          </div>
          <div className="flex flex-col">
            <div className="px-1.5 py-1 border-b border-black flex items-center gap-1">
              <span className="text-[9.5px] shrink-0">No.</span>
              <EditablePreviewInput
                value={data.obrNumber}
                onChange={(v) => onChange("obrNumber", v)}
                disabled={disabled}
                underline={false}
                className="w-full text-[10px] font-bold"
              />
            </div>
            <div className="h-3.5" />
          </div>
        </div>

        {/* Payee / Office / Address */}
        <div className="grid grid-cols-[15%_85%] border-b border-black">
          <div className="px-1.5 py-1.5 border-r border-black text-[9.5px] flex items-center">
            Payee
          </div>
          <div className="px-1.5 py-1.5 flex items-center">
            <EditablePreviewInput
              value={data.payee}
              onChange={(v) => onChange("payee", v)}
              disabled={disabled}
              underline={false}
              className="w-full font-bold text-[10.5px] uppercase"
            />
          </div>
        </div>

        <div className="grid grid-cols-[15%_85%] border-b border-black">
          <div className="px-1.5 py-1 border-r border-black text-[9.5px] flex items-center">
            Office:
          </div>
          <div className="px-1.5 py-1 flex items-center">
            <EditablePreviewInput
              value={data.office}
              onChange={(v) => onChange("office", v)}
              disabled={disabled}
              underline={false}
              className="w-full text-[9.5px]"
            />
          </div>
        </div>

        <div className="grid grid-cols-[15%_85%] border-b border-black">
          <div className="px-1.5 py-1 border-r border-black text-[9.5px] flex items-center">
            Address:
          </div>
          <div className="px-1.5 py-1 flex items-center">
            <EditablePreviewInput
              value={data.address}
              onChange={(v) => onChange("address", v)}
              disabled={disabled}
              underline={false}
              className="w-full text-[9.5px]"
            />
          </div>
        </div>

        {/* Main Table Header */}
        <div className="grid grid-cols-[15%_49%_10%_10%_16%] border-b border-black text-center text-[9.5px]">
          <div className="px-1 py-1.5 border-r border-black flex items-center justify-center">
            Responsibility
            <br />
            Center
          </div>
          <div className="px-1 py-1.5 border-r border-black flex items-center justify-center">
            Particulars
          </div>
          <div className="px-1 py-1.5 border-r border-black flex items-center justify-center">
            F.P.P
          </div>
          <div className="px-1 py-1.5 border-r border-black flex items-center justify-center">
            Account
            <br />
            Code
          </div>
          <div className="px-1 py-1.5 flex items-center justify-center">
            Amount
          </div>
        </div>

        {/* Main Table Body */}
        <div className="grid grid-cols-[15%_49%_10%_10%_16%] border-b border-black min-h-[380px] print:min-h-[260px]">
          <div className="p-2 border-r border-black">
            <EditablePreviewInput
              value={data.responsibilityCenter}
              onChange={(v) => onChange("responsibilityCenter", v)}
              disabled={disabled}
              underline={false}
              align="center"
              className="w-full text-[9.5px]"
            />
          </div>
          <div className="p-3 border-r border-black flex flex-col justify-start">
            <textarea
              value={data.particulars}
              disabled={disabled}
              readOnly={disabled}
              onChange={(e) => onChange("particulars", e.target.value)}
              rows={5}
              className={`w-full resize-none bg-transparent outline-none text-[10.5px] leading-relaxed indent-8 ${
                !disabled
                  ? "hover:bg-blue-50/40 focus:bg-white focus:ring-1 focus:ring-blue-400 rounded p-1 print:!bg-transparent print:!ring-0"
                  : ""
              }`}
            />

            {/* Optional Secondary Signatory under Particulars (e.g. Mayor's Office / SEF) */}
            {(data.particularsSigName || data.particularsSigPosition || !disabled) && (
              <div
                className={`mt-10 mx-auto w-56 text-center ${
                  !data.particularsSigName && !data.particularsSigPosition
                    ? "print:hidden"
                    : ""
                }`}
              >
                <EditablePreviewInput
                  value={data.particularsSigName}
                  onChange={(v) => onChange("particularsSigName", v)}
                  disabled={disabled}
                  underline={Boolean(data.particularsSigName)}
                  align="center"
                  className="w-full text-[10px] font-bold uppercase"
                />
                <EditablePreviewInput
                  value={data.particularsSigPosition}
                  onChange={(v) => onChange("particularsSigPosition", v)}
                  disabled={disabled}
                  underline={false}
                  align="center"
                  className="w-full text-[9.5px]"
                />
              </div>
            )}
          </div>
          <div className="p-2 border-r border-black">
            <EditablePreviewInput
              value={data.fpp}
              onChange={(v) => onChange("fpp", v)}
              disabled={disabled}
              underline={false}
              align="center"
              className="w-full text-[9.5px]"
            />
          </div>
          <div className="p-2 border-r border-black">
            <EditablePreviewInput
              value={data.accountCode}
              onChange={(v) => onChange("accountCode", v)}
              disabled={disabled}
              underline={false}
              align="center"
              className="w-full text-[9.5px]"
            />
          </div>
          <div className="p-2 text-right">
            <FormattedAmountInput
              value={data.amount ?? 0}
              onChange={(v) => onChange("amount", v)}
              disabled={disabled}
              className="w-full text-[10px]"
            />
          </div>
        </div>

        {/* Total Row */}
        <div className="grid grid-cols-[15%_49%_10%_10%_16%] border-b border-black">
          <div className="col-span-4 px-2 py-1 border-r border-black text-right font-bold text-[10px]">
            Total
          </div>
          <div className="px-2 py-1 text-right font-bold text-[10px] tabular-nums">
            {formatNumberPlain(data.amount)}
          </div>
        </div>

        {/* Box A & Box B Certifications */}
        <div className="grid grid-cols-2 border-b border-black">
          <div className="p-2 border-r border-black space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center px-1.5 py-0.5 border border-black text-[9px] font-bold">
                A
              </span>
              <span className="text-[9.5px]">Certified</span>
            </div>
            <div className="pl-6 space-y-1 text-[8.5px]">
              <div>
                {renderCheckbox(
                  data.certACharges,
                  () => onChange("certACharges", !data.certACharges),
                  "Charges to appropriation/allotment, lawful and under my direct supervision"
                )}
              </div>
              <div>
                {renderCheckbox(
                  data.certASupporting,
                  () => onChange("certASupporting", !data.certASupporting),
                  "Supporting documents valid, proper and legal"
                )}
              </div>
            </div>
          </div>

          <div className="p-2 flex flex-col justify-between">
            <div className="flex items-center gap-2 pl-4">
              <span className="inline-flex items-center justify-center px-2 border border-black text-[9px] font-bold">
                B
              </span>
              <span className="text-[9.5px]">Certified</span>
            </div>
            <div className="text-center text-[8.5px] pb-1">
              Existence of Available Appropriation
            </div>
          </div>
        </div>

        {/* Signature Row */}
        <div className="grid grid-cols-[15%_35%_15%_35%] border-b border-black h-12">
          <div className="px-1.5 py-1 border-r border-black text-[9px] flex items-center">
            Signature
          </div>
          <div className="border-r border-black" />
          <div className="px-1.5 py-1 border-r border-black text-[9px] flex items-center justify-center">
            Signature
          </div>
          <div />
        </div>

        {/* Printed Name Row */}
        <div className="grid grid-cols-[15%_35%_15%_35%] border-b border-black h-9">
          <div className="px-1.5 py-1 border-r border-black text-[9px] flex items-center">
            Printed Name
          </div>
          <div className="px-2 py-1 border-r border-black flex items-center justify-center">
            <EditablePreviewInput
              value={data.certAName}
              onChange={(v) => onChange("certAName", v)}
              disabled={disabled}
              underline={false}
              align="center"
              className="w-full text-[9.5px] font-bold uppercase"
            />
          </div>
          <div className="px-1.5 py-1 border-r border-black text-[9px] flex items-center justify-center">
            Printed Name
          </div>
          <div className="px-2 py-1 flex items-center justify-center">
            <EditablePreviewInput
              value={data.certBName}
              onChange={(v) => onChange("certBName", v)}
              disabled={disabled}
              underline={false}
              align="center"
              className="w-full text-[9.5px] font-bold uppercase"
            />
          </div>
        </div>

        {/* Position Row */}
        <div className="grid grid-cols-[15%_35%_15%_35%] border-b border-black">
          <div className="px-1.5 py-2 border-r border-black text-[9px] flex items-center justify-center">
            Position
          </div>
          <div className="border-r border-black flex flex-col items-stretch justify-center text-center">
            <div className="w-full border-b border-black px-2 py-0.5">
              <EditablePreviewInput
                value={data.certAPosition}
                onChange={(v) => onChange("certAPosition", v)}
                disabled={disabled}
                underline={false}
                align="center"
                className="w-full text-[9px]"
              />
            </div>
            <div className="w-full px-1 py-0.5">
              <EditablePreviewInput
                value={data.certASubPosition}
                onChange={(v) => onChange("certASubPosition", v)}
                disabled={disabled}
                underline={false}
                align="center"
                className="w-full text-[7px]"
              />
            </div>
          </div>
          <div className="px-1.5 py-2 border-r border-black text-[9px] flex items-center justify-center">
            Position
          </div>
          <div className="flex flex-col items-stretch justify-center text-center">
            <div className="w-full border-b border-black px-2 py-0.5">
              <EditablePreviewInput
                value={data.certBPosition}
                onChange={(v) => onChange("certBPosition", v)}
                disabled={disabled}
                underline={false}
                align="center"
                className="w-full text-[9px]"
              />
            </div>
            <div className="w-full px-1 py-0.5">
              <EditablePreviewInput
                value={data.certBSubPosition}
                onChange={(v) => onChange("certBSubPosition", v)}
                disabled={disabled}
                underline={false}
                align="center"
                className="w-full text-[7px]"
              />
            </div>
          </div>
        </div>

        {/* Date Row */}
        <div className="grid grid-cols-[15%_35%_15%_35%] h-7">
          <div className="px-1.5 py-1 border-r border-black text-[9px] flex items-center">
            Date
          </div>
          <div className="px-2 py-0.5 border-r border-black flex items-center justify-center">
            <EditablePreviewInput
              type="text"
              value={data.certADate}
              onChange={(v) => onChange("certADate", v)}
              disabled={disabled}
              underline={false}
              align="center"
              className="text-[8.5px] w-32"
            />
          </div>
          <div className="px-1.5 py-1 border-r border-black text-[9px] flex items-center justify-center">
            Date
          </div>
          <div className="px-2 py-0.5 flex items-center justify-center">
            <EditablePreviewInput
              type="text"
              value={data.certBDate}
              onChange={(v) => onChange("certBDate", v)}
              disabled={disabled}
              underline={false}
              align="center"
              className="text-[8.5px] w-32"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
