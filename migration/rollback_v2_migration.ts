import { PrismaClient } from '@prisma/client';
import { rollbackMigrationBatch } from '../backend/src/modules/migration/v2MigrationEngine';

async function main() {
  const batchId = process.argv[2];
  if (!batchId) {
    console.error('Usage: npx tsx ../migration/rollback_v2_migration.ts <batchId>');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const res = await rollbackMigrationBatch(prisma, batchId);
    console.log('[BillX Rollback] Complete:', res);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[BillX Rollback] Failed:', err);
  process.exit(1);
});
