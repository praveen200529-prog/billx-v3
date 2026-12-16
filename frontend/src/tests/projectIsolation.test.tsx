import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import axe from 'axe-core';
import i18n from '../i18n';
import { AuthProvider } from '../context/AuthContext';
import { AppShell } from '../components/AppShell';
import { BoqPage } from '../features/boq/BoqPage';
import { SiteReportsPage } from '../features/site-reports/SiteReportsPage';
import { api } from '../api/client';

vi.mock('../api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
  },
}));

const mockedApi = api as unknown as {
  get: ReturnType<typeof vi.fn>;
  post: ReturnType<typeof vi.fn>;
};

const pmUser = {
  id: 'pm-1',
  name: 'Ramesh PM',
  email: 'pm@billxv3.com',
  role: 'PROJECT_MANAGER' as const,
  preferredLanguage: 'en' as const,
  organizationId: 'org1',
  organizationName: 'BillX Infra',
  permissions: [
    'project:read',
    'boq:read',
    'boq:write',
    'boq:baseline:lock',
    'dsr:read',
    'dsr:write',
    'dsr:approve',
    'measurement:read',
    'measurement:write',
  ],
};

const PROJECTS = [
  {
    id: 'proj-a',
    code: 'NH-45',
    name: 'NH-45 Bypass',
    projectType: 'ROADS',
    plannedBudget: 42000000,
    contractValue: 50000000,
  },
  {
    id: 'proj-b',
    code: 'BLD-02',
    name: 'Medical Block Construction',
    projectType: 'BUILDINGS',
    plannedBudget: 21000000,
    contractValue: 25000000,
  },
  {
    id: 'proj-c',
    code: 'BRG-03',
    name: 'Empty BOQ Bridge',
    projectType: 'BRIDGES',
    plannedBudget: 15000000,
    contractValue: 18000000,
  },
];

async function runA11y(container: HTMLElement) {
  const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(results.violations).toEqual([]);
}

