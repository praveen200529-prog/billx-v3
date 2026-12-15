import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Camera,
  Mic,
  Square,
  Send,
  Save,
  RotateCcw,
  CheckCircle2,
  CloudRain,
  AlertTriangle,
  Wrench,
  Hammer,
} from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { FormAlert, StatusBadge } from '../../components/StatusBadge';
import { queueOfflineMutation } from '../../offline/syncService';

interface PhraseItem {
  id: string;
  en: string;
  ta: string;
}

interface BoqRef {
  id: string;
  itemCode: string;
  description: string;
  unit: string;
}

interface SiteReportRow {
  id: string;
  reportDate: string;
  weather: string | null;
  summaryEn: string | null;
  summaryTa: string | null;
  status: string;
  submittedBy?: { name: string };
  workEntries: Array<{ id: string; quantityDone: number; boqItem: { itemCode: string; description: string; unit: string } }>;
  attachments: Array<{ id: string; attachmentType: string; fileName: string }>;
}

const PHRASE_ICONS: Record<string, typeof Hammer> = {
  concrete_done: Hammer,
  excavation_progress: Hammer,
  rain_delay: CloudRain,
  material_shortage: AlertTriangle,
  equipment_issue: Wrench,
  quality_ok: CheckCircle2,
};

export function SiteReportsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { t, i18n } = useTranslation();
  const { can } = useAuth();

  const draftKey = `billx_v3_dsr_draft_${projectId}`;

  const [phrases, setPhrases] = useState<PhraseItem[]>([]);
  const [boqItems, setBoqItems] = useState<BoqRef[]>([]);
  const [reports, setReports] = useState<SiteReportRow[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [weather, setWeather] = useState('Clear');
  const [notes, setNotes] = useState('');
  const [workBoqId, setWorkBoqId] = useState('');
  const [workQty, setWorkQty] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  const loadData = async () => {
    if (!projectId) return;
    try {
      const [phraseRes, boqRes, repRes] = await Promise.all([
        api.get('/site-reports/phrases'),
        api.get(`/boq/projects/${projectId}/items`),
        api.get(`/site-reports/projects/${projectId}`),
      ]);
      setPhrases(phraseRes.data?.data || []);
      setBoqItems(boqRes.data?.data || []);
      setReports(repRes.data?.data || []);
    } catch {
      // Handled smoothly offline
    }
  };

  useEffect(() => {
    loadData();
    const saved = localStorage.getItem(draftKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setNotes(parsed.notes || '');
        setWeather(parsed.weather || 'Clear');
        setSelectedTags(parsed.selectedTags || []);
      } catch {
        // Ignore invalid draft
      }
    }
  }, [projectId]);

  const saveLocalDraft = () => {
    localStorage.setItem(draftKey, JSON.stringify({ notes, weather, selectedTags }));
    setSuccess('Draft saved safely on device.');
  };

  const undoDraft = () => {
    localStorage.removeItem(draftKey);
    setNotes('');
    setSelectedTags([]);
    setWorkQty('');
    setPhotoFile(null);
    setVoiceBlob(null);
    setSuccess('Draft cleared.');
  };

  const togglePhrase = (phrase: PhraseItem) => {
    const exists = selectedTags.includes(phrase.id);
    const nextTags = exists
      ? selectedTags.filter((id) => id !== phrase.id)
      : [...selectedTags, phrase.id];
    setSelectedTags(nextTags);
    if (!exists) {
      const text = i18n.language === 'ta' ? phrase.ta : phrase.en;
      setNotes((prev) => (prev ? `${prev}\n• ${text}` : `• ${text}`));
    }
  };

  const handleVoiceDictation = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setError('Voice-to-text is not supported in this browser; please record a voice note instead.');
      return;
    }

    const recognition = new SpeechRec() as {
      lang: string;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      start: () => void;
    };
    recognition.lang = i18n.language === 'ta' ? 'ta-IN' : 'en-IN';
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        setNotes((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.start();
  };

  const toggleAudioRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        setVoiceBlob(new Blob(chunks, { type: 'audio/webm' }));
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission unavailable.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    setSaving(true);

    const dsrPayload = {
      reportDate,
      weather,
      summaryEn: i18n.language === 'en' ? notes : null,
      summaryTa: i18n.language === 'ta' ? notes : null,
      predefinedTags: selectedTags,
      status: 'SUBMITTED',
      workEntries:
        workBoqId && Number(workQty) > 0
          ? [{ boqItemId: workBoqId, quantityDone: Number(workQty) }]
          : [],
    };

    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await queueOfflineMutation(projectId, 'DSR', dsrPayload);
        localStorage.removeItem(draftKey);
        setSuccess('Saved to offline queue. Will auto-sync when connection returns.');
        setSaving(false);
        return;
      }

      const res = await api.post(`/site-reports/projects/${projectId}`, dsrPayload);

      const reportId = res.data?.data?.id;
      if (reportId && photoFile) {
        const fd = new FormData();
        fd.append('file', photoFile);
        await api.post(`/site-reports/projects/${projectId}/${reportId}/attachments`, fd);
      }
      if (reportId && voiceBlob) {
        const fd = new FormData();
        fd.append('file', voiceBlob, `voice-${Date.now()}.webm`);
        await api.post(`/site-reports/projects/${projectId}/${reportId}/attachments`, fd);
      }

      localStorage.removeItem(draftKey);
      setNotes('');
      setSelectedTags([]);
      setWorkQty('');
      setPhotoFile(null);
      setVoiceBlob(null);
      setSuccess('Daily Site Report submitted successfully.');
      await loadData();
    } catch (err: unknown) {
      const hasResponse = Boolean((err as { response?: unknown })?.response);
      if (!hasResponse) {
        await queueOfflineMutation(projectId, 'DSR', dsrPayload);
        setSuccess('Network unavailable — DSR queued safely offline for auto-sync.');
      } else {
        setError(
          (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
            'Failed to submit Daily Site Report'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (reportId: string) => {
    if (!projectId) return;
    await api.patch(`/site-reports/projects/${projectId}/${reportId}/approve`);
    loadData();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('dsr.title')}</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Tap quick status phrases, log work executed, or attach site photos and voice notes
        </p>
      </div>

      {error && <FormAlert type="error" message={error} />}
      {success && <FormAlert type="success" message={success} />}

      {can('dsr:write') && (
        <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="dsr-date" className="block text-sm font-semibold text-slate-800 mb-1">
                {t('dsr.reportDate')}
              </label>
              <input
                id="dsr-date"
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>
            <div>
              <label htmlFor="dsr-weather" className="block text-sm font-semibold text-slate-800 mb-1">
                {t('dsr.weather')}
              </label>
              <select
                id="dsr-weather"
                value={weather}
                onChange={(e) => setWeather(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white"
              >
                <option value="Clear">Clear / Sunny</option>
                <option value="Cloudy">Cloudy</option>
                <option value="Rainy">Rainy / Wet Site</option>
                <option value="Hot">Extreme Heat</option>
              </select>
            </div>
          </div>

          {/* Pre-defined Bilingual Quick-Tap Phrases */}
          <div>
            <div className="text-sm font-semibold text-slate-800 mb-2">{t('dsr.quickPhrases')}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {phrases.map((p) => {
                const active = selectedTags.includes(p.id);
                const Icon = PHRASE_ICONS[p.id] || CheckCircle2;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePhrase(p)}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border text-left text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-amber-50 border-amber-600 text-amber-950'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0 text-amber-700" aria-hidden="true" />
                    <span>{i18n.language === 'ta' ? p.ta : p.en}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Work Done Against BOQ */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="sm:col-span-2">
              <label htmlFor="dsr-boq" className="block text-sm font-semibold text-slate-800 mb-1">
                {t('dsr.workDone')} (BOQ Item)
              </label>
              <select
                id="dsr-boq"
                value={workBoqId}
                onChange={(e) => setWorkBoqId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="">-- Optional: Select BOQ Item --</option>
                {boqItems.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.itemCode} — {b.description.slice(0, 60)} ({b.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dsr-qty" className="block text-sm font-semibold text-slate-800 mb-1">
                Quantity Executed
              </label>
              <input
                id="dsr-qty"
                type="number"
                step="0.01"
                min="0"
                value={workQty}
                onChange={(e) => setWorkQty(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>
          </div>

          {/* Notes + Voice Dictation + Photo/Audio */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label htmlFor="dsr-notes" className="text-sm font-semibold text-slate-800">
                {t('dsr.notes')}
              </label>
              <button
                type="button"
                onClick={handleVoiceDictation}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
              >
                <Mic className="w-4 h-4 text-amber-700" aria-hidden="true" />
                <span>{t('dsr.voiceDictate')}</span>
              </button>
            </div>
            <textarea
              id="dsr-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold cursor-pointer">
              <Camera className="w-5 h-5 text-slate-700" aria-hidden="true" />
              <span>{photoFile ? photoFile.name : t('dsr.photoAttach')}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
              />
            </label>

            <button
              type="button"
              onClick={toggleAudioRecording}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-semibold ${
                recording
                  ? 'bg-red-50 border-red-500 text-red-900'
                  : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
              }`}
            >
              {recording ? <Square className="w-4 h-4" /> : <Mic className="w-5 h-5" />}
              <span>
                {recording
                  ? 'Stop Recording'
                  : voiceBlob
                    ? 'Voice Note Ready'
                    : t('dsr.voiceAttach')}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-200">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? t('app.loading') : t('dsr.submitReport')}</span>
            </button>
            <button
              type="button"
              onClick={saveLocalDraft}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-slate-300 bg-white text-slate-800 font-semibold text-sm"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{t('dsr.saveDraft')}</span>
            </button>
            <button
              type="button"
              onClick={undoDraft}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold text-sm"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Clear / Undo</span>
            </button>
          </div>
        </form>
      )}

      {/* Recent Site Reports */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Recent Daily Reports ({reports.length})</h2>
        {reports.map((rep) => (
          <article key={rep.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-slate-900">
                {String(rep.reportDate).slice(0, 10)} · {rep.weather || 'Site Log'}
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge
                  label={rep.status}
                  tone={rep.status === 'APPROVED' ? 'emerald' : 'amber'}
                />
                {rep.status !== 'APPROVED' && can('dsr:approve') && (
                  <button
                    type="button"
                    onClick={() => handleApprove(rep.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>{t('dsr.approve')}</span>
                  </button>
                )}
              </div>
            </div>
            {(rep.summaryEn || rep.summaryTa) && (
              <p className="text-sm text-slate-700 whitespace-pre-line">
                {rep.summaryTa || rep.summaryEn}
              </p>
            )}
            {rep.workEntries.length > 0 && (
              <div className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg">
                {rep.workEntries.map((w) => (
                  <div key={w.id}>
                    <strong>{w.boqItem.itemCode}</strong>: {w.quantityDone} {w.boqItem.unit} —{' '}
                    {w.boqItem.description}
                  </div>
                ))}
              </div>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
