"use client";

import React from "react";
import { EditablePreviewInput } from "@/components/documents/editable-preview-input";
import { FormattedAmountInput } from "@/components/documents/formatted-amount-input";
import { calculateDvTaxes, formatNumberPlain } from "@/lib/dv-tax";

export interface DvDocumentData {
  dvNumber: string;
  dvType: string;
  modeOfPayment: string;
  modeOfPaymentOthers: string;
  payee: string;
  tinEmployeeNo: string;
  obrNumber: string;
  address: string;
  responsibilityOffice: string;
  responsibilityCode: string;
  explanation: string;
  grossAmount: number;
  certAAllotment: boolean;
  certASupporting: boolean;
  certADate: string;
  certAName: string;
  certAPosition: string;
  certBDate: string;
  certBName: string;
  certBPosition: string;
  certCDate1: string;
  certCDate2: string;
  certCName: string;
  certCPosition: string;
  checkNo: string;
  bankName: string;
  checkDate: string;
  receivedDate: string;
  receivedName: string;
  orOtherDocs: string;
  jevNo: string;
  jevDate: string;
}

interface DvDocumentSheetProps {
  data: DvDocumentData;
  onChange: <K extends keyof DvDocumentData>(field: K, value: DvDocumentData[K]) => void;
  disabled?: boolean;
}

