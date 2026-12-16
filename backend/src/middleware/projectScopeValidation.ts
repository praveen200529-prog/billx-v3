import { Prisma } from '@prisma/client';
import { Response } from 'express';
import { prisma } from '../config/prisma';

type DbClient = Prisma.TransactionClient | typeof prisma;

export async function validateBoqItemsInProject(
  projectId: string,
  boqItemIds: Array<string | null | undefined>,
  db: DbClient = prisma
): Promise<{ valid: true; ids: string[] } | { valid: false; error: string }> {
  const uniqueIds = Array.from(
    new Set(
      boqItemIds
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter((id) => id.length > 0)
    )
  );
  if (uniqueIds.length === 0) {
    return { valid: true, ids: [] };
  }

  const found = await db.boqItem.findMany({
    where: { projectId, id: { in: uniqueIds } },
    select: { id: true },
  });

  if (found.length !== uniqueIds.length) {
    return {
      valid: false,
      error: 'One or more selected BOQ items do not belong to this project.',
    };
  }

  return { valid: true, ids: uniqueIds };
}

export function isDifferentProjectRecord(
  recordProjectId: string | null | undefined,
  targetProjectId: string
): boolean {
  return Boolean(recordProjectId && recordProjectId !== targetProjectId);
}

export function sendClientSyncProjectConflict(res: Response): void {
  res.status(409).json({
    success: false,
    error: 'Client sync identifier belongs to a different project.',
  });
}
