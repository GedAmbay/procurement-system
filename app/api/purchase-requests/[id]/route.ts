import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { purchaseRequestSchema } from "@/lib/zod-schemas";
import { requireRole } from "@/lib/auth-utils";
import { normalizePrNumber, deriveRfqNumber, fiscalYearFromPrNumber } from "@/lib/utils";
import { syncAllRfqsForPr } from "@/lib/rfq-status";
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const roleCheck = await requireRole(["ANY"]);
  if (!roleCheck.authorized) return roleCheck.response;

  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;

  try {
    const pr = await prisma.purchaseRequest.findUnique({
      where: { id },
      include: {
        office: true,
        requestedBy: { select: { id: true, name: true, role: true } },
        requestedBySignatory: true,
        fundSource: true,
        lineItems: { orderBy: { sortOrder: "asc" }, include: { item: true } },
        calendarEvents: { orderBy: { eventDate: "asc" } },
      },
    });

    if (!pr) return NextResponse.json({ error: "PR not found" }, { status: 404 });

    const lastLog = await prisma.documentAuditLog.findFirst({
      where: {
        documentId: id,
        action: { in: ["SAVE", "UPDATE", "CREATE"] },
      },
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true } } },
    });
    const lastSavedBy = lastLog?.user?.name || pr.requestedBy?.name || null;

    return NextResponse.json({ ...pr, lastSavedBy });
  } catch (error) {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const roleCheck = await requireRole(["ADMIN", "BAC_SECRETARIAT", "END_USER"]);
  if (!roleCheck.authorized) return roleCheck.response;

  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const user = session.user as any;

  const { id } = await context.params;

  try {
    const pr = await prisma.purchaseRequest.findUnique({ where: { id } });
    if (!pr) return NextResponse.json({ error: "PR not found" }, { status: 404 });

    const body = await req.json();

    if (body.action === "ASSIGN_FUND_SOURCE") {
      const fundSourceName =
        typeof body.fundSourceName === "string" ? body.fundSourceName.trim() : "";

      let fundSource = null;
      if (fundSourceName) {
        fundSource = await prisma.fundSource.findFirst({
          where: { name: { equals: fundSourceName, mode: "insensitive" } },
        });
        if (!fundSource) {
          const slug = fundSourceName
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
            .slice(0, 20);
          const uniqueCode = `${slug || "FUND"}-${Date.now().toString().slice(-4)}`;
          fundSource = await prisma.fundSource.create({
            data: {
              name: fundSourceName,
              code: uniqueCode,
              fiscalYear: pr.fiscalYear,
            },
          });
        }
      }

      const updatedPr = await prisma.purchaseRequest.update({
        where: { id },
        data: { fundSourceId: fundSource ? fundSource.id : null },
        include: { fundSource: true },
      });

      if (user?.id) {
        await prisma.documentAuditLog.create({
          data: {
            documentType: "PR",
            documentId: id,
            action: "UPDATE",
            userId: user.id,
            notes: fundSource
              ? `Assigned fund source: ${fundSource.name}`
              : "Cleared fund source",
          },
        });
      }

      return NextResponse.json(updatedPr);
    }

    // Full update is allowed indefinitely (unlocked in UI)

    const parseResult = purchaseRequestSchema.safeParse(body);
    if (!parseResult.success) {
      const firstIssue = parseResult.error.issues[0];
      const fieldPath = firstIssue?.path.join(".") || "data";
      const errorMsg = firstIssue?.message || `Invalid data for ${fieldPath}`;
      console.warn("PR patch validation failed:", errorMsg, parseResult.error.format());
      return NextResponse.json({ error: errorMsg, details: parseResult.error.format() }, { status: 400 });
    }

    const { officeId, purpose, requestedBySignatoryId, cashAvailabilityName, cashAvailabilityDesignation, approvedByName, approvedByDesignation, fundSourceId, chargeToAccount, isDirectAcquisition, requestType, lineItems } = parseResult.data;
    const newPrNumber = parseResult.data.prNumber ? normalizePrNumber(parseResult.data.prNumber) : (parseResult.data.prNumber === null ? null : pr.prNumber);
    const newFiscalYear = parseResult.data.fiscalYear || (newPrNumber ? fiscalYearFromPrNumber(newPrNumber) : null) || pr.fiscalYear;

    if (newPrNumber && newPrNumber !== pr.prNumber) {
      const existing = await prisma.purchaseRequest.findUnique({ where: { prNumber: newPrNumber } });
      if (existing && existing.id !== id) {
        return NextResponse.json({ error: "PR Number already in use by another request" }, { status: 409 });
      }
    }

    const fundSource = fundSourceId ? await prisma.fundSource.findUnique({ where: { id: fundSourceId } }) : null;
    const newRfqNumber = newPrNumber ? deriveRfqNumber(newPrNumber, newFiscalYear, fundSource?.code) : null;

    const totalAmount = lineItems.reduce((sum: number, item: any) => sum + (item.quantity * item.unitCost), 0);

    const updatedPR = await prisma.$transaction(async (tx) => {
      // 0. Resolve valid audit user ID to prevent foreign key errors from stale sessions
      let auditUserId = user?.id;
      if (auditUserId) {
        const userExists = await tx.user.findUnique({ where: { id: auditUserId }, select: { id: true } });
        if (!userExists && user?.email) {
          const userByEmail = await tx.user.findUnique({ where: { email: user.email }, select: { id: true } });
          auditUserId = userByEmail?.id;
        }
      }

      // 1. Delete old line items
      await tx.prLineItem.deleteMany({ where: { prId: id } });

      // 2. Automatically synchronize orderType on any linked PurchaseOrder records
      await tx.purchaseOrder.updateMany({
        where: {
          OR: [
            { prId: id },
            { abstract: { rfq: { prId: id } } }
          ]
        },
        data: {
          orderType: requestType === "JOB" ? "JOB" : "PURCHASE",
          fiscalYear: newFiscalYear
        } as any
      });

      // 3. Update linked RFQs and Abstract if PR number or fiscal year changed
      await tx.rfq.updateMany({
        where: { prId: id },
        data: {
          rfqNumber: newRfqNumber,
          fiscalYear: newFiscalYear
        }
      });

      await (tx as any).abstractOfCanvass.updateMany({
        where: { rfq: { prId: id } },
        data: {
          abstractNumber: newPrNumber,
          fiscalYear: newFiscalYear
        }
      });

      // 4. Audit log if PR number changed
      if (newPrNumber !== pr.prNumber && auditUserId) {
        await tx.documentAuditLog.create({
          data: {
            documentType: "PURCHASE_REQUEST",
            documentId: id,
            action: "UPDATE_PR_NUMBER",
            userId: auditUserId,
            notes: `PR Number changed from ${pr.prNumber} to ${newPrNumber}`,
          }
        });
      }

      // 5. Update PR and create new line items
      const updated = await tx.purchaseRequest.update({
        where: { id },
        data: {
          prNumber: newPrNumber,
          fiscalYear: newFiscalYear,
          officeId,
          purpose,
          requestedBySignatoryId: requestedBySignatoryId || null,
          cashAvailabilityName: cashAvailabilityName || null,
          cashAvailabilityDesignation: cashAvailabilityDesignation || null,
          approvedByName: approvedByName || null,
          approvedByDesignation: approvedByDesignation || null,
          fundSourceId: fundSourceId || null,
          chargeToAccount,
          isDirectAcquisition,
          requestType: requestType || "PURCHASE",
          totalAmount,
          lineItems: {
            create: lineItems.map((item: any, idx: number) => ({
              itemId: item.itemId || null,
              description: item.description,
              unit: item.unit,
              quantity: Number(item.quantity),
              unitCost: Number(item.unitCost),
              totalCost: Number(item.quantity) * Number(item.unitCost),
              sortOrder: idx,
            })),
          },
        } as any,
        include: { lineItems: true },
      });

      // 6. Synchronize linked RFQs with updated PR line items
      await syncAllRfqsForPr(id, tx);

      if (auditUserId) {
        await tx.documentAuditLog.create({
          data: {
            documentType: "PURCHASE_REQUEST",
            documentId: id,
            action: "SAVE",
            userId: auditUserId,
            notes: "PR details and line items saved",
            metadata: JSON.stringify({ savedBy: user.name }),
          },
        });
      }

      return updated;
    });

    return NextResponse.json({ ...updatedPR, lastSavedBy: user.name || null });
  } catch (error) {
    console.error("PR Update Error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const roleCheck = await requireRole(["ADMIN", "BAC_SECRETARIAT", "END_USER"]);
  if (!roleCheck.authorized) return roleCheck.response;

  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;

  try {
    const pr = await prisma.purchaseRequest.findUnique({ where: { id } });
    if (!pr) return NextResponse.json({ error: "PR not found" }, { status: 404 });

    await prisma.$transaction(async (tx) => {
      await tx.calendarEvent.deleteMany({ where: { prId: id } });

      await tx.acceptance.deleteMany({
        where: {
          po: {
            OR: [{ prId: id }, { abstract: { rfq: { prId: id } } }],
          },
        },
      });

      await tx.purchaseOrder.deleteMany({
        where: {
          OR: [{ prId: id }, { abstract: { rfq: { prId: id } } }],
        },
      });

      await tx.abstractOfCanvass.deleteMany({
        where: { rfq: { prId: id } },
      });

      await tx.quotationLineItem.deleteMany({
        where: {
          OR: [
            { quotation: { rfq: { prId: id } } },
            { rfqLineItem: { rfq: { prId: id } } },
          ],
        },
      });

      await tx.rfq.deleteMany({ where: { prId: id } });

      await tx.purchaseRequest.delete({ where: { id } });
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("PR Delete Error:", error);
    const message = error instanceof Error ? error.message : "Failed to delete Purchase Request";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
