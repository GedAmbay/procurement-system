import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function toYMD(d: Date): string {
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: poId } = await params;
    const url = new URL(req.url);

    const search = (url.searchParams.get("search") || "").trim().toLowerCase();
    const statusFilter = url.searchParams.get("status") || "all";
    const sortBy = url.searchParams.get("sort") || "item_no";
    const dateFilter = url.searchParams.get("date") || "all";
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
    const rawPageSize = parseInt(url.searchParams.get("pageSize") || "50", 10) || 50;
    const pageSize = [25, 50, 100].includes(rawPageSize) ? rawPageSize : 50;
    const datesPage = Math.max(1, parseInt(url.searchParams.get("datesPage") || "1", 10) || 1);
    const datesPageSize = Math.max(1, parseInt(url.searchParams.get("datesPageSize") || "10", 10) || 10);

    const po = await prisma.purchaseOrder.findUnique({
      where: { id: poId },
      select: {
        id: true,
        poNumber: true,
        status: true,
        deliveryDate: true,
        totalAmount: true,
        acceptances: {
          select: { id: true },
          orderBy: { createdAt: "asc" },
          take: 1,
        },
      },
    });

    if (!po) {
      return NextResponse.json({ error: "Purchase Order not found" }, { status: 404 });
    }

    // Fetch main PO line items (quantity > 0) ordered by sortOrder
    const mainPoItems = await prisma.poLineItem.findMany({
      where: { poId, quantity: { gt: 0 } },
      select: {
        id: true,
        description: true,
        unit: true,
        quantity: true,
        sortOrder: true,
      },
      orderBy: { sortOrder: "asc" },
    });

    // Aggregate SUM(delivery_items.qty) grouped by poLineItemId
    const groupedSums = await prisma.deliveryItem.groupBy({
      by: ["poLineItemId"],
      where: { delivery: { poId } },
      _sum: { qty: true },
    });

    const receivedMap = new Map<string, number>();
    for (const g of groupedSums) {
      receivedMap.set(g.poLineItemId, Number(g._sum.qty || 0));
    }

    // Fetch deliveries for this PO (newest first) for date cards, last-delivered dates & date filtering
    const deliveries = await prisma.delivery.findMany({
      where: { poId },
      orderBy: [{ deliveryDate: "desc" }, { createdAt: "desc" }],
      include: {
        items: {
          include: {
            poLineItem: {
              select: {
                id: true,
                description: true,
                unit: true,
                sortOrder: true,
              },
            },
          },
        },
      },
    });

    // Map last delivered date per item and itemIds present on dateFilter
    const lastDeliveredMap = new Map<string, string>();
    const itemsOnFilteredDate = new Set<string>();
    const distinctDatesSet = new Set<string>();

    for (const del of deliveries) {
      const ymd = toYMD(del.deliveryDate);
      distinctDatesSet.add(ymd);
      for (const di of del.items) {
        if (!lastDeliveredMap.has(di.poLineItemId)) {
          lastDeliveredMap.set(di.poLineItemId, ymd);
        }
        if (dateFilter !== "all" && ymd === dateFilter) {
          itemsOnFilteredDate.add(di.poLineItemId);
        }
      }
    }

    // Compute per-item derived fields and global summary counts
    let totalOrderedUnits = 0;
    let totalReceivedUnits = 0;
    let completeCount = 0;
    let partialCount = 0;
    let pendingCount = 0;

    const enrichedItems = mainPoItems.map((item, idx) => {
      const ordered = Number(item.quantity) || 0;
      const received = receivedMap.get(item.id) || 0;
      const remaining = Math.max(0, ordered - received);
      const status: "pending" | "partial" | "delivered" =
        received <= 0 ? "pending" : received >= ordered ? "delivered" : "partial";

      totalOrderedUnits += ordered;
      totalReceivedUnits += Math.min(ordered, received);

      if (status === "delivered") completeCount++;
      else if (status === "partial") partialCount++;
      else pendingCount++;

      return {
        id: item.id,
        itemNo: idx + 1,
        description: item.description,
        unit: item.unit,
        ordered,
        received,
        remaining,
        lastDelivered: lastDeliveredMap.get(item.id) || null,
        status,
      };
    });

    const totalItems = enrichedItems.length;
    const overallPercent =
      totalOrderedUnits > 0
        ? Math.min(100, Math.round((totalReceivedUnits / totalOrderedUnits) * 100))
        : 0;

    const derivedStatus: "Pending" | "Partially delivered" | "Delivered" =
      totalItems > 0 && completeCount === totalItems
        ? "Delivered"
        : totalReceivedUnits > 0
          ? "Partially delivered"
          : "Pending";

    // Filter items on the server
    let filtered = enrichedItems;

    if (search) {
      filtered = filtered.filter((it) =>
        it.description.toLowerCase().includes(search)
      );
    }

    if (statusFilter !== "all") {
      filtered = filtered.filter((it) => it.status === statusFilter);
    }

    if (dateFilter !== "all") {
      filtered = filtered.filter((it) => itemsOnFilteredDate.has(it.id));
    }

    // Sort
    if (sortBy === "remaining_desc") {
      filtered = [...filtered].sort((a, b) => b.remaining - a.remaining || a.itemNo - b.itemNo);
    } else if (sortBy === "last_delivered") {
      filtered = [...filtered].sort((a, b) => {
        if (!a.lastDelivered && !b.lastDelivered) return a.itemNo - b.itemNo;
        if (!a.lastDelivered) return 1;
        if (!b.lastDelivered) return -1;
        return b.lastDelivered.localeCompare(a.lastDelivered) || a.itemNo - b.itemNo;
      });
    } else {
      filtered = [...filtered].sort((a, b) => a.itemNo - b.itemNo);
    }

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * pageSize;
    const paginatedItems = filtered.slice(startIdx, startIdx + pageSize);

    // Format deliveries by date (sorted items by qty desc)
    const formattedDeliveries = deliveries.map((del) => {
      const sortedLines = [...del.items]
        .sort((a, b) => b.qty - a.qty)
        .map((li) => ({
          id: li.id,
          poLineItemId: li.poLineItemId,
          description: li.poLineItem.description,
          unit: li.poLineItem.unit,
          qty: li.qty,
        }));
      const totalUnits = sortedLines.reduce((acc, l) => acc + l.qty, 0);
      return {
        id: del.id,
        deliveryDate: toYMD(del.deliveryDate),
        drNo: del.drNo,
        receivedBy: del.receivedBy || null,
        remarks: del.remarks || null,
        totalUnits,
        itemCount: sortedLines.length,
        items: sortedLines,
      };
    });

    const totalDeliveriesCount = formattedDeliveries.length;
    const datesTotalPages = Math.max(1, Math.ceil(totalDeliveriesCount / datesPageSize));
    const safeDatesPage = Math.min(datesPage, datesTotalPages);
    const datesStartIdx = (safeDatesPage - 1) * datesPageSize;
    const paginatedDeliveries = formattedDeliveries.slice(
      datesStartIdx,
      datesStartIdx + datesPageSize
    );

    return NextResponse.json({
      po: {
        id: po.id,
        poNumber: po.poNumber,
        status: po.status,
        derivedStatus,
        deliveryDate: po.deliveryDate ? toYMD(po.deliveryDate) : null,
        acceptanceId: po.acceptances[0]?.id || null,
      },
      summary: {
        totalOrderedUnits,
        totalReceivedUnits,
        overallPercent,
        totalItems,
        completeCount,
        partialCount,
        pendingCount,
        deliveryDatesCount: distinctDatesSet.size,
        deliveriesCount: totalDeliveriesCount,
        remainingItemsCount: totalItems - completeCount,
        remainingUnitsCount: Math.max(0, totalOrderedUnits - totalReceivedUnits),
      },
      items: paginatedItems,
      pagination: {
        page: safePage,
        pageSize,
        totalFiltered,
        totalPages,
      },
      availableDates: Array.from(distinctDatesSet),
      deliveriesSidebar: formattedDeliveries.slice(0, 3),
      allDeliveriesTotal: totalDeliveriesCount,
      deliveriesByDate: paginatedDeliveries,
      datesPagination: {
        page: safeDatesPage,
        pageSize: datesPageSize,
        totalDeliveries: totalDeliveriesCount,
        totalPages: datesTotalPages,
      },
    });
  } catch (error: any) {
    console.error("GET PO Deliveries error:", error);
    return NextResponse.json({ error: error.message || "Failed to load deliveries" }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: poId } = await params;
    const body = await req.json();
    const { deliveryDate, drNo, receivedBy, remarks, items } = body;

    if (!deliveryDate || typeof deliveryDate !== "string") {
      return NextResponse.json({ error: "Delivery date is required" }, { status: 400 });
    }
    const parsedDate = new Date(`${deliveryDate}T00:00:00.000Z`);
    if (isNaN(parsedDate.getTime())) {
      return NextResponse.json({ error: "Invalid delivery date" }, { status: 400 });
    }

    const today = new Date();
    const todayYMD = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
      today.getDate()
    ).padStart(2, "0")}`;
    if (deliveryDate > todayYMD) {
      return NextResponse.json(
        { error: "Delivery date cannot be in the future" },
        { status: 400 }
      );
    }

    const trimmedDrNo = typeof drNo === "string" && drNo.trim() ? drNo.trim() : null;

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "At least one item quantity is required" }, { status: 400 });
    }

    const validLines: { poLineItemId: string; qty: number }[] = [];
    for (const line of items) {
      const qty = Number(line.qty);
      if (!line.poLineItemId || !Number.isInteger(qty) || qty <= 0) {
        return NextResponse.json(
          { error: "All delivered quantities must be positive whole numbers" },
          { status: 400 }
        );
      }
      validLines.push({ poLineItemId: line.poLineItemId, qty });
    }

    const result = await prisma.$transaction(async (tx) => {
      const poLineItems = await tx.poLineItem.findMany({
        where: { poId, quantity: { gt: 0 } },
        select: { id: true, quantity: true },
      });

      const poItemMap = new Map(poLineItems.map((i) => [i.id, Number(i.quantity)]));

      const existingSums = await tx.deliveryItem.groupBy({
        by: ["poLineItemId"],
        where: { delivery: { poId } },
        _sum: { qty: true },
      });
      const receivedMap = new Map(
        existingSums.map((g) => [g.poLineItemId, Number(g._sum.qty || 0)])
      );

      for (const line of validLines) {
        const ordered = poItemMap.get(line.poLineItemId);
        if (ordered === undefined) {
          throw new Error("One or more selected items do not belong to this Purchase Order");
        }
        const alreadyReceived = receivedMap.get(line.poLineItemId) || 0;
        const remaining = Math.max(0, ordered - alreadyReceived);
        if (line.qty > remaining) {
          throw new Error(`Quantity ${line.qty} exceeds remaining amount (${remaining})`);
        }
        receivedMap.set(line.poLineItemId, alreadyReceived + line.qty);
      }

      const delivery = await tx.delivery.create({
        data: {
          poId,
          deliveryDate: parsedDate,
          drNo: trimmedDrNo,
          receivedBy: typeof receivedBy === "string" && receivedBy.trim() ? receivedBy.trim() : null,
          remarks: typeof remarks === "string" && remarks.trim() ? remarks.trim() : null,
          items: {
            create: validLines.map((l) => ({
              poLineItemId: l.poLineItemId,
              qty: l.qty,
            })),
          },
        },
        include: { items: true },
      });

      let allDelivered = poLineItems.length > 0;
      let anyDelivered = false;
      for (const item of poLineItems) {
        const totalRec = receivedMap.get(item.id) || 0;
        if (totalRec > 0) anyDelivered = true;
        if (totalRec < Number(item.quantity)) allDelivered = false;
      }

      if (anyDelivered && !allDelivered) {
        await tx.purchaseOrder.update({
          where: { id: poId },
          data: { status: "PARTIALLY_DELIVERED" },
        });
      }

      return { delivery, allDelivered };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error: any) {
    console.error("POST PO Delivery error:", error);
    const status = error.message?.includes("exceeds remaining") ? 400 : 500;
    return NextResponse.json({ error: error.message || "Failed to record delivery" }, { status });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: poId } = await params;
    const body = await req.json();
    if (body.markCompleted) {
      await prisma.purchaseOrder.update({
        where: { id: poId },
        data: { status: "COMPLETED" },
      });
      await prisma.acceptance.updateMany({
        where: { poId },
        data: { status: "COMPLETED" },
      });
    }
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to update PO status" }, { status: 500 });
  }
}
