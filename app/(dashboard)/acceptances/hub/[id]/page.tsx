"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Printer,
  Search,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Loader2,
  X,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import LoaderWave from "@/components/ui/loader-wave";
import ConfirmModal from "@/components/ui/confirm-modal";
import CustomSelect from "@/components/ui/custom-select";
import { Button } from "@/components/ui/design-system";
import { stripFormatting } from "@/components/ui/formatted-cell-text";

interface DeliveryItemRow {
  id: string;
  itemNo: number;
  description: string;
  unit: string;
  ordered: number;
  received: number;
  remaining: number;
  lastDelivered: string | null;
  status: "pending" | "partial" | "delivered";
}

interface DeliveryLineDisplay {
  id: string;
  poLineItemId: string;
  description: string;
  unit: string;
  qty: number;
}

interface DeliveryCardData {
  id: string;
  deliveryDate: string;
  drNo?: string | null;
  receivedBy: string | null;
  remarks: string | null;
  totalUnits: number;
  itemCount: number;
  items: DeliveryLineDisplay[];
}

interface HubResponse {
  po: {
    id: string;
    poNumber: string | null;
    status: string;
    derivedStatus: "Pending" | "Partially delivered" | "Delivered";
    deliveryDate: string | null;
    acceptanceId: string | null;
  };
  summary: {
    totalOrderedUnits: number;
    totalReceivedUnits: number;
    overallPercent: number;
    totalItems: number;
    completeCount: number;
    partialCount: number;
    pendingCount: number;
    deliveryDatesCount: number;
    deliveriesCount: number;
    remainingItemsCount: number;
    remainingUnitsCount: number;
  };
  items: DeliveryItemRow[];
  pagination: {
    page: number;
    pageSize: number;
    totalFiltered: number;
    totalPages: number;
  };
  availableDates: string[];
  deliveriesSidebar: DeliveryCardData[];
  allDeliveriesTotal: number;
  deliveriesByDate: DeliveryCardData[];
  datesPagination: {
    page: number;
    pageSize: number;
    totalDeliveries: number;
    totalPages: number;
  };
}

