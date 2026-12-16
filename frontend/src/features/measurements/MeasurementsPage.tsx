import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, CheckCircle2, Image as ImageIcon, Trash2, X, ZoomIn, ZoomOut, ExternalLink } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { FormAlert, StatusBadge } from '../../components/StatusBadge';
import { queueOfflineMutation } from '../../offline/syncService';
import { AuthenticatedImage } from '../../components/AuthenticatedMedia';

interface BoqRef {
  id: string;
  itemCode: string;
  description: string;
  unit: string;
}

interface ProjectPhotoRef {
  id: string;
  fileName: string;
  caption?: string | null;
  category?: string | null;
  reportId?: string | null;
  boqItemId?: string | null;
  createdAt: string;
  report?: { id: string; reportDate: string; weather?: string | null } | null;
  boqItem?: { id: string; itemCode: string } | null;
}

interface MeasurementEvidenceRow {
  id: string;
  annotation: string | null;
  attachment: {
    id: string;
    fileName: string;
    caption?: string | null;
    category?: string | null;
    reportId?: string | null;
    boqItemId?: string | null;
    createdAt: string;
    report?: { id: string; reportDate: string; weather?: string | null } | null;
    boqItem?: { id: string; itemCode: string } | null;
  };
}

interface MeasurementRow {
  id: string;
  measurementDate: string;
  rfiNumber: string | null;
  description: string | null;
  locationFrom: string | null;
  locationTo: string | null;
  side: string | null;
  nos: string | null;
  length: string | null;
  breadth: string | null;
  depth: string | null;
  quantity: string;
  status: string;
  boqItem: { itemCode: string; description: string; unit: string };
  report?: { id: string; reportDate: string; weather: string | null; status: string } | null;
  photoEvidence?: MeasurementEvidenceRow[];
}

