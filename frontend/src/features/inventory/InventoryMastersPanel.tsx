import React, { useEffect, useState } from 'react';
import { Link2, Plus, Power, Wrench } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { FormAlert, StatusBadge } from '../../components/StatusBadge';
import { SearchableSelect } from '../../components/SearchableSelect';

interface MasterMaterial {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  standardRate: number | null;
  defaultGstRate: number;
  hsnCode: string | null;
  reorderLevel: number;
  isActive: boolean;
  isCompanyPool: boolean;
  defaultWarehouse?: { id: string; code: string; name: string } | null;
}

interface MasterVendor {
  id: string;
  vendorCode: string | null;
  name: string;
  gstNumber: string | null;
  phone: string | null;
  state: string | null;
  vendorType: string | null;
  paymentTerms: string | null;
  isActive: boolean;
}

interface MasterEquipment {
  id: string;
  assetCode: string;
  name: string;
  category: string | null;
  brand: string | null;
  model: string | null;
  registrationNumber: string | null;
  serialNumber: string | null;
  ownership: 'OWNED' | 'RENTED';
  hourlyRate: number | null;
  purchaseValue: number | null;
  currentMeterHours: number;
  meterType: string;
  status: string;
  isAvailableForAllocation: boolean;
  unavailableReason: string | null;
  currentWarehouse?: { id: string; code: string; name: string } | null;
}

interface MappingRow {
  id: string;
  materialId: string;
  vendorId: string;
  preferredRate: number | null;
  leadTimeDays: number | null;
  isPreferred: boolean;
  material: { code: string; name: string; unit: string };
  vendor: { vendorCode: string | null; name: string };
}

