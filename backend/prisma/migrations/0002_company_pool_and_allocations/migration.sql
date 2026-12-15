-- Migration 0002: Company-Wide Resource Pool, Project Allocations, Ledger Undo & Worker Pool

ALTER TYPE "StockMovementType" ADD VALUE IF NOT EXISTS 'ALLOCATE';
ALTER TYPE "StockMovementType" ADD VALUE IF NOT EXISTS 'SITE_RECEIPT';
ALTER TYPE "StockMovementType" ADD VALUE IF NOT EXISTS 'TRANSFER';
ALTER TYPE "StockMovementType" ADD VALUE IF NOT EXISTS 'REVERSAL';

ALTER TABLE "Material" ALTER COLUMN "projectId" DROP NOT NULL;
CREATE INDEX IF NOT EXISTS "Material_code_idx" ON "Material"("code");

ALTER TABLE "MaterialRateHistory" ALTER COLUMN "projectId" DROP NOT NULL;

ALTER TABLE "MaterialStockLedger" ALTER COLUMN "projectId" DROP NOT NULL;
ALTER TABLE "MaterialStockLedger" ADD COLUMN IF NOT EXISTS "fromProjectId" TEXT;
ALTER TABLE "MaterialStockLedger" ADD COLUMN IF NOT EXISTS "toProjectId" TEXT;
ALTER TABLE "MaterialStockLedger" ADD COLUMN IF NOT EXISTS "reversedTransactionId" TEXT;
ALTER TABLE "MaterialStockLedger" ADD COLUMN IF NOT EXISTS "isReversed" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS "MaterialStockLedger_reversedTransactionId_key" ON "MaterialStockLedger"("reversedTransactionId");
ALTER TABLE "MaterialStockLedger" DROP CONSTRAINT IF EXISTS "MaterialStockLedger_reversedTransactionId_fkey";
ALTER TABLE "MaterialStockLedger" ADD CONSTRAINT "MaterialStockLedger_reversedTransactionId_fkey" FOREIGN KEY ("reversedTransactionId") REFERENCES "MaterialStockLedger"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Equipment" ALTER COLUMN "projectId" DROP NOT NULL;
CREATE INDEX IF NOT EXISTS "Equipment_assetCode_idx" ON "Equipment"("assetCode");

CREATE TABLE IF NOT EXISTS "Worker" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "employeeCode" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "nameTa" VARCHAR(150),
    "skill" VARCHAR(100) NOT NULL,
    "dailyWageRate" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "phone" VARCHAR(20),
    "status" VARCHAR(30) NOT NULL DEFAULT 'AVAILABLE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Worker_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Worker_employeeCode_key" ON "Worker"("employeeCode");
ALTER TABLE "Worker" DROP CONSTRAINT IF EXISTS "Worker_organizationId_fkey";
ALTER TABLE "Worker" ADD CONSTRAINT "Worker_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "ManpowerAllocation" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE,
    "assignedTask" VARCHAR(200),
    "status" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ManpowerAllocation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ManpowerAllocation_projectId_workerId_idx" ON "ManpowerAllocation"("projectId", "workerId");
ALTER TABLE "ManpowerAllocation" DROP CONSTRAINT IF EXISTS "ManpowerAllocation_projectId_fkey";
ALTER TABLE "ManpowerAllocation" ADD CONSTRAINT "ManpowerAllocation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ManpowerAllocation" DROP CONSTRAINT IF EXISTS "ManpowerAllocation_workerId_fkey";
ALTER TABLE "ManpowerAllocation" ADD CONSTRAINT "ManpowerAllocation_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE CASCADE ON UPDATE CASCADE;
