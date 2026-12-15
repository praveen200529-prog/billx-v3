import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import axe from 'axe-core';
import i18n from '../i18n';
import { AuthProvider } from '../context/AuthContext';
import { AnalyticsPage } from '../features/analytics/AnalyticsPage';
import { api } from '../api/client';

vi.mock('../api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
  },
}));

// ResponsiveContainer in jsdom needs non-zero bounding box mock
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div style={{ width: 600, height: 300 }}>{children}</div>
    ),
  };
});

const mockedApi = api as unknown as { get: ReturnType<typeof vi.fn> };

const pmUser = {
  id: 'u1',
  name: 'PM User',
  email: 'pm@billxv3.com',
  role: 'ADMIN' as const,
  preferredLanguage: 'en' as const,
  organizationId: 'org1',
  organizationName: 'BillX Infra',
  permissions: [],
};

async function runA11y(container: HTMLElement) {
  const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(results.violations).toEqual([]);
}

describe('Phase 3 4M Analytics, Live EVM & Accessibility', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.setItem('billx_v3_user', JSON.stringify(pmUser));
    localStorage.setItem('billx_v3_token', 'test-token');
    await i18n.changeLanguage('en');

    mockedApi.get.mockImplementation((url: string) => {
      if (url.endsWith('/4m')) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              material: {
                totalIssuedCost: 120000,
                totalWastedCost: 6000,
                overallWastePct: 4.8,
                lowStockCount: 1,
                items: [],
              },
              manpower: {
                totalManHours: 800,
                totalOvertimeHours: 40,
                totalWageCost: 90000,
                manHoursPerUnit: 2.5,
                byTrade: [{ role: 'Mason', manHours: 400, wageCost: 50000 }],
              },
              machine: {
                equipmentCount: 2,
                fleetUtilizationPct: 86,
                productiveHours: 43,
                downtimeHours: 7,
                totalFuelLitres: 210,
                totalOpCost: 75000,
                totalMaintCost: 12000,
                serviceDueCount: 1,
                assets: [{ assetCode: 'EX-01', name: 'Excavator', utilizationPct: 86, opCost: 75000 }],
              },
              method: {
                dsrCount: 12,
                workEntriesCount: 18,
                avgCycleMinutes: 42,
                measurementCount: 10,
                measurementVerificationRate: 90,
                raBillCount: 2,
                billRejectionRate: 0,
              },
              dataLineage: {
                material: '5 Materials via immutable MaterialStockLedger',
                manpower: '15 ManpowerLogs across 4 WorkerRoles',
              },
            },
          },
        });
      }
      if (url.endsWith('/evm')) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              evm: {
                bac: 1000000,
                pv: 400000,
                ev: 420000,
                ac: 390000,
                sv: 20000,
                cv: 30000,
                spi: 1.05,
                cpi: 1.077,
                eac: 928505,
                etc: 538505,
                vac: 71495,
                percentComplete: 42,
                statusFlag: 'ON_TRACK',
              },
              sCurve: [
                {
                  month: '2026-11',
                  pvCumulative: 200000,
                  evCumulative: 210000,
                  acCumulative: 195000,
                  cashInCumulative: 150000,
                },
                {
                  month: '2026-12',
                  pvCumulative: 400000,
                  evCumulative: 420000,
                  acCumulative: 390000,
                  cashInCumulative: 300000,
                },
              ],
              lineage: {
                evSource: '2 RA Bills + 1 unbilled VERIFIED Measurement',
              },
            },
          },
        });
      }
      if (url.endsWith('/summary')) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              kpis: {
                completionPct: 42,
                billedGross: 450000,
                totalReceived: 300000,
                pendingReceivables: 150000,
                totalExpenses: 390000,
                vendorDues: 45000,
                costOverrun: 0,
                openPoCommitments: 85000,
                overdueMaintenanceCount: 1,
              },
            },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });
  });

  it('AnalyticsPage displays EVM KPIs, switches to 4M and Data Lineage, and passes axe-core', async () => {
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/projects/proj-1/analytics']}>
            <main>
              <Routes>
                <Route path="/projects/:projectId/analytics" element={<AnalyticsPage />} />
              </Routes>
            </main>
          </MemoryRouter>
        </AuthProvider>
      </I18nextProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('1.05')).toBeInTheDocument();
      expect(screen.getByText('1.077')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Show Data Lineage/i }));
    expect(screen.getByText(/Metric Data Lineage/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /4M Breakdown/i }));
    await waitFor(() => {
      expect(screen.getByText(/86% util/i)).toBeInTheDocument();
    });

    await runA11y(container);
  });
});
