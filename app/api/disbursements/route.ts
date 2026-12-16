import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth-utils";
import { auth } from "@/auth";
import {
  calculateDvTaxes,
  DEFAULT_DV_SIGNATORIES,
  DEFAULT_OBR_SIGNATORIES,
  normalizeDvType,
} from "@/lib/dv-tax";

export async function GET(req: NextRequest) {
  const roleCheck = await requireRole(["ANY"]);
  if (!roleCheck.authorized) return roleCheck.response;

  const url = new URL(req.url);
  const search = (url.searchParams.get("search") || "").trim();
  const poId = url.searchParams.get("poId") || "";

  const whereClause: any = {};
  if (poId) {
    whereClause.poId = poId;
  }
  if (search) {
    whereClause.OR = [
      { dvNumber: { contains: search, mode: "insensitive" } },
      { obrNumber: { contains: search, mode: "insensitive" } },
      { payee: { contains: search, mode: "insensitive" } },
      { obr: { obrNumber: { contains: search, mode: "insensitive" } } },
      { po: { poNumber: { contains: search, mode: "insensitive" } } },
      { po: { supplier: { name: { contains: search, mode: "insensitive" } } } },
      { po: { pr: { office: { name: { contains: search, mode: "insensitive" } } } } },
      {
        po: {
          abstract: {
            rfq: { pr: { office: { name: { contains: search, mode: "insensitive" } } } },
          },
        },
      },
    ];
  }

  try {
    const dvs = await prisma.disbursementVoucher.findMany({
      where: whereClause,
      include: {
        createdBy: { select: { name: true } },
        obr: true,
        po: {
          include: {
            supplier: true,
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
      orderBy: { updatedAt: "desc" },
    });

    const dvIds = dvs.map((d) => d.id);
    const recentLogs =
      dvIds.length > 0
        ? await prisma.documentAuditLog.findMany({
          where: {
            documentId: { in: dvIds },
            action: { in: ["SAVE", "UPDATE", "CREATE"] },
          },
          orderBy: { createdAt: "desc" },
          include: { user: { select: { name: true } } },
        })
        : [];

    const lastLogMap = new Map<string, string>();
    for (const log of recentLogs) {
      if (!lastLogMap.has(log.documentId) && log.user?.name) {
        lastLogMap.set(log.documentId, log.user.name);
      }
    }

    const result = dvs.map((d) => ({
      ...d,
      lastModifiedBy: lastLogMap.get(d.id) || d.createdBy?.name || null,
    }));

    return NextResponse.json(result);
  } catch (error: any) {
    console.error("GET Disbursements Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const roleCheck = await requireRole(["ADMIN", "BAC_SECRETARIAT", "END_USER"]);
  if (!roleCheck.authorized) return roleCheck.response;

  const session = await auth();

  try {
    const body = await req.json();
    const {
      poId,
      dvType: rawDvType,
      dvNumber: rawDvNumber,
      obrNumber: rawObrNumber,
      fiscalYear: rawFiscalYear,
      modeOfPayment: rawModeOfPayment,
    } = body;

    if (!poId) {
      return NextResponse.json({ error: "PO/JO ID is required" }, { status: 400 });
    }

    const po = await prisma.purchaseOrder.findUnique({
      where: { id: poId },
      include: {
        supplier: true,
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
    });

    if (!po) {
      return NextResponse.json({ error: "Purchase Order not found" }, { status: 404 });
    }

    const dvNumber =
      rawDvNumber && typeof rawDvNumber === "string" && rawDvNumber.trim()
        ? rawDvNumber.trim()
        : null;
    const obrNumber =
      rawObrNumber && typeof rawObrNumber === "string" && rawObrNumber.trim()
        ? rawObrNumber.trim()
        : null;

    if (dvNumber) {
      const existingDv = await prisma.disbursementVoucher.findUnique({
        where: { dvNumber },
      });
      if (existingDv) {
        return NextResponse.json({ error: "DV Number already exists" }, { status: 409 });
      }
    }

    if (obrNumber) {
      const existingObr = await prisma.obligationRequest.findUnique({
        where: { obrNumber },
      });
      if (existingObr) {
        return NextResponse.json({ error: "OBR Number already exists" }, { status: 409 });
      }
    }

    const defaultDvType = po.orderType === "JOB_ORDER" ? "SERVICE_VAT" : "GOODS_VAT";
    const dvType = normalizeDvType(rawDvType || defaultDvType);

    const pr = po.pr || po.abstract?.rfq?.pr;
    const officeName = pr?.office?.name || "";
    const officeCode = pr?.office?.code || "";
    const purposeText =
      pr?.purpose ||
      po.abstract?.purpose ||
      (po.orderType === "JOB_ORDER" ? "Services rendered" : "Purchase of Supplies/Materials");

    const defaultText = `PAYMENT for the ${purposeText} as per supporting papers hereto attached in the amount of............`;
    const payeeName = po.supplier?.name || "";
    const payeeAddress = po.supplier?.address || "";
    const payeeTin = po.supplier?.tin || "";
    const grossAmount = Number(po.totalAmount) || 0;
    const fiscalYear = rawFiscalYear || po.fiscalYear || new Date().getFullYear();

    const tax = calculateDvTaxes(grossAmount, dvType);

    const created = await prisma.$transaction(async (tx) => {
      const obr = await tx.obligationRequest.create({
        data: {
          obrNumber,
          poId: po.id,
          payee: payeeName,
          office: officeName,
          address: payeeAddress,
          responsibilityCenter: "",
          particulars: defaultText,
          fpp: "",
          accountCode: pr?.chargeToAccount || "",
          amount: tax.grossAmount,
          certACharges: false,
          certASupporting: false,
          certAName: DEFAULT_OBR_SIGNATORIES.certAName,
          certAPosition: DEFAULT_OBR_SIGNATORIES.certAPosition,
          certASubPosition: DEFAULT_OBR_SIGNATORIES.certASubPosition,
          certBName: DEFAULT_OBR_SIGNATORIES.certBName,
          certBPosition: DEFAULT_OBR_SIGNATORIES.certBPosition,
          certBSubPosition: DEFAULT_OBR_SIGNATORIES.certBSubPosition,
          status: "DRAFT",
          fiscalYear,
          createdById: session?.user?.id || null,
        },
      });

      const dv = await tx.disbursementVoucher.create({
        data: {
          dvNumber,
          poId: po.id,
          obrId: obr.id,
          dvType: tax.dvType,
          modeOfPayment: rawModeOfPayment || "CHECK",
          payee: payeeName,
          tinEmployeeNo: payeeTin,
          obrNumber: obrNumber || "",
          address: payeeAddress,
          responsibilityOffice: officeName,
          responsibilityCode: officeCode,
          explanation: defaultText,
          grossAmount: tax.grossAmount,
          tax1Rate: tax.tax1Rate,
          tax2Rate: tax.tax2Rate,
          tax1Amount: tax.tax1Amount,
          tax2Amount: tax.tax2Amount,
          totalDeduction: tax.totalDeduction,
          netAmount: tax.netAmount,
          certAAllotment: false,
          certASupporting: false,
          certAName: DEFAULT_DV_SIGNATORIES.certAName,
          certAPosition: DEFAULT_DV_SIGNATORIES.certAPosition,
          certBName: DEFAULT_DV_SIGNATORIES.certBName,
          certBPosition: DEFAULT_DV_SIGNATORIES.certBPosition,
          certCName: DEFAULT_DV_SIGNATORIES.certCName,
          certCPosition: DEFAULT_DV_SIGNATORIES.certCPosition,
          receivedName: payeeName,
          status: "DRAFT",
          fiscalYear,
          createdById: session?.user?.id || null,
        },
        include: {
          obr: true,
        },
      });

      if (session?.user?.id) {
        await tx.documentAuditLog.create({
          data: {
            documentType: "DISBURSEMENT_VOUCHER",
            documentId: dv.id,
            action: "CREATE",
            userId: session.user.id,
            notes: `Created DV | OBR for PO ${po.poNumber || po.id} (${tax.config.label})`,
          },
        });
      }

      return dv;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error: any) {
    console.error("POST Disbursements Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
