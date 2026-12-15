# BillX V3 — Enterprise Construction PM, Inventory, 4M Analytics & RA Billing Platform

BillX V3 is a full-stack, mobile-first, bilingual (**English + Tamil**), offline-capable PWA platform for infrastructure and building contractors.

## Architecture Overview

- **Backend (`backend/`)**: Node.js + TypeScript + Express 5 + PostgreSQL + Prisma ORM (`prisma/schema.prisma`)
  - **RBAC & Tenant Isolation**: 5 canonical roles (`ADMIN`, `PROJECT_MANAGER`, `SITE_ENGINEER`, `INVESTOR`, `FINANCIER`) with server-side permission checks (`authorize`) + `projectId` membership/investor scope enforcement (`requireProjectScope`) and security audit logs (`AuditLog` for both `SUCCESS` and `DENIED` actions).
  - **IS 1200 BOQ Templates & Strict Parser**: ExcelJS templates for 6 project types (`ROADS`, `BUILDINGS`, `BRIDGES`, `CULVERTS_DRAINAGE`, `IRRIGATION_CANAL`, `WATER_SUPPLY`) + `"OTHER"` fallback; strict non-guessing parser flagging ambiguous units, unmatched catalog rows, and math errors; immutable baseline versioning.
  - **Field & Billing Workflows**: Bilingual Daily Site Reports (quick phrases, photo/voice upload, voice dictation, draft/undo), Digital Measurement Book (`Nos × L × B × D`), RA Billing lifecycle (`BILLABLE -> SUBMITTED -> APPROVED -> PAID/PARTIALLY_PAID/REJECTED`), Excel/PDF exports.
  - **Operations (Phase 2)**: Vendors, Material Rate History, BOQ-linked Purchase Requisitions, POs, GRNs with quality verification (`ACCEPTED | PARTIAL | REJECTED`), immutable `MaterialStockLedger`, Stock Reconciliation, Fleet & Machinery utilization/fuel/maintenance alerts & spare parts, Manpower attendance, and Direct Expenses/Vendor Dues.
  - **Intelligence & Offline Sync (Phase 3)**: 4M Analytics (Material, Manpower, Machine, Method), live EVM (`PV`, `EV`, `AC`, `SV`, `CV`, `SPI`, `CPI`, `EAC`, `ETC`, `VAC`, monthly S-Curve) with Data Lineage transparency, Summary Exports (`CSV`, `XLSX`, `PDF`), and IndexedDB offline sync batch engine with timestamp conflict detection.
- **Frontend (`frontend/`)**: React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Recharts + `i18next` (`en`/`ta`) + `vite-plugin-pwa` + `dexie` IndexedDB.
- **Migration (`migration/`)**: Non-destructive V2 MariaDB SQL dump ETL (`migrate_v2_to_v3.ts`) & batch rollback (`rollback_v2_migration.ts`).

## Local Setup

1. Start PostgreSQL (via local service or `docker-compose up -d db`).
2. Configure `backend/.env` (see `backend/.env.example`):
   ```bash
   cd backend
   npm install
   npx prisma migrate deploy
   npx prisma generate
   npm run prisma:seed
   npm run dev
   ```
3. Start the frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

### Seeded Demo Accounts (Password: `Password@123`)
- Admin: `admin@billxv3.com`
- Project Manager: `pm@billxv3.com`
- Site Engineer: `engineer@billxv3.com`
- Investor: `investor@billxv3.com`

## Verification Commands

- Backend: `cd backend && npm run typecheck && npm test && npm run build`
- Frontend: `cd frontend && npm run typecheck && npm test && npm run build`
