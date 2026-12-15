-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "OrgType" AS ENUM ('MAIN_CONTRACTOR', 'SUBCONTRACTOR', 'OWNER', 'CONSULTANT', 'VENDOR');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'INVESTOR', 'FINANCIER');

-- CreateEnum
CREATE TYPE "AuditStatus" AS ENUM ('SUCCESS', 'DENIED', 'FAILURE');

-- CreateEnum
CREATE TYPE "ProjectType" AS ENUM ('ROADS', 'BUILDINGS', 'BRIDGES', 'CULVERTS_DRAINAGE', 'IRRIGATION_CANAL', 'WATER_SUPPLY', 'OTHER');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('PLANNED', 'ONGOING', 'ON_HOLD', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ContractType" AS ENUM ('MAIN', 'SUBCONTRACT');

-- CreateEnum
CREATE TYPE "ContractStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "TaxMode" AS ENUM ('INTRA_STATE', 'INTER_STATE');

-- CreateEnum
CREATE TYPE "RetentionBase" AS ENUM ('BASIC', 'GROSS');

-- CreateEnum
CREATE TYPE "ReturnType" AS ENUM ('PROFIT_SHARE', 'FIXED_RETURN', 'BILLING_BASED');

-- CreateEnum
CREATE TYPE "InvestmentStatus" AS ENUM ('ACTIVE', 'PARTIALLY_REPAID', 'FULLY_REPAID');

-- CreateEnum
CREATE TYPE "SchedulePeriodType" AS ENUM ('WEEKLY', 'MONTHLY', 'MILESTONE');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED');

-- CreateEnum
CREATE TYPE "AttachmentType" AS ENUM ('PHOTO', 'VOICE_NOTE', 'DOCUMENT');

-- CreateEnum
CREATE TYPE "MeasurementStatus" AS ENUM ('DRAFT', 'VERIFIED', 'BILLED');

-- CreateEnum
CREATE TYPE "RaBillStage" AS ENUM ('BILLABLE', 'SUBMITTED', 'APPROVED', 'PAID', 'PARTIALLY_PAID', 'REJECTED');

-- CreateEnum
CREATE TYPE "RaApprovalAction" AS ENUM ('SUBMIT', 'PM_APPROVE', 'INVESTOR_COMMENT', 'FINANCE_APPROVE', 'RECORD_PAYMENT', 'REJECT');

-- CreateEnum
CREATE TYPE "RequisitionStatus" AS ENUM ('DRAFT', 'PENDING', 'APPROVED', 'ORDERED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PurchaseOrderStatus" AS ENUM ('DRAFT', 'ISSUED', 'PARTIAL_RECEIVED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "QualityStatus" AS ENUM ('ACCEPTED', 'PARTIAL', 'REJECTED');

-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('OPENING', 'GRN_RECEIPT', 'SITE_ISSUE', 'RETURN', 'WASTE', 'RECONCILIATION_ADJ');

-- CreateEnum
CREATE TYPE "OwnershipType" AS ENUM ('OWNED', 'RENTED');

-- CreateEnum
CREATE TYPE "EquipmentStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'IDLE', 'RETIRED');

-- CreateEnum
CREATE TYPE "MaintenanceType" AS ENUM ('PREVENTIVE', 'BREAKDOWN', 'REPAIR');

-- CreateEnum
CREATE TYPE "ExpenseType" AS ENUM ('MATERIAL', 'MANPOWER', 'MACHINERY', 'MOVEMENT', 'LAB_TESTING', 'CAMP_OVERHEAD', 'SUBCONTRACT', 'MISC');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'PARTIAL');

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "orgType" "OrgType" NOT NULL,
    "panNumber" VARCHAR(20),
    "gstNumber" VARCHAR(20),
    "address" TEXT,
    "contactPerson" VARCHAR(150),
    "contactPhone" VARCHAR(20),
    "contactEmail" VARCHAR(150),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(160) NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "preferredLanguage" VARCHAR(5) NOT NULL DEFAULT 'en',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "id" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "permission" VARCHAR(100) NOT NULL,
    "allowed" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorRole" "UserRole",
    "action" VARCHAR(100) NOT NULL,
    "resourceType" VARCHAR(80) NOT NULL,
    "resourceId" VARCHAR(100),
    "projectId" TEXT,
    "status" "AuditStatus" NOT NULL DEFAULT 'SUCCESS',
    "ipAddress" VARCHAR(64),
    "userAgent" VARCHAR(300),
    "beforeState" JSONB,
    "afterState" JSONB,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "name" VARCHAR(300) NOT NULL,
    "projectType" "ProjectType" NOT NULL DEFAULT 'ROADS',
    "location" VARCHAR(200),
    "clientName" VARCHAR(200),
    "workOrderNumber" VARCHAR(100),
    "workOrderDate" DATE,
    "contractValue" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "plannedProfit" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "plannedBudget" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "startDate" DATE,
    "endDate" DATE,
    "status" "ProjectStatus" NOT NULL DEFAULT 'PLANNED',
    "description" TEXT,
    "createdById" TEXT,
    "migrationBatchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectBillingConfig" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "taxMode" "TaxMode" NOT NULL DEFAULT 'INTRA_STATE',
    "sgstPct" DECIMAL(5,2) NOT NULL DEFAULT 9,
    "cgstPct" DECIMAL(5,2) NOT NULL DEFAULT 9,
    "igstPct" DECIMAL(5,2) NOT NULL DEFAULT 18,
    "retentionPct" DECIMAL(5,2) NOT NULL DEFAULT 5,
    "retentionBase" "RetentionBase" NOT NULL DEFAULT 'GROSS',
    "tdsPct" DECIMAL(5,2) NOT NULL DEFAULT 2,
    "labourCessPct" DECIMAL(5,2) NOT NULL DEFAULT 1,
    "escalationEnabled" BOOLEAN NOT NULL DEFAULT false,
    "advanceRecoveryPct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectBillingConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectMember" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "roleInProject" "UserRole",
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectContract" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "contractType" "ContractType" NOT NULL,
    "contractNumber" VARCHAR(100),
    "contractValue" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "scopeDescription" TEXT,
    "startDate" DATE,
    "endDate" DATE,
    "status" "ContractStatus" NOT NULL DEFAULT 'ACTIVE',
    "parentContractId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectContract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Investor" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "investorType" VARCHAR(30) NOT NULL DEFAULT 'INDIVIDUAL',
    "contactPhone" VARCHAR(20),
    "contactEmail" VARCHAR(150),
    "panNumber" VARCHAR(20),
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Investor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Investment" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "investorId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "investmentDate" DATE NOT NULL,
    "returnType" "ReturnType" NOT NULL DEFAULT 'FIXED_RETURN',
    "expectedReturn" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "returnPct" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "repaidAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "repaymentDate" DATE,
    "status" "InvestmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Investment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StandardWorkCatalog" (
    "id" TEXT NOT NULL,
    "projectType" "ProjectType" NOT NULL,
    "sectionName" VARCHAR(120) NOT NULL,
    "dsrCode" VARCHAR(40) NOT NULL,
    "description" TEXT NOT NULL,
    "descriptionTa" TEXT,
    "unit" VARCHAR(20) NOT NULL,
    "defaultRate" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "isSystem" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "StandardWorkCatalog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoqVersion" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "label" VARCHAR(100) NOT NULL,
    "isBaseline" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sourceFileName" VARCHAR(300),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BoqVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoqSection" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "titleTa" VARCHAR(200),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BoqSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoqItem" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "sectionId" TEXT,
    "contractId" TEXT,
    "itemNo" INTEGER,
    "itemCode" VARCHAR(60) NOT NULL,
    "dsrCode" VARCHAR(40),
    "description" TEXT NOT NULL,
    "unit" VARCHAR(30) NOT NULL,
    "plannedQuantity" DECIMAL(15,4) NOT NULL DEFAULT 0,
    "unitRate" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "plannedAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "isNonBoq" BOOLEAN NOT NULL DEFAULT false,
    "plannedStartDate" DATE,
    "plannedEndDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BoqItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoqAllocation" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "boqItemId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "allocatedQty" DECIMAL(15,4) NOT NULL DEFAULT 0,
    "allocationPct" DECIMAL(5,2),
    "allocatedRate" DECIMAL(15,2),
    "notes" TEXT,

    CONSTRAINT "BoqAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoqSchedule" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "boqItemId" TEXT NOT NULL,
    "periodType" "SchedulePeriodType" NOT NULL DEFAULT 'MONTHLY',
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "plannedQty" DECIMAL(15,4) NOT NULL DEFAULT 0,
    "plannedAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BoqSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailySiteReport" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "reportDate" DATE NOT NULL,
    "weather" VARCHAR(60),
    "summaryEn" TEXT,
    "summaryTa" TEXT,
    "predefinedTags" JSONB,
    "status" "ReportStatus" NOT NULL DEFAULT 'SUBMITTED',
    "submittedById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "clientSyncId" TEXT,
    "clientUpdatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailySiteReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyWorkEntry" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "boqItemId" TEXT NOT NULL,
    "quantityDone" DECIMAL(15,4) NOT NULL DEFAULT 0,
    "cycleMinutes" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyWorkEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaAttachment" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "reportId" TEXT,
    "attachmentType" "AttachmentType" NOT NULL,
    "fileName" VARCHAR(255) NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storagePath" VARCHAR(500) NOT NULL,
    "transcript" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeasurementEntry" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "boqItemId" TEXT NOT NULL,
    "raBillId" TEXT,
    "reportId" TEXT,
    "serialNo" INTEGER,
    "measurementDate" DATE NOT NULL,
    "rfiNumber" VARCHAR(100),
    "description" VARCHAR(500),
    "locationFrom" DECIMAL(10,3),
    "locationTo" DECIMAL(10,3),
    "side" VARCHAR(50),
    "nos" DECIMAL(10,3),
    "length" DECIMAL(12,4),
    "breadth" DECIMAL(12,4),
    "depth" DECIMAL(12,4),
    "quantity" DECIMAL(15,4) NOT NULL,
    "remarks" VARCHAR(300),
    "status" "MeasurementStatus" NOT NULL DEFAULT 'DRAFT',
    "createdById" TEXT,
    "verifiedById" TEXT,
    "clientSyncId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MeasurementEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaBill" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "boqVersionId" TEXT,
    "raNumber" INTEGER NOT NULL,
    "raCode" VARCHAR(50) NOT NULL,
    "billPeriodFrom" DATE NOT NULL,
    "billPeriodTo" DATE NOT NULL,
    "stage" "RaBillStage" NOT NULL DEFAULT 'BILLABLE',
    "basicUptoPrev" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "basicThisBill" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "basicUptoDate" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "escalationAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "extraItemsAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "taxMode" "TaxMode" NOT NULL DEFAULT 'INTRA_STATE',
    "sgstPct" DECIMAL(5,2) NOT NULL DEFAULT 9,
    "cgstPct" DECIMAL(5,2) NOT NULL DEFAULT 9,
    "igstPct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "sgstAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "cgstAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "igstAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "grossAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "retentionPct" DECIMAL(5,2) NOT NULL DEFAULT 5,
    "retentionBase" "RetentionBase" NOT NULL DEFAULT 'GROSS',
    "retentionAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "tdsPct" DECIMAL(5,2) NOT NULL DEFAULT 2,
    "tdsAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "labourCessPct" DECIMAL(5,2) NOT NULL DEFAULT 1,
    "labourCessAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "advanceRecovery" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "otherDeductions" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "totalDeductions" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "netPayable" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "certifiedAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "paidAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "submittedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "reviewerComment" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RaBill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaBillItem" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "raBillId" TEXT NOT NULL,
    "boqItemId" TEXT NOT NULL,
    "qtyUptoPrev" DECIMAL(15,4) NOT NULL DEFAULT 0,
    "qtyThisBill" DECIMAL(15,4) NOT NULL DEFAULT 0,
    "qtyUptoDate" DECIMAL(15,4) NOT NULL DEFAULT 0,
    "qtyBalance" DECIMAL(15,4) NOT NULL DEFAULT 0,
    "unitRate" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "amtUptoPrev" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "amtThisBill" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "amtUptoDate" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "amtBalance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "isNonBoq" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "RaBillItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaBillApproval" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "raBillId" TEXT NOT NULL,
    "actorId" TEXT,
    "actorRole" "UserRole" NOT NULL,
    "fromStage" "RaBillStage" NOT NULL,
    "toStage" "RaBillStage" NOT NULL,
    "action" "RaApprovalAction" NOT NULL,
    "comment" TEXT,
    "amount" DECIMAL(18,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaBillApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vendor" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "gstNumber" VARCHAR(20),
    "panNumber" VARCHAR(20),
    "contactPerson" VARCHAR(150),
    "phone" VARCHAR(20),
    "email" VARCHAR(150),
    "address" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Vendor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Material" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "nameTa" VARCHAR(200),
    "category" VARCHAR(80) NOT NULL,
    "unit" VARCHAR(20) NOT NULL,
    "standardRate" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "reorderLevel" DECIMAL(15,3) NOT NULL DEFAULT 0,
    "boqItemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Material_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaterialRateHistory" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "vendorId" TEXT,
    "unitRate" DECIMAL(15,2) NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "sourceRef" VARCHAR(100),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MaterialRateHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseRequisition" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "reqNumber" VARCHAR(60) NOT NULL,
    "boqItemId" TEXT,
    "requestedById" TEXT,
    "neededByDate" DATE,
    "status" "RequisitionStatus" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PurchaseRequisition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseRequisitionItem" (
    "id" TEXT NOT NULL,
    "requisitionId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "quantity" DECIMAL(15,3) NOT NULL,
    "estimatedRate" DECIMAL(15,2) NOT NULL DEFAULT 0,

    CONSTRAINT "PurchaseRequisitionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrder" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "poNumber" VARCHAR(60) NOT NULL,
    "vendorId" TEXT NOT NULL,
    "requisitionId" TEXT,
    "orderDate" DATE NOT NULL,
    "expectedDate" DATE,
    "status" "PurchaseOrderStatus" NOT NULL DEFAULT 'ISSUED',
    "totalAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrderItem" (
    "id" TEXT NOT NULL,
    "poId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "orderedQty" DECIMAL(15,3) NOT NULL,
    "unitRate" DECIMAL(15,2) NOT NULL,
    "totalAmount" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "PurchaseOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoodsReceiptNote" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "poId" TEXT,
    "vendorId" TEXT NOT NULL,
    "grnNumber" VARCHAR(60) NOT NULL,
    "receivedDate" DATE NOT NULL,
    "vehicleNo" VARCHAR(40),
    "challanNo" VARCHAR(60),
    "verifiedById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GoodsReceiptNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GrnItem" (
    "id" TEXT NOT NULL,
    "grnId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "orderedQty" DECIMAL(15,3) NOT NULL DEFAULT 0,
    "deliveredQty" DECIMAL(15,3) NOT NULL,
    "acceptedQty" DECIMAL(15,3) NOT NULL,
    "rejectedQty" DECIMAL(15,3) NOT NULL DEFAULT 0,
    "qualityStatus" "QualityStatus" NOT NULL DEFAULT 'ACCEPTED',
    "unitRate" DECIMAL(15,2) NOT NULL,
    "remarks" TEXT,

    CONSTRAINT "GrnItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaterialStockLedger" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "boqItemId" TEXT,
    "movementType" "StockMovementType" NOT NULL,
    "quantityDelta" DECIMAL(15,3) NOT NULL,
    "unitRate" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "totalCost" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "referenceType" VARCHAR(50),
    "referenceId" VARCHAR(100),
    "remarks" TEXT,
    "recordedById" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "clientSyncId" TEXT,

    CONSTRAINT "MaterialStockLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Equipment" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "assetCode" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "make" VARCHAR(100),
    "model" VARCHAR(100),
    "capacity" VARCHAR(80),
    "ownership" "OwnershipType" NOT NULL DEFAULT 'OWNED',
    "hourlyRate" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "serviceIntervalHours" DECIMAL(10,2) NOT NULL DEFAULT 250,
    "currentMeterHours" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "nextServiceHours" DECIMAL(10,2) NOT NULL DEFAULT 250,
    "status" "EquipmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Equipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentAssignment" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "boqItemId" TEXT,
    "assignedFrom" DATE NOT NULL,
    "assignedTo" DATE,
    "operatorName" VARCHAR(120),
    "status" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "EquipmentAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentLog" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "boqItemId" TEXT,
    "logDate" DATE NOT NULL,
    "productiveHours" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "idleHours" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "downtimeHours" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "downtimeReason" VARCHAR(200),
    "tripOrigin" VARCHAR(120),
    "tripDestination" VARCHAR(120),
    "tripPurpose" VARCHAR(200),
    "fuelLitres" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "fuelCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "rentalOrOpCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "recordedById" TEXT,
    "clientSyncId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EquipmentLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentMaintenance" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "maintenanceType" "MaintenanceType" NOT NULL,
    "serviceDate" DATE NOT NULL,
    "meterHoursAtService" DECIMAL(10,2) NOT NULL,
    "nextDueHours" DECIMAL(10,2),
    "description" TEXT NOT NULL,
    "cost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "performedBy" VARCHAR(150),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EquipmentMaintenance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SparePart" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "partCode" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "unit" VARCHAR(20) NOT NULL,
    "stockQty" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "unitCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "reorderLevel" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "SparePart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SparePartUsage" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "maintenanceId" TEXT NOT NULL,
    "sparePartId" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "totalCost" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "SparePartUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkerRole" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "nameTa" VARCHAR(100),
    "dailyWageRate" DECIMAL(10,2) NOT NULL DEFAULT 0,

    CONSTRAINT "WorkerRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManpowerLog" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "workerRoleId" TEXT NOT NULL,
    "boqItemId" TEXT,
    "reportId" TEXT,
    "logDate" DATE NOT NULL,
    "workerCount" INTEGER NOT NULL DEFAULT 1,
    "hoursWorked" DECIMAL(8,2) NOT NULL DEFAULT 8,
    "overtimeHours" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "wageCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "recordedById" TEXT,
    "clientSyncId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManpowerLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectExpense" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "boqItemId" TEXT,
    "vendorId" TEXT,
    "expenseType" "ExpenseType" NOT NULL DEFAULT 'MISC',
    "category" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(15,2) NOT NULL,
    "expenseDate" DATE NOT NULL,
    "dueDate" DATE,
    "invoiceNumber" VARCHAR(100),
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "recordedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MigrationBatch" (
    "id" TEXT NOT NULL,
    "sourceSystem" VARCHAR(50) NOT NULL,
    "status" VARCHAR(30) NOT NULL,
    "summary" JSONB,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "rolledBackAt" TIMESTAMP(3),

    CONSTRAINT "MigrationBatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_organizationId_idx" ON "User"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "RolePermission_role_permission_key" ON "RolePermission"("role", "permission");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_projectId_createdAt_idx" ON "AuditLog"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");

-- CreateIndex
CREATE UNIQUE INDEX "Project_code_key" ON "Project"("code");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectBillingConfig_projectId_key" ON "ProjectBillingConfig"("projectId");

-- CreateIndex
CREATE INDEX "ProjectMember_userId_idx" ON "ProjectMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectMember_projectId_userId_key" ON "ProjectMember"("projectId", "userId");

-- CreateIndex
CREATE INDEX "ProjectContract_projectId_organizationId_idx" ON "ProjectContract"("projectId", "organizationId");

-- CreateIndex
CREATE INDEX "Investment_projectId_idx" ON "Investment"("projectId");

-- CreateIndex
CREATE INDEX "StandardWorkCatalog_projectType_sectionName_idx" ON "StandardWorkCatalog"("projectType", "sectionName");

-- CreateIndex
CREATE UNIQUE INDEX "StandardWorkCatalog_projectType_dsrCode_key" ON "StandardWorkCatalog"("projectType", "dsrCode");

-- CreateIndex
CREATE UNIQUE INDEX "BoqVersion_projectId_versionNumber_key" ON "BoqVersion"("projectId", "versionNumber");

-- CreateIndex
CREATE INDEX "BoqSection_versionId_sortOrder_idx" ON "BoqSection"("versionId", "sortOrder");

-- CreateIndex
CREATE INDEX "BoqItem_projectId_itemCode_idx" ON "BoqItem"("projectId", "itemCode");

-- CreateIndex
CREATE UNIQUE INDEX "BoqItem_versionId_itemCode_key" ON "BoqItem"("versionId", "itemCode");

-- CreateIndex
CREATE INDEX "BoqAllocation_projectId_boqItemId_idx" ON "BoqAllocation"("projectId", "boqItemId");

-- CreateIndex
CREATE INDEX "BoqSchedule_projectId_periodStart_idx" ON "BoqSchedule"("projectId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "BoqSchedule_boqItemId_periodStart_key" ON "BoqSchedule"("boqItemId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "DailySiteReport_clientSyncId_key" ON "DailySiteReport"("clientSyncId");

-- CreateIndex
CREATE INDEX "DailySiteReport_projectId_reportDate_idx" ON "DailySiteReport"("projectId", "reportDate");

-- CreateIndex
CREATE INDEX "DailyWorkEntry_projectId_boqItemId_idx" ON "DailyWorkEntry"("projectId", "boqItemId");

-- CreateIndex
CREATE INDEX "MediaAttachment_projectId_reportId_idx" ON "MediaAttachment"("projectId", "reportId");

-- CreateIndex
CREATE UNIQUE INDEX "MeasurementEntry_clientSyncId_key" ON "MeasurementEntry"("clientSyncId");

-- CreateIndex
CREATE INDEX "MeasurementEntry_projectId_boqItemId_measurementDate_idx" ON "MeasurementEntry"("projectId", "boqItemId", "measurementDate");

-- CreateIndex
CREATE INDEX "MeasurementEntry_raBillId_idx" ON "MeasurementEntry"("raBillId");

-- CreateIndex
CREATE INDEX "RaBill_projectId_stage_idx" ON "RaBill"("projectId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "RaBill_projectId_contractId_raNumber_key" ON "RaBill"("projectId", "contractId", "raNumber");

-- CreateIndex
CREATE INDEX "RaBillItem_projectId_boqItemId_idx" ON "RaBillItem"("projectId", "boqItemId");

-- CreateIndex
CREATE UNIQUE INDEX "RaBillItem_raBillId_boqItemId_key" ON "RaBillItem"("raBillId", "boqItemId");

-- CreateIndex
CREATE INDEX "RaBillApproval_raBillId_createdAt_idx" ON "RaBillApproval"("raBillId", "createdAt");

-- CreateIndex
CREATE INDEX "Vendor_projectId_idx" ON "Vendor"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "Material_projectId_code_key" ON "Material"("projectId", "code");

-- CreateIndex
CREATE INDEX "MaterialRateHistory_materialId_effectiveDate_idx" ON "MaterialRateHistory"("materialId", "effectiveDate");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseRequisition_projectId_reqNumber_key" ON "PurchaseRequisition"("projectId", "reqNumber");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrder_projectId_poNumber_key" ON "PurchaseOrder"("projectId", "poNumber");

-- CreateIndex
CREATE UNIQUE INDEX "GoodsReceiptNote_projectId_grnNumber_key" ON "GoodsReceiptNote"("projectId", "grnNumber");

-- CreateIndex
CREATE UNIQUE INDEX "MaterialStockLedger_clientSyncId_key" ON "MaterialStockLedger"("clientSyncId");

-- CreateIndex
CREATE INDEX "MaterialStockLedger_projectId_materialId_occurredAt_idx" ON "MaterialStockLedger"("projectId", "materialId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "Equipment_projectId_assetCode_key" ON "Equipment"("projectId", "assetCode");

-- CreateIndex
CREATE INDEX "EquipmentAssignment_projectId_equipmentId_idx" ON "EquipmentAssignment"("projectId", "equipmentId");

-- CreateIndex
CREATE UNIQUE INDEX "EquipmentLog_clientSyncId_key" ON "EquipmentLog"("clientSyncId");

-- CreateIndex
CREATE INDEX "EquipmentLog_projectId_equipmentId_logDate_idx" ON "EquipmentLog"("projectId", "equipmentId", "logDate");

-- CreateIndex
CREATE INDEX "EquipmentMaintenance_projectId_equipmentId_idx" ON "EquipmentMaintenance"("projectId", "equipmentId");

-- CreateIndex
CREATE UNIQUE INDEX "SparePart_projectId_partCode_key" ON "SparePart"("projectId", "partCode");

-- CreateIndex
CREATE UNIQUE INDEX "WorkerRole_projectId_name_key" ON "WorkerRole"("projectId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "ManpowerLog_clientSyncId_key" ON "ManpowerLog"("clientSyncId");

-- CreateIndex
CREATE INDEX "ManpowerLog_projectId_logDate_idx" ON "ManpowerLog"("projectId", "logDate");

-- CreateIndex
CREATE INDEX "ProjectExpense_projectId_expenseDate_idx" ON "ProjectExpense"("projectId", "expenseDate");

-- CreateIndex
CREATE INDEX "ProjectExpense_projectId_boqItemId_idx" ON "ProjectExpense"("projectId", "boqItemId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectBillingConfig" ADD CONSTRAINT "ProjectBillingConfig_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectMember" ADD CONSTRAINT "ProjectMember_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectMember" ADD CONSTRAINT "ProjectMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectContract" ADD CONSTRAINT "ProjectContract_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectContract" ADD CONSTRAINT "ProjectContract_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectContract" ADD CONSTRAINT "ProjectContract_parentContractId_fkey" FOREIGN KEY ("parentContractId") REFERENCES "ProjectContract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Investor" ADD CONSTRAINT "Investor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Investment" ADD CONSTRAINT "Investment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Investment" ADD CONSTRAINT "Investment_investorId_fkey" FOREIGN KEY ("investorId") REFERENCES "Investor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqVersion" ADD CONSTRAINT "BoqVersion_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqVersion" ADD CONSTRAINT "BoqVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqSection" ADD CONSTRAINT "BoqSection_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqSection" ADD CONSTRAINT "BoqSection_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "BoqVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqItem" ADD CONSTRAINT "BoqItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqItem" ADD CONSTRAINT "BoqItem_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "BoqVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqItem" ADD CONSTRAINT "BoqItem_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "BoqSection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqItem" ADD CONSTRAINT "BoqItem_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "ProjectContract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqAllocation" ADD CONSTRAINT "BoqAllocation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqAllocation" ADD CONSTRAINT "BoqAllocation_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqAllocation" ADD CONSTRAINT "BoqAllocation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqSchedule" ADD CONSTRAINT "BoqSchedule_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqSchedule" ADD CONSTRAINT "BoqSchedule_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailySiteReport" ADD CONSTRAINT "DailySiteReport_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailySiteReport" ADD CONSTRAINT "DailySiteReport_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailySiteReport" ADD CONSTRAINT "DailySiteReport_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyWorkEntry" ADD CONSTRAINT "DailyWorkEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyWorkEntry" ADD CONSTRAINT "DailyWorkEntry_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "DailySiteReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyWorkEntry" ADD CONSTRAINT "DailyWorkEntry_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAttachment" ADD CONSTRAINT "MediaAttachment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAttachment" ADD CONSTRAINT "MediaAttachment_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "DailySiteReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeasurementEntry" ADD CONSTRAINT "MeasurementEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeasurementEntry" ADD CONSTRAINT "MeasurementEntry_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeasurementEntry" ADD CONSTRAINT "MeasurementEntry_raBillId_fkey" FOREIGN KEY ("raBillId") REFERENCES "RaBill"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeasurementEntry" ADD CONSTRAINT "MeasurementEntry_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "DailySiteReport"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaBill" ADD CONSTRAINT "RaBill_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaBill" ADD CONSTRAINT "RaBill_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "ProjectContract"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaBill" ADD CONSTRAINT "RaBill_boqVersionId_fkey" FOREIGN KEY ("boqVersionId") REFERENCES "BoqVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaBillItem" ADD CONSTRAINT "RaBillItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaBillItem" ADD CONSTRAINT "RaBillItem_raBillId_fkey" FOREIGN KEY ("raBillId") REFERENCES "RaBill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaBillItem" ADD CONSTRAINT "RaBillItem_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaBillApproval" ADD CONSTRAINT "RaBillApproval_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaBillApproval" ADD CONSTRAINT "RaBillApproval_raBillId_fkey" FOREIGN KEY ("raBillId") REFERENCES "RaBill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaBillApproval" ADD CONSTRAINT "RaBillApproval_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vendor" ADD CONSTRAINT "Vendor_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Material" ADD CONSTRAINT "Material_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Material" ADD CONSTRAINT "Material_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialRateHistory" ADD CONSTRAINT "MaterialRateHistory_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialRateHistory" ADD CONSTRAINT "MaterialRateHistory_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialRateHistory" ADD CONSTRAINT "MaterialRateHistory_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseRequisition" ADD CONSTRAINT "PurchaseRequisition_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseRequisition" ADD CONSTRAINT "PurchaseRequisition_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseRequisitionItem" ADD CONSTRAINT "PurchaseRequisitionItem_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "PurchaseRequisition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseRequisitionItem" ADD CONSTRAINT "PurchaseRequisitionItem_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "PurchaseRequisition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceiptNote" ADD CONSTRAINT "GoodsReceiptNote_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceiptNote" ADD CONSTRAINT "GoodsReceiptNote_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceiptNote" ADD CONSTRAINT "GoodsReceiptNote_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GrnItem" ADD CONSTRAINT "GrnItem_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "GoodsReceiptNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GrnItem" ADD CONSTRAINT "GrnItem_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialStockLedger" ADD CONSTRAINT "MaterialStockLedger_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialStockLedger" ADD CONSTRAINT "MaterialStockLedger_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialStockLedger" ADD CONSTRAINT "MaterialStockLedger_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Equipment" ADD CONSTRAINT "Equipment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentAssignment" ADD CONSTRAINT "EquipmentAssignment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentAssignment" ADD CONSTRAINT "EquipmentAssignment_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentAssignment" ADD CONSTRAINT "EquipmentAssignment_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentLog" ADD CONSTRAINT "EquipmentLog_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentLog" ADD CONSTRAINT "EquipmentLog_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentLog" ADD CONSTRAINT "EquipmentLog_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentMaintenance" ADD CONSTRAINT "EquipmentMaintenance_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentMaintenance" ADD CONSTRAINT "EquipmentMaintenance_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SparePart" ADD CONSTRAINT "SparePart_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SparePartUsage" ADD CONSTRAINT "SparePartUsage_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SparePartUsage" ADD CONSTRAINT "SparePartUsage_maintenanceId_fkey" FOREIGN KEY ("maintenanceId") REFERENCES "EquipmentMaintenance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SparePartUsage" ADD CONSTRAINT "SparePartUsage_sparePartId_fkey" FOREIGN KEY ("sparePartId") REFERENCES "SparePart"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkerRole" ADD CONSTRAINT "WorkerRole_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManpowerLog" ADD CONSTRAINT "ManpowerLog_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManpowerLog" ADD CONSTRAINT "ManpowerLog_workerRoleId_fkey" FOREIGN KEY ("workerRoleId") REFERENCES "WorkerRole"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManpowerLog" ADD CONSTRAINT "ManpowerLog_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManpowerLog" ADD CONSTRAINT "ManpowerLog_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "DailySiteReport"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectExpense" ADD CONSTRAINT "ProjectExpense_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectExpense" ADD CONSTRAINT "ProjectExpense_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectExpense" ADD CONSTRAINT "ProjectExpense_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

