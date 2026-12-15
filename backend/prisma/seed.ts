import bcrypt from 'bcryptjs';
import {
  EquipmentStatus,
  OrgType,
  OwnershipType,
  PrismaClient,
  ProjectStatus,
  ProjectType,
  StockMovementType,
  UserRole,
} from '@prisma/client';
import { STANDARD_WORK_CATALOG } from '../src/modules/boq/catalogData';

const prisma = new PrismaClient();

async function seed() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
    throw new Error('Refusing to run dev seed in production without ALLOW_PROD_SEED=true');
  }

  console.log('Seeding BillX V3 catalog & baseline users...');

  // 1. Seed CPWD / DSR Work Catalog (idempotent upsert)
  for (const item of STANDARD_WORK_CATALOG) {
    await prisma.standardWorkCatalog.upsert({
      where: {
        projectType_dsrCode: {
          projectType: item.projectType,
          dsrCode: item.dsrCode,
        },
      },
      update: {
        sectionName: item.sectionName,
        description: item.description,
        descriptionTa: item.descriptionTa,
        unit: item.unit,
        defaultRate: item.defaultRate,
      },
      create: item,
    });
  }

  // 2. Organizations
  const mainOrg = await prisma.organization.upsert({
    where: { id: '10000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '10000000-0000-0000-0000-000000000001',
      name: 'BillX Infra Constructions Pvt Ltd',
      orgType: OrgType.MAIN_CONTRACTOR,
      gstNumber: '33AABCB1234P1ZR',
      contactPerson: 'Rajesh Kumar',
      contactEmail: 'admin@billxv3.com',
    },
  });

  const ownerOrg = await prisma.organization.upsert({
    where: { id: '10000000-0000-0000-0000-000000000002' },
    update: {},
    create: {
      id: '10000000-0000-0000-0000-000000000002',
      name: 'State Highways & Infra Capital',
      orgType: OrgType.OWNER,
      contactPerson: 'Venkat Subramanian',
      contactEmail: 'investor@billxv3.com',
    },
  });

  const passwordHash = await bcrypt.hash('Password@123', 12);

  // 3. Role-diverse users
  const usersToSeed = [
    {
      id: '20000000-0000-0000-0000-000000000001',
      name: 'System Admin',
      email: 'admin@billxv3.com',
      role: UserRole.ADMIN,
      organizationId: mainOrg.id,
      preferredLanguage: 'en',
    },
    {
      id: '20000000-0000-0000-0000-000000000002',
      name: 'Arun Project Manager',
      email: 'pm@billxv3.com',
      role: UserRole.PROJECT_MANAGER,
      organizationId: mainOrg.id,
      preferredLanguage: 'en',
    },
    {
      id: '20000000-0000-0000-0000-000000000003',
      name: 'Karthik Site Engineer',
      email: 'engineer@billxv3.com',
      role: UserRole.SITE_ENGINEER,
      organizationId: mainOrg.id,
      preferredLanguage: 'ta',
    },
    {
      id: '20000000-0000-0000-0000-000000000004',
      name: 'Meenakshi Investor',
      email: 'investor@billxv3.com',
      role: UserRole.INVESTOR,
      organizationId: ownerOrg.id,
      preferredLanguage: 'en',
    },
  ];

  for (const u of usersToSeed) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash },
    });
  }

  // 4. Sample Demo Project
  const project = await prisma.project.upsert({
    where: { code: 'NH-45-BYPASS' },
    update: {},
    create: {
      id: '30000000-0000-0000-0000-000000000001',
      code: 'NH-45-BYPASS',
      name: 'NH-45 Bypass Four-Laning & Culvert Works',
      projectType: ProjectType.ROADS,
      location: 'Tiruchirappalli, Tamil Nadu',
      clientName: 'State Highways Department',
      workOrderNumber: 'WO/TN/2026/108',
      contractValue: 25000000,
      plannedProfit: 3750000,
      plannedBudget: 21250000,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2026-12-31'),
      status: ProjectStatus.ONGOING,
      createdById: '20000000-0000-0000-0000-000000000001',
      billingConfig: { create: {} },
    },
  });

  // Assign PM, Engineer, and Investor to sample project
  for (const u of usersToSeed.slice(1)) {
    await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: project.id, userId: u.id } },
      update: {},
      create: { projectId: project.id, userId: u.id, roleInProject: u.role },
    });
  }

  // 5. Second Demo Project (Buildings) so Top Workspace Project Switcher switches cleanly
  const projectBldg = await prisma.project.upsert({
    where: { code: 'MED-BLD-02' },
    update: {},
    create: {
      id: '30000000-0000-0000-0000-000000000002',
      code: 'MED-BLD-02',
      name: 'District Medical Wing & RCC Annex',
      projectType: ProjectType.BUILDINGS,
      location: 'Madurai, Tamil Nadu',
      clientName: 'Public Works Department',
      workOrderNumber: 'WO/PWD/2026/214',
      contractValue: 18000000,
      plannedProfit: 2700000,
      plannedBudget: 15300000,
      startDate: new Date('2026-02-01'),
      endDate: new Date('2026-12-31'),
      status: ProjectStatus.ONGOING,
      createdById: '20000000-0000-0000-0000-000000000001',
      billingConfig: { create: {} },
    },
  });

  // 6. V3.1 Company-Wide Pool Seed (Materials, 10 Lorries, Workers)
  const poolMatId = '40000000-0000-0000-0000-000000000001';
  const existingPoolMat = await prisma.material.findFirst({ where: { id: poolMatId } });
  if (!existingPoolMat) {
    await prisma.material.create({
      data: {
        id: poolMatId,
        projectId: null,
        code: 'CEM-OPC53',
        name: 'OPC 53 Grade Cement',
        nameTa: 'OPC 53 கிரேடு சிமெண்ட்',
        category: 'Cement & Steel',
        unit: 'BAG',
        standardRate: 400,
        reorderLevel: 100,
      },
    });
    const seedLedger = [
      {
        id: '41000000-0000-0000-0000-000000000001',
        projectId: null,
        materialId: poolMatId,
        movementType: StockMovementType.OPENING,
        quantityDelta: 1000,
        unitRate: 400,
        totalCost: 400000,
        referenceType: 'COMPANY_OPENING',
        remarks: 'Central Warehouse Initial Stock',
        recordedById: '20000000-0000-0000-0000-000000000001',
      },
      {
        id: '41000000-0000-0000-0000-000000000002',
        projectId: project.id,
        toProjectId: project.id,
        materialId: poolMatId,
        movementType: StockMovementType.ALLOCATE,
        quantityDelta: 400,
        unitRate: 400,
        totalCost: 160000,
        referenceType: 'POOL_ALLOCATE',
        remarks: 'Dispatched to NH-45 Bypass',
        recordedById: '20000000-0000-0000-0000-000000000001',
      },
      {
        id: '41000000-0000-0000-0000-000000000003',
        projectId: projectBldg.id,
        toProjectId: projectBldg.id,
        materialId: poolMatId,
        movementType: StockMovementType.ALLOCATE,
        quantityDelta: 300,
        unitRate: 400,
        totalCost: 120000,
        referenceType: 'POOL_ALLOCATE',
        remarks: 'Dispatched to Medical Wing',
        recordedById: '20000000-0000-0000-0000-000000000001',
      },
      {
        id: '41000000-0000-0000-0000-000000000004',
        projectId: project.id,
        materialId: poolMatId,
        movementType: StockMovementType.SITE_RECEIPT,
        quantityDelta: 350,
        unitRate: 400,
        totalCost: 140000,
        referenceType: 'SITE_RECEIPT',
        remarks: 'Verified site receipt (50 bags short in transit)',
        recordedById: '20000000-0000-0000-0000-000000000003',
      },
      {
        id: '41000000-0000-0000-0000-000000000005',
        projectId: project.id,
        materialId: poolMatId,
        movementType: StockMovementType.SITE_ISSUE,
        quantityDelta: -200,
        unitRate: 400,
        totalCost: 80000,
        referenceType: 'SITE_ISSUE',
        remarks: 'Culvert slab pouring',
        recordedById: '20000000-0000-0000-0000-000000000003',
      },
      {
        id: '41000000-0000-0000-0000-000000000006',
        projectId: project.id,
        fromProjectId: project.id,
        toProjectId: null,
        materialId: poolMatId,
        movementType: StockMovementType.RETURN,
        quantityDelta: 50,
        unitRate: 400,
        totalCost: 20000,
        referenceType: 'RETURN',
        remarks: 'Surplus returned to Company Pool',
        recordedById: '20000000-0000-0000-0000-000000000003',
      },
      {
        id: '41000000-0000-0000-0000-000000000007',
        projectId: project.id,
        materialId: poolMatId,
        movementType: StockMovementType.WASTE,
        quantityDelta: -10,
        unitRate: 400,
        totalCost: 4000,
        referenceType: 'WASTE',
        remarks: 'Rain damaged bags',
        recordedById: '20000000-0000-0000-0000-000000000003',
      },
    ];
    for (const row of seedLedger) {
      await prisma.materialStockLedger.create({ data: row });
    }
  }

  for (let i = 1; i <= 10; i++) {
    const eqId = `50000000-0000-0000-0000-${String(i).padStart(12, '0')}`;
    const existingEq = await prisma.equipment.findFirst({ where: { id: eqId } });
    if (!existingEq) {
      await prisma.equipment.create({
        data: {
          id: eqId,
          projectId: null,
          assetCode: `LOR-${String(i).padStart(3, '0')}`,
          name: `Tipper Lorry #${i}`,
          make: 'Tata Motors',
          model: 'Prima 2830.K',
          capacity: '16 Cum',
          ownership: OwnershipType.OWNED,
          hourlyRate: 1850,
          serviceIntervalHours: 250,
          nextServiceHours: 250,
          status: EquipmentStatus.ACTIVE,
        },
      });
      if (i <= 5) {
        await prisma.equipmentAssignment.create({
          data: {
            projectId: project.id,
            equipmentId: eqId,
            assignedFrom: new Date('2026-01-01'),
            assignedTo: new Date('2026-12-31'),
            operatorName: `Driver ${i}`,
            status: 'ACTIVE',
          },
        });
      } else if (i <= 9) {
        await prisma.equipmentAssignment.create({
          data: {
            projectId: projectBldg.id,
            equipmentId: eqId,
            assignedFrom: new Date('2026-02-01'),
            assignedTo: new Date('2026-12-31'),
            operatorName: `Driver ${i}`,
            status: 'ACTIVE',
          },
        });
      }
    }
  }

  await prisma.worker.upsert({
    where: { employeeCode: 'WRK-001' },
    update: {},
    create: {
      id: '60000000-0000-0000-0000-000000000001',
      organizationId: mainOrg.id,
      employeeCode: 'WRK-001',
      name: 'R. Muruganandam',
      nameTa: 'ஆர். முருகானந்தம்',
      skill: 'Master Mason',
      dailyWageRate: 1100,
      phone: '+91 98421 00101',
      status: 'AVAILABLE',
    },
  });

  console.log('Seed completed cleanly.');
}

seed()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
