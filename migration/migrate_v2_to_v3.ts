import path from 'path';
import { PrismaClient } from '@prisma/client';
import { runV2ToV3Migration } from '../backend/src/modules/migration/v2MigrationEngine';

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const sqlPath =
    args.find((a) => !a.startsWith('--')) ||
    path.resolve(__dirname, 'v2_legacy/database_backup_utf8.sql');

  const prisma = new PrismaClient();
  try {
    console.log(`[BillX Migration] Reading V2 dump: ${sqlPath} (dryRun=${dryRun})`);
    const result = await runV2ToV3Migration({ prisma, sqlFilePath: sqlPath, dryRun });
    console.log('[BillX Migration] Summary:', JSON.stringify({ dryRun: result.dryRun, batchId: result.batchId, counts: result.counts }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[BillX Migration] Failed:', err);
  process.exit(1);
});
