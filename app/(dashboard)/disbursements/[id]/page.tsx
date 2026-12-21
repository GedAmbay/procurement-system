"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Save,
  Printer,
  ZoomIn,
  ZoomOut,
  Lock,
  Unlock,
  Loader2,
  ReceiptText,
  FileText,
  FolderOpen,
  ExternalLink,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import LoaderWave from "@/components/ui/loader-wave";
import ConfirmModal from "@/components/ui/confirm-modal";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import {
  DvDocumentSheet,
  DvDocumentData,
} from "@/components/documents/dv-document-sheet";
import {
  ObrDocumentSheet,
  ObrDocumentData,
} from "@/components/documents/obr-document-sheet";
import {
  calculateDvTaxes,
  DEFAULT_DV_SIGNATORIES,
  DEFAULT_OBR_SIGNATORIES,
  DV_TYPE_LIST,
  formatNumberPlain,
} from "@/lib/dv-tax";
import { formatCurrency } from "@/lib/utils";

function toDateInput(val?: string | Date | null): string {
  if (!val) return "";
  const d = new Date(val);
  if (isNaN(d.getTime())) return "";
  return d.toISOString().split("T")[0];
}

export default function DisbursementEditorPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = params.id as string;

  const initialDoc = searchParams.get("doc") === "OBR" ? "OBR" : "DV";

  const [record, setRecord] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeDoc, setActiveDoc] = useState<"DV" | "OBR">(initialDoc);
  const [printMode, setPrintMode] = useState<"ACTIVE" | "BOTH">("ACTIVE");
  const [zoom, setZoom] = useState(0.85);
  const [isUnlocked, setIsUnlocked] = useState(true);
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [status, setStatus] = useState("DRAFT");

  const [dvData, setDvData] = useState<DvDocumentData>({
    dvNumber: "",
    dvType: "GOODS_VAT",
    modeOfPayment: "CHECK",
    modeOfPaymentOthers: "",
    payee: "",
    tinEmployeeNo: "",
    obrNumber: "",
    address: "",
    responsibilityOffice: "",
    responsibilityCode: "",
    explanation: "",
    grossAmount: 0,
    certAAllotment: false,
    certASupporting: false,
    certADate: "",
    certAName: DEFAULT_DV_SIGNATORIES.certAName,
    certAPosition: DEFAULT_DV_SIGNATORIES.certAPosition,
    certBDate: "",
    certBName: DEFAULT_DV_SIGNATORIES.certBName,
    certBPosition: DEFAULT_DV_SIGNATORIES.certBPosition,
    certCDate1: "",
    certCDate2: "",
    certCName: DEFAULT_DV_SIGNATORIES.certCName,
    certCPosition: DEFAULT_DV_SIGNATORIES.certCPosition,
    checkNo: "",
    bankName: "",
    checkDate: "",
    receivedDate: "",
    receivedName: "",
    orOtherDocs: "",
    jevNo: "",
    jevDate: "",
  });

  const [obrData, setObrData] = useState<ObrDocumentData>({
    obrNumber: "",
    payee: "",
    office: "",
    address: "",
    responsibilityCenter: "",
    particulars: "",
    particularsSigName: "",
    particularsSigPosition: "",
    fpp: "",
    accountCode: "",
    amount: 0,
    certACharges: false,
    certASupporting: false,
    certAName: DEFAULT_OBR_SIGNATORIES.certAName,
    certAPosition: DEFAULT_OBR_SIGNATORIES.certAPosition,
    certASubPosition: DEFAULT_OBR_SIGNATORIES.certASubPosition,
    certADate: "",
    certBName: DEFAULT_OBR_SIGNATORIES.certBName,
    certBPosition: DEFAULT_OBR_SIGNATORIES.certBPosition,
    certBSubPosition: DEFAULT_OBR_SIGNATORIES.certBSubPosition,
    certBDate: "",
  });

  const snapshot = useMemo(
    () => JSON.stringify({ dvData, obrData, status }),
    [dvData, obrData, status]
  );
  const { isDirty, markClean, UnsavedChangesModal } = useUnsavedChanges(
    snapshot,
    !loading && Boolean(record),
    !isUnlocked
  );

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(`/api/disbursements/${id}`);
        if (!res.ok) throw new Error("Failed to load DV | OBR");
        const data = await res.json();
        if (!active) return;
        setRecord(data);
        setStatus(data.status || "DRAFT");
        setIsUnlocked(data.status === "DRAFT");

        setDvData({
          dvNumber: data.dvNumber || "",
          dvType: data.dvType || "GOODS_VAT",
          modeOfPayment: data.modeOfPayment || "CHECK",
          modeOfPaymentOthers: data.modeOfPaymentOthers || "",
          payee: data.payee || "",
          tinEmployeeNo: data.tinEmployeeNo || "",
          obrNumber: data.obr?.obrNumber || data.obrNumber || "",
          address: data.address || "",
          responsibilityOffice: data.responsibilityOffice || "",
          responsibilityCode: data.responsibilityCode || "",
          explanation: data.explanation || "",
          grossAmount: Number(data.grossAmount) || 0,
          certAAllotment: Boolean(data.certAAllotment),
          certASupporting: Boolean(data.certASupporting),
          certADate: toDateInput(data.certADate),
          certAName: data.certAName || DEFAULT_DV_SIGNATORIES.certAName,
          certAPosition: data.certAPosition || DEFAULT_DV_SIGNATORIES.certAPosition,
          certBDate: toDateInput(data.certBDate),
          certBName: data.certBName || DEFAULT_DV_SIGNATORIES.certBName,
          certBPosition: data.certBPosition || DEFAULT_DV_SIGNATORIES.certBPosition,
          certCDate1: toDateInput(data.certCDate1),
          certCDate2: toDateInput(data.certCDate2),
          certCName: data.certCName || DEFAULT_DV_SIGNATORIES.certCName,
          certCPosition: data.certCPosition || DEFAULT_DV_SIGNATORIES.certCPosition,
          checkNo: data.checkNo || "",
          bankName: data.bankName || "",
          checkDate: toDateInput(data.checkDate),
          receivedDate: toDateInput(data.receivedDate),
          receivedName: data.receivedName || data.payee || "",
          orOtherDocs: data.orOtherDocs || "",
          jevNo: data.jevNo || "",
          jevDate: toDateInput(data.jevDate),
        });

        const obr = data.obr || {};
        setObrData({
          obrNumber: obr.obrNumber || data.obrNumber || "",
          payee: obr.payee ?? data.payee ?? "",
          office: obr.office ?? data.responsibilityOffice ?? "",
          address: obr.address ?? data.address ?? "",
          responsibilityCenter: obr.responsibilityCenter ?? data.responsibilityCode ?? "",
          particulars: obr.particulars ?? data.explanation ?? "",
          particularsSigName: obr.particularsSigName ?? "",
          particularsSigPosition: obr.particularsSigPosition ?? "",
          fpp: obr.fpp ?? "",
          accountCode: obr.accountCode ?? "",
          amount: Number(obr.amount ?? data.grossAmount) || 0,
          certACharges: Boolean(obr.certACharges),
          certASupporting: Boolean(obr.certASupporting),
          certAName: obr.certAName || DEFAULT_OBR_SIGNATORIES.certAName,
          certAPosition: obr.certAPosition || DEFAULT_OBR_SIGNATORIES.certAPosition,
          certASubPosition:
            obr.certASubPosition || DEFAULT_OBR_SIGNATORIES.certASubPosition,
          certADate: toDateInput(obr.certADate),
          certBName: obr.certBName || DEFAULT_OBR_SIGNATORIES.certBName,
          certBPosition: obr.certBPosition || DEFAULT_OBR_SIGNATORIES.certBPosition,
          certBSubPosition:
            obr.certBSubPosition || DEFAULT_OBR_SIGNATORIES.certBSubPosition,
          certBDate: toDateInput(obr.certBDate),
        });
      } catch (err: any) {
        toast.error(err.message || "Error loading disbursement");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const tax = useMemo(
    () => calculateDvTaxes(dvData.grossAmount, dvData.dvType),
    [dvData.grossAmount, dvData.dvType]
  );

  const updateDv = <K extends keyof DvDocumentData>(
    field: K,
    value: DvDocumentData[K]
  ) => {
    setDvData((prev) => ({ ...prev, [field]: value }));

    if (field === "payee") {
      setObrData((prev) => ({ ...prev, payee: value as string }));
    } else if (field === "address") {
      setObrData((prev) => ({ ...prev, address: value as string }));
    } else if (field === "grossAmount") {
      setObrData((prev) => ({ ...prev, amount: value as number }));
    } else if (field === "obrNumber") {
      setObrData((prev) => ({ ...prev, obrNumber: value as string }));
    } else if (field === "explanation") {
      setObrData((prev) => ({ ...prev, particulars: value as string }));
    }
  };

  const updateObr = <K extends keyof ObrDocumentData>(
    field: K,
    value: ObrDocumentData[K]
  ) => {
    setObrData((prev) => ({ ...prev, [field]: value }));

    if (field === "payee") {
      setDvData((prev) => ({ ...prev, payee: value as string }));
    } else if (field === "address") {
      setDvData((prev) => ({ ...prev, address: value as string }));
    } else if (field === "amount") {
      setDvData((prev) => ({ ...prev, grossAmount: value as number }));
    } else if (field === "obrNumber") {
      setDvData((prev) => ({ ...prev, obrNumber: value as string }));
    } else if (field === "particulars") {
      setDvData((prev) => ({ ...prev, explanation: value as string }));
    }
  };

  const handleSave = async (nextStatus?: string) => {
    setSaving(true);
    try {
      const targetStatus = nextStatus || status;
      const res = await fetch(`/api/disbursements/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dv: { ...dvData, status: targetStatus },
          obr: { ...obrData, status: targetStatus },
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save DV | OBR");
      }
      const updated = await res.json();
      setRecord(updated);
      setStatus(updated.status);
      markClean();
      toast.success("DV | OBR saved successfully");
    } catch (err: any) {
      toast.error(err.message || "Error saving changes");
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = async (mode: "ACTIVE" | "BOTH") => {
    setPrintMode(mode);
    try {
      await fetch(`/api/disbursements/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "PRINT",
          target: mode === "BOTH" ? "BOTH" : activeDoc,
        }),
      });
    } catch {
      // Non-blocking print log
    }
    setTimeout(() => {
      window.print();
    }, 80);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <LoaderWave />
      </div>
    );
  }

  if (!record) {
    return (
      <div className="p-8 text-center space-y-4">
        <p className="text-slate-600">Disbursement Voucher / OBR not found.</p>
        <Link href="/disbursements" className="btn btn-secondary">
          Back to DV &amp; OBR List
        </Link>
      </div>
    );
  }

  const prId =
    record.po?.prId ||
    record.po?.pr?.id ||
    record.po?.abstract?.rfq?.prId ||
    record.po?.abstract?.rfq?.pr?.id;

  const isDisabled = !isUnlocked;

  return (
    <div
      className="flex flex-col gap-3.5 p-3 sm:p-4 bg-[#e9edf4] w-full max-w-full min-w-0 overflow-hidden flex-1 print:!block print:!h-auto print:!overflow-visible print:!m-0 print:!p-0 print:!bg-white print:!w-full print:!max-w-none"
      style={{ height: "calc(var(--full-vh) - 88px)" }}
    >
      {/* Top Header Card */}
      <div className="no-print bg-white rounded-2xl shadow-sm border border-slate-200/60 px-5 py-3 flex flex-wrap items-center justify-between gap-3 z-10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => router.push("/disbursements")}
            aria-label="Back to DV | OBR List"
            className="w-9 h-9 rounded-full border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 transition-colors shadow-sm shrink-0"
          >
            <ArrowLeft size={18} />
          </button>

          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-bold text-slate-800">
              {activeDoc === "DV" ? "Disbursement Voucher" : "Obligation Request"}
            </h2>
            {isDisabled ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800">
                <Lock size={12} className="text-emerald-700" />
                {status}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-100 text-amber-800">
                {status}
              </span>
            )}
            {record.updatedAt && (
              <span className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                {!isDisabled && <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />}
                <span>
                  Saved on{" "}
                  {new Date(record.updatedAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
                {record.lastModifiedBy && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span className="text-slate-600 font-medium">
                      by <strong className="font-semibold text-slate-700">{record.lastModifiedBy}</strong>
                    </span>
                  </>
                )}
              </span>
            )}
          </div>
        </div>

        {/* Center Document Switcher: DV | OBR */}
        <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveDoc("DV")}
            className={`px-3.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
              activeDoc === "DV"
                ? "bg-white text-blue-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <ReceiptText size={13} />
            DV
          </button>
          <span className="text-slate-300 text-xs px-0.5 select-none">|</span>
          <button
            type="button"
            onClick={() => setActiveDoc("OBR")}
            className={`px-3.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
              activeDoc === "OBR"
                ? "bg-white text-indigo-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileText size={13} />
            OBR
          </button>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {prId && (
            <>
              <Link
                href={`/procurement-folders/${prId}`}
                className="flex items-center gap-1.5 text-slate-700 hover:text-slate-900 font-medium text-sm px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <FolderOpen size={16} className="text-blue-600" />
                <span>Folder</span>
              </Link>
              <div className="h-5 w-px bg-slate-200 mx-1" />
            </>
          )}
          {status !== "DRAFT" && (
            <button
              type="button"
              onClick={() => {
                if (isUnlocked) {
                  setIsUnlocked(false);
                } else {
                  setUnlockModalOpen(true);
                }
              }}
              className="border border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50 text-slate-700 font-semibold px-4 py-2 rounded-xl text-sm flex items-center gap-2 shadow-sm transition-all"
              title={isUnlocked ? "Lock document" : "Unlock for editing"}
            >
              {isUnlocked ? (
                <>
                  <Lock size={16} /> Lock
                </>
              ) : (
                <>
                  <Unlock size={16} /> Unlock
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => handlePrint("ACTIVE")}
            className="border border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50 text-slate-700 font-semibold px-3.5 py-2 rounded-xl text-sm flex items-center gap-2 shadow-sm transition-all"
            title={`Print ${activeDoc}`}
          >
            <Printer size={16} />
            <span>{activeDoc}</span>
          </button>

          <button
            type="button"
            onClick={() => handlePrint("BOTH")}
            className="border border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50 text-slate-700 font-semibold px-3.5 py-2 rounded-xl text-sm flex items-center gap-2 shadow-sm transition-all"
            title="Print both DV and OBR"
          >
            <Printer size={16} />
            <span>Both</span>
          </button>

          {!isDisabled && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave()}
              className="border border-blue-600 hover:bg-blue-50 text-blue-600 font-semibold px-4 py-2 rounded-xl text-sm flex items-center gap-2 shadow-sm transition-all disabled:opacity-50"
            >
              {saving ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              <span>{status !== "DRAFT" ? "Save Changes" : "Save"}</span>
            </button>
          )}

          {status === "DRAFT" && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave("ISSUED")}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2 rounded-xl text-sm flex items-center gap-2 shadow-sm transition-all disabled:opacity-50"
            >
              {saving ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <CheckCircle2 size={16} />
              )}
              <span>Finalize</span>
            </button>
          )}
        </div>
      </div>

      {/* Lock Banner when finalized */}
      {isDisabled && (
        <div className="no-print bg-[#ecfdf5] border border-[#a7f3d0] rounded-2xl px-5 py-2.5 flex items-center gap-2.5 text-xs text-[#065f46] shadow-sm font-medium shrink-0">
          <Lock size={15} className="text-[#059669] shrink-0" />
          <span>
            <strong className="font-bold">
              This DV &amp; OBR is finalized ({status}) and locked.
            </strong>{" "}
            Click Unlock to make changes.
          </span>
        </div>
      )}

      {/* Main Split View */}
      <div className="flex flex-1 min-w-0 max-w-full w-full gap-4 overflow-hidden relative print:!block print:!h-auto print:!overflow-visible print:!m-0 print:!p-0 print:!w-full">
        {/* Left Pane: Live Print Preview */}
        <div className="flex-1 w-0 min-w-0 max-w-full rounded-2xl bg-[#d8e1eb] overflow-hidden relative flex flex-col shadow-inner print:rounded-none print:!bg-white print:!overflow-visible print:!shadow-none print:!block print:!w-full print:!m-0 print:!p-0">
          {/* Floating Zoom Controls (Bottom Left) */}
          <div className="no-print absolute bottom-5 left-5 z-20 flex items-center gap-1 bg-white/95 backdrop-blur p-1 rounded-full shadow-md border border-slate-200 text-slate-600">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(2)))}
              className="p-1.5 rounded-full hover:bg-slate-100 transition-colors"
              title="Zoom Out"
            >
              <ZoomOut size={16} />
            </button>
            <button
              type="button"
              onClick={() => setZoom(0.85)}
              className="px-2.5 hover:bg-slate-100 rounded-full text-xs font-bold tabular-nums"
              title="Reset Zoom"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.1).toFixed(2)))}
              className="p-1.5 rounded-full hover:bg-slate-100 transition-colors"
              title="Zoom In"
            >
              <ZoomIn size={16} />
            </button>
          </div>

          <div className="flex-1 w-full min-w-0 max-w-full overflow-auto p-4 sm:p-6 md:p-8 print:!p-0 print:!m-0 print:!bg-white print:!block print:!overflow-visible print:!h-auto print:!w-full">
            <div
              className="print-zoom-wrapper origin-top transition-transform duration-150 mx-auto w-[210mm]"
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: "top center",
                marginBottom: `${(zoom - 1) * 297}mm`,
              }}
            >
              {/* Active Document on Screen */}
              <div className={printMode === "BOTH" ? "hidden print:hidden" : ""}>
                {activeDoc === "DV" ? (
                  <DvDocumentSheet
                    data={dvData}
                    onChange={updateDv}
                    disabled={isDisabled}
                  />
                ) : (
                  <ObrDocumentSheet
                    data={obrData}
                    onChange={updateObr}
                    disabled={isDisabled}
                  />
                )}
              </div>

              {/* Print Both Mode (renders both pages when printing Both) */}
              {printMode === "BOTH" && (
                <div className="space-y-8 print:space-y-0">
                  <div style={{ pageBreakAfter: "always" }}>
                    <DvDocumentSheet
                      data={dvData}
                      onChange={updateDv}
                      disabled={isDisabled}
                    />
                  </div>
                  <div>
                    <ObrDocumentSheet
                      data={obrData}
                      onChange={updateObr}
                      disabled={isDisabled}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Pane: Details & Tax Panel */}
        <aside className="no-print w-[360px] lg:w-[400px] xl:w-[440px] shrink-0 bg-white rounded-2xl shadow-sm border border-slate-200/60 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                DV &amp; OBR Details
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isDisabled
                  ? "Read-only while the document is locked."
                  : "Edit fields directly on the preview or below."}
              </p>
            </div>

            <div className="p-3 bg-blue-50/70 border border-blue-200/60 rounded-xl text-xs text-blue-900">
              Switch between <strong>DV</strong> and <strong>OBR</strong> at the top to edit or print each form.
            </div>

            {/* DV Type & Tax Calculator Card */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  DV Tax / VAT Classification
                </span>
                <span className="text-[11px] font-semibold text-blue-600">
                  {tax.config.isVatable ? "Vatable" : "Non-VAT"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {DV_TYPE_LIST.map((cfg) => {
                  const selected = dvData.dvType === cfg.key;
                  return (
                    <button
                      key={cfg.key}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => updateDv("dvType", cfg.key)}
                      className={`p-2.5 rounded-xl text-center transition-all border ${
                        selected
                          ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                          : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                      } disabled:opacity-60`}
                    >
                      <div className="text-xs font-bold leading-tight">
                        {cfg.shortLabel}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Live Tax Summary */}
              <div className="rounded-xl p-3 bg-white border border-slate-200 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Gross Amount</span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(tax.grossAmount)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Total Tax Deduction</span>
                  <span className="tabular-nums text-rose-600">
                    -{formatNumberPlain(tax.totalDeduction)}
                  </span>
                </div>
                <div className="border-t border-slate-200 pt-1.5 flex justify-between font-bold text-slate-900">
                  <span>Net Amount Payable</span>
                  <span className="text-emerald-700 tabular-nums">
                    {formatCurrency(tax.netAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* Common Editable Details */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <span className="block text-xs font-bold text-slate-800">
                Common Details
              </span>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Payee
                </label>
                <input
                  type="text"
                  disabled={isDisabled}
                  value={dvData.payee}
                  onChange={(e) => updateDv("payee", e.target.value)}
                  className="form-input w-full text-xs bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Address
                </label>
                <input
                  type="text"
                  disabled={isDisabled}
                  value={dvData.address}
                  onChange={(e) => updateDv("address", e.target.value)}
                  className="form-input w-full text-xs bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Office (OBR)
                </label>
                <input
                  type="text"
                  disabled={isDisabled}
                  value={obrData.office}
                  onChange={(e) => updateObr("office", e.target.value)}
                  placeholder="e.g. Municipal Mayor/SEF"
                  className="form-input w-full text-xs bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Gross Amount (PHP)
                </label>
                <input
                  type="number"
                  step="0.01"
                  disabled={isDisabled}
                  value={dvData.grossAmount}
                  onChange={(e) =>
                    updateDv("grossAmount", parseFloat(e.target.value) || 0)
                  }
                  className="form-input w-full text-xs font-semibold tabular-nums bg-white"
                />
              </div>
            </div>

            {/* Head, Requesting Office (OBR Box A) */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <span className="block text-xs font-bold text-slate-800">
                Head, Requesting Office (OBR)
              </span>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  disabled={isDisabled}
                  value={obrData.certAName}
                  onChange={(e) => updateObr("certAName", e.target.value)}
                  className="form-input w-full text-xs bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Position
                </label>
                <input
                  type="text"
                  disabled={isDisabled}
                  value={obrData.certAPosition}
                  onChange={(e) => updateObr("certAPosition", e.target.value)}
                  className="form-input w-full text-xs bg-white"
                />
              </div>
            </div>

            {/* OBR Particulars Signatory (Optional) */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <span className="block text-xs font-bold text-slate-800">
                Particulars Signatory (OBR, Optional)
              </span>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  disabled={isDisabled}
                  value={obrData.particularsSigName}
                  onChange={(e) => updateObr("particularsSigName", e.target.value)}
                  className="form-input w-full text-xs bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Position / Designation
                </label>
                <input
                  type="text"
                  disabled={isDisabled}
                  value={obrData.particularsSigPosition}
                  onChange={(e) => updateObr("particularsSigPosition", e.target.value)}
                  className="form-input w-full text-xs bg-white"
                />
              </div>
            </div>

            <div className="pt-1 text-[11px] text-slate-400 flex items-center gap-1.5">
              <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
              <span>Other signatories &amp; fields can be edited directly on the document.</span>
            </div>
          </div>
        </aside>
      </div>

      <ConfirmModal
        isOpen={unlockModalOpen}
        onClose={() => setUnlockModalOpen(false)}
        onConfirm={() => {
          setIsUnlocked(true);
          setUnlockModalOpen(false);
        }}
        title="Unlock DV | OBR for Editing?"
        message="This document is currently locked. Unlocking allows editing fields on both the Disbursement Voucher and Obligation Request."
        confirmText="Unlock"
        variant="warning"
      />
      {UnsavedChangesModal}
    </div>
  );
}
