import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth-utils";
import { auth } from "@/auth";
import { calculateDvTaxes } from "@/lib/dv-tax";

function parseOptionalDate(val: unknown): Date | null {
  if (!val || typeof val !== "string" || !val.trim()) return null;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const roleCheck = await requireRole(["ANY"]);
  if (!roleCheck.authorized) return roleCheck.response;

  const { id } = await context.params;

  try {
    let dv = await prisma.disbursementVoucher.findUnique({
      where: { id },
      include: {
        createdBy: { select: { name: true } },
        obr: true,
        po: {
          include: {
            supplier: true,
            lineItems: { orderBy: { sortOrder: "asc" } },
            pr: {
              include: {
                office: true,
                fundSource: true,
              },
            },
            abstract: {
              include: {
                rfq: {
                  include: {
                    pr: {
                      include: {
                        office: true,
                        fundSource: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!dv) {
      // Allow lookup by obrId as well
      dv = await prisma.disbursementVoucher.findUnique({
        where: { obrId: id },
        include: {
          createdBy: { select: { name: true } },
          obr: true,
          po: {
            include: {
              supplier: true,
              lineItems: { orderBy: { sortOrder: "asc" } },
              pr: {
                include: {
                  office: true,
                  fundSource: true,
                },
              },
              abstract: {
                include: {
                  rfq: {
                    include: {
                      pr: {
                        include: {
                          office: true,
                          fundSource: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });
    }

    if (!dv) {
      return NextResponse.json(
        { error: "Disbursement Voucher / OBR not found" },
        { status: 404 }
      );
    }

    const lastLog = await prisma.documentAuditLog.findFirst({
      where: {
        documentId: dv.id,
        action: { in: ["SAVE", "UPDATE", "CREATE"] },
      },
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true } } },
    });

    return NextResponse.json({
      ...dv,
      lastModifiedBy: lastLog?.user?.name || dv.createdBy?.name || null,
    });
  } catch (error: any) {
    console.error("GET Disbursement Detail Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const roleCheck = await requireRole(["ADMIN", "BAC_SECRETARIAT", "END_USER"]);
  if (!roleCheck.authorized) return roleCheck.response;

  const session = await auth();
  const { id } = await context.params;

  try {
    const body = await req.json();

    const existing = await prisma.disbursementVoucher.findUnique({
      where: { id },
      include: { obr: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Disbursement not found" }, { status: 404 });
    }

    if (body.action === "PRINT") {
      const target = body.target === "OBR" ? "OBR" : body.target === "BOTH" ? "BOTH" : "DV";
      const updated = await prisma.$transaction(async (tx) => {
        if ((target === "OBR" || target === "BOTH") && existing.obrId) {
          await tx.obligationRequest.update({
            where: { id: existing.obrId },
            data: {
              printCount: { increment: 1 },
              lastPrintedAt: new Date(),
            },
          });
        }
        const updatedDv = await tx.disbursementVoucher.update({
          where: { id },
          data:
            target === "OBR"
              ? {}
              : {
                printCount: { increment: 1 },
                lastPrintedAt: new Date(),
              },
          include: { obr: true },
        });
        if (session?.user?.id) {
          await logAudit(
            {
              documentType: target === "OBR" ? "OBR" : "DV",
              documentId: id,
              action: "PRINT",
              userId: session.user.id,
              notes: `Printed ${target}`,
            },
            tx
          );
        }
        return updatedDv;
      });
      return NextResponse.json(updated);
    }

    const dvPayload = body.dv || {};
    const obrPayload = body.obr || {};

    const dvNumber =
      typeof dvPayload.dvNumber === "string" && dvPayload.dvNumber.trim()
        ? dvPayload.dvNumber.trim()
        : null;
    const obrNumber =
      typeof obrPayload.obrNumber === "string" && obrPayload.obrNumber.trim()
        ? obrPayload.obrNumber.trim()
        : null;

    if (dvNumber && dvNumber !== existing.dvNumber) {
      const conflict = await prisma.disbursementVoucher.findUnique({
        where: { dvNumber },
      });
      if (conflict && conflict.id !== existing.id) {
        return NextResponse.json({ error: "DV Number already exists" }, { status: 409 });
      }
    }

    if (obrNumber && obrNumber !== existing.obr?.obrNumber) {
      const conflict = await prisma.obligationRequest.findUnique({
        where: { obrNumber },
      });
      if (conflict && conflict.id !== existing.obrId) {
        return NextResponse.json({ error: "OBR Number already exists" }, { status: 409 });
      }
    }

    const grossAmount =
      dvPayload.grossAmount !== undefined
        ? Number(dvPayload.grossAmount) || 0
        : existing.grossAmount;
    const tax = calculateDvTaxes(grossAmount, dvPayload.dvType ?? existing.dvType);

    const updated = await prisma.$transaction(async (tx) => {
      if (existing.obrId && body.obr) {
        await tx.obligationRequest.update({
          where: { id: existing.obrId },
          data: {
            obrNumber,
            payee: obrPayload.payee ?? existing.obr?.payee ?? "",
            office: obrPayload.office ?? null,
            address: obrPayload.address ?? null,
            responsibilityCenter: obrPayload.responsibilityCenter ?? null,
            particulars: obrPayload.particulars ?? "",
            particularsSigName: obrPayload.particularsSigName ?? null,
            particularsSigPosition: obrPayload.particularsSigPosition ?? null,
            fpp: obrPayload.fpp ?? null,
            accountCode: obrPayload.accountCode ?? null,
            amount: Number(obrPayload.amount ?? grossAmount) || 0,
            certACharges: Boolean(obrPayload.certACharges),
            certASupporting: Boolean(obrPayload.certASupporting),
            certAName: obrPayload.certAName ?? null,
            certAPosition: obrPayload.certAPosition ?? null,
            certASubPosition: obrPayload.certASubPosition ?? null,
            certADate: parseOptionalDate(obrPayload.certADate),
            certBName: obrPayload.certBName ?? null,
            certBPosition: obrPayload.certBPosition ?? null,
            certBSubPosition: obrPayload.certBSubPosition ?? null,
            certBDate: parseOptionalDate(obrPayload.certBDate),
            status: dvPayload.status ?? obrPayload.status ?? existing.obr?.status ?? "DRAFT",
          },
        });
      }

      const updatedDv = await tx.disbursementVoucher.update({
        where: { id },
        data: {
          dvNumber,
          dvType: tax.dvType,
          modeOfPayment: dvPayload.modeOfPayment ?? existing.modeOfPayment,
          modeOfPaymentOthers: dvPayload.modeOfPaymentOthers ?? null,
          payee: dvPayload.payee ?? existing.payee,
          tinEmployeeNo: dvPayload.tinEmployeeNo ?? null,
          obrNumber: obrNumber || dvPayload.obrNumber || null,
          address: dvPayload.address ?? null,
          responsibilityOffice: dvPayload.responsibilityOffice ?? null,
          responsibilityCode: dvPayload.responsibilityCode ?? null,
          explanation: dvPayload.explanation ?? existing.explanation,
          grossAmount: tax.grossAmount,
          tax1Rate: tax.tax1Rate,
          tax2Rate: tax.tax2Rate,
          tax1Amount: tax.tax1Amount,
          tax2Amount: tax.tax2Amount,
          totalDeduction: tax.totalDeduction,
          netAmount: tax.netAmount,
          certAAllotment: Boolean(dvPayload.certAAllotment),
          certASupporting: Boolean(dvPayload.certASupporting),
          certADate: parseOptionalDate(dvPayload.certADate),
          certAName: dvPayload.certAName ?? null,
          certAPosition: dvPayload.certAPosition ?? null,
          certBDate: parseOptionalDate(dvPayload.certBDate),
          certBName: dvPayload.certBName ?? null,
          certBPosition: dvPayload.certBPosition ?? null,
          certCDate1: parseOptionalDate(dvPayload.certCDate1),
          certCDate2: parseOptionalDate(dvPayload.certCDate2),
          certCName: dvPayload.certCName ?? null,
          certCPosition: dvPayload.certCPosition ?? null,
          checkNo: dvPayload.checkNo ?? null,
          bankName: dvPayload.bankName ?? null,
          checkDate: parseOptionalDate(dvPayload.checkDate),
          receivedDate: parseOptionalDate(dvPayload.receivedDate),
          receivedName: dvPayload.receivedName ?? null,
          orOtherDocs: dvPayload.orOtherDocs ?? null,
          jevNo: dvPayload.jevNo ?? null,
          jevDate: parseOptionalDate(dvPayload.jevDate),
          status: dvPayload.status ?? existing.status,
        },
        include: {
          obr: true,
          createdBy: { select: { name: true } },
          po: {
            include: {
              supplier: true,
              lineItems: { orderBy: { sortOrder: "asc" } },
              pr: { include: { office: true, fundSource: true } },
              abstract: {
                include: {
                  rfq: { include: { pr: { include: { office: true, fundSource: true } } } },
                },
              },
            },
          },
        },
      });

      if (session?.user?.id) {
        await logAudit(
          {
            documentType: "DV",
            documentId: id,
            action: "UPDATE",
            userId: session.user.id,
            notes: `Updated DV | OBR (${tax.config.label})`,
          },
          tx
        );
      }

      return updatedDv;
    });

    return NextResponse.json({
      ...updated,
      lastModifiedBy: session?.user?.name || updated.createdBy?.name || null,
    });
  } catch (error: any) {
    console.error("PATCH Disbursement Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const roleCheck = await requireRole(["ADMIN", "BAC_SECRETARIAT", "END_USER"]);
  if (!roleCheck.authorized) return roleCheck.response;

  const { id } = await context.params;

  try {
    const existing = await prisma.disbursementVoucher.findUnique({
      where: { id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.disbursementVoucher.delete({ where: { id } });
      if (existing.obrId) {
        await tx.obligationRequest.delete({ where: { id: existing.obrId } });
      }
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE Disbursement Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