function getTodayYMD(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatShortDate(ymd: string | null): string {
  if (!ymd) return "—";
  const d = new Date(`${ymd}T00:00:00`);
  if (isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function validateQtyInput(raw: string, remaining: number): string | null {
  if (raw === "") return null;
  if (!/^\d+$/.test(raw)) return "Enter a whole number";
  const num = Number(raw);
  if (num < 0) return "Cannot be negative";
  if (num > remaining) return `Max remaining is ${remaining}`;
  return null;
}

export default function DeliveryHubPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const poId = params.id as string;

  // URL-synced state
  const [view, setView] = useState<"items" | "dates">(
    searchParams.get("view") === "dates" ? "dates" : "items"
  );
  const [searchInput, setSearchInput] = useState(searchParams.get("search") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get("search") || "");
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get("status") || "all");
  const [dateFilter, setDateFilter] = useState<string>(searchParams.get("date") || "all");
  const [sortBy, setSortBy] = useState<string>(searchParams.get("sort") || "item_no");
  const [page, setPage] = useState<number>(
    Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1)
  );
  const [pageSize, setPageSize] = useState<number>(() => {
    const ps = parseInt(searchParams.get("pageSize") || "50", 10);
    return [25, 50, 100].includes(ps) ? ps : 50;
  });
  const [datesPage, setDatesPage] = useState<number>(1);

  // Data state
  const [data, setData] = useState<HubResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);

  // Selection & Receive Now inputs persisted across pages
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [receiveInputs, setReceiveInputs] = useState<Record<string, string>>({});
  const [itemMetaCache, setItemMetaCache] = useState<Record<string, { remaining: number }>>({});

  // Batch Bar state
  const [batchDate, setBatchDate] = useState<string>(getTodayYMD());
  const [batchSubmitAttempted, setBatchSubmitAttempted] = useState(false);
  const [savingBatch, setSavingBatch] = useState(false);

  // UI state
  const [openingReport, setOpeningReport] = useState(false);
  const [showCompleteConfirm, setShowCompleteConfirm] = useState(false);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [showAllSidebarDates, setShowAllSidebarDates] = useState(false);
  const [expandedSidebarCards, setExpandedSidebarCards] = useState<Record<string, boolean>>({});
  const [expandedDateCardItems, setExpandedDateCardItems] = useState<Record<string, number>>({});

  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Debounce search 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Sync URL query string
  useEffect(() => {
    const qp = new URLSearchParams();
    if (view !== "items") qp.set("view", view);
    if (debouncedSearch) qp.set("search", debouncedSearch);
    if (statusFilter !== "all") qp.set("status", statusFilter);
    if (dateFilter !== "all") qp.set("date", dateFilter);
    if (sortBy !== "item_no") qp.set("sort", sortBy);
    if (page > 1) qp.set("page", String(page));
    if (pageSize !== 50) qp.set("pageSize", String(pageSize));
    const qs = qp.toString();
    router.replace(qs ? `/acceptances/hub/${poId}?${qs}` : `/acceptances/hub/${poId}`, {
      scroll: false,
    });
  }, [view, debouncedSearch, statusFilter, dateFilter, sortBy, page, pageSize, poId, router]);

  const fetchHubData = useCallback(async () => {
    setFetching(true);
    try {
      const qp = new URLSearchParams({
        search: debouncedSearch,
        status: statusFilter,
        date: dateFilter,
        sort: sortBy,
        page: String(page),
        pageSize: String(pageSize),
        datesPage: String(datesPage),
        datesPageSize: "10",
      });
      const res = await fetch(`/api/purchase-orders/${poId}/deliveries?${qp.toString()}`);
      if (!res.ok) throw new Error("Failed to load delivery hub");
      const json: HubResponse = await res.json();
      setData(json);

      setItemMetaCache((prev) => {
        const next = { ...prev };
        for (const it of json.items) {
          next[it.id] = { remaining: it.remaining };
        }
        return next;
      });
    } catch (err: any) {
      toast.error(err.message || "Failed to load delivery hub");
    } finally {
      setLoading(false);
      setFetching(false);
    }
  }, [poId, debouncedSearch, statusFilter, dateFilter, sortBy, page, pageSize, datesPage]);

  useEffect(() => {
    fetchHubData();
  }, [fetchHubData]);

  // Print Acceptance Report (top-right button)
  const handlePrintAcceptanceReport = async () => {
    if (!data) return;
    setOpeningReport(true);
    try {
      if (data.po.acceptanceId) {
        router.push(`/acceptances/${data.po.acceptanceId}`);
        return;
      }
      const res = await fetch("/api/acceptances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ poId }),
      });
      if (!res.ok) throw new Error("Failed to open Acceptance Report");
      const acc = await res.json();
      router.push(`/acceptances/${acc.id}`);
    } catch (err: any) {
      toast.error(err.message || "Error opening Acceptance Report");
      setOpeningReport(false);
    }
  };

  // Row selection helpers
  const toggleRowSelection = (item: DeliveryItemRow) => {
    if (item.remaining <= 0) return;
    setSelectedIds((prev) => {
      const next = { ...prev };
      if (next[item.id]) {
        delete next[item.id];
      } else {
        next[item.id] = true;
      }
      return next;
    });
  };

  const selectableOnPage = useMemo(
    () => (data?.items || []).filter((i) => i.remaining > 0),
    [data]
  );

  const allPageSelected =
    selectableOnPage.length > 0 && selectableOnPage.every((i) => selectedIds[i.id]);

  const toggleSelectAllOnPage = () => {
    setSelectedIds((prev) => {
      const next = { ...prev };
      if (allPageSelected) {
        for (const it of selectableOnPage) delete next[it.id];
      } else {
        for (const it of selectableOnPage) next[it.id] = true;
      }
      return next;
    });
  };

  const handleQtyChange = (item: DeliveryItemRow, rawValue: string) => {
    setReceiveInputs((prev) => ({ ...prev, [item.id]: rawValue }));
    const err = validateQtyInput(rawValue, item.remaining);
    const num = Number(rawValue);
    if (!err && rawValue !== "" && num > 0) {
      setSelectedIds((prev) => ({ ...prev, [item.id]: true }));
    }
  };

  const handleFillMax = (item: DeliveryItemRow) => {
    setReceiveInputs((prev) => ({ ...prev, [item.id]: String(item.remaining) }));
    setSelectedIds((prev) => ({ ...prev, [item.id]: true }));
  };

  const handleFillAllRemaining = () => {
    const nextInputs = { ...receiveInputs };
    Object.keys(selectedIds).forEach((id) => {
      if (selectedIds[id] && itemMetaCache[id]) {
        nextInputs[id] = String(itemMetaCache[id].remaining);
      }
    });
    setReceiveInputs(nextInputs);
  };

  const handleClearSelection = () => {
    setSelectedIds({});
  };

  // Batch summary & validation
  const selectedList = useMemo(
    () => Object.keys(selectedIds).filter((id) => selectedIds[id]),
    [selectedIds]
  );

  const batchSummary = useMemo(() => {
    let totalUnits = 0;
    let validLinesCount = 0;
    let hasInvalidInput = false;

    for (const id of selectedList) {
      const raw = receiveInputs[id] ?? "";
      const rem = itemMetaCache[id]?.remaining ?? Infinity;
      const err = validateQtyInput(raw, rem);
      if (err) {
        hasInvalidInput = true;
      } else if (raw !== "" && Number(raw) > 0) {
        totalUnits += Number(raw);
        validLinesCount++;
      }
    }

    const todayYMD = getTodayYMD();
    const isDateValid = Boolean(batchDate) && batchDate <= todayYMD;
    const canSubmit =
      selectedList.length > 0 &&
      validLinesCount > 0 &&
      !hasInvalidInput &&
      !savingBatch;

    return { totalUnits, validLinesCount, hasInvalidInput, isDateValid, canSubmit };
  }, [selectedList, receiveInputs, itemMetaCache, batchDate, savingBatch]);

  const handleSaveBatch = async () => {
    setBatchSubmitAttempted(true);
    if (!batchSummary.canSubmit) return;
    if (!batchSummary.isDateValid) {
      toast.error("Please enter a valid delivery date (not in the future)");
      document.getElementById("batch-delivery-date")?.focus();
      return;
    }
    setSavingBatch(true);
    try {
      const lines = selectedList
        .map((id) => ({
          poLineItemId: id,
          qty: Number(receiveInputs[id] || 0),
        }))
        .filter((l) => l.qty > 0);

      const res = await fetch(`/api/purchase-orders/${poId}/deliveries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliveryDate: batchDate,
          items: lines,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to record delivery");
      }

      toast.success(`Recorded delivery (${batchSummary.totalUnits} units)`);
      setSelectedIds({});
      setReceiveInputs({});
      setBatchSubmitAttempted(false);
      await fetchHubData();

      if (json.allDelivered && data?.po.status !== "COMPLETED") {
        setShowCompleteConfirm(true);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to save delivery");
    } finally {
      setSavingBatch(false);
    }
  };

  const handleConfirmMarkCompleted = async () => {
    setMarkingComplete(true);
    try {
      const res = await fetch(`/api/purchase-orders/${poId}/deliveries`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markCompleted: true }),
      });
      if (!res.ok) throw new Error("Failed to mark PO as completed");
      toast.success("Purchase Order marked as completed");
      setShowCompleteConfirm(false);
      await fetchHubData();
    } catch (err: any) {
      toast.error(err.message || "Failed to update PO");
    } finally {
      setMarkingComplete(false);
    }
  };

  const handleClearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setStatusFilter("all");
    setDateFilter("all");
    setPage(1);
  };

  const handleReceiveKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    idxInPage: number
  ) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const items = data?.items || [];
    for (let nextIdx = idxInPage + 1; nextIdx < items.length; nextIdx++) {
      const nextItem = items[nextIdx];
      if (nextItem.remaining > 0 && inputRefs.current[nextItem.id]) {
        inputRefs.current[nextItem.id]?.focus();
        inputRefs.current[nextItem.id]?.select();
        return;
      }
    }
  };

  if (loading) return <LoaderWave variant="page" label="Loading delivery hub..." />;
  if (!data) {
    return (
      <div className="p-8 text-center text-slate-600">
        Purchase Order not found.
      </div>
    );
  }

  const { po, summary, items, pagination, availableDates, deliveriesSidebar, allDeliveriesTotal, deliveriesByDate, datesPagination } = data;
  const hasActiveFilters =
    Boolean(debouncedSearch) || statusFilter !== "all" || dateFilter !== "all";

  const statusChipStyles =
    po.derivedStatus === "Delivered"
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : po.derivedStatus === "Partially delivered"
        ? "bg-amber-50 text-amber-800 border-amber-200"
        : "bg-slate-100 text-slate-700 border-slate-200";

  const sidebarCards = showAllSidebarDates ? deliveriesByDate : deliveriesSidebar;
  const remainingSidebarDates = Math.max(0, allDeliveriesTotal - 3);

  const startRow = pagination.totalFiltered === 0 ? 0 : (pagination.page - 1) * pagination.pageSize + 1;
  const endRow = Math.min(pagination.page * pagination.pageSize, pagination.totalFiltered);

  return (
    <div className="w-full space-y-4 pb-12">
      {/* 1. Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/acceptances"
            aria-label="Back to Acceptance & Inspection list"
            className="w-9 h-9 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:text-slate-900 hover:border-slate-300 shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e2d4a]"
          >
            <ArrowLeft size={17} />
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              PO No. {po.poNumber || "Pending"}
            </h1>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusChipStyles}`}
            >
              {po.derivedStatus}
            </span>
          </div>
        </div>

        <Button
          variant="secondary"
          icon={openingReport ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />}
          disabled={openingReport}
          onClick={handlePrintAcceptanceReport}
        >
          Print Acceptance Report
        </Button>
      </div>

      {/* 2. Summary Strip (one slim white card) */}
      <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-x-8 gap-y-2.5">
        <div className="flex-1 min-w-[240px] max-w-[440px]">
          <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
            <span>
              <strong className="text-slate-900 font-bold">
                {summary.totalReceivedUnits.toLocaleString()}
              </strong>{" "}
              of {summary.totalOrderedUnits.toLocaleString()} units received ·{" "}
              <strong className="text-slate-900 font-bold">{summary.overallPercent}%</strong>
            </span>
          </div>
          <div
            className="w-full bg-slate-100 rounded-full h-2 overflow-hidden"
            role="progressbar"
            aria-valuenow={summary.overallPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Overall delivery progress"
          >
            <div
              className="h-2 rounded-full transition-all duration-300 bg-emerald-700"
              style={{ width: `${summary.overallPercent}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600">
          <div>
            <strong className="text-slate-900 font-bold text-sm">{summary.completeCount}</strong>{" "}
            <span>/ {summary.totalItems} items complete</span>
          </div>
          <div>
            <strong className="text-slate-900 font-bold text-sm">{summary.partialCount}</strong>{" "}
            <span>partial</span>
          </div>
          <div>
            <strong className="text-slate-900 font-bold text-sm">{summary.pendingCount}</strong>{" "}
            <span>pending</span>
          </div>
          <div>
            <strong className="text-slate-900 font-bold text-sm">
              {summary.deliveryDatesCount}
            </strong>{" "}
            <span>delivery dates</span>
          </div>
        </div>
      </div>

      {/* Empty state banner when no deliveries recorded yet */}
      {summary.deliveriesCount === 0 && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs font-medium text-slate-700 flex items-center gap-2.5">
          <Truck size={15} className="text-slate-500 shrink-0" />
          <span>No deliveries recorded yet. Select items and record the first delivery.</span>
        </div>
      )}

      {/* 3. Two Columns Below */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Left Column (flexible width) */}
        <div className="flex-1 min-w-0 w-full space-y-3">
          {/* Toolbar */}
          <div className="bg-white rounded-xl border border-slate-200/90 p-3 shadow-2xs space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Segmented Toggle */}
              <div
                role="tablist"
                aria-label="View mode"
                className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200/80"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === "items"}
                  onClick={() => setView("items")}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e2d4a] ${
                    view === "items"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  By item · {summary.totalItems}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === "dates"}
                  onClick={() => setView("dates")}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e2d4a] ${
                    view === "dates"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  By date · {summary.deliveryDatesCount}
                </button>
              </div>

              {/* Search Input */}
              <div className="relative flex-1 min-w-[200px]">
                <label htmlFor="delivery-item-search" className="sr-only">
                  Search item name or description
                </label>
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  id="delivery-item-search"
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search item name or description…"
                  className="w-full h-9 pl-8 pr-8 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-500 outline-none focus-visible:ring-2 focus-visible:ring-[#1e2d4a] focus-visible:border-[#1e2d4a]"
                />
                {searchInput && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchInput("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 p-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e2d4a]"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {/* Sort Select */}
              <div className="flex items-center gap-1.5">
                <label htmlFor="delivery-sort" className="text-xs font-medium text-slate-600">
                  Sort:
                </label>
                <div className="w-[185px]">
                  <CustomSelect
                    id="delivery-sort"
                    size="sm"
                    searchable={false}
                    value={sortBy}
                    onChange={(val) => {
                      setSortBy(val);
                      setPage(1);
                    }}
                    options={[
                      { value: "item_no", label: "Item no." },
                      { value: "remaining_desc", label: "Remaining (high to low)" },
                      { value: "last_delivered", label: "Last delivered" },
                    ]}
                  />
                </div>
              </div>
            </div>

            {/* Filter Chips + Date Filter */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: "all", label: "All", count: summary.totalItems },
                  { key: "pending", label: "Pending", count: summary.pendingCount },
                  { key: "partial", label: "Partial", count: summary.partialCount },
                  { key: "delivered", label: "Delivered", count: summary.completeCount },
                ].map((chip) => {
                  const active = statusFilter === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => {
                        setStatusFilter(chip.key);
                        setPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e2d4a] ${
                        active
                          ? "bg-[#1e2d4a] text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {chip.label} · {chip.count}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="delivery-date-filter" className="sr-only">
                  Filter by delivery date
                </label>
                <Calendar size={13} className="text-slate-500" />
                <div className="w-[145px]">
                  <CustomSelect
                    id="delivery-date-filter"
                    size="sm"
                    searchable={false}
                    value={dateFilter}
                    onChange={(val) => {
                      setDateFilter(val);
                      setPage(1);
                    }}
                    options={[
                      { value: "all", label: "Any date" },
                      ...availableDates.map((d) => ({
                        value: d,
                        label: formatShortDate(d),
                      })),
                    ]}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Batch Bar (solid dark emerald green, shown when >= 1 row checked) */}
          {selectedList.length > 0 && view === "items" && (
            <div
              role="region"
              aria-label="Batch delivery entry"
              className="bg-emerald-800 text-white rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-sm"
            >
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-white">
                  {selectedList.length} {selectedList.length === 1 ? "item" : "items"} selected ·{" "}
                  {batchSummary.totalUnits.toLocaleString()} units
                </span>
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="text-xs font-medium text-emerald-100 underline hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded"
                >
                  Clear
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="batch-delivery-date"
                    className="text-xs font-medium text-emerald-100 whitespace-nowrap"
                  >
                    Date
                  </label>
                  <input
                    id="batch-delivery-date"
                    type="date"
                    max={getTodayYMD()}
                    value={batchDate}
                    onChange={(e) => setBatchDate(e.target.value)}
                    className={`h-8 px-2.5 rounded-lg border bg-white text-xs font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      batchSubmitAttempted && !batchSummary.isDateValid ? "border-red-400" : "border-emerald-700"
                    }`}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleFillAllRemaining}
                  className="h-8 px-3 rounded-lg border border-emerald-500/80 bg-emerald-700 hover:bg-emerald-600 text-xs font-semibold text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  Fill all remaining
                </button>

                <button
                  type="button"
                  disabled={!batchSummary.canSubmit}
                  onClick={handleSaveBatch}
                  className="h-8 px-3.5 rounded-lg bg-white hover:bg-emerald-50 disabled:opacity-50 disabled:pointer-events-none text-xs font-bold text-emerald-900 inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {savingBatch && <Loader2 size={13} className="animate-spin" />}
                  Save {batchSummary.validLinesCount}{" "}
                  {batchSummary.validLinesCount === 1 ? "delivery" : "deliveries"}
                </button>
              </div>
            </div>
          )}

          {/* Main Area: By Item Table OR By Date Full List */}
          {view === "items" ? (
            <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto max-h-[640px]">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                    <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      <th className="py-2.5 px-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={toggleSelectAllOnPage}
                          disabled={selectableOnPage.length === 0}
                          aria-label="Select all receivable items on this page"
                          className="w-4 h-4 rounded border-slate-300 text-[#1e2d4a] focus-visible:ring-2 focus-visible:ring-[#1e2d4a] cursor-pointer"
                        />
                      </th>
                      <th className="py-2.5 px-2 w-12 text-right">#</th>
                      <th className="py-2.5 px-3 min-w-[200px]">Item</th>
                      <th className="py-2.5 px-3 w-20 text-right">Ordered</th>
                      <th className="py-2.5 px-3 w-20 text-right">Received</th>
                      <th className="py-2.5 px-3 w-16 text-right">Left</th>
                      <th className="py-2.5 px-3 w-36 text-right">Receive now</th>
                      <th className="py-2.5 px-3 w-28 text-right">Last delivered</th>
                      <th className="py-2.5 px-3 w-28">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-10 text-center text-slate-600">
                          <p className="font-medium">No items match the current search or filters.</p>
                          {hasActiveFilters && (
                            <button
                              type="button"
                              onClick={handleClearFilters}
                              className="mt-2 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e2d4a]"
                            >
                              Clear filters
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      items.map((item, idxInPage) => {
                        const isComplete = item.remaining <= 0;
                        const isChecked = Boolean(selectedIds[item.id]);
                        const rawVal = receiveInputs[item.id] ?? "";
                        const qtyError = validateQtyInput(rawVal, item.remaining);
                        const cleanName = stripFormatting(item.description);

                        return (
                          <tr
                            key={item.id}
                            className={`h-[46px] transition-colors ${
                              isChecked ? "bg-emerald-50/50" : "hover:bg-slate-50/80"
                            }`}
                          >
                            <td className="px-3 text-center">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                disabled={isComplete}
                                onChange={() => toggleRowSelection(item)}
                                aria-label={`Select item ${item.itemNo}: ${cleanName}`}
                                className="w-4 h-4 rounded border-slate-300 text-[#1e2d4a] focus-visible:ring-2 focus-visible:ring-[#1e2d4a] disabled:opacity-35 cursor-pointer"
                              />
                            </td>

                            <td className="px-2 text-right font-mono font-semibold text-slate-600">
                              {item.itemNo}
                            </td>

                            <td className="px-3 max-w-[280px]">
                              <div className="flex items-baseline gap-1.5 truncate">
                                <span className="font-bold text-slate-900 truncate" title={cleanName}>
                                  {cleanName}
                                </span>
                                <span className="text-[11px] text-slate-500 shrink-0">
                                  · {item.unit}
                                </span>
                              </div>
                            </td>

                            <td className="px-3 text-right font-semibold text-slate-800 tabular-nums">
                              {item.ordered}
                            </td>

                            <td className="px-3 text-right font-semibold text-slate-800 tabular-nums">
                              {item.received}
                            </td>

                            <td className="px-3 text-right font-semibold text-slate-800 tabular-nums">
                              {item.remaining}
                            </td>

                            <td className="px-3 text-right">
                              {isComplete ? (
                                <span className="text-xs font-semibold text-emerald-700">
                                  Complete
                                </span>
                              ) : (
                                <div className="inline-flex flex-col items-end">
                                  <div className="inline-flex items-center gap-1">
                                    <label
                                      htmlFor={`receive-${item.id}`}
                                      className="sr-only"
                                    >
                                      Receive now quantity for {cleanName}
                                    </label>
                                    <input
                                      id={`receive-${item.id}`}
                                      ref={(el) => {
                                        inputRefs.current[item.id] = el;
                                      }}
                                      type="number"
                                      min={0}
                                      max={item.remaining}
                                      step={1}
                                      value={rawVal}
                                      onChange={(e) => handleQtyChange(item, e.target.value)}
                                      onKeyDown={(e) => handleReceiveKeyDown(e, idxInPage)}
                                      placeholder="0"
                                      aria-invalid={Boolean(qtyError)}
                                      className={`w-16 h-7 px-1.5 text-right text-xs font-semibold rounded border bg-white text-slate-900 outline-none focus-visible:ring-2 ${
                                        qtyError
                                          ? "border-red-500 focus-visible:ring-red-500"
                                          : "border-slate-300 focus-visible:ring-[#1e2d4a]"
                                      }`}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleFillMax(item)}
                                      aria-label={`Fill max remaining (${item.remaining}) for ${cleanName}`}
                                      className="h-7 px-2 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e2d4a]"
                                    >
                                      Max
                                    </button>
                                  </div>
                                  {qtyError && (
                                    <span className="text-[10px] font-medium text-red-700 mt-0.5">
                                      {qtyError}
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>

                            <td className="px-3 text-right text-slate-600 whitespace-nowrap">
                              {formatShortDate(item.lastDelivered)}
                            </td>

                            <td className="px-3 whitespace-nowrap">
                              {item.status === "delivered" ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  Delivered
                                </span>
                              ) : item.status === "partial" ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                  Partial
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                                  Pending
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <div className="flex items-center gap-4">
                  <span>
                    Showing{" "}
                    <strong className="text-slate-900">
                      {startRow}–{endRow}
                    </strong>{" "}
                    of <strong className="text-slate-900">{pagination.totalFiltered}</strong>
                    {fetching && <span className="ml-2 text-slate-500">Updating…</span>}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <label htmlFor="delivery-page-size" className="text-slate-600">
                      Rows:
                    </label>
                    <div className="w-[72px]">
                      <CustomSelect
                        id="delivery-page-size"
                        size="sm"
                        searchable={false}
                        value={String(pageSize)}
                        onChange={(val) => {
                          setPageSize(Number(val));
                          setPage(1);
                        }}
                        options={[
                          { value: "25", label: "25" },
                          { value: "50", label: "50" },
                          { value: "100", label: "100" },
                        ]}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e2d4a]"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <span className="px-2 font-semibold text-slate-800">
                    Page {pagination.page} of {pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    aria-label="Next page"
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e2d4a]"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* By Date Full List View */
            <div className="space-y-3">
              {deliveriesByDate.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-600">
                  No deliveries recorded yet. Switch to &ldquo;By item&rdquo; to record the first delivery.
                </div>
              ) : (
                <>
                  {deliveriesByDate.map((card) => {
                    const shownLimit = expandedDateCardItems[card.id] || 20;
                    const visibleItems = card.items.slice(0, shownLimit);
                    const hasMoreItems = card.items.length > shownLimit;

                    return (
                      <div
                        key={card.id}
                        className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-bold text-slate-900">
                                {formatShortDate(card.deliveryDate)}
                              </h3>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                                {card.totalUnits.toLocaleString()} units
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {card.itemCount} {card.itemCount === 1 ? "item" : "items"}
                              {card.receivedBy ? ` · ${card.receivedBy}` : ""}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setDateFilter(card.deliveryDate);
                              setView("items");
                              setPage(1);
                            }}
                            className="text-xs font-semibold text-[#1e2d4a] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e2d4a] rounded px-1"
                          >
                            Filter table →
                          </button>
                        </div>

                        <div className="divide-y divide-slate-100 border-t border-slate-100">
                          {visibleItems.map((li) => (
                            <div
                              key={li.id}
                              className="py-1.5 flex items-center justify-between gap-3 text-xs"
                            >
                              <span className="text-slate-800 font-medium truncate">
                                {stripFormatting(li.description)}
                              </span>
                              <span className="font-bold text-slate-900 whitespace-nowrap tabular-nums">
                                {li.qty} {li.unit}
                              </span>
                            </div>
                          ))}
                        </div>

                        {hasMoreItems && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDateCardItems((prev) => ({
                                ...prev,
                                [card.id]: shownLimit + 25,
                              }))
                            }
                            className="text-xs font-semibold text-[#1e2d4a] hover:underline cursor-pointer"
                          >
                            Show more items ({card.items.length - shownLimit} remaining)
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {datesPagination.totalPages > 1 && (
                    <div className="flex items-center justify-between bg-white rounded-xl border border-slate-200 px-4 py-2.5 text-xs text-slate-600">
                      <span>
                        Page {datesPagination.page} of {datesPagination.totalPages} (
                        {datesPagination.totalDeliveries} deliveries)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={datesPagination.page <= 1}
                          onClick={() => setDatesPage((p) => Math.max(1, p - 1))}
                          aria-label="Previous delivery dates page"
                          className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                        >
                          <ChevronLeft size={15} />
                        </button>
                        <button
                          type="button"
                          disabled={datesPagination.page >= datesPagination.totalPages}
                          onClick={() =>
                            setDatesPage((p) => Math.min(datesPagination.totalPages, p + 1))
                          }
                          aria-label="Next delivery dates page"
                          className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                        >
                          <ChevronRight size={15} />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Right Column (fixed width 330px): Deliveries by date */}
        <aside className="w-full lg:w-[330px] shrink-0 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 px-0.5">
            Deliveries by date
          </h2>

          {/* Expected delivery dashed card */}
          <div className="rounded-xl border border-dashed border-slate-300 bg-white/80 p-3.5">
            <div className="text-xs font-bold text-slate-900">
              {po.deliveryDate ? `${formatShortDate(po.deliveryDate)} · Expected` : "Expected · TBD"}
            </div>
            <div className="text-xs text-slate-600 mt-0.5">
              {summary.remainingItemsCount}{" "}
              {summary.remainingItemsCount === 1 ? "item" : "items"} still to arrive ·{" "}
              {summary.remainingUnitsCount.toLocaleString()} units
            </div>
          </div>

          {/* Date cards */}
          {sidebarCards.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-4 text-xs text-slate-600">
              No deliveries recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {sidebarCards.map((card) => {
                const isExpanded = Boolean(expandedSidebarCards[card.id]);
                const visibleItems = isExpanded ? card.items : card.items.slice(0, 3);

                return (
                  <div
                    key={card.id}
                    className="bg-white rounded-xl border border-slate-200/90 p-3.5 shadow-2xs space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        {formatShortDate(card.deliveryDate)}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">
                        {card.totalUnits.toLocaleString()} units
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500">
                      {card.itemCount} {card.itemCount === 1 ? "item" : "items"}
                      {card.receivedBy ? ` · ${card.receivedBy}` : ""}
                    </div>

                    <div className="divide-y divide-slate-100 border-t border-slate-100">
                      {visibleItems.map((li) => (
                        <div
                          key={li.id}
                          className="py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="text-slate-700 truncate">
                            {stripFormatting(li.description)}
                          </span>
                          <span className="font-bold text-slate-900 shrink-0 tabular-nums">
                            {li.qty}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px] font-semibold">
                      {card.items.length > 3 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSidebarCards((prev) => ({
                              ...prev,
                              [card.id]: !prev[card.id],
                            }))
                          }
                          className="text-[#1e2d4a] hover:underline cursor-pointer"
                        >
                          {isExpanded
                            ? "Show top 3"
                            : `View all ${card.items.length} items`}
                        </button>
                      ) : (
                        <span />
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setDateFilter(card.deliveryDate);
                          setView("items");
                          setPage(1);
                        }}
                        className="text-[#1e2d4a] hover:underline cursor-pointer"
                      >
                        Filter table →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {remainingSidebarDates > 0 && !showAllSidebarDates && (
            <button
              type="button"
              onClick={() => setShowAllSidebarDates(true)}
              className="w-full py-1 text-left text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {remainingSidebarDates} earlier{" "}
              {remainingSidebarDates === 1 ? "date" : "dates"} ·{" "}
              <span className="text-[#1e2d4a] underline">Show all</span>
            </button>
          )}
        </aside>
      </div>

      {/* Confirm PO Completed Dialog */}
      <ConfirmModal
        isOpen={showCompleteConfirm}
        onClose={() => setShowCompleteConfirm(false)}
        onConfirm={handleConfirmMarkCompleted}
        title="Mark PO as Completed"
        message="All items delivered. Mark PO as completed?"
        confirmText="Mark Completed"
        cancelText="Not yet"
        variant="default"
        isLoading={markingComplete}
      />
    </div>
  );
}
