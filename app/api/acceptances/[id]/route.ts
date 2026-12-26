import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth-utils";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const roleCheck = await requireRole(["ANY"]);
  if (!roleCheck.authorized) return roleCheck.response;
  try {
    const { id } = await params;
    const acceptance = await prisma.acceptance.findUnique({
      where: { id },
      include: {
        createdBy: true,
        po: {
          include: {
            supplier: true,
            pr: {
              include: {
                office: true,
                requestedBySignatory: true,
              }
            },
            abstract: {
              include: {
                rfq: {
                  include: {
                    pr: {
                      include: {
                        office: true,
                        requestedBySignatory: true,
                      }
                    }
                  }
                }
              }
            },
            acceptances: {
              include: {
                lineItems: true
              }
            }
          }
        },
        lineItems: {
          include: {
            poLineItem: true,
          }
        }
      },
    });

    if (!acceptance) {
      return NextResponse.json({ error: "Acceptance not found" }, { status: 404 });
    }

    const lastLog = await prisma.documentAuditLog.findFirst({
      where: {
        documentId: id,
        action: { in: ["SAVE", "UPDATE", "CREATE"] },
      },
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true } } },
    });
    const lastSavedBy = lastLog?.user?.name || acceptance.createdBy?.name || null;

    return NextResponse.json({ ...acceptance, lastSavedBy });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const roleCheck = await requireRole(["ADMIN", "BAC_SECRETARIAT", "END_USER"]);
  if (!roleCheck.authorized) return roleCheck.response;

  try {
    const { id } = await params;
    const body = await req.json();
    const {
      airNumber,
      invoiceNumber,
      invoiceDate,
      dateReceived,
      dateInspected,
      status,
      lineItems
    } = body;

    let airNumberToSave: string | null | undefined = undefined;
    if (airNumber !== undefined) {
      airNumberToSave = airNumber && typeof airNumber === "string" && airNumber.trim() ? airNumber.trim() : null;
      if (airNumberToSave) {
        const existing = await prisma.acceptance.findUnique({ where: { airNumber: airNumberToSave } });
        if (existing && existing.id !== id) {
          return NextResponse.json({ error: "AIR Number already in use by another acceptance report" }, { status: 409 });
        }
      }
    }

    // Start a transaction if line items are updated
    const updatePromises = [];

    if (lineItems && lineItems.length > 0) {
      for (const item of lineItems) {
        updatePromises.push(
          prisma.acceptanceLineItem.update({
            where: { id: item.id },
            data: { quantityDelivered: Number(item.quantityDelivered) || 0 }
          })
        );
      }
    }

    if (updatePromises.length > 0) {
      await Promise.all(updatePromises);
    }

    const parseOptionalDate = (val: unknown): Date | null => {
      if (!val || typeof val !== "string" || !val.trim()) return null;
      const d = new Date(val);
      return isNaN(d.getTime()) ? null : d;
    };

    // Update main acceptance record
    const updatedAcceptance = await prisma.acceptance.update({
      where: { id },
      data: {
        ...(airNumberToSave !== undefined ? { airNumber: airNumberToSave } : {}),
        invoiceNumber,
        invoiceDate: parseOptionalDate(invoiceDate),
        dateReceived: parseOptionalDate(dateReceived),
        dateInspected: parseOptionalDate(dateInspected),
        status: status || undefined,
      },
      include: {
        lineItems: {
          include: {
            poLineItem: true
          }
        },
        po: {
          include: {
            lineItems: {
              include: {
                acceptanceItems: true
              }
            }
          }
        }
      }
    });

    // Check if PO should be marked as completed
    if (status === "ISSUED" || status === "COMPLETED" || status === "PARTIAL") {
      let isFullyDelivered = true;
      for (const poItem of updatedAcceptance.po.lineItems) {
        const totalDelivered = poItem.acceptanceItems.reduce((acc, curr) => acc + curr.quantityDelivered, 0);
        if (totalDelivered < poItem.quantity) {
          isFullyDelivered = false;
          break;
        }
      }

      const finalStatus = isFullyDelivered ? "COMPLETED" : "PARTIAL";

      // If we are finalizing, auto-update the Acceptance to PARTIAL or COMPLETED
      if (status === "ISSUED") {
        await prisma.acceptance.update({
          where: { id },
          data: { status: finalStatus }
        });
        updatedAcceptance.status = finalStatus;
      }

      await prisma.purchaseOrder.update({
        where: { id: updatedAcceptance.poId },
        data: {
          status: isFullyDelivered ? "COMPLETED" : "PARTIALLY_DELIVERED"
        }
      });
    }

    if (roleCheck.user?.id) {
      await logAudit({
        documentType: "ACCEPTANCE",
        documentId: id,
        action: "UPDATE",
        userId: roleCheck.user.id,
        notes: "Updated Inspection & Acceptance Report",
      });
    }

    return NextResponse.json({ ...updatedAcceptance, lastSavedBy: roleCheck.user?.name || null });
  } catch (error: any) {
    console.error("PUT Acceptance Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const roleCheck = await requireRole(["ADMIN", "BAC_SECRETARIAT", "END_USER"]);
  if (!roleCheck.authorized) return roleCheck.response;

  const { id } = await context.params;

  try {
    const existing = await prisma.acceptance.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Acceptance not found" }, { status: 404 });
    }

    await prisma.acceptance.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE Acceptance Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
