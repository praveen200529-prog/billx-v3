import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import axe from 'axe-core';
import i18n from '../i18n';
import { AuthProvider } from '../context/AuthContext';
import { SiteReportsPage } from '../features/site-reports/SiteReportsPage';
import { MeasurementsPage } from '../features/measurements/MeasurementsPage';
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
  patch: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
};

const engineerUser = {
  id: 'eng-1',
  name: 'Karthik Engineer',
  email: 'engineer@billxv3.com',
  role: 'SITE_ENGINEER' as const,
  preferredLanguage: 'en' as const,
  organizationId: 'org-1',
  organizationName: 'BillX Infra',
  permissions: ['dsr:read', 'dsr:write', 'measurement:read', 'measurement:write', 'boq:read'],
};

class MockSpeechRecognition {
  static latestInstance: MockSpeechRecognition | null = null;
  lang = 'en-IN';
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  onstart: (() => void) | null = null;
  onresult: ((e: any) => void) | null = null;
  onerror: ((e: any) => void) | null = null;
  onend: (() => void) | null = null;

  constructor() {
    MockSpeechRecognition.latestInstance = this;
  }

  start() {
    this.onstart?.();
  }

  stop() {
    this.onend?.();
  }

  abort() {
    this.onend?.();
  }
}

describe('Daily Site Reports Enhanced Voice, Photo Gallery & Measurement Evidence', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('billx_v3_user', JSON.stringify(engineerUser));
    localStorage.setItem('billx_v3_token', 'tok-1');
    await i18n.changeLanguage('en');

    if (typeof URL.createObjectURL !== 'function') {
      (URL as any).createObjectURL = vi.fn(() => 'blob:mock-preview');
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-preview');
    }
    if (typeof URL.revokeObjectURL !== 'function') {
      (URL as any).revokeObjectURL = vi.fn();
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    }

    (window as any).SpeechRecognition = MockSpeechRecognition;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn() }],
        }),
      },
    });

    mockedApi.get.mockImplementation((url: string) => {
      if (url === '/site-reports/phrases') {
        return Promise.resolve({
          data: {
            success: true,
            data: [{ id: 'concrete_done', en: 'Concrete pouring completed', ta: 'கான்கிரீட் முடிந்தது' }],
          },
        });
      }
      if (url.includes('/boq/projects/')) {
        return Promise.resolve({
          data: {
            success: true,
            data: [{ id: 'b1', itemCode: 'EW-01', description: 'Earthwork Excavation', unit: 'cum' }],
          },
        });
      }
      if (url.includes('/site-reports/projects/proj-1/photos')) {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                id: 'photo-1',
                attachmentType: 'PHOTO',
                fileName: 'slab_rebar.jpg',
                mimeType: 'image/jpeg',
                sizeBytes: 240000,
                caption: 'Culvert top slab rebar check',
                category: 'REINFORCEMENT',
                reportId: 'rep-1',
                boqItemId: 'b1',
                createdAt: '2026-12-10T10:00:00Z',
                report: { id: 'rep-1', reportDate: '2026-12-10', weather: 'Clear', status: 'SUBMITTED' },
                boqItem: { id: 'b1', itemCode: 'EW-01', description: 'Earthwork Excavation' },
                createdBy: { id: 'eng-1', name: 'Karthik Engineer', role: 'SITE_ENGINEER' },
                measurementEvidence: [],
              },
            ],
            pagination: { total: 1, page: 1, limit: 24, totalPages: 1 },
          },
        });
      }
      if (url.includes('/attachments/') && url.includes('/file')) {
        return Promise.resolve({ data: new Blob(['img'], { type: 'image/jpeg' }) });
      }
      if (url.includes('/site-reports/projects/proj-1')) {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                id: 'rep-draft-1',
                reportDate: '2026-12-14',
                weather: 'Cloudy',
                summaryEn: 'Saved draft progress',
                summaryTa: null,
                predefinedTags: ['concrete_done'],
                status: 'DRAFT',
                createdAt: '2026-12-14T09:00:00Z',
                submittedBy: { id: 'eng-1', name: 'Karthik Engineer', role: 'SITE_ENGINEER' },
                workEntries: [{ id: 'we-1', boqItemId: 'b1', quantityDone: 45, boqItem: { id: 'b1', itemCode: 'EW-01', description: 'Earthwork Excavation', unit: 'cum' } }],
                attachments: [],
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: [] } });
    });
  });

  afterEach(() => {
    delete (window as any).SpeechRecognition;
    delete (window as any).webkitSpeechRecognition;
  });

  it('supports continuous Speak Note dictation without duplicating or erasing prior text, and handles Stop Listening & denied mic gracefully', async () => {
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/projects/proj-1/site-reports']}>
            <Routes>
              <Route path="/projects/:projectId/site-reports" element={<SiteReportsPage />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </I18nextProvider>
    );

    const notesArea = await screen.findByLabelText(/Site Notes/i);
    fireEvent.change(notesArea, { target: { value: 'Existing site note.' } });

    // Switch speech language to Tamil and back to English
    const langSel = screen.getByLabelText(/Speech Language/i);
    fireEvent.change(langSel, { target: { value: 'ta-IN' } });
    fireEvent.change(langSel, { target: { value: 'en-IN' } });

    fireEvent.click(screen.getByRole('button', { name: /Speak Note/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Stop Listening/i })).toBeInTheDocument();
    });

    const rec = MockSpeechRecognition.latestInstance!;
    expect(rec.continuous).toBe(true);
    expect(rec.interimResults).toBe(true);

    // Emit interim then final result (plus duplicate event index)
    rec.onresult?.({
      resultIndex: 0,
      results: [{ isFinal: false, length: 1, 0: { transcript: 'Culvert concreting' } }],
    });
    await waitFor(() => {
      expect(screen.getByText(/Live preview:/)).toBeInTheDocument();
    });

    rec.onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, length: 1, 0: { transcript: 'Culvert concreting started' } }],
    });
    // Repeat identical index -> must be deduplicated
    rec.onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, length: 1, 0: { transcript: 'Culvert concreting started' } }],
    });

    await waitFor(() => {
      expect((notesArea as HTMLTextAreaElement).value).toBe('Existing site note. Culvert concreting started');
    });

    fireEvent.click(screen.getByRole('button', { name: /Stop Listening/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Speak Note/i })).toBeInTheDocument();
    });

    // Denied microphone shows clean alert without freezing
    (navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })
    );
    fireEvent.click(screen.getByRole('button', { name: /Speak Note/i }));
    await waitFor(() => {
      expect(screen.getByText(/Microphone access was denied/i)).toBeInTheDocument();
    });

    const a11y = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(a11y.violations).toEqual([]);
  });

  it('validates photo file types, shows multi-photo previews, handles partial upload retry, and preserves persisted photos on Clear/Undo', async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/projects/proj-1/site-reports']}>
            <Routes>
              <Route path="/projects/:projectId/site-reports" element={<SiteReportsPage />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </I18nextProvider>
    );

    const fileInput = await screen.findByLabelText(/Add Site Photo/i);

    // Reject invalid txt file
    const badFile = new File(['abc'], 'bad.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    await waitFor(() => {
      expect(screen.getByText(/Unsupported image format/i)).toBeInTheDocument();
    });

    // Add valid photo
    const goodPhoto = new File(['jpegdata'], 'footing.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [goodPhoto] } });
    await waitFor(() => {
      expect(screen.getByText('footing.jpg')).toBeInTheDocument();
    });

    // Enter notes and submit: report succeeds, attachment fails once, retry succeeds without duplicate report POST
    fireEvent.change(screen.getByLabelText(/Site Notes/i), { target: { value: 'Footing inspection' } });
    mockedApi.post
      .mockResolvedValueOnce({ data: { success: true, data: { id: 'rep-new-1' } } })
      .mockRejectedValueOnce({ response: { data: { error: 'Temporary storage error' } } })
      .mockResolvedValueOnce({ data: { success: true, data: { id: 'att-new-1' } } });

    fireEvent.click(screen.getByRole('button', { name: /Submit Report/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Retry Failed Uploads/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Retry Failed Uploads/i }));
    await waitFor(() => {
      expect(screen.getByText(/All remaining attachments uploaded/i)).toBeInTheDocument();
    });
    // Ensure DSR creation POST only happened once
    const reportPostCalls = mockedApi.post.mock.calls.filter(([u]) => u === '/site-reports/projects/proj-1');
    expect(reportPostCalls).toHaveLength(1);

    // Clear / Undo must never call attachment DELETE on persisted reports
    fireEvent.click(screen.getByRole('button', { name: /Clear \/ Undo/i }));
    expect(mockedApi.delete).not.toHaveBeenCalled();
  });

  it('records, pauses, resumes, previews and deletes Voice Note independently from Speak Note, and reopens saved drafts', async () => {
    class MockMediaRecorder {
      static isTypeSupported = vi.fn(() => true);
      state: 'inactive' | 'recording' | 'paused' = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable: ((e: any) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start() {
        this.state = 'recording';
      }
      pause() {
        this.state = 'paused';
      }
      resume() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['audio-bytes'], { type: 'audio/webm' }) });
        this.onstop?.();
      }
    }
    (window as any).MediaRecorder = MockMediaRecorder;

    render(
      <I18nextProvider i18n={i18n}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/projects/proj-1/site-reports']}>
            <Routes>
              <Route path="/projects/:projectId/site-reports" element={<SiteReportsPage />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </I18nextProvider>
    );

    fireEvent.click(await screen.findByRole('button', { name: /Add Voice Note/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Stop Recording/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Pause/i }));
    expect(screen.getByRole('button', { name: /Resume/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Resume/i }));
    fireEvent.click(screen.getByRole('button', { name: /Stop Recording/i }));

    await waitFor(() => {
      expect(screen.getByText(/Voice Note Ready/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Delete & Re-record/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Add Voice Note/i })).toBeInTheDocument();
    });

    // Reopen saved DRAFT report and submit via PATCH
    fireEvent.click(screen.getByRole('button', { name: /Reopen Draft/i }));
    await waitFor(() => {
      expect(screen.getByText(/Editing Saved Draft/i)).toBeInTheDocument();
    });

    mockedApi.patch.mockResolvedValueOnce({ data: { success: true, data: { id: 'rep-draft-1', status: 'SUBMITTED' } } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Report/i }));
    await waitFor(() => {
      expect(mockedApi.patch).toHaveBeenCalledWith(
        '/site-reports/projects/proj-1/rep-draft-1',
        expect.objectContaining({ status: 'SUBMITTED' })
      );
    });

    delete (window as any).MediaRecorder;
  });

  it('opens Historical Photo Gallery, inspects photo with zoom, and navigates to Measurement Book with attached photo', async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/projects/proj-1/site-reports']}>
            <Routes>
              <Route path="/projects/:projectId/site-reports" element={<SiteReportsPage />} />
              <Route path="/projects/:projectId/measurements" element={<MeasurementsPage />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </I18nextProvider>
    );

    fireEvent.click(await screen.findByRole('button', { name: /Historical Photo Gallery/i }));

    await waitFor(() => {
      expect(screen.getByText('Culvert top slab rebar check')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Culvert top slab rebar check'));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Site Photo Inspection/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Zoom in/i }));
    expect(screen.getByText('1.5x')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reference in Measurement Book/i }));
    await waitFor(() => {
      expect(screen.getByText(/Supporting Site Photo Evidence \(Visual Reference Only\)/i)).toBeInTheDocument();
    });
  });
});
