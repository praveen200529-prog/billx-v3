import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, CheckCircle2 } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { FormAlert, StatusBadge } from '../../components/StatusBadge';
import { queueOfflineMutation } from '../../offline/syncService';

interface BoqRef {
  id: string;
  itemCode: string;
  description: string;
  unit: string;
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
}

export function MeasurementsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { t } = useTranslation();
  const { can } = useAuth();

  const [boqItems, setBoqItems] = useState<BoqRef[]>([]);
  const [rows, setRows] = useState<MeasurementRow[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    boqItemId: '',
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
    const [bRes, mRes] = await Promise.all([
      api.get(`/boq/projects/${projectId}/items`),
      api.get(`/measurements/projects/${projectId}`),
    ]);
    const list = bRes.data?.data || [];
    setBoqItems(list);
    if (!form.boqItemId && list.length > 0) {
      setForm((f) => ({ ...f, boqItemId: list[0].id }));
    }
    setRows(mRes.data?.data || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, [projectId]);

  const recalcQty = (updated: typeof form) => {
    if (!updated.length && !updated.breadth && !updated.depth) return updated;
    const n = Number(updated.nos) || 1;
    const l = Number(updated.length) || 1;
    const b = Number(updated.breadth) || 1;
    const d = Number(updated.depth) || 1;
    return { ...updated, quantity: String(Math.round(n * l * b * d * 10000) / 10000) };
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    setSaving(true);
    const payload = {
      boqItemId: form.boqItemId,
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
      setForm((f) => ({ ...f, rfiNumber: '', description: '', length: '', breadth: '', depth: '', quantity: '' }));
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
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('measurements.title')}</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Chainage & dimension entries (Nos × L × B × D) verified prior to RA billing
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
                <th className="p-3">Status</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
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
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-slate-600">
                    No measurement book entries recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