export function InventoryMastersPanel({
  fixedProjectId,
  onChanged,
}: {
  fixedProjectId?: string;
  onChanged?: () => void;
}) {
  const { can } = useAuth();
  const canManage = can('inventory:master:manage');
  const canFleet = can('fleet:manage');
  const canSeeVal = can('inventory:valuation:read');

  const [subTab, setSubTab] = useState<'materials' | 'vendors' | 'mappings' | 'machinery' | 'lookups'>('materials');
  const [materials, setMaterials] = useState<MasterMaterial[]>([]);
  const [vendors, setVendors] = useState<MasterVendor[]>([]);
  const [mappings, setMappings] = useState<MappingRow[]>([]);
  const [machinery, setMachinery] = useState<MasterEquipment[]>([]);
  const [units, setUnits] = useState<Array<{ id: string; code: string; name: string; category: string }>>([]);
  const [categories, setCategories] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [gstSlabs, setGstSlabs] = useState<Array<{ id: string; name: string; gstPct: string | number }>>([]);
  const [warehouses, setWarehouses] = useState<Array<{ id: string; code: string; name: string; locationType: string; city: string | null }>>([]);

  const [searchQ, setSearchQ] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [matForm, setMatForm] = useState({
    code: '',
    name: '',
    category: 'Cement',
    unit: 'BAG',
    standardRate: '0',
    defaultGstRate: '18',
    hsnCode: '',
    reorderLevel: '20',
    defaultWarehouseId: '',
    openingStock: '0',
    aliases: '',
  });

  const [venForm, setVenForm] = useState({
    vendorCode: '',
    name: '',
    gstNumber: '',
    contactPerson: '',
    phone: '',
    state: 'Tamil Nadu',
    stateCode: '33',
    vendorType: 'SUPPLIER',
    paymentTerms: 'Net 30 Days',
  });

  const [mapForm, setMapForm] = useState({
    materialId: '',
    vendorId: '',
    preferredRate: '',
    leadTimeDays: '2',
    isPreferred: true,
  });

  const [eqForm, setEqForm] = useState({
    assetCode: '',
    name: '',
    category: 'Earthmoving',
    brand: '',
    model: '',
    registrationNumber: '',
    serialNumber: '',
    ownership: 'OWNED',
    hourlyRate: '1800',
    purchaseDate: '',
    purchaseValue: '',
    gstRate: '18',
    currentWarehouseId: '',
    vendorId: '',
    meterType: 'HOURS',
    currentMeterHours: '0',
    warrantyExpiry: '',
    insuranceExpiry: '',
  });

  const [uomForm, setUomForm] = useState({ code: '', name: '', category: 'COUNT' });
  const [catForm, setCatForm] = useState({ code: '', name: '' });
  const [gstForm, setGstForm] = useState({ name: '', gstPct: '18', hsnSacCode: '' });
  const [whForm, setWhForm] = useState({ code: '', name: '', locationType: 'CENTRAL', city: '', state: 'Tamil Nadu' });

  const uniqueCategories = Array.from(
    categories.reduce((acc, c) => {
      const key = c.name.trim().toLowerCase();
      if (!acc.has(key)) acc.set(key, c);
      return acc;
    }, new Map<string, { id: string; code: string; name: string }>()).values()
  );

  const loadAll = async () => {
    const [mRes, vRes, mpRes, eqRes, uRes, cRes, gRes, wRes] = await Promise.allSettled([
      api.get('/inventory/masters/materials', { params: { activeOnly: 'false', limit: 100, ...(fixedProjectId ? { projectId: fixedProjectId } : {}) } }),
      api.get('/inventory/masters/vendors', { params: { activeOnly: 'false', limit: 100 } }),
      api.get('/inventory/masters/mappings'),
      api.get('/inventory/masters/equipment', { params: { activeOnly: 'false', limit: 100 } }),
      api.get('/inventory/masters/units'),
      api.get('/inventory/masters/categories'),
      api.get('/inventory/masters/gst-slabs'),
      api.get('/inventory/masters/warehouses'),
    ]);
    if (mRes.status === 'fulfilled') setMaterials(mRes.value.data?.data || []);
    if (vRes.status === 'fulfilled') setVendors(vRes.value.data?.data || []);
    if (mpRes.status === 'fulfilled') setMappings(mpRes.value.data?.data || []);
    if (eqRes.status === 'fulfilled') setMachinery(eqRes.value.data?.data || []);
    if (uRes.status === 'fulfilled') setUnits(uRes.value.data?.data || []);
    if (cRes.status === 'fulfilled') setCategories(cRes.value.data?.data || []);
    if (gRes.status === 'fulfilled') setGstSlabs(gRes.value.data?.data || []);
    if (wRes.status === 'fulfilled') setWarehouses(wRes.value.data?.data || []);
  };

  useEffect(() => {
    loadAll();
  }, [fixedProjectId]);

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.post('/inventory/masters/materials', {
        projectId: fixedProjectId || null,
        ...matForm,
        standardRate: Number(matForm.standardRate) || 0,
        defaultGstRate: Number(matForm.defaultGstRate) || 0,
        reorderLevel: Number(matForm.reorderLevel) || 0,
        openingStock: Number(matForm.openingStock) || 0,
        defaultWarehouseId: matForm.defaultWarehouseId || null,
      });
      setSuccess(`Material ${matForm.code.toUpperCase()} registered cleanly.`);
      setMatForm({ ...matForm, code: '', name: '', hsnCode: '', aliases: '', openingStock: '0' });
      await loadAll();
      onChanged?.();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to save material.');
    }
  };

  const handleToggleMaterialActive = async (m: MasterMaterial) => {
    try {
      await api.patch(`/inventory/masters/materials/${m.id}`, { isActive: !m.isActive });
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Status update failed.');
    }
  };

  const handleSaveVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.post('/inventory/masters/vendors', {
        projectId: null,
        ...venForm,
        vendorCode: venForm.vendorCode || null,
      });
      setSuccess(`Vendor ${venForm.name} saved.`);
      setVenForm({ ...venForm, vendorCode: '', name: '', gstNumber: '', contactPerson: '', phone: '' });
      await loadAll();
      onChanged?.();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to save vendor.');
    }
  };

  const handleSaveMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!mapForm.materialId || !mapForm.vendorId) {
      setError('Select both Material and Vendor to create mapping.');
      return;
    }
    try {
      await api.post('/inventory/masters/mappings', {
        materialId: mapForm.materialId,
        vendorId: mapForm.vendorId,
        preferredRate: mapForm.preferredRate ? Number(mapForm.preferredRate) : null,
        leadTimeDays: mapForm.leadTimeDays ? Number(mapForm.leadTimeDays) : null,
        isPreferred: mapForm.isPreferred,
      });
      setSuccess('Material–Vendor mapping saved.');
      setMapForm({ ...mapForm, preferredRate: '' });
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Mapping failed.');
    }
  };

  const handleSaveEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.post('/inventory/masters/equipment', {
        projectId: null,
        ...eqForm,
        hourlyRate: Number(eqForm.hourlyRate) || 0,
        purchaseValue: Number(eqForm.purchaseValue) || 0,
        gstRate: Number(eqForm.gstRate) || 18,
        currentMeterHours: Number(eqForm.currentMeterHours) || 0,
        currentWarehouseId: eqForm.currentWarehouseId || null,
        vendorId: eqForm.vendorId || null,
        purchaseDate: eqForm.purchaseDate || null,
        warrantyExpiry: eqForm.warrantyExpiry || null,
        insuranceExpiry: eqForm.insuranceExpiry || null,
      });
      setSuccess(`Machinery ${eqForm.assetCode.toUpperCase()} added to Asset Master.`);
      setEqForm({ ...eqForm, assetCode: '', name: '', brand: '', model: '', registrationNumber: '', serialNumber: '' });
      await loadAll();
      onChanged?.();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to save equipment.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'materials', label: 'Materials Master' },
          { id: 'vendors', label: 'Vendors Master' },
          { id: 'mappings', label: 'Material–Vendor Mapping' },
          { id: 'machinery', label: 'Machinery Master' },
          { id: 'lookups', label: 'Units, Categories, GST & Warehouses' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-bold ${
              subTab === t.id ? 'bg-amber-600 text-white' : 'bg-white border border-slate-300 text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <FormAlert type="error" message={error} />}
      {success && <FormAlert type="success" message={success} />}

      {subTab === 'materials' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canManage && (
            <form onSubmit={handleSaveMaterial} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>Register Material Master</span>
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="mmat-code" className="block text-xs font-semibold text-slate-700 mb-1">Material Code *</label>
                  <input id="mmat-code" required value={matForm.code} onChange={(e) => setMatForm({ ...matForm, code: e.target.value })} placeholder="CEM-OPC53" className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-mono" />
                </div>
                <div>
                  <label htmlFor="mmat-unit" className="block text-xs font-semibold text-slate-700 mb-1">Default Unit *</label>
                  <select id="mmat-unit" value={matForm.unit} onChange={(e) => setMatForm({ ...matForm, unit: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs">
                    {units.map((u) => <option key={u.id} value={u.code}>{u.code} — {u.name}</option>)}
                    {!units.some((u) => u.code === matForm.unit) && <option value={matForm.unit}>{matForm.unit}</option>}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="mmat-name" className="block text-xs font-semibold text-slate-700 mb-1">Material Name *</label>
                <input id="mmat-name" required value={matForm.name} onChange={(e) => setMatForm({ ...matForm, name: e.target.value })} placeholder="OPC 53 Cement" className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="mmat-cat" className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
                  <select id="mmat-cat" value={matForm.category} onChange={(e) => setMatForm({ ...matForm, category: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white">
                    {uniqueCategories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                    {!uniqueCategories.some((c) => c.name.toLowerCase() === matForm.category.toLowerCase()) && <option value={matForm.category}>{matForm.category}</option>}
                  </select>
                </div>
                <div>
                  <label htmlFor="mmat-gst" className="block text-xs font-semibold text-slate-700 mb-1">Default GST %</label>
                  <select id="mmat-gst" value={matForm.defaultGstRate} onChange={(e) => setMatForm({ ...matForm, defaultGstRate: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white">
                    {gstSlabs.map((g) => (
                      <option key={g.id} value={String(g.gstPct)}>
                        {g.name.includes('%') ? g.name : `${g.name} (${g.gstPct}%)`}
                      </option>
                    ))}
                    {gstSlabs.length === 0 && <option value="18">GST 18%</option>}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {canSeeVal && (
                  <div>
                    <label htmlFor="mmat-rate" className="block text-xs font-semibold text-slate-700 mb-1">Std Rate ₹</label>
                    <input id="mmat-rate" type="number" step="0.01" value={matForm.standardRate} onChange={(e) => setMatForm({ ...matForm, standardRate: e.target.value })} className="w-full min-h-[44px] px-2 py-2 rounded-lg border border-slate-300 text-xs" />
                  </div>
                )}
                <div>
                  <label htmlFor="mmat-reord" className="block text-xs font-semibold text-slate-700 mb-1">Reorder Lvl</label>
                  <input id="mmat-reord" type="number" value={matForm.reorderLevel} onChange={(e) => setMatForm({ ...matForm, reorderLevel: e.target.value })} className="w-full min-h-[44px] px-2 py-2 rounded-lg border border-slate-300 text-xs" />
                </div>
                <div>
                  <label htmlFor="mmat-hsn" className="block text-xs font-semibold text-slate-700 mb-1">HSN Code</label>
                  <input id="mmat-hsn" value={matForm.hsnCode} onChange={(e) => setMatForm({ ...matForm, hsnCode: e.target.value })} placeholder="2523" className="w-full min-h-[44px] px-2 py-2 rounded-lg border border-slate-300 text-xs" />
                </div>
              </div>
              <div>
                <label htmlFor="mmat-wh" className="block text-xs font-semibold text-slate-700 mb-1">Default Warehouse</label>
                <select id="mmat-wh" value={matForm.defaultWarehouseId} onChange={(e) => setMatForm({ ...matForm, defaultWarehouseId: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs">
                  <option value="">None</option>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
                </select>
              </div>
              <button type="submit" className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold">
                Save Material Master
              </button>
            </form>
          )}

          <div className={canManage ? 'lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden' : 'lg:col-span-3 bg-white rounded-xl border border-slate-200 overflow-hidden'}>
            <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-sm text-slate-900">Registered Materials ({materials.length})</span>
              <input
                aria-label="Filter materials"
                placeholder="Filter code or name..."
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 uppercase text-slate-700">
                    <th className="p-2.5">Code</th>
                    <th className="p-2.5">Name</th>
                    <th className="p-2.5">Category</th>
                    <th className="p-2.5">Unit</th>
                    <th className="p-2.5">GST%</th>
                    {canSeeVal && <th className="p-2.5 text-right">Std Rate</th>}
                    <th className="p-2.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {materials
                    .filter((m) => !searchQ || m.name.toLowerCase().includes(searchQ.toLowerCase()) || m.code.toLowerCase().includes(searchQ.toLowerCase()))
                    .map((m) => (
                      <tr key={m.id} className="border-b border-slate-100">
                        <td className="p-2.5 font-mono font-bold">{m.code}</td>
                        <td className="p-2.5 font-semibold">{m.name}</td>
                        <td className="p-2.5">{m.category}</td>
                        <td className="p-2.5">{m.unit}</td>
                        <td className="p-2.5">{m.defaultGstRate}%</td>
                        {canSeeVal && <td className="p-2.5 text-right font-mono">₹{m.standardRate ?? 0}</td>}
                        <td className="p-2.5">
                          <div className="flex items-center gap-2">
                            <StatusBadge label={m.isActive ? 'ACTIVE' : 'INACTIVE'} tone={m.isActive ? 'emerald' : 'slate'} />
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => handleToggleMaterialActive(m)}
                                title="Toggle active status"
                                className="p-1.5 rounded border border-slate-200 hover:bg-slate-100"
                              >
                                <Power className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'vendors' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canManage && (
            <form onSubmit={handleSaveVendor} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Register Vendor Master</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="mven-code" className="block text-xs font-semibold text-slate-700 mb-1">Vendor Code</label>
                  <input id="mven-code" value={venForm.vendorCode} onChange={(e) => setVenForm({ ...venForm, vendorCode: e.target.value })} placeholder="VND-003" className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-mono" />
                </div>
                <div>
                  <label htmlFor="mven-type" className="block text-xs font-semibold text-slate-700 mb-1">Vendor Type</label>
                  <select id="mven-type" value={venForm.vendorType} onChange={(e) => setVenForm({ ...venForm, vendorType: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs">
                    <option value="SUPPLIER">Material Supplier</option>
                    <option value="MACHINERY_HIRER">Machinery Hirer</option>
                    <option value="CONTRACTOR">Contractor</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="mven-name" className="block text-xs font-semibold text-slate-700 mb-1">Vendor Name *</label>
                <input id="mven-name" required value={venForm.name} onChange={(e) => setVenForm({ ...venForm, name: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="mven-gst" className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
                  <input id="mven-gst" value={venForm.gstNumber} onChange={(e) => setVenForm({ ...venForm, gstNumber: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-mono" />
                </div>
                <div>
                  <label htmlFor="mven-phone" className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <input id="mven-phone" value={venForm.phone} onChange={(e) => setVenForm({ ...venForm, phone: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="mven-state" className="block text-xs font-semibold text-slate-700 mb-1">State</label>
                  <input id="mven-state" value={venForm.state} onChange={(e) => setVenForm({ ...venForm, state: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs" />
                </div>
                <div>
                  <label htmlFor="mven-terms" className="block text-xs font-semibold text-slate-700 mb-1">Payment Terms</label>
                  <input id="mven-terms" value={venForm.paymentTerms} onChange={(e) => setVenForm({ ...venForm, paymentTerms: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs" />
                </div>
              </div>
              <button type="submit" className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold">
                Save Vendor Master
              </button>
            </form>
          )}

          <div className={canManage ? 'lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-x-auto' : 'lg:col-span-3 bg-white rounded-xl border border-slate-200 overflow-x-auto'}>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 uppercase text-slate-700">
                  <th className="p-3">Code</th>
                  <th className="p-3">Name</th>
                  <th className="p-3">GSTIN</th>
                  <th className="p-3">State</th>
                  <th className="p-3">Phone</th>
                  <th className="p-3">Terms</th>
                </tr>
              </thead>
              <tbody>
                {vendors.map((v) => (
                  <tr key={v.id} className="border-b border-slate-100">
                    <td className="p-3 font-mono font-bold">{v.vendorCode || '—'}</td>
                    <td className="p-3 font-semibold">{v.name}</td>
                    <td className="p-3 font-mono">{v.gstNumber || '—'}</td>
                    <td className="p-3">{v.state || '—'}</td>
                    <td className="p-3">{v.phone || '—'}</td>
                    <td className="p-3">{v.paymentTerms || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'mappings' && (
        <div className="space-y-4">
          {canManage && (
            <form onSubmit={handleSaveMapping} className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
              <SearchableSelect
                label="Material"
                value={mapForm.materialId}
                onChange={(val) => setMapForm({ ...mapForm, materialId: val })}
                options={materials.map((m) => ({ value: m.id, code: m.code, label: m.name, subtitle: m.unit }))}
              />
              <SearchableSelect
                label="Vendor"
                value={mapForm.vendorId}
                onChange={(val) => setMapForm({ ...mapForm, vendorId: val })}
                options={vendors.map((v) => ({ value: v.id, code: v.vendorCode || undefined, label: v.name }))}
              />
              <div>
                <label htmlFor="mmap-rate" className="block text-xs font-semibold text-slate-700 mb-1">Preferred Rate (₹)</label>
                <input id="mmap-rate" type="number" step="0.01" value={mapForm.preferredRate} onChange={(e) => setMapForm({ ...mapForm, preferredRate: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs" />
              </div>
              <div>
                <label htmlFor="mmap-lead" className="block text-xs font-semibold text-slate-700 mb-1">Lead Time (Days)</label>
                <input id="mmap-lead" type="number" value={mapForm.leadTimeDays} onChange={(e) => setMapForm({ ...mapForm, leadTimeDays: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs" />
              </div>
              <button type="submit" className="min-h-[44px] px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5">
                <Link2 className="w-4 h-4" aria-hidden="true" />
                <span>Map Supplier</span>
              </button>
            </form>
          )}

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 uppercase text-slate-700">
                  <th className="p-3">Material</th>
                  <th className="p-3">Supplier</th>
                  <th className="p-3 text-right">Preferred Rate</th>
                  <th className="p-3 text-right">Lead Time</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {mappings.map((mp) => (
                  <tr key={mp.id} className="border-b border-slate-100">
                    <td className="p-3 font-semibold">{mp.material.code} — {mp.material.name} ({mp.material.unit})</td>
                    <td className="p-3">{mp.vendor.name}</td>
                    <td className="p-3 text-right font-mono">{mp.preferredRate === null ? 'REDACTED' : `₹${mp.preferredRate}`}</td>
                    <td className="p-3 text-right">
                      {mp.leadTimeDays === null || mp.leadTimeDays === undefined
                        ? '—'
                        : `${mp.leadTimeDays} ${Number(mp.leadTimeDays) === 1 ? 'day' : 'days'}`}
                    </td>
                    <td className="p-3"><StatusBadge label={mp.isPreferred ? 'PREFERRED' : 'APPROVED'} tone={mp.isPreferred ? 'emerald' : 'slate'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'machinery' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canFleet && (
            <form onSubmit={handleSaveEquipment} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>Machinery IN / Asset Registration</span>
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="meq-code" className="block text-xs font-semibold text-slate-700 mb-1">Asset Code *</label>
                  <input id="meq-code" required value={eqForm.assetCode} onChange={(e) => setEqForm({ ...eqForm, assetCode: e.target.value })} placeholder="EXC-01" className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-mono" />
                </div>
                <div>
                  <label htmlFor="meq-own" className="block text-xs font-semibold text-slate-700 mb-1">Ownership *</label>
                  <select id="meq-own" value={eqForm.ownership} onChange={(e) => setEqForm({ ...eqForm, ownership: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs">
                    <option value="OWNED">Company Owned</option>
                    <option value="RENTED">Rented / Hired</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="meq-name" className="block text-xs font-semibold text-slate-700 mb-1">Machinery Name *</label>
                <input id="meq-name" required value={eqForm.name} onChange={(e) => setEqForm({ ...eqForm, name: e.target.value })} placeholder="JCB 3DX Excavator" className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="meq-brand" className="block text-xs font-semibold text-slate-700 mb-1">Brand</label>
                  <input id="meq-brand" value={eqForm.brand} onChange={(e) => setEqForm({ ...eqForm, brand: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs" />
                </div>
                <div>
                  <label htmlFor="meq-model" className="block text-xs font-semibold text-slate-700 mb-1">Model</label>
                  <input id="meq-model" value={eqForm.model} onChange={(e) => setEqForm({ ...eqForm, model: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="meq-reg" className="block text-xs font-semibold text-slate-700 mb-1">Reg Number</label>
                  <input id="meq-reg" value={eqForm.registrationNumber} onChange={(e) => setEqForm({ ...eqForm, registrationNumber: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-mono" />
                </div>
                <div>
                  <label htmlFor="meq-ser" className="block text-xs font-semibold text-slate-700 mb-1">Serial #</label>
                  <input id="meq-ser" value={eqForm.serialNumber} onChange={(e) => setEqForm({ ...eqForm, serialNumber: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="meq-mtype" className="block text-xs font-semibold text-slate-700 mb-1">Meter Type</label>
                  <select id="meq-mtype" value={eqForm.meterType} onChange={(e) => setEqForm({ ...eqForm, meterType: e.target.value })} className="w-full min-h-[44px] px-2 py-2 rounded-lg border border-slate-300 text-xs">
                    <option value="HOURS">HOURS</option>
                    <option value="KM">KM</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="meq-minit" className="block text-xs font-semibold text-slate-700 mb-1">Init Meter</label>
                  <input id="meq-minit" type="number" value={eqForm.currentMeterHours} onChange={(e) => setEqForm({ ...eqForm, currentMeterHours: e.target.value })} className="w-full min-h-[44px] px-2 py-2 rounded-lg border border-slate-300 text-xs" />
                </div>
                <div>
                  <label htmlFor="meq-hr" className="block text-xs font-semibold text-slate-700 mb-1">Hr Rate ₹</label>
                  <input id="meq-hr" type="number" value={eqForm.hourlyRate} onChange={(e) => setEqForm({ ...eqForm, hourlyRate: e.target.value })} className="w-full min-h-[44px] px-2 py-2 rounded-lg border border-slate-300 text-xs" />
                </div>
              </div>
              <div>
                <label htmlFor="meq-wh" className="block text-xs font-semibold text-slate-700 mb-1">Central Yard / Warehouse</label>
                <select id="meq-wh" value={eqForm.currentWarehouseId} onChange={(e) => setEqForm({ ...eqForm, currentWarehouseId: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs">
                  <option value="">Central Yard</option>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
                </select>
              </div>
              <button type="submit" className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold">
                Register Machinery Asset
              </button>
            </form>
          )}

          <div className={canFleet ? 'lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-x-auto' : 'lg:col-span-3 bg-white rounded-xl border border-slate-200 overflow-x-auto'}>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 uppercase text-slate-700">
                  <th className="p-3">Asset Code</th>
                  <th className="p-3">Machinery</th>
                  <th className="p-3">Reg / Serial</th>
                  <th className="p-3">Ownership</th>
                  <th className="p-3">Meter</th>
                  <th className="p-3">Availability</th>
                </tr>
              </thead>
              <tbody>
                {machinery.map((eq) => (
                  <tr key={eq.id} className="border-b border-slate-100">
                    <td className="p-3 font-mono font-bold">{eq.assetCode}</td>
                    <td className="p-3">
                      <div className="font-semibold">{eq.name}</div>
                      <div className="text-[11px] text-slate-500">{[eq.brand, eq.model].filter(Boolean).join(' ')}</div>
                    </td>
                    <td className="p-3 font-mono text-[11px]">{eq.registrationNumber || eq.serialNumber || '—'}</td>
                    <td className="p-3"><StatusBadge label={eq.ownership} tone={eq.ownership === 'OWNED' ? 'blue' : 'amber'} /></td>
                    <td className="p-3 font-mono">{eq.currentMeterHours} {eq.meterType}</td>
                    <td className="p-3">
                      <StatusBadge label={eq.isAvailableForAllocation ? 'AVAILABLE' : eq.unavailableReason || eq.status} tone={eq.isAvailableForAllocation ? 'emerald' : 'amber'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'lookups' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Units */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Units of Measurement ({units.length})</h3>
            {canManage && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError('');
                  setSuccess('');
                  try {
                    await api.post('/inventory/masters/units', uomForm);
                    setUomForm({ code: '', name: '', category: 'COUNT' });
                    setSuccess('Unit added.');
                    await loadAll();
                  } catch (err: unknown) {
                    setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to add unit.');
                  }
                }}
                className="flex items-center gap-1.5"
              >
                <input aria-label="Unit Code" required placeholder="Code" value={uomForm.code} onChange={(e) => setUomForm({ ...uomForm, code: e.target.value })} className="w-20 h-[44px] min-h-[44px] px-2 rounded border border-slate-300 text-xs font-mono" />
                <input aria-label="Unit Name" required placeholder="Unit Name" value={uomForm.name} onChange={(e) => setUomForm({ ...uomForm, name: e.target.value })} className="flex-1 h-[44px] min-h-[44px] px-2 rounded border border-slate-300 text-xs" />
                <button type="submit" className="h-[44px] min-h-[44px] px-3 rounded bg-slate-900 text-white text-xs font-bold">Add</button>
              </form>
            )}
            <div className="max-h-48 overflow-y-auto space-y-1 text-xs">
              {units.map((u) => (
                <div key={u.id} className="flex justify-between px-2 py-1 rounded bg-slate-50">
                  <span className="font-mono font-bold">{u.code}</span>
                  <span className="text-slate-600">{u.name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Categories */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Material Categories ({uniqueCategories.length})</h3>
            {canManage && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError('');
                  setSuccess('');
                  try {
                    await api.post('/inventory/masters/categories', catForm);
                    setCatForm({ code: '', name: '' });
                    setSuccess('Category added.');
                    await loadAll();
                  } catch (err: unknown) {
                    setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to add category.');
                  }
                }}
                className="flex items-center gap-1.5"
              >
                <input aria-label="Category Code" required placeholder="Code" value={catForm.code} onChange={(e) => setCatForm({ ...catForm, code: e.target.value })} className="w-20 h-[44px] min-h-[44px] px-2 rounded border border-slate-300 text-xs font-mono" />
                <input aria-label="Category Name" required placeholder="Category Name" value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} className="flex-1 h-[44px] min-h-[44px] px-2 rounded border border-slate-300 text-xs" />
                <button type="submit" className="h-[44px] min-h-[44px] px-3 rounded bg-slate-900 text-white text-xs font-bold">Add</button>
              </form>
            )}
            <div className="max-h-48 overflow-y-auto space-y-1 text-xs">
              {uniqueCategories.map((c) => (
                <div key={c.id} className="flex justify-between px-2 py-1 rounded bg-slate-50">
                  <span className="font-mono font-bold">{c.code}</span>
                  <span className="text-slate-600">{c.name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* GST Tax Slabs */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">GST Tax Slabs ({gstSlabs.length})</h3>
            {canManage && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError('');
                  setSuccess('');
                  try {
                    await api.post('/inventory/masters/gst-slabs', {
                      name: gstForm.name,
                      gstPct: Number(gstForm.gstPct) || 0,
                      hsnSacCode: gstForm.hsnSacCode || null,
                    });
                    setGstForm({ name: '', gstPct: '18', hsnSacCode: '' });
                    setSuccess('GST tax slab added.');
                    await loadAll();
                  } catch (err: unknown) {
                    setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to add GST slab.');
                  }
                }}
                className="flex items-center gap-1.5"
              >
                <input aria-label="GST Slab Name" required placeholder="e.g. GST 18%" value={gstForm.name} onChange={(e) => setGstForm({ ...gstForm, name: e.target.value })} className="flex-1 h-[44px] min-h-[44px] px-2 rounded border border-slate-300 text-xs" />
                <input aria-label="GST Percentage" type="number" step="0.5" min="0" max="100" required placeholder="%" value={gstForm.gstPct} onChange={(e) => setGstForm({ ...gstForm, gstPct: e.target.value })} className="w-20 h-[44px] min-h-[44px] px-2 rounded border border-slate-300 text-xs font-mono" />
                <input aria-label="HSN or SAC Code" placeholder="HSN" value={gstForm.hsnSacCode} onChange={(e) => setGstForm({ ...gstForm, hsnSacCode: e.target.value })} className="w-20 h-[44px] min-h-[44px] px-2 rounded border border-slate-300 text-xs font-mono" />
                <button type="submit" className="h-[44px] min-h-[44px] px-3 rounded bg-slate-900 text-white text-xs font-bold">Add</button>
              </form>
            )}
            <div className="max-h-48 overflow-y-auto space-y-1 text-xs">
              {gstSlabs.map((g) => (
                <div key={g.id} className="flex justify-between px-2 py-1 rounded bg-slate-50">
                  <span className="font-medium text-slate-800">{g.name}</span>
                  <span className="font-mono font-bold text-slate-700">{g.gstPct}% (CGST {Number(g.gstPct) / 2}% + SGST {Number(g.gstPct) / 2}%)</span>
                </div>
              ))}
            </div>
          </div>

          {/* Warehouses */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Warehouses & Locations ({warehouses.length})</h3>
            {canManage && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError('');
                  setSuccess('');
                  try {
                    await api.post('/inventory/masters/warehouses', whForm);
                    setWhForm({ code: '', name: '', locationType: 'CENTRAL', city: '', state: 'Tamil Nadu' });
                    setSuccess('Warehouse location added.');
                    await loadAll();
                  } catch (err: unknown) {
                    setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to add warehouse.');
                  }
                }}
                className="space-y-1.5"
              >
                <div className="flex items-center gap-1.5">
                  <input aria-label="Warehouse Code" required placeholder="Code" value={whForm.code} onChange={(e) => setWhForm({ ...whForm, code: e.target.value })} className="w-24 h-[44px] min-h-[44px] px-2 rounded border border-slate-300 text-xs font-mono" />
                  <input aria-label="Warehouse Name" required placeholder="Location Name" value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} className="flex-1 h-[44px] min-h-[44px] px-2 rounded border border-slate-300 text-xs" />
                </div>
                <div className="flex items-center gap-1.5">
                  <select aria-label="Warehouse Location Type" value={whForm.locationType} onChange={(e) => setWhForm({ ...whForm, locationType: e.target.value })} className="flex-1 min-h-[44px] px-2.5 py-2 rounded border border-slate-300 text-xs bg-white">
                    <option value="CENTRAL">Central Warehouse</option>
                    <option value="SITE_STORE">Project Site Store</option>
                  </select>
                  <button type="submit" className="h-[44px] min-h-[44px] px-3 rounded bg-slate-900 text-white text-xs font-bold">Add</button>
                </div>
              </form>
            )}
            <div className="max-h-40 overflow-y-auto space-y-1 text-xs">
              {warehouses.map((w) => (
                <div key={w.id} className="flex justify-between px-2 py-1 rounded bg-slate-50">
                  <span className="font-mono font-bold">{w.code}</span>
                  <span className="text-slate-600">{w.name} ({w.locationType})</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
