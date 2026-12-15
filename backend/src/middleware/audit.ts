import { AuditStatus, Prisma, UserRole } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../config/prisma';

export interface AuditInput {
  actorId?: string | null;
  actorRole?: UserRole | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  projectId?: string | null;
  status?: AuditStatus;
  req?: Request;
  beforeState?: unknown;
  afterState?: unknown;
  metadata?: unknown;
  tx?: Prisma.TransactionClient;
}

export async function recordAuditLog(input: AuditInput): Promise<void> {
  try {
    const client = input.tx ?? prisma;
    const ipAddress = input.req
      ? (input.req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        input.req.socket?.remoteAddress ||
        null
      : null;
    const userAgent = input.req?.headers['user-agent']?.slice(0, 290) || null;

    await client.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorRole: input.actorRole ?? null,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
        projectId: input.projectId ?? null,
        status: input.status ?? AuditStatus.SUCCESS,
        ipAddress,
        userAgent,
        beforeState: input.beforeState !== undefined ? (input.beforeState as Prisma.InputJsonValue) : undefined,
        afterState: input.afterState !== undefined ? (input.afterState as Prisma.InputJsonValue) : undefined,
        metadata: input.metadata !== undefined ? (input.metadata as Prisma.InputJsonValue) : undefined,
      },
    });
  } catch (err) {
    console.error('[AuditLog] Write failed:', err instanceof Error ? err.message : err);
  }
}
