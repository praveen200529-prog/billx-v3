# BillX V2 -> V3 Non-Destructive Migration Guide

Legacy BillX V2 SQL backups and sample workbooks are preserved untouched under `migration/v2_legacy/`.

## How the ETL Pipeline Works

`backend/src/modules/migration/v2MigrationEngine.ts` parses the V2 MariaDB SQL dump (`database_backup_utf8.sql`) in memory and maps entities deterministically into PostgreSQL using `MigrationBatch` tracking:

1. Deterministic UUID v4-shaped keys (`deterministicV3Uuid(table, legacyId)`) normalize legacy non-UUID strings (e.g., `PRJ-TKTR-000001`, `BOQ-001-TKTR001`) so repeated runs stay idempotent and satisfy V3 UUID validators.
2. **Role Mapping**: `super_admin`/`admin` -> `ADMIN`, `manager` -> `PROJECT_MANAGER`, `engineer` -> `SITE_ENGINEER`, `investor` -> `INVESTOR`, `viewer` -> `FINANCIER`.
3. **RA Bill Stage Mapping**: `draft` -> `BILLABLE`, `submitted`/`under_review` -> `SUBMITTED`, `certified` -> `APPROVED`, `paid` -> `PAID`, `partially_paid` -> `PARTIALLY_PAID`.
4. **BOQ Versions & Billing Config**: Creates baseline `BoqVersion` (`versionNumber = 1`, `isBaseline = true`) and default `ProjectBillingConfig` for each migrated project.
5. **Financial Totals**: Preserves V2 contract values, BOQ planned amounts, RA Bill basic/tax/deduction totals, measurements, investors/investments, and expenses without recalculation drift.

## Running Migration & Rollback

### 1. Dry-Run Inspection (Safe, Zero DB Writes)
```bash
cd backend
npx tsx ../migration/migrate_v2_to_v3.ts --dry-run
```

### 2. Execute Migration against V3 PostgreSQL
```bash
cd backend
npx tsx ../migration/migrate_v2_to_v3.ts ../migration/v2_legacy/database_backup_utf8.sql
```
Note the printed `batchId`.

### 3. Safe Rollback of a Batch
```bash
cd backend
npx tsx ../migration/rollback_v2_migration.ts <batchId>
```
Rollback removes the migrated projects (cascading their child contracts, BOQ versions/items, RA bills, measurements, investments, and expenses) and marks the `MigrationBatch` status as `ROLLED_BACK`.
