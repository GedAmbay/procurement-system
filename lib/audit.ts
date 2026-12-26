import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@prisma/client";

export type AuditDocumentType =
  | "PR"
  | "RFQ"
  | "ABSTRACT"
  | "PO"
  | "ACCEPTANCE"
  | "DV"
  | "OBR"
  | "USER"
  | "AUTH";

export type AuditAction =
  | "CREATE"
  | "UPDATE"
  | "FINALIZE"
  | "STATUS_CHANGE"
  | "PRINT"
  | "DELETE"
  | "LOGIN_FAILED"
  | "ACCOUNT_LOCKED"
  | "ACCOUNT_UNLOCKED"
  | "PASSWORD_CHANGED"
  | "PASSWORD_RESET";

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface LogAuditParams {
  documentType: AuditDocumentType;
  documentId: string;
  action: AuditAction;
  userId: string;
  notes?: string | null;
  metadata?: Record<string, unknown> | null;
  /** Coalesce identical user+document+action entries within this window (minutes). Defaults to 5 for UPDATE/PRINT, 0 otherwise. */
  coalesceMinutes?: number;
}

const DEFAULT_COALESCE_MINUTES: Partial<Record<AuditAction, number>> = {
  UPDATE: 5,
  PRINT: 5,
};

/**
 * Writes a normalized, storage-efficient audit log entry.
 * - Coalesces rapid repeated UPDATE/PRINT actions by the same user on the same document.
 * - Stores compact metadata only when explicitly provided.
 */
export async function logAudit(
  params: LogAuditParams,
  tx?: DbClient
): Promise<void> {
  const db: DbClient = tx ?? prisma;
  const {
    documentType,
    documentId,
    action,
    userId,
    notes = null,
    metadata = null,
  } = params;

  if (!userId || !documentId) return;

  const coalesceWindow =
    params.coalesceMinutes ?? DEFAULT_COALESCE_MINUTES[action] ?? 0;

  const serializedMetadata =
    metadata && Object.keys(metadata).length > 0
      ? JSON.stringify(metadata)
      : null;

  try {
    if (coalesceWindow > 0) {
      const cutoff = new Date(Date.now() - coalesceWindow * 60 * 1000);
      const existing = await db.documentAuditLog.findFirst({
        where: {
          userId,
          documentType,
          documentId,
          action,
          createdAt: { gte: cutoff },
        },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });

      if (existing) {
        await db.documentAuditLog.update({
          where: { id: existing.id },
          data: {
            notes,
            metadata: serializedMetadata,
            createdAt: new Date(),
          },
        });
        return;
      }
    }

    await db.documentAuditLog.create({
      data: {
        documentType,
        documentId,
        action,
        userId,
        notes,
        metadata: serializedMetadata,
      },
    });
  } catch (error) {
    // Only swallow if not in a caller-managed transaction so we don't mask tx rollbacks
    if (tx) throw error;
    console.error(`[audit] Failed to log ${action} on ${documentType}:${documentId}:`, error);
  }
}