export function DvDocumentSheet({
  data,
  onChange,
  disabled = false,
}: DvDocumentSheetProps) {
  const tax = calculateDvTaxes(data.grossAmount, data.dvType);

  const getSingleLineNameClass = (name: string) => {
    const len = (name || "").trim().length;
    if (len > 34) return "text-[6.5px]";
    if (len > 28) return "text-[7.5px]";
    if (len > 22) return "text-[8.5px]";
    return "text-[9.5px]";
  };

  const renderCheckbox = (checked: boolean, onToggle: () => void, label?: string) => (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      className={`inline-flex items-center gap-1.5 text-left ${
        disabled ? "cursor-default" : "cursor-pointer hover:opacity-80"
      }`}
    >
      <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-black text-[9px] font-bold leading-none bg-white shrink-0">
        {checked ? "X" : ""}
      </span>
      {label && <span>{label}</span>}
    </button>
  );

  return (
    <div
      className="print-sheet bg-white text-black w-[210mm] min-h-[297mm] p-[12mm] shadow-lg mx-auto box-border text-[10px] leading-tight print:min-h-0"
      style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
    >
      <div className="text-right text-[10px] mb-1 pr-1">Annex B</div>

      <div className="border-[1.5px] border-black print:break-inside-avoid [&_.grid>*]:min-w-0">
        {/* Header */}
        <div className="relative flex items-center justify-center py-2 px-4 border-b border-black min-h-[62px]">
          <img
            src="/pandan_logo.png"
            alt="Pandan Seal"
            className="w-12 h-12 object-contain absolute left-14 top-1/2 -translate-y-1/2"
          />
          <div className="text-center">
            <div className="text-[10px]">Republic of the Philippines</div>
            <div className="text-[12px] font-bold tracking-wide">
              LOCAL GOVERNMENT OF PANDAN
            </div>
            <div className="text-[10px]">Pandan, Antique</div>
          </div>
        </div>

        {/* Title & DV No. */}
        <div className="grid grid-cols-[1fr_25%] border-b border-black">
          <div className="flex items-center justify-center py-1.5 font-bold text-[12px] tracking-wide border-r border-black">
            DISBURSEMENT VOUCHER
          </div>
          <div className="px-1.5 py-1 flex items-center gap-1">
            <span className="text-[9px] shrink-0">No.</span>
            <EditablePreviewInput
              value={data.dvNumber}
              onChange={(v) => onChange("dvNumber", v)}
              disabled={disabled}
              underline={false}
              className="w-full text-[10px] font-bold"
            />
          </div>
        </div>

        {/* Mode of Payment */}
        <div className="grid grid-cols-[15%_1fr] border-b border-black">
          <div className="px-1.5 py-1.5 border-r border-black text-[9px] leading-tight">
            Mode of
            <br />
            Payment
          </div>
          <div className="px-4 py-1.5 flex items-center justify-around text-[10px]">
            {renderCheckbox(
              data.modeOfPayment === "CHECK",
              () => onChange("modeOfPayment", "CHECK"),
              "Check"
            )}
            {renderCheckbox(
              data.modeOfPayment === "CASH",
              () => onChange("modeOfPayment", "CASH"),
              "Cash"
            )}
            <div className="flex items-center gap-1.5">
              {renderCheckbox(
                data.modeOfPayment === "OTHERS",
                () => onChange("modeOfPayment", "OTHERS"),
                "Others"
              )}
              {data.modeOfPayment === "OTHERS" && (
                <EditablePreviewInput
                  value={data.modeOfPaymentOthers}
                  onChange={(v) => onChange("modeOfPaymentOthers", v)}
                  disabled={disabled}
                  className="w-24 text-[9px]"
                />
              )}
            </div>
          </div>
        </div>

        {/* Payee / TIN / OBR No. */}
        <div className="grid grid-cols-[15%_42%_21%_22%] border-b border-black">
          <div className="px-1.5 py-1.5 border-r border-black text-[9px] flex items-center">
            Payee
          </div>
          <div className="px-1.5 py-1.5 border-r border-black flex items-center">
            <EditablePreviewInput
              value={data.payee}
              onChange={(v) => onChange("payee", v)}
              disabled={disabled}
              underline={false}
              className="w-full font-bold text-[10.5px] uppercase"
            />
          </div>
          <div className="px-1.5 py-0.5 border-r border-black flex flex-col justify-between">
            <span className="text-[8.5px]">TIN/Employee No.</span>
            <EditablePreviewInput
              value={data.tinEmployeeNo}
              onChange={(v) => onChange("tinEmployeeNo", v)}
              disabled={disabled}
              underline={false}
              className="w-full text-[9.5px]"
            />
          </div>
          <div className="px-1.5 py-0.5 flex flex-col justify-between">
            <span className="text-[8.5px]">Obligation Request No.</span>
            <EditablePreviewInput
              value={data.obrNumber}
              onChange={(v) => onChange("obrNumber", v)}
              disabled={disabled}
              underline={false}
              className="w-full text-[9.5px] font-semibold"
            />
          </div>
        </div>

        {/* Address / Responsibility Center */}
        <div className="grid grid-cols-[15%_42%_43%] border-b border-black">
          <div className="px-1.5 py-1.5 border-r border-black text-[9px] flex items-center">
            Address
          </div>
          <div className="px-1.5 py-1.5 border-r border-black flex items-center">
            <EditablePreviewInput
              value={data.address}
              onChange={(v) => onChange("address", v)}
              disabled={disabled}
              underline={false}
              className="w-full text-[9.5px]"
            />
          </div>
          <div className="flex flex-col">
            <div className="text-center text-[8.5px] py-0.5 border-b border-black">
              Responsibility Center
            </div>
            <div className="grid grid-cols-[60%_40%] flex-1">
              <div className="px-1.5 py-0.5 border-r border-black flex flex-col">
                <span className="text-[8px]">Office/Unit/Project:</span>
                <EditablePreviewInput
                  value={data.responsibilityOffice}
                  onChange={(v) => onChange("responsibilityOffice", v)}
                  disabled={disabled}
                  underline={false}
                  className="w-full text-[9px]"
                />
              </div>
              <div className="px-1.5 py-0.5 flex flex-col">
                <span className="text-[8px]">Code:</span>
                <EditablePreviewInput
                  value={data.responsibilityCode}
                  onChange={(v) => onChange("responsibilityCode", v)}
                  disabled={disabled}
                  underline={false}
                  className="w-full text-[9px]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Explanation / Amount Header */}
        <div className="grid grid-cols-[78%_22%] border-b border-black">
          <div className="py-1 text-center text-[10px] border-r border-black">
            EXPLANATION
          </div>
          <div className="py-1 text-center text-[10px]">AMOUNT</div>
        </div>

        {/* Explanation / Amount Body */}
        <div className="grid grid-cols-[78%_22%] border-b border-black min-h-[340px] print:min-h-[240px]">
          <div className="p-4 border-r border-black flex flex-col justify-start">
            <textarea
              value={data.explanation}
              disabled={disabled}
              readOnly={disabled}
              onChange={(e) => onChange("explanation", e.target.value)}
              rows={5}
              className={`w-full resize-none bg-transparent outline-none text-[10.5px] leading-relaxed indent-8 ${
                !disabled
                  ? "hover:bg-blue-50/40 focus:bg-white focus:ring-1 focus:ring-blue-400 rounded p-1 print:!bg-transparent print:!ring-0"
                  : ""
              }`}
            />

            {/* Tax Deductions Breakdown */}
            <div className="mt-6 ml-28 w-44 text-[10.5px] space-y-1">
              <div className="flex justify-between">
                <span>{tax.config.rate1Label}</span>
                <span className="tabular-nums">
                  {formatNumberPlain(tax.tax1Amount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>{tax.config.rate2Label}</span>
                <span className="tabular-nums">
                  {formatNumberPlain(tax.tax2Amount)}
                </span>
              </div>
            </div>
          </div>

          <div className="p-3 flex flex-col justify-between text-right text-[10.5px]">
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-end">
                <FormattedAmountInput
                  value={data.grossAmount ?? 0}
                  onChange={(v) => onChange("grossAmount", v)}
                  disabled={disabled}
                  className="w-full text-[10.5px]"
                />
              </div>
              <div className="border-b border-black pb-0.5 tabular-nums">
                ({formatNumberPlain(tax.totalDeduction)})
              </div>
            </div>

            <div className="font-bold text-[11px] tabular-nums pt-4">
              {formatNumberPlain(tax.netAmount)}
            </div>
          </div>
        </div>

        {/* Box A & Box B Certifications */}
        <div className="grid grid-cols-2 border-b border-black">
          <div className="p-1.5 border-r border-black space-y-1">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center px-1 border border-black text-[9px] font-bold">
                A
              </span>
              <span className="text-[9.5px]">Certified</span>
            </div>
            <div className="pl-6 space-y-1 text-[8.5px]">
              <div>
                {renderCheckbox(
                  data.certAAllotment,
                  () => onChange("certAAllotment", !data.certAAllotment),
                  "Allotment obligated for the purpose as indicated above"
                )}
              </div>
              <div>
                {renderCheckbox(
                  data.certASupporting,
                  () => onChange("certASupporting", !data.certASupporting),
                  "Supporting documents complete"
                )}
              </div>
            </div>
          </div>

          <div className="p-1.5 flex flex-col justify-between">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center px-1 border border-black text-[9px] font-bold">
                B
              </span>
              <span className="text-[9.5px]">Certified</span>
            </div>
            <div className="text-center text-[8.5px] pb-1">Funds Available.</div>
          </div>
        </div>

        {/* Spacer row */}
        <div className="grid grid-cols-2 border-b border-black h-2.5">
          <div className="border-r border-black" />
          <div />
        </div>

        {/* Box A & B Signatures */}
        <div className="grid grid-cols-2 border-b border-black">
          {/* Left: Box A Signatory */}
          <div className="border-r border-black">
            <div className="grid grid-cols-[75%_25%] border-b border-black h-9">
              <div className="px-1.5 py-0.5 border-r border-black text-[8.5px]">
                Signature:
              </div>
              <div className="px-1.5 py-0.5 flex flex-col justify-between">
                <span className="text-[8.5px]">Date</span>
                <EditablePreviewInput
                  type="text"
                  value={data.certADate}
                  onChange={(v) => onChange("certADate", v)}
                  disabled={disabled}
                  underline={false}
                  className="text-[8px] w-full"
                />
              </div>
            </div>
            <div className="grid grid-cols-[20%_55%_25%]">
              <div className="px-1 py-0.5 border-r border-black text-[8px] space-y-1">
                <div>Printed Name :</div>
                <div>Position :</div>
              </div>
              <div className="px-1.5 py-0.5 border-r border-black flex flex-col justify-center text-center">
                <EditablePreviewInput
                  value={data.certAName}
                  onChange={(v) => onChange("certAName", v)}
                  disabled={disabled}
                  underline={false}
                  align="center"
                  className={`${getSingleLineNameClass(data.certAName)} font-bold uppercase whitespace-nowrap w-full`}
                />
                <EditablePreviewInput
                  value={data.certAPosition}
                  onChange={(v) => onChange("certAPosition", v)}
                  disabled={disabled}
                  underline={false}
                  align="center"
                  className="text-[9px] w-full"
                />
              </div>
              <div />
            </div>
          </div>

          {/* Right: Box B Signatory */}
          <div>
            <div className="grid grid-cols-[75%_25%] border-b border-black h-9">
              <div className="px-1.5 py-0.5 border-r border-black text-[8.5px]">
                Signature:
              </div>
              <div className="px-1.5 py-0.5 flex flex-col justify-between">
                <span className="text-[8.5px]">Date</span>
                <EditablePreviewInput
                  type="text"
                  value={data.certBDate}
                  onChange={(v) => onChange("certBDate", v)}
                  disabled={disabled}
                  underline={false}
                  className="text-[8px] w-full"
                />
              </div>
            </div>
            <div className="grid grid-cols-[20%_55%_25%]">
              <div className="px-1 py-0.5 border-r border-black text-[8px] space-y-1">
                <div>Printed Name :</div>
                <div>Position :</div>
              </div>
              <div className="px-1.5 py-0.5 border-r border-black flex flex-col justify-center text-center">
                <EditablePreviewInput
                  value={data.certBName}
                  onChange={(v) => onChange("certBName", v)}
                  disabled={disabled}
                  underline={false}
                  align="center"
                  className={`${getSingleLineNameClass(data.certBName)} font-bold uppercase whitespace-nowrap w-full`}
                />
                <EditablePreviewInput
                  value={data.certBPosition}
                  onChange={(v) => onChange("certBPosition", v)}
                  disabled={disabled}
                  underline={false}
                  align="center"
                  className="text-[9px] w-full"
                />
              </div>
              <div />
            </div>
          </div>
        </div>

        {/* Box C & Box D Header */}
        <div className="grid grid-cols-2 border-b border-black">
          <div className="px-1.5 py-1 border-r border-black flex items-center gap-1.5">
            <span className="inline-flex items-center justify-center px-1 border border-black text-[9px] font-bold">
              C
            </span>
            <span className="text-[9.5px]">Approved for Payment:</span>
          </div>
          <div className="px-1.5 py-1 flex items-center gap-1.5">
            <span className="inline-flex items-center justify-center px-1 border border-black text-[9px] font-bold">
              D
            </span>
            <span className="text-[9.5px]">Received Payment:</span>
          </div>
        </div>

        {/* Box C & Box D Body */}
        <div className="grid grid-cols-2">
          {/* Left: Box C */}
          <div className="border-r border-black flex flex-col">
            <div className="grid grid-cols-[75%_25%] border-b border-black h-9">
              <div className="px-1.5 py-0.5 border-r border-black text-[8.5px]">
                Signature:
              </div>
              <div className="px-1.5 py-0.5 flex flex-col justify-between">
                <span className="text-[8.5px]">Date</span>
                <EditablePreviewInput
                  type="text"
                  value={data.certCDate1}
                  onChange={(v) => onChange("certCDate1", v)}
                  disabled={disabled}
                  underline={false}
                  className="text-[8px] w-full"
                />
              </div>
            </div>
            <div className="grid grid-cols-[20%_55%_25%] border-b border-black h-9">
              <div className="px-1 py-1 border-r border-black text-[8px] flex items-center">
                Printed Name:
              </div>
              <div className="px-1.5 py-1 border-r border-black flex items-center justify-center">
                <EditablePreviewInput
                  value={data.certCName}
                  onChange={(v) => onChange("certCName", v)}
                  disabled={disabled}
                  underline={false}
                  align="center"
                  className={`${getSingleLineNameClass(data.certCName)} font-bold uppercase whitespace-nowrap w-full`}
                />
              </div>
              <div className="px-1.5 py-0.5 flex flex-col justify-between">
                <span className="text-[8.5px]">Date:</span>
                <EditablePreviewInput
                  type="text"
                  value={data.certCDate2}
                  onChange={(v) => onChange("certCDate2", v)}
                  disabled={disabled}
                  underline={false}
                  className="text-[8px] w-full"
                />
              </div>
            </div>
            <div className="grid grid-cols-[20%_55%_25%] border-b border-black h-8">
              <div className="px-1 py-1 border-r border-black text-[8px] flex items-center justify-center">
                Position:
              </div>
              <div className="px-1.5 py-1 border-r border-black flex items-center justify-center">
                <EditablePreviewInput
                  value={data.certCPosition}
                  onChange={(v) => onChange("certCPosition", v)}
                  disabled={disabled}
                  underline={false}
                  align="center"
                  className="text-[9px] w-full"
                />
              </div>
              <div />
            </div>
            <div className="h-5" />
          </div>

          {/* Right: Box D */}
          <div className="flex flex-col">
            <div className="grid grid-cols-[23%_52%_25%] border-b border-black h-9">
              <div className="px-1 py-0.5 border-r border-black flex flex-col justify-between">
                <span className="text-[8px]">Check No.</span>
                <EditablePreviewInput
                  value={data.checkNo}
                  onChange={(v) => onChange("checkNo", v)}
                  disabled={disabled}
                  underline={false}
                  className="text-[8.5px] w-full"
                />
              </div>
              <div className="px-1 py-0.5 border-r border-black flex flex-col justify-between">
                <span className="text-[8px]">Bank Name:</span>
                <EditablePreviewInput
                  value={data.bankName}
                  onChange={(v) => onChange("bankName", v)}
                  disabled={disabled}
                  underline={false}
                  className="text-[8.5px] w-full"
                />
              </div>
              <div className="px-1 py-0.5 flex flex-col justify-between">
                <span className="text-[8px]">Date:</span>
                <EditablePreviewInput
                  type="text"
                  value={data.checkDate}
                  onChange={(v) => onChange("checkDate", v)}
                  disabled={disabled}
                  underline={false}
                  className="text-[8px] w-full"
                />
              </div>
            </div>
            <div className="grid grid-cols-[75%_25%] border-b border-black h-9">
              <div className="px-1.5 py-0.5 border-r border-black text-[8.5px]">
                Signature:
              </div>
              <div className="px-1.5 py-0.5 flex flex-col justify-between">
                <span className="text-[8px]">Date:</span>
                <EditablePreviewInput
                  type="text"
                  value={data.receivedDate}
                  onChange={(v) => onChange("receivedDate", v)}
                  disabled={disabled}
                  underline={false}
                  className="text-[8px] w-full"
                />
              </div>
            </div>
            <div className="grid grid-cols-[23%_52%_25%] border-b border-black min-h-[26px]">
              <div className="px-1 py-0.5 border-r border-black text-[8px] flex items-center">
                Printed Name:
              </div>
              <div className="px-1.5 py-0.5 border-r border-black flex items-center justify-center">
                <textarea
                  rows={data.receivedName && data.receivedName.length > 26 ? 2 : 1}
                  value={data.receivedName ?? ""}
                  disabled={disabled}
                  readOnly={disabled}
                  onChange={(e) => onChange("receivedName", e.target.value)}
                  className={`w-full resize-none bg-transparent outline-none text-center text-[9px] font-bold uppercase leading-tight px-0.5 rounded-[2px] ${
                    !disabled
                      ? "cursor-text hover:bg-blue-50/50 focus:bg-white focus:ring-1 focus:ring-blue-400 print:!bg-transparent print:!ring-0"
                      : "cursor-default"
                  }`}
                />
              </div>
              <div />
            </div>
            <div className="grid grid-cols-[50%_25%_25%] flex-1 min-h-[28px]">
              <div className="px-1 py-0.5 border-r border-black flex flex-col justify-between">
                <span className="text-[7.5px]">OR/Other Documents:</span>
                <EditablePreviewInput
                  value={data.orOtherDocs}
                  onChange={(v) => onChange("orOtherDocs", v)}
                  disabled={disabled}
                  underline={false}
                  className="text-[8px] w-full"
                />
              </div>
              <div className="px-1 py-0.5 border-r border-black flex flex-col justify-between">
                <span className="text-[7.5px]">JEV No.</span>
                <EditablePreviewInput
                  value={data.jevNo}
                  onChange={(v) => onChange("jevNo", v)}
                  disabled={disabled}
                  underline={false}
                  className="text-[8px] w-full"
                />
              </div>
              <div className="px-1 py-0.5 flex flex-col justify-between">
                <span className="text-[7.5px]">Date</span>
                <EditablePreviewInput
                  type="text"
                  value={data.jevDate}
                  onChange={(v) => onChange("jevDate", v)}
                  disabled={disabled}
                  underline={false}
                  className="text-[7.5px] w-full"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