describe('Project-Wise BOQ & Daily Site Report Isolation', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('billx_v3_user', JSON.stringify(pmUser));
    localStorage.setItem('billx_v3_token', 'test-token');
    localStorage.setItem('billx_v3_project', 'proj-a');
    await i18n.changeLanguage('en');

    mockedApi.post.mockResolvedValue({ data: { success: true } });
    mockedApi.get.mockImplementation((url: string) => {
      if (url === '/projects' || url.startsWith('/projects?')) {
        return Promise.resolve({ data: { success: true, data: PROJECTS } });
      }
      if (url.startsWith('/projects/')) {
        const pid = url.split('/')[2];
        const found = PROJECTS.find((p) => p.id === pid);
        if (found) return Promise.resolve({ data: { success: true, data: found } });
      }
      if (url === '/site-reports/phrases') {
        return Promise.resolve({
          data: {
            success: true,
            data: [{ id: 'p1', en: 'Bituminous surfacing completed', ta: 'தார் பணி முடிந்தது' }],
          },
        });
      }
      if (url.includes('/boq/projects/proj-a/items')) {
        return Promise.resolve({
          data: {
            success: true,
            version: { id: 'ver-a', versionNumber: 1, label: 'NH-45 Baseline', isBaseline: true },
            data: [
              {
                id: 'boq-a1',
                itemNo: 1,
                itemCode: 'EW-01',
                dsrCode: null,
                description: 'Earthwork Excavation in Roadway',
                unit: 'cum',
                section: 'Earthwork',
                plannedQuantity: 5000,
                unitRate: 250,
                plannedAmount: 1250000,
                qtyUptoPrev: 1000,
                qtyThisPeriod: 200,
                qtyUptoDate: 1200,
                amtUptoDate: 300000,
                balanceQty: 3800,
                completionPct: 24,
                isNonBoq: false,
              },
              {
                id: 'boq-a2',
                itemCode: 'WMM-01',
                itemNo: 2,
                dsrCode: null,
                description: 'Wet Mix Macadam Course',
                unit: 'cum',
                section: 'Pavement',
                plannedQuantity: 2500,
                unitRate: 1800,
                plannedAmount: 4500000,
                qtyUptoPrev: 0,
                qtyThisPeriod: 0,
                qtyUptoDate: 0,
                amtUptoDate: 0,
                balanceQty: 2500,
                completionPct: 0,
                isNonBoq: false,
              },
            ],
          },
        });
      }
      if (url.includes('/boq/projects/proj-b/items')) {
        return Promise.resolve({
          data: {
            success: true,
            version: { id: 'ver-b', versionNumber: 1, label: 'Medical Block v1', isBaseline: false },
            data: [
              {
                id: 'boq-b1',
                itemNo: 1,
                itemCode: 'FDN-01',
                dsrCode: null,
                description: 'RCC Column Foundation Footing',
                unit: 'cum',
                section: 'Substructure',
                plannedQuantity: 800,
                unitRate: 6200,
                plannedAmount: 4960000,
                qtyUptoPrev: 0,
                qtyThisPeriod: 0,
                qtyUptoDate: 0,
                amtUptoDate: 0,
                balanceQty: 800,
                completionPct: 0,
                isNonBoq: false,
              },
            ],
          },
        });
      }
      if (url.includes('/boq/projects/proj-c/items')) {
        return Promise.resolve({ data: { success: true, version: null, data: [] } });
      }
      if (url.includes('/boq/projects/proj-a/versions')) {
        return Promise.resolve({
          data: { success: true, data: [{ id: 'ver-a', versionNumber: 1, label: 'NH-45 Baseline', isBaseline: true }] },
        });
      }
      if (url.includes('/boq/projects/proj-b/versions')) {
        return Promise.resolve({
          data: { success: true, data: [{ id: 'ver-b', versionNumber: 1, label: 'Medical Block v1', isBaseline: false }] },
        });
      }
      if (url.includes('/boq/projects/proj-c/versions')) {
        return Promise.resolve({ data: { success: true, data: [] } });
      }
      if (url === '/site-reports/projects/proj-a') {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                id: 'rep-a1',
                reportDate: '2026-12-15',
                weather: 'Clear',
                summaryEn: 'NH-45 embankment compacted cleanly',
                summaryTa: null,
                predefinedTags: [],
                status: 'SUBMITTED',
                createdAt: '2026-12-15T10:00:00Z',
                submittedBy: { id: 'pm-1', name: 'Ramesh PM', role: 'PROJECT_MANAGER' },
                workEntries: [],
                attachments: [],
              },
            ],
          },
        });
      }
      if (url === '/site-reports/projects/proj-b') {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                id: 'rep-b1',
                reportDate: '2026-12-15',
                weather: 'Cloudy',
                summaryEn: 'Medical Block plinth beam reinforcement tied',
                summaryTa: null,
                predefinedTags: [],
                status: 'SUBMITTED',
                createdAt: '2026-12-15T11:00:00Z',
                submittedBy: { id: 'pm-1', name: 'Ramesh PM', role: 'PROJECT_MANAGER' },
                workEntries: [],
                attachments: [],
              },
            ],
          },
        });
      }
      if (url === '/site-reports/projects/proj-c') {
        return Promise.resolve({ data: { success: true, data: [] } });
      }
      if (url.startsWith('/boq/default-sections/')) {
        return Promise.resolve({
          data: { success: true, data: [{ code: 'RD-01', title: '1. Earthwork', titleTa: 'மண்' }] },
        });
      }
      return Promise.resolve({ data: { success: true, data: [] } });
    });
  });

  it('renames sidebar nav item to "BOQ" (and Tamil "BOQ") instead of "BOQ & Templates"', async () => {
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/projects/proj-a/boq']}>
            <AppShell>
              <Routes>
                <Route path="/projects/:projectId/boq" element={<BoqPage />} />
              </Routes>
            </AppShell>
          </MemoryRouter>
        </AuthProvider>
      </I18nextProvider>
    );

    await waitFor(() => expect(screen.getAllByRole('link', { name: /^BOQ$/i }).length).toBeGreaterThan(0));
    expect(screen.queryByText(/BOQ & Templates/i)).not.toBeInTheDocument();

    await i18n.changeLanguage('ta');
    await waitFor(() => expect(screen.getAllByRole('link', { name: /^BOQ$/i }).length).toBeGreaterThan(0));
    expect(screen.queryByText(/BOQ & வார்ப்புரு/)).not.toBeInTheDocument();

    await i18n.changeLanguage('en');
    await runA11y(container);
  });

  it('switches projects on Daily Site Reports cleanly with zero cross-project BOQ, draft, or report carryover', async () => {
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/projects/proj-a/site-reports']}>
            <AppShell>
              <Routes>
                <Route path="/projects/:projectId/site-reports" element={<SiteReportsPage />} />
              </Routes>
            </AppShell>
          </MemoryRouter>
        </AuthProvider>
      </I18nextProvider>
    );

    await waitFor(() => expect(screen.getByText(/NH-45 embankment compacted cleanly/i)).toBeInTheDocument());
    const boqSelect = screen.getByLabelText(/Work Done Today/i) as HTMLSelectElement;
    expect(boqSelect.innerHTML).toContain('EW-01');
    expect(boqSelect.innerHTML).toContain('WMM-01');
    expect(boqSelect.innerHTML).not.toContain('FDN-01');

    // User types Project A note and picks Project A BOQ item without submitting
    fireEvent.change(boqSelect, { target: { value: 'boq-a1' } });
    fireEvent.change(screen.getByLabelText(/Quantity Executed/i), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText(/Site Notes \/ Voice Input/i), {
      target: { value: 'Unsaved NH-45 note' },
    });

    // Switch to Project B via top project selector
    const projectSelector = screen.getByLabelText(/Active Project/i) as HTMLSelectElement;
    fireEvent.change(projectSelector, { target: { value: 'proj-b' } });

    await waitFor(() =>
      expect(screen.getByText(/Medical Block plinth beam reinforcement tied/i)).toBeInTheDocument()
    );

    // Project A state must NOT leak into Project B
    expect(screen.queryByText(/NH-45 embankment compacted cleanly/i)).not.toBeInTheDocument();
    expect((screen.getByLabelText(/Site Notes \/ Voice Input/i) as HTMLTextAreaElement).value).toBe('');
    expect((screen.getByLabelText(/Quantity Executed/i) as HTMLInputElement).value).toBe('');

    const updatedBoqSelect = screen.getByLabelText(/Work Done Today/i) as HTMLSelectElement;
    expect(updatedBoqSelect.value).toBe('');
    expect(updatedBoqSelect.innerHTML).toContain('FDN-01');
    expect(updatedBoqSelect.innerHTML).not.toContain('EW-01');

    // Switch to empty-BOQ Project C
    fireEvent.change(projectSelector, { target: { value: 'proj-c' } });
    await waitFor(() =>
      expect(screen.getByLabelText(/Work Done Today/i).innerHTML).toContain(
        'No BOQ items created for this project yet'
      )
    );
    expect(screen.queryByText(/FDN-01/)).not.toBeInTheDocument();

    await runA11y(container);
  });

  it('resets BoqPage metadata and unsaved manual/preview state when switching projects', async () => {
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/projects/proj-a/boq']}>
            <AppShell>
              <Routes>
                <Route path="/projects/:projectId/boq" element={<BoqPage />} />
              </Routes>
            </AppShell>
          </MemoryRouter>
        </AuthProvider>
      </I18nextProvider>
    );

    await waitFor(() => expect(screen.getByText('Earthwork Excavation in Roadway')).toBeInTheDocument());
    expect(screen.getByLabelText('Selected Project Details')).toHaveTextContent('NH-45 Bypass');

    // Open Manual BOQ Editor under Project A
    fireEvent.click(screen.getByRole('button', { name: /Manual BOQ Editor/i }));
    await waitFor(() => expect(screen.getByDisplayValue('1. Earthwork')).toBeInTheDocument());

    // Switch to Project C (Empty BOQ Bridge)
    const projectSelector = screen.getByLabelText(/Active Project/i) as HTMLSelectElement;
    fireEvent.change(projectSelector, { target: { value: 'proj-c' } });

    await waitFor(() =>
      expect(screen.getByText(/No BOQ items found for Empty BOQ Bridge \(BRG-03\) yet/i)).toBeInTheDocument()
    );
    expect(screen.queryByText('Earthwork Excavation in Roadway')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('1. Earthwork')).not.toBeInTheDocument();

    await runA11y(container);
  });
});
