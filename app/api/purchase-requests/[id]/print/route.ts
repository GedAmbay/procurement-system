import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { auth } from "@/auth";
import { requireRole } from "@/lib/auth-utils";

export async function POST(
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

    const updatedPR = await prisma.$transaction(async (tx) => {
      // 1. Log the print action (coalesced)
      await logAudit(
        {
          documentType: "PR",
          documentId: id,
          action: "PRINT",
          userId: user.id,
          notes: pr.printCount === 0 ? "Printed PR" : "Reprinted PR",
        },
        tx
      );

      // 2. Increment print count
      return await tx.purchaseRequest.update({
        where: { id },
        data: {
          printCount: { increment: 1 },
          lastPrintedAt: new Date(),
          lastPrintedBy: user.name,
        },
      });
    });

    return NextResponse.json(updatedPR);
  } catch (error) {
    console.error("PR Print Error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