export function MeasurementsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { t } = useTranslation();
  const { can } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [boqItems, setBoqItems] = useState<BoqRef[]>([]);
  const [rows, setRows] = useState<MeasurementRow[]>([]);
  const [projectPhotos, setProjectPhotos] = useState<ProjectPhotoRef[]>([]);
  const [selectedEvidence, setSelectedEvidence] = useState<
    Array<{ attachmentId: string; annotation: string }>
  >([]);
  const [pickPhotoId, setPickPhotoId] = useState('');
  const [pickAnnotation, setPickAnnotation] = useState('');

  const [inspectRow, setInspectRow] = useState<MeasurementRow | null>(null);
  const [modalPhotoId, setModalPhotoId] = useState('');
  const [modalAnnotation, setModalAnnotation] = useState('');
  const [modalZoom, setModalZoom] = useState(1);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    boqItemId: '',
    reportId: '',
    measurementDate: new Date().toISOString().slice(0, 10),
    rfiNumber: '',
    description: '',
    locationFrom: '',
    locationTo: '',
    side: 'LHS',
    nos: '1',
    length: '',
    breadth: '',
    depth: '',
    quantity: '',
  });

  const load = async () => {
    if (!projectId) return;
    const [bRes, mRes, pRes] = await Promise.all([
      api.get(`/boq/projects/${projectId}/items`),
      api.get(`/measurements/projects/${projectId}`),
      can('dsr:read')
        ? api.get(`/site-reports/projects/${projectId}/photos?limit=50`).catch(() => ({ data: { data: [] } }))
        : Promise.resolve({ data: { data: [] } }),
    ]);
    const list: BoqRef[] = bRes.data?.data || [];
    setBoqItems(list);
    if (!form.boqItemId && list.length > 0) {
      const qBoq = searchParams.get('boqItemId');
      const matched = qBoq && list.some((b) => b.id === qBoq) ? qBoq : list[0].id;
      setForm((f) => ({ ...f, boqItemId: matched }));
    }
    const mRows: MeasurementRow[] = mRes.data?.data || [];
    setRows(mRows);
    setProjectPhotos(Array.isArray(pRes.data?.data) ? pRes.data.data : []);

    if (inspectRow) {
      const refreshed = mRows.find((r) => r.id === inspectRow.id) || null;
      setInspectRow(refreshed);
    }
  };

  useEffect(() => {
    load().catch(() => {});
  }, [projectId]);

  useEffect(() => {
    const attachPhotoId = searchParams.get('attachPhotoId');
    const reportId = searchParams.get('reportId') || '';
    const boqItemId = searchParams.get('boqItemId') || '';
    if (attachPhotoId) {
      setSelectedEvidence((prev) =>
        prev.some((e) => e.attachmentId === attachPhotoId)
          ? prev
          : [...prev, { attachmentId: attachPhotoId, annotation: '' }]
      );
      setForm((f) => ({
        ...f,
        ...(reportId ? { reportId } : {}),
        ...(boqItemId ? { boqItemId } : {}),
      }));
    }
  }, [searchParams]);

  const recalcQty = (updated: typeof form) => {
    if (!updated.length && !updated.breadth && !updated.depth) return updated;
    const n = Number(updated.nos) || 1;
    const l = Number(updated.length) || 1;
    const b = Number(updated.breadth) || 1;
    const d = Number(updated.depth) || 1;
    return { ...updated, quantity: String(Math.round(n * l * b * d * 10000) / 10000) };
  };

  const handleAddQueuedEvidence = () => {
    if (!pickPhotoId) return;
    if (selectedEvidence.some((e) => e.attachmentId === pickPhotoId)) return;
    setSelectedEvidence((prev) => [
      ...prev,
      { attachmentId: pickPhotoId, annotation: pickAnnotation.trim() },
    ]);
    setPickPhotoId('');
    setPickAnnotation('');
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    setSaving(true);
    const payload = {
      boqItemId: form.boqItemId,
      ...(form.reportId ? { reportId: form.reportId } : {}),
      measurementDate: form.measurementDate,
      rfiNumber: form.rfiNumber || null,
      description: form.description || null,
      locationFrom: form.locationFrom !== '' ? Number(form.locationFrom) : null,
      locationTo: form.locationTo !== '' ? Number(form.locationTo) : null,
      side: form.side || null,
      nos: form.nos !== '' ? Number(form.nos) : null,
      length: form.length !== '' ? Number(form.length) : null,
      breadth: form.breadth !== '' ? Number(form.breadth) : null,
      depth: form.depth !== '' ? Number(form.depth) : null,
      quantity: form.quantity !== '' ? Number(form.quantity) : undefined,
      ...(selectedEvidence.length > 0
        ? {
            evidenceAttachments: selectedEvidence.map((ev) => ({
              attachmentId: ev.attachmentId,
              annotation: ev.annotation || null,
            })),
          }
        : {}),
    };

    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await queueOfflineMutation(projectId, 'MEASUREMENT', payload);
        setSuccess('Measurement saved offline — will auto-sync when online.');
        setSaving(false);
        return;
      }

      await api.post(`/measurements/projects/${projectId}`, payload);
      setSuccess('Measurement entry recorded.');
      setForm((f) => ({
        ...f,
        reportId: '',
        rfiNumber: '',
        description: '',
        length: '',
        breadth: '',
        depth: '',
        quantity: '',
      }));
      setSelectedEvidence([]);
      if (searchParams.has('attachPhotoId')) {
        setSearchParams({});
      }
      await load();
    } catch (err: unknown) {
      if (!(err as { response?: unknown })?.response) {
        await queueOfflineMutation(projectId, 'MEASUREMENT', payload);
        setSuccess('Network unavailable — measurement queued offline.');
      } else {
        setError(
          (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
            'Failed to save measurement'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleVerify = async (id: string) => {
    if (!projectId) return;
    await api.patch(`/measurements/projects/${projectId}/${id}/verify`);
    await load();
  };

  const handleAttachToExisting = async () => {
    if (!projectId || !inspectRow || !modalPhotoId) return;
    setError('');
    try {
      await api.post(`/measurements/projects/${projectId}/${inspectRow.id}/evidence`, {
        attachmentId: modalPhotoId,
        annotation: modalAnnotation.trim() || null,
      });
      setModalPhotoId('');
      setModalAnnotation('');
      setSuccess('Site photo attached as supporting evidence.');
      await load();
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
          'Failed to attach evidence photo'
      );
    }
  };

  const handleUnlinkEvidence = async (evidenceId: string) => {
    if (!projectId || !inspectRow) return;
    try {
      await api.delete(`/measurements/projects/${projectId}/${inspectRow.id}/evidence/${evidenceId}`);
      setSuccess('Evidence reference removed from measurement (original photo remains archived).');
      await load();
    } catch {
      setError('Failed to unlink evidence reference.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('measurements.title')}</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Chainage &amp; dimension entries (Nos × L × B × D) with supporting site photo evidence verified prior to RA billing
        </p>
      </div>

      {error && <FormAlert type="error" message={error} />}
      {success && <FormAlert type="success" message={success} />}

      {can('measurement:write') && (
        <form onSubmit={handleAdd} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label htmlFor="m-boq" className="block text-sm font-semibold text-slate-800 mb-1">
                BOQ Item *
              </label>
              <select
                id="m-boq"
                required
                value={form.boqItemId}
                onChange={(e) => setForm({ ...form, boqItemId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="">Select BOQ item...</option>
                {boqItems.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.itemCode} — {b.description.slice(0, 60)} ({b.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="m-date" className="block text-sm font-semibold text-slate-800 mb-1">
                Measurement Date *
              </label>
              <input
                id="m-date"
                type="date"
                required
                value={form.measurementDate}
                onChange={(e) => setForm({ ...form, measurementDate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="m-rfi" className="block text-xs font-semibold text-slate-700 mb-1">{t('measurements.rfiNo')}</label>
              <input
                id="m-rfi"
                value={form.rfiNumber}
                onChange={(e) => setForm({ ...form, rfiNumber: e.target.value })}
                placeholder="RFI-101"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="m-from" className="block text-xs font-semibold text-slate-700 mb-1">Chainage From</label>
              <input
                id="m-from"
                type="number"
                step="0.001"
                value={form.locationFrom}
                onChange={(e) => setForm({ ...form, locationFrom: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="m-to" className="block text-xs font-semibold text-slate-700 mb-1">Chainage To</label>
              <input
                id="m-to"
                type="number"
                step="0.001"
                value={form.locationTo}
                onChange={(e) => setForm({ ...form, locationTo: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="m-side" className="block text-xs font-semibold text-slate-700 mb-1">Side</label>
              <select
                id="m-side"
                value={form.side}
                onChange={(e) => setForm({ ...form, side: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              >
                <option value="LHS">LHS</option>
                <option value="RHS">RHS</option>
                <option value="BOTH">Both Sides</option>
                <option value="CENTER">Center</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label htmlFor="m-nos" className="block text-xs font-semibold text-slate-700 mb-1">{t('measurements.nos')}</label>
              <input
                id="m-nos"
                type="number"
                step="0.01"
                value={form.nos}
                onChange={(e) => setForm(recalcQty({ ...form, nos: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="m-length" className="block text-xs font-semibold text-slate-700 mb-1">{t('measurements.length')}</label>
              <input
                id="m-length"
                type="number"
                step="0.01"
                value={form.length}
                onChange={(e) => setForm(recalcQty({ ...form, length: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="m-breadth" className="block text-xs font-semibold text-slate-700 mb-1">{t('measurements.breadth')}</label>
              <input
                id="m-breadth"
                type="number"
                step="0.01"
                value={form.breadth}
                onChange={(e) => setForm(recalcQty({ ...form, breadth: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="m-depth" className="block text-xs font-semibold text-slate-700 mb-1">{t('measurements.depth')}</label>
              <input
                id="m-depth"
                type="number"
                step="0.01"
                value={form.depth}
                onChange={(e) => setForm(recalcQty({ ...form, depth: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="m-qty" className="block text-xs font-semibold text-emerald-800 mb-1">
                {t('measurements.quantity')} *
              </label>
              <input
                id="m-qty"
                type="number"
                step="0.0001"
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border-2 border-emerald-600 font-bold text-emerald-900 text-sm"
              />
            </div>
          </div>

          {/* Supporting Historical Site Photo Evidence */}
          {projectPhotos.length > 0 || selectedEvidence.length > 0 ? (
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-amber-700" aria-hidden="true" />
                  <span>Supporting Site Photo Evidence (Visual Reference Only)</span>
                </span>
              </div>

              {projectPhotos.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="m-photo-pick" className="sr-only">
                      Select Historical Site Photo
                    </label>
                    <select
                      id="m-photo-pick"
                      value={pickPhotoId}
                      onChange={(e) => setPickPhotoId(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                    >
                      <option value="">-- Attach Historical DSR Photo --</option>
                      {projectPhotos.map((p) => (
                        <option key={p.id} value={p.id}>
                          {String(p.report?.reportDate || p.createdAt).slice(0, 10)} ·{' '}
                          {p.caption || p.fileName} {p.boqItem ? `(${p.boqItem.itemCode})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="m-photo-note" className="sr-only">
                      Measurement Evidence Annotation
                    </label>
                    <input
                      id="m-photo-note"
                      value={pickAnnotation}
                      onChange={(e) => setPickAnnotation(e.target.value)}
                      placeholder="Annotation (e.g., Footing depth check)"
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddQueuedEvidence}
                    disabled={!pickPhotoId}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-900 disabled:opacity-50"
                  >
                    Link Selected Photo
                  </button>
                </div>
              )}

              {selectedEvidence.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedEvidence.map((ev, idx) => {
                    const meta = projectPhotos.find((p) => p.id === ev.attachmentId);
                    return (
                      <div
                        key={ev.attachmentId}
                        className="flex items-center gap-2.5 bg-white p-2 rounded-lg border border-amber-300"
                      >
                        <div className="w-12 h-12 rounded overflow-hidden shrink-0">
                          <AuthenticatedImage
                            src={`/site-reports/projects/${projectId}/attachments/${ev.attachmentId}/file?variant=thumb`}
                            alt={meta?.caption || meta?.fileName || 'Site evidence photo'}
                            className="w-full h-full object-cover"
                            lazy={false}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {meta?.caption || meta?.fileName || 'Linked Site Photo'}
                          </div>
                          <label htmlFor={`ev-ann-${idx}`} className="sr-only">
                            Evidence Annotation
                          </label>
                          <input
                            id={`ev-ann-${idx}`}
                            value={ev.annotation}
                            onChange={(e) =>
                              setSelectedEvidence((prev) =>
                                prev.map((x) =>
                                  x.attachmentId === ev.attachmentId
                                    ? { ...x, annotation: e.target.value }
                                    : x
                                )
                              )
                            }
                            placeholder="Add measurement annotation..."
                            className="w-full mt-1 px-2 py-1 rounded border border-slate-300 text-[11px]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedEvidence((prev) =>
                              prev.filter((x) => x.attachmentId !== ev.attachmentId)
                            )
                          }
                          aria-label="Remove linked photo"
                          className="p-1.5 rounded text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={saving || !form.boqItemId}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{saving ? t('app.loading') : t('measurements.addEntry')}</span>
          </button>
        </form>
      )}

      {/* Measurement Book Table */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 text-xs uppercase">
                <th className="p-3">Date</th>
                <th className="p-3">BOQ Code</th>
                <th className="p-3">RFI</th>
                <th className="p-3">Chainage / Side</th>
                <th className="p-3 text-right">Dimensions (N×L×B×D)</th>
                <th className="p-3 text-right">Quantity</th>
                <th className="p-3">{t('measurements.photoEvidence')}</th>
                <th className="p-3">Status</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => {
                const evList = m.photoEvidence || [];
                return (
                  <tr key={m.id} className="border-b border-slate-100">
                    <td className="p-3 text-xs">{String(m.measurementDate).slice(0, 10)}</td>
                    <td className="p-3 font-mono text-xs font-bold">{m.boqItem.itemCode}</td>
                    <td className="p-3 font-mono text-xs">{m.rfiNumber || '—'}</td>
                    <td className="p-3 text-xs">
                      {m.locationFrom ?? '—'} → {m.locationTo ?? '—'} ({m.side || '—'})
                    </td>
                    <td className="p-3 text-right font-mono text-xs text-slate-600">
                      {[m.nos, m.length, m.breadth, m.depth].filter(Boolean).join(' × ') || 'Manual'}
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-slate-900">
                      {Number(m.quantity)} {m.boqItem.unit}
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => {
                          setInspectRow(m);
                          setModalZoom(1);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-amber-50 text-xs font-semibold text-slate-800"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                        <span>{evList.length > 0 ? `${evList.length} Photo(s)` : 'Attach'}</span>
                      </button>
                    </td>
                    <td className="p-3">
                      <StatusBadge
                        label={m.status}
                        tone={
                          m.status === 'BILLED'
                            ? 'blue'
                            : m.status === 'VERIFIED'
                              ? 'emerald'
                              : 'amber'
                        }
                      />
                    </td>
                    <td className="p-3">
                      {m.status === 'DRAFT' && can('measurement:verify') && (
                        <button
                          type="button"
                          onClick={() => handleVerify(m.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t('measurements.verify')}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-slate-600">
                    No measurement book entries recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Measurement Photo Evidence Modal */}
      {inspectRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Measurement Supporting Photo Evidence"
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-3 sm:p-6"
        >
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <div className="text-sm font-bold">
                Photo Evidence — {inspectRow.boqItem.itemCode} ({Number(inspectRow.quantity)}{' '}
                {inspectRow.boqItem.unit})
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                  aria-label="Zoom out"
                  className="px-2 py-1 rounded bg-slate-800 text-xs"
                >
                  <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <span className="text-xs font-mono">{modalZoom}x</span>
                <button
                  type="button"
                  onClick={() => setModalZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
                  aria-label="Zoom in"
                  className="px-2 py-1 rounded bg-slate-800 text-xs"
                >
                  <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setInspectRow(null)}
                  aria-label="Close evidence dialog"
                  className="px-2.5 py-1 rounded bg-red-700 text-xs font-bold"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {inspectRow.report && (
                <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 flex items-center justify-between">
                  <span>
                    Source Report: <strong>{String(inspectRow.report.reportDate).slice(0, 10)}</strong> (
                    {inspectRow.report.status})
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${projectId}/site-reports`)}
                    className="inline-flex items-center gap-1 text-amber-700 font-bold underline"
                  >
                    <span>Open Daily Reports</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {(inspectRow.photoEvidence || []).length === 0 ? (
                <div className="text-sm text-slate-600 text-center py-6 border border-dashed border-slate-300 rounded-xl">
                  No historical photos linked to this measurement entry yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(inspectRow.photoEvidence || []).map((ev) => (
                    <div key={ev.id} className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                      <div className="h-56 bg-slate-950 overflow-auto flex items-center justify-center">
                        <div style={{ transform: `scale(${modalZoom})`, transformOrigin: 'center center' }}>
                          <AuthenticatedImage
                            src={`/site-reports/projects/${projectId}/attachments/${ev.attachment.id}/file`}
                            alt={ev.attachment.caption || ev.attachment.fileName}
                            lazy={false}
                            className="max-h-52 w-auto object-contain"
                          />
                        </div>
                      </div>
                      <div className="p-3 space-y-1.5 text-xs">
                        <div className="font-bold text-slate-900">
                          {ev.attachment.caption || ev.attachment.fileName}
                        </div>
                        <div className="text-slate-600">
                          Report Date: {String(ev.attachment.report?.reportDate || ev.attachment.createdAt).slice(0, 10)}{' '}
                          {ev.attachment.boqItem ? `· ${ev.attachment.boqItem.itemCode}` : ''}
                        </div>
                        {ev.annotation && (
                          <div className="p-2 rounded bg-emerald-50 border border-emerald-200 text-emerald-950">
                            Annotation: {ev.annotation}
                          </div>
                        )}
                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/projects/${projectId}/site-reports`)}
                            className="text-amber-700 font-semibold underline"
                          >
                            View in Site Reports
                          </button>
                          {can('measurement:write') && (
                            <button
                              type="button"
                              onClick={() => handleUnlinkEvidence(ev.id)}
                              className="text-red-700 font-semibold hover:underline"
                            >
                              Unlink
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {can('measurement:write') && projectPhotos.length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="text-xs font-bold text-slate-800">Attach Additional Site Photo</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label htmlFor="modal-photo-sel" className="sr-only">
                        Select Photo
                      </label>
                      <select
                        id="modal-photo-sel"
                        value={modalPhotoId}
                        onChange={(e) => setModalPhotoId(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                      >
                        <option value="">Choose site photo...</option>
                        {projectPhotos.map((p) => (
                          <option key={p.id} value={p.id}>
                            {String(p.report?.reportDate || p.createdAt).slice(0, 10)} ·{' '}
                            {p.caption || p.fileName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="modal-photo-ann" className="sr-only">
                        Annotation
                      </label>
                      <input
                        id="modal-photo-ann"
                        value={modalAnnotation}
                        onChange={(e) => setModalAnnotation(e.target.value)}
                        placeholder="Measurement verification annotation..."
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!modalPhotoId}
                      onClick={handleAttachToExisting}
                      className="px-3 py-2 rounded-lg bg-amber-600 text-white text-xs font-bold disabled:opacity-50"
                    >
                      Attach Photo Evidence
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
