import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { requireRole } from "@/lib/auth-utils";
import { syncRfqStatus, syncRfqItemsWithPr } from "@/lib/rfq-status";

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
    try {
      // Synchronize RFQ status with supplier quotations progress
      await syncRfqStatus(id);
    } catch (statusErr) {
      console.warn("syncRfqStatus warning:", statusErr);
    }

    let rfq = await prisma.rfq.findUnique({
      where: { id },
      include: {
        pr: {
          include: {
            office: true,
            requestedBy: true,
            lineItems: { orderBy: { sortOrder: "asc" } },
          }
        },
        createdBy: true,
        signatory: true,
        abstract: {
          select: { id: true, abstractNumber: true, status: true }
        },
        lineItems: { orderBy: { sortOrder: "asc" } },
        quotations: {
          include: {
            supplier: true,
            lineItems: true,
          }
        },
      },
    });

    if (!rfq) return NextResponse.json({ error: "RFQ not found" }, { status: 404 });

    // If RFQ has no line items yet, populate once from PR
    if (!rfq.lineItems || rfq.lineItems.length === 0) {
      try {
        await syncRfqItemsWithPr(id);
        rfq = await prisma.rfq.findUnique({
          where: { id },
          include: {
            pr: {
              include: {
                office: true,
                requestedBy: true,
                lineItems: { orderBy: { sortOrder: "asc" } },
              }
            },
            createdBy: true,
            signatory: true,
            abstract: {
              select: { id: true, abstractNumber: true, status: true }
            },
            lineItems: { orderBy: { sortOrder: "asc" } },
            quotations: {
              include: {
                supplier: true,
                lineItems: true,
              }
            },
          },
        });
      } catch (syncErr) {
        console.warn("syncRfqItemsWithPr error:", syncErr);
      }
    }

    if (!rfq) return NextResponse.json({ error: "RFQ not found" }, { status: 404 });

    const lastLog = await prisma.documentAuditLog.findFirst({
      where: {
        documentId: id,
        action: { in: ["SAVE", "UPDATE", "CREATE"] },
      },
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true } } },
    });
    const lastSavedBy = lastLog?.user?.name || rfq.createdBy?.name || rfq.pr?.requestedBy?.name || null;

    return NextResponse.json({ ...rfq, lastSavedBy });
  } catch (error) {
    console.error("RFQ GET error:", error);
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

  const { id } = await context.params;

  try {
    const body = await req.json();

    // Handle attaching a new supplier (creating a quotation)
    if (body.supplierId) {
      // Check if quotation already exists
      const existing = await prisma.quotation.findFirst({
        where: { rfqId: id, supplierId: body.supplierId }
      });
      
      if (existing) {
        return NextResponse.json({ error: "Supplier already added to this RFQ" }, { status: 400 });
      }

      // We need the RFQ line items to create the quotation line items
      const rfq = await prisma.rfq.findUnique({
        where: { id },
        include: { lineItems: true }
      });

      if (!rfq) return NextResponse.json({ error: "RFQ not found" }, { status: 404 });

      const newQuotation = await prisma.quotation.create({
        data: {
          rfqId: id,
          supplierId: body.supplierId,
          lineItems: {
            create: rfq.lineItems.map(li => ({
              rfqLineItemId: li.id,
              unitPrice: 0,
              totalPrice: 0,
            }))
          }
        },
        include: { supplier: true }
      });

      // Synchronize RFQ status after attaching supplier
      await syncRfqStatus(id);

      return NextResponse.json(newQuotation);
    }

    // Handle updates to status, signatoryId, deadline, remarks
    const dataToUpdate: any = {};

    if (body.status !== undefined) {
      dataToUpdate.status = body.status;
    }
    if (body.signatoryId !== undefined) {
      dataToUpdate.signatoryId = body.signatoryId ? body.signatoryId : null;
    }
    if (body.bacChairmanName !== undefined) {
      dataToUpdate.bacChairmanName = body.bacChairmanName ? String(body.bacChairmanName).trim() : null;
    }
    if (body.deadline !== undefined) {
      dataToUpdate.deadline = body.deadline ? new Date(body.deadline) : null;
    }
    if (body.rfqNumber !== undefined) {
      dataToUpdate.rfqNumber = body.rfqNumber ? body.rfqNumber.trim() : null;
    }
    if (body.remarks !== undefined) {
      dataToUpdate.remarks = body.remarks ? body.remarks : null;
    }

    // Handle deleted line items
    if (body.deletedLineItemIds && Array.isArray(body.deletedLineItemIds)) {
      for (const delId of body.deletedLineItemIds) {
        if (typeof delId === "string") {
          // Delete related quotation line items first to avoid foreign key errors
          await prisma.quotationLineItem.deleteMany({
            where: { rfqLineItemId: delId }
          }).catch(() => {});
          await prisma.rfqLineItem.delete({
            where: { id: delId }
          }).catch(() => {});
        }
      }
    }

    // Handle updates to lineItems (description, quantity, unit edits)
    if (body.lineItems && Array.isArray(body.lineItems)) {
      for (const item of body.lineItems) {
        if (item.id) {
          const qty = item.quantity !== undefined ? parseFloat(item.quantity) : undefined;
          await prisma.rfqLineItem.update({
            where: { id: item.id },
            data: {
              ...(item.description !== undefined ? { description: item.description } : {}),
              ...(qty !== undefined && !isNaN(qty) ? { quantity: qty } : {}),
              ...(item.unit !== undefined ? { unit: item.unit } : {}),
            }
          });
        }
      }
    }

    const hasLineItemChanges = (body.lineItems && body.lineItems.length > 0) || (body.deletedLineItemIds && body.deletedLineItemIds.length > 0);

    if (Object.keys(dataToUpdate).length > 0 || hasLineItemChanges) {
      const updatedRfq = Object.keys(dataToUpdate).length > 0
        ? await prisma.rfq.update({
            where: { id },
            data: dataToUpdate,
            include: {
              pr: { include: { office: true, lineItems: { orderBy: { sortOrder: "asc" } } } },
              createdBy: true,
              signatory: true,
              lineItems: { orderBy: { sortOrder: "asc" } },
              quotations: { include: { supplier: true, lineItems: true } },
            },
          })
        : await prisma.rfq.findUnique({
            where: { id },
            include: {
              pr: { include: { office: true, lineItems: { orderBy: { sortOrder: "asc" } } } },
              createdBy: true,
              signatory: true,
              lineItems: { orderBy: { sortOrder: "asc" } },
              quotations: { include: { supplier: true, lineItems: true } },
            },
          });

      const user = session.user as any;
      if (user?.id) {
        await prisma.documentAuditLog.create({
          data: {
            documentType: "RFQ",
            documentId: id,
            action: "SAVE",
            userId: user.id,
            metadata: JSON.stringify({ savedBy: user.name }),
          },
        });
      }

      return NextResponse.json({ ...updatedRfq, lastSavedBy: user?.name || null });
    }

    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  } catch (error) {
    console.error("RFQ Update Error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
