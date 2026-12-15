import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Truck, Wrench, AlertTriangle, Plus } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { FormAlert, StatusBadge } from '../../components/StatusBadge';

interface EquipmentRow {
  id: string;
  assetCode: string;
  name: string;
  make: string | null;
  ownership: string;
  hourlyRate: number;
  currentMeterHours: number;
  nextServiceHours: number;
  status: string;
  serviceDue: boolean;
  serviceWarning: boolean;
  hoursRemaining: number;
  utilization: {
    totalProductiveHours: number;
    totalIdleHours: number;
    totalDowntimeHours: number;
    utilizationPct: number;
    totalFuelLitres: number;
    totalOpCost: number;
  };
}

interface EquipmentLogRow {
  id: string;
  logDate: string;
  productiveHours: string;
  idleHours: string;
  downtimeHours: string;
  downtimeReason: string | null;
  tripOrigin: string | null;
  tripDestination: string | null;
  fuelLitres: string;
  rentalOrOpCost: string;
  equipment: { assetCode: string; name: string };
}

interface SparePartRow {
  id: string;
  partCode: string;
  name: string;
  unit: string;
  stockQty: number;
  unitCost: number;
  lowStock: boolean;
}

export function FleetPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { t } = useTranslation();
  const { can } = useAuth();

  const [tab, setTab] = useState<'logs' | 'maintenance'>('logs');
  const [equipment, setEquipment] = useState<EquipmentRow[]>([]);
  const [logs, setLogs] = useState<EquipmentLogRow[]>([]);
  const [spareParts, setSpareParts] = useState<SparePartRow[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [eqForm, setEqForm] = useState({
    assetCode: '',
    name: '',
    ownership: 'OWNED',
    hourlyRate: '1800',
    serviceIntervalHours: '250',
  });

  const [logForm, setLogForm] = useState({
    equipmentId: '',
    logDate: new Date().toISOString().slice(0, 10),
    productiveHours: '6',
    idleHours: '1',
    downtimeHours: '0',
    downtimeReason: '',
    tripOrigin: '',
    tripDestination: '',
    fuelLitres: '40',
    fuelCost: '3800',
  });

  const [maintForm, setMaintForm] = useState({
    equipmentId: '',
    maintenanceType: 'PREVENTIVE',
    serviceDate: new Date().toISOString().slice(0, 10),
    meterHoursAtService: '',
    description: '',
    cost: '',
    performedBy: '',
  });

  const [partForm, setPartForm] = useState({
    partCode: '',
    name: '',
    unit: 'NOS',
    stockQty: '10',
    unitCost: '500',
  });

  const loadAll = async () => {
    if (!projectId) return;
    const [eRes, lRes, spRes] = await Promise.all([
      api.get(`/fleet/projects/${projectId}/equipment`),
      api.get(`/fleet/projects/${projectId}/logs`),
      api.get(`/fleet/projects/${projectId}/spare-parts`),
    ]);
    const list: EquipmentRow[] = eRes.data?.data || [];
    setEquipment(list);
    setLogs(lRes.data?.data || []);
    setSpareParts(spRes.data?.data || []);

    if (list.length > 0) {
      if (!logForm.equipmentId) setLogForm((f) => ({ ...f, equipmentId: list[0].id }));
      if (!maintForm.equipmentId) {
        setMaintForm((f) => ({
          ...f,
          equipmentId: list[0].id,
          meterHoursAtService: String(list[0].currentMeterHours),
        }));
      }
    }
  };

  useEffect(() => {
    loadAll().catch(() => setError('Failed to load fleet data.'));
  }, [projectId]);

  const handleAddEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    try {
      await api.post(`/fleet/projects/${projectId}/equipment`, {
        ...eqForm,
        hourlyRate: Number(eqForm.hourlyRate) || 0,
        serviceIntervalHours: Number(eqForm.serviceIntervalHours) || 250,
      });
      setSuccess('Equipment added to fleet register.');
      setEqForm({ assetCode: '', name: '', ownership: 'OWNED', hourlyRate: '1800', serviceIntervalHours: '250' });
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to add equipment.');
    }
  };

  const handleAddLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    try {
      await api.post(`/fleet/projects/${projectId}/logs`, {
        ...logForm,
        productiveHours: Number(logForm.productiveHours) || 0,
        idleHours: Number(logForm.idleHours) || 0,
        downtimeHours: Number(logForm.downtimeHours) || 0,
        fuelLitres: Number(logForm.fuelLitres) || 0,
        fuelCost: Number(logForm.fuelCost) || 0,
      });
      setSuccess('Equipment utilization & fuel log saved.');
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to log hours.');
    }
  };

  const handleAddMaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    try {
      await api.post(`/fleet/projects/${projectId}/maintenance`, {
        ...maintForm,
        meterHoursAtService: Number(maintForm.meterHoursAtService) || 0,
        cost: Number(maintForm.cost) || 0,
      });
      setSuccess('Maintenance record logged and service schedule updated.');
      setMaintForm((f) => ({ ...f, description: '', cost: '' }));
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Maintenance save failed.');
    }
  };

  const handleAddPart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    try {
      await api.post(`/fleet/projects/${projectId}/spare-parts`, {
        ...partForm,
        stockQty: Number(partForm.stockQty) || 0,
        unitCost: Number(partForm.unitCost) || 0,
      });
      setSuccess('Spare part saved.');
      setPartForm({ partCode: '', name: '', unit: 'NOS', stockQty: '10', unitCost: '500' });
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to add spare part.');
    }
  };

  const serviceDueCount = equipment.filter((e) => e.serviceDue).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('fleet.title')}</h1>
          <p className="text-sm text-slate-600">
            Machinery hours, trip & fuel logs, preventive maintenance alerts & spare parts
          </p>
        </div>
        {serviceDueCount > 0 && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-100 text-red-900 text-xs font-bold">
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            <span>{serviceDueCount} Preventive Service Due</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {equipment.map((eq) => (
          <div key={eq.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
            <div className="flex justify-between items-start">
              <div>
                <div className="font-mono text-xs font-bold text-amber-700">{eq.assetCode}</div>
                <div className="font-bold text-slate-900">{eq.name}</div>
              </div>
              <StatusBadge label={eq.serviceDue ? 'SERVICE DUE' : eq.serviceWarning ? 'DUE SOON' : eq.status} />
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-slate-100">
              <div>
                <div className="text-slate-500">Meter</div>
                <div className="font-bold">{eq.currentMeterHours} hrs</div>
              </div>
              <div>
                <div className="text-slate-500">Utilization</div>
                <div className="font-bold text-emerald-700">{eq.utilization.utilizationPct}%</div>
              </div>
              <div>
                <div className="text-slate-500">Fuel</div>
                <div className="font-bold">{eq.utilization.totalFuelLitres} L</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab('logs')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'logs' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300'}`}
        >
          Daily Logs & Assets
        </button>
        <button
          type="button"
          onClick={() => setTab('maintenance')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'maintenance' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300'}`}
        >
          Maintenance & Spares
        </button>
      </div>

      {error && <FormAlert type="error" message={error} />}
      {success && <FormAlert type="success" message={success} />}

      {tab === 'logs' && (
        <div className="space-y-6">
          {can('fleet:log') && (
            <form onSubmit={handleAddLog} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Truck className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>Log Daily Hours, Fuel & Trips</span>
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="fl-eq" className="block text-xs font-semibold text-slate-700 mb-1">Equipment *</label>
                  <select id="fl-eq" required value={logForm.equipmentId} onChange={(e) => setLogForm({ ...logForm, equipmentId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                    {equipment.map((eq) => <option key={eq.id} value={eq.id}>{eq.assetCode} — {eq.name}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="fl-date" className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
                  <input id="fl-date" type="date" required value={logForm.logDate} onChange={(e) => setLogForm({ ...logForm, logDate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label htmlFor="fl-prod" className="block text-xs font-semibold text-emerald-700 mb-1">Productive Hrs</label>
                  <input id="fl-prod" type="number" step="0.5" value={logForm.productiveHours} onChange={(e) => setLogForm({ ...logForm, productiveHours: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label htmlFor="fl-idle" className="block text-xs font-semibold text-slate-700 mb-1">Idle / Downtime Hrs</label>
                  <div className="flex gap-2">
                    <input id="fl-idle" aria-label="Idle hours" type="number" step="0.5" value={logForm.idleHours} onChange={(e) => setLogForm({ ...logForm, idleHours: e.target.value })} className="w-1/2 px-2 py-2 rounded-lg border border-slate-300 text-sm" />
                    <input aria-label="Downtime hours" type="number" step="0.5" value={logForm.downtimeHours} onChange={(e) => setLogForm({ ...logForm, downtimeHours: e.target.value })} className="w-1/2 px-2 py-2 rounded-lg border border-slate-300 text-sm" />
                  </div>
                </div>
                <div>
                  <label htmlFor="fl-fuel" className="block text-xs font-semibold text-slate-700 mb-1">Fuel (Litres)</label>
                  <input id="fl-fuel" type="number" step="0.5" value={logForm.fuelLitres} onChange={(e) => setLogForm({ ...logForm, fuelLitres: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label htmlFor="fl-fcost" className="block text-xs font-semibold text-slate-700 mb-1">Fuel Cost (₹)</label>
                  <input id="fl-fcost" type="number" step="1" value={logForm.fuelCost} onChange={(e) => setLogForm({ ...logForm, fuelCost: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label htmlFor="fl-orig" className="block text-xs font-semibold text-slate-700 mb-1">Trip Origin</label>
                  <input id="fl-orig" value={logForm.tripOrigin} onChange={(e) => setLogForm({ ...logForm, tripOrigin: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label htmlFor="fl-dest" className="block text-xs font-semibold text-slate-700 mb-1">Trip Destination</label>
                  <input id="fl-dest" value={logForm.tripDestination} onChange={(e) => setLogForm({ ...logForm, tripDestination: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
              </div>
              <button type="submit" disabled={equipment.length === 0} className="px-4 py-2.5 rounded-lg bg-amber-600 text-white text-sm font-bold">
                Save Equipment Log
              </button>
            </form>
          )}

          {can('fleet:manage') && (
            <form onSubmit={handleAddEquipment} className="bg-white rounded-xl border border-slate-200 p-5 grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
              <div>
                <label htmlFor="eq-code" className="block text-xs font-semibold text-slate-700 mb-1">Asset Code *</label>
                <input id="eq-code" required value={eqForm.assetCode} onChange={(e) => setEqForm({ ...eqForm, assetCode: e.target.value })} placeholder="EX-01" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="eq-name" className="block text-xs font-semibold text-slate-700 mb-1">Machine Name *</label>
                <input id="eq-name" required value={eqForm.name} onChange={(e) => setEqForm({ ...eqForm, name: e.target.value })} placeholder="Hitachi EX200" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="eq-own" className="block text-xs font-semibold text-slate-700 mb-1">Ownership</label>
                <select id="eq-own" value={eqForm.ownership} onChange={(e) => setEqForm({ ...eqForm, ownership: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                  <option value="OWNED">Owned</option>
                  <option value="RENTED">Rented / Hired</option>
                </select>
              </div>
              <div>
                <label htmlFor="eq-rate" className="block text-xs font-semibold text-slate-700 mb-1">Hourly Rate (₹)</label>
                <input id="eq-rate" type="number" value={eqForm.hourlyRate} onChange={(e) => setEqForm({ ...eqForm, hourlyRate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="eq-int" className="block text-xs font-semibold text-slate-700 mb-1">Service Interval (h)</label>
                <input id="eq-int" type="number" value={eqForm.serviceIntervalHours} onChange={(e) => setEqForm({ ...eqForm, serviceIntervalHours: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <button type="submit" className="inline-flex items-center justify-center gap-1 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-bold">
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add Asset</span>
              </button>
            </form>
          )}

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-700">
                    <th className="p-3">Date</th>
                    <th className="p-3">Asset</th>
                    <th className="p-3 text-right">Prod / Idle / Down</th>
                    <th className="p-3 text-right">Fuel (L)</th>
                    <th className="p-3 text-right">Op Cost</th>
                    <th className="p-3">Trip Route</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs">{String(l.logDate).slice(0, 10)}</td>
                      <td className="p-3 font-medium">{l.equipment.assetCode} — {l.equipment.name}</td>
                      <td className="p-3 text-right font-mono text-xs">{l.productiveHours} / {l.idleHours} / {l.downtimeHours} h</td>
                      <td className="p-3 text-right">{l.fuelLitres} L</td>
                      <td className="p-3 text-right">₹{Number(l.rentalOrOpCost).toLocaleString('en-IN')}</td>
                      <td className="p-3 text-xs text-slate-600">{l.tripOrigin ? `${l.tripOrigin} → ${l.tripDestination || ''}` : 'Site Work'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'maintenance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {can('fleet:manage') && (
            <form onSubmit={handleAddMaint} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Wrench className="w-4 h-4 text-slate-700" aria-hidden="true" />
                <span>Log Service / Breakdown Repair</span>
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mt-eq" className="block text-xs font-semibold text-slate-700 mb-1">Equipment</label>
                  <select id="mt-eq" value={maintForm.equipmentId} onChange={(e) => setMaintForm({ ...maintForm, equipmentId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                    {equipment.map((eq) => <option key={eq.id} value={eq.id}>{eq.assetCode} — {eq.name}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="mt-type" className="block text-xs font-semibold text-slate-700 mb-1">Service Type</label>
                  <select id="mt-type" value={maintForm.maintenanceType} onChange={(e) => setMaintForm({ ...maintForm, maintenanceType: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                    <option value="PREVENTIVE">Preventive PM</option>
                    <option value="BREAKDOWN">Breakdown</option>
                    <option value="REPAIR">Major Repair</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="mt-meter" className="block text-xs font-semibold text-slate-700 mb-1">Meter Hours</label>
                  <input id="mt-meter" type="number" required value={maintForm.meterHoursAtService} onChange={(e) => setMaintForm({ ...maintForm, meterHoursAtService: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label htmlFor="mt-cost" className="block text-xs font-semibold text-slate-700 mb-1">Cost (₹)</label>
                  <input id="mt-cost" type="number" required value={maintForm.cost} onChange={(e) => setMaintForm({ ...maintForm, cost: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
              </div>
              <div>
                <label htmlFor="mt-desc" className="block text-xs font-semibold text-slate-700 mb-1">Work Performed *</label>
                <input id="mt-desc" required value={maintForm.description} onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <button type="submit" disabled={equipment.length === 0} className="px-4 py-2.5 rounded-lg bg-amber-600 text-white text-sm font-bold">
                Save Service Record
              </button>
            </form>
          )}

          <div className="space-y-4">
            {can('fleet:manage') && (
              <form onSubmit={handleAddPart} className="bg-white rounded-xl border border-slate-200 p-5 grid grid-cols-2 gap-3 items-end">
                <div>
                  <label htmlFor="sp-code" className="block text-xs font-semibold text-slate-700 mb-1">Part Code *</label>
                  <input id="sp-code" required value={partForm.partCode} onChange={(e) => setPartForm({ ...partForm, partCode: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label htmlFor="sp-name" className="block text-xs font-semibold text-slate-700 mb-1">Spare Name *</label>
                  <input id="sp-name" required value={partForm.name} onChange={(e) => setPartForm({ ...partForm, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label htmlFor="sp-qty" className="block text-xs font-semibold text-slate-700 mb-1">Qty</label>
                  <input id="sp-qty" type="number" value={partForm.stockQty} onChange={(e) => setPartForm({ ...partForm, stockQty: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <button type="submit" className="px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-bold">
                  Add Spare Part
                </button>
              </form>
            )}

            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <h3 className="font-bold text-slate-900">Spare Parts Inventory</h3>
              {spareParts.map((sp) => (
                <div key={sp.id} className="flex justify-between items-center text-sm p-2.5 rounded-lg bg-slate-50">
                  <div>
                    <span className="font-mono font-bold text-xs">{sp.partCode}</span> — {sp.name}
                  </div>
                  <StatusBadge label={`${sp.stockQty} ${sp.unit}${sp.lowStock ? ' (LOW)' : ''}`} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
