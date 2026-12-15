import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Package, Truck, Plus, AlertTriangle, CheckCircle2, ClipboardList, RotateCcw } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { FormAlert, StatusBadge } from '../../components/StatusBadge';

interface MaterialRow {
  id: string;
  code: string;
  name: string;
  nameTa: string | null;
  category: string;
  unit: string;
  standardRate: number;
  reorderLevel: number;
  currentStock: number;
  allocatedQty?: number;
  receivedQty?: number;
  consumedQty?: number;
  returnedQty?: number;
  remainingQty?: number;
  deliveryDiscrepancyQty?: number;
  hasDiscrepancyAlert?: boolean;
  isCompanyPool?: boolean;
  avgUnitRate: number;
  issuedQty: number;
  wastedQty: number;
  wastePct: number;
  lowStock: boolean;
  boqItem?: { id: string; itemCode: string; description: string } | null;
}

interface VendorRow {
  id: string;
  name: string;
  gstNumber: string | null;
  phone: string | null;
  contactPerson: string | null;
}

interface PoRow {
  id: string;
  poNumber: string;
  orderDate: string;
  status: string;
  totalAmount: string | number;
  vendor: { id: string; name: string };
  items: Array<{ id: string; materialId: string; orderedQty: string; unitRate: string; material: { code: string; name: string; unit: string } }>;
}

interface GrnRow {
  id: string;
  grnNumber: string;
  receivedDate: string;
  challanNo: string | null;
  vehicleNo: string | null;
  vendor: { name: string };
  po?: { poNumber: string } | null;
  items: Array<{ id: string; deliveredQty: string; acceptedQty: string; rejectedQty: string; qualityStatus: string; material: { code: string; name: string } }>;
}

interface LedgerRow {
  id: string;
  movementType: string;
  quantityDelta: string;
  unitRate: string;
  totalCost: string;
  remarks: string | null;
  occurredAt: string;
  isReversed?: boolean;
  reversedTransactionId?: string | null;
  material: { code: string; name: string; unit: string };
  boqItem?: { itemCode: string } | null;
}

interface BoqRef {
  id: string;
  itemCode: string;
  description: string;
}

export function InventoryPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { t, i18n } = useTranslation();
  const { can } = useAuth();

  const [tab, setTab] = useState<'stock' | 'procurement' | 'vendors'>('stock');
  const [materials, setMaterials] = useState<MaterialRow[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [pos, setPos] = useState<PoRow[]>([]);
  const [grns, setGrns] = useState<GrnRow[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [boqItems, setBoqItems] = useState<BoqRef[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [moveForm, setMoveForm] = useState({
    materialId: '',
    boqItemId: '',
    movementType: 'SITE_ISSUE',
    quantity: '',
    remarks: '',
  });

  const [matForm, setMatForm] = useState({
    code: '',
    name: '',
    nameTa: '',
    category: 'Cement & Steel',
    unit: 'BAG',
    standardRate: '',
    reorderLevel: '20',
    openingStock: '0',
    boqItemId: '',
  });

  const [vendorForm, setVendorForm] = useState({
    name: '',
    gstNumber: '',
    contactPerson: '',
    phone: '',
  });

  const [poForm, setPoForm] = useState({
    poNumber: `PO-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 900) + 100)}`,
    vendorId: '',
    materialId: '',
    orderedQty: '',
    unitRate: '',
    orderDate: new Date().toISOString().slice(0, 10),
  });

  const [grnForm, setGrnForm] = useState({
    grnNumber: `GRN-${String(Math.floor(Math.random() * 900) + 100)}`,
    poId: '',
    vendorId: '',
    materialId: '',
    deliveredQty: '',
    acceptedQty: '',
    rejectedQty: '0',
    unitRate: '',
    challanNo: '',
    vehicleNo: '',
    receivedDate: new Date().toISOString().slice(0, 10),
  });

  const [reconcileForm, setReconcileForm] = useState({
    materialId: '',
    physicalCount: '',
    remarks: '',
  });

  const loadAll = async () => {
    if (!projectId) return;
    const [mRes, vRes, pRes, gRes, lRes, bRes] = await Promise.all([
      api.get(`/inventory/projects/${projectId}/materials`),
      api.get(`/inventory/projects/${projectId}/vendors`),
      api.get(`/inventory/projects/${projectId}/purchase-orders`),
      api.get(`/inventory/projects/${projectId}/grns`),
      api.get(`/inventory/projects/${projectId}/ledger`),
      api.get(`/boq/projects/${projectId}/items`),
    ]);

    const mats: MaterialRow[] = mRes.data?.data || [];
    const vens: VendorRow[] = vRes.data?.data || [];
    setMaterials(mats);
    setVendors(vens);
    setPos(pRes.data?.data || []);
    setGrns(gRes.data?.data || []);
    setLedger(lRes.data?.data || []);
    setBoqItems(bRes.data?.data || []);

    if (mats.length > 0) {
      if (!moveForm.materialId) setMoveForm((f) => ({ ...f, materialId: mats[0].id }));
      if (!reconcileForm.materialId) setReconcileForm((f) => ({ ...f, materialId: mats[0].id }));
      if (!poForm.materialId) setPoForm((f) => ({ ...f, materialId: mats[0].id, unitRate: String(mats[0].standardRate) }));
      if (!grnForm.materialId) setGrnForm((f) => ({ ...f, materialId: mats[0].id, unitRate: String(mats[0].standardRate) }));
    }
    if (vens.length > 0) {
      if (!poForm.vendorId) setPoForm((f) => ({ ...f, vendorId: vens[0].id }));
      if (!grnForm.vendorId) setGrnForm((f) => ({ ...f, vendorId: vens[0].id }));
    }
  };

  useEffect(() => {
    loadAll().catch(() => setError('Failed to load inventory data.'));
  }, [projectId]);

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    try {
      await api.post(`/inventory/projects/${projectId}/stock-movement`, {
        materialId: moveForm.materialId,
        boqItemId: moveForm.boqItemId || null,
        movementType: moveForm.movementType,
        quantity: Number(moveForm.quantity),
        remarks: moveForm.remarks || null,
      });
      setSuccess('Stock movement recorded in immutable ledger.');
      setMoveForm((f) => ({ ...f, quantity: '', remarks: '' }));
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Stock update failed.');
    }
  };

  const handleReverseLedger = async (txId: string) => {
    setError('');
    setSuccess('');
    try {
      await api.post(`/pool/transactions/${txId}/reverse`);
      setSuccess('Transaction reversed atomically via compensating REVERSAL ledger entry.');
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Undo reversal failed.');
    }
  };

  const handleCreateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    try {
      await api.post(`/inventory/projects/${projectId}/materials`, {
        ...matForm,
        standardRate: Number(matForm.standardRate) || 0,
        reorderLevel: Number(matForm.reorderLevel) || 0,
        openingStock: Number(matForm.openingStock) || 0,
        boqItemId: matForm.boqItemId || null,
      });
      setSuccess('Material added to project stores.');
      setMatForm({ code: '', name: '', nameTa: '', category: 'Cement & Steel', unit: 'BAG', standardRate: '', reorderLevel: '20', openingStock: '0', boqItemId: '' });
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to add material.');
    }
  };

  const handleReconcile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    try {
      const res = await api.post(`/inventory/projects/${projectId}/reconcile`, {
        materialId: reconcileForm.materialId,
        physicalCount: Number(reconcileForm.physicalCount),
        remarks: reconcileForm.remarks || null,
      });
      setSuccess(`Reconciliation saved (variance: ${res.data?.variance ?? 0}).`);
      setReconcileForm((f) => ({ ...f, physicalCount: '', remarks: '' }));
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Reconciliation failed.');
    }
  };

  const handleCreateVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    try {
      await api.post(`/inventory/projects/${projectId}/vendors`, vendorForm);
      setSuccess('Vendor created.');
      setVendorForm({ name: '', gstNumber: '', contactPerson: '', phone: '' });
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to create vendor.');
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    try {
      await api.post(`/inventory/projects/${projectId}/purchase-orders`, {
        poNumber: poForm.poNumber,
        vendorId: poForm.vendorId,
        orderDate: poForm.orderDate,
        items: [
          {
            materialId: poForm.materialId,
            orderedQty: Number(poForm.orderedQty),
            unitRate: Number(poForm.unitRate) || 0,
          },
        ],
      });
      setSuccess('Purchase Order issued.');
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'PO creation failed.');
    }
  };

  const handleCreateGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    try {
      await api.post(`/inventory/projects/${projectId}/grns`, {
        grnNumber: grnForm.grnNumber,
        poId: grnForm.poId || null,
        vendorId: grnForm.vendorId,
        receivedDate: grnForm.receivedDate,
        challanNo: grnForm.challanNo || null,
        vehicleNo: grnForm.vehicleNo || null,
        items: [
          {
            materialId: grnForm.materialId,
            deliveredQty: Number(grnForm.deliveredQty),
            acceptedQty: Number(grnForm.acceptedQty),
            rejectedQty: Number(grnForm.rejectedQty) || 0,
            unitRate: Number(grnForm.unitRate) || 0,
          },
        ],
      });
      setSuccess('GRN verified and accepted stock added to ledger.');
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'GRN submission failed.');
    }
  };

  const lowCount = materials.filter((m) => m.lowStock).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('inventory.title')}</h1>
          <p className="text-sm text-slate-600">
            Vendors, POs, GRN quality verification, immutable stock ledger & reconciliation
          </p>
        </div>
        {lowCount > 0 && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            <span>{lowCount} Low Stock Alerts</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('stock')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'stock' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300'}`}
        >
          {t('inventory.stockBalance')}
        </button>
        <button
          type="button"
          onClick={() => setTab('procurement')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'procurement' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300'}`}
        >
          {t('inventory.poGrn')}
        </button>
        <button
          type="button"
          onClick={() => setTab('vendors')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'vendors' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300'}`}
        >
          {t('inventory.vendorsLedger')}
        </button>
      </div>

      {error && <FormAlert type="error" message={error} />}
      {success && <FormAlert type="success" message={success} />}

      {tab === 'stock' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-700">
                    <th className="p-3">Code</th>
                    <th className="p-3">Material</th>
                    <th className="p-3 text-right">{t('inventory.allocated')}</th>
                    <th className="p-3 text-right">{t('inventory.received')}</th>
                    <th className="p-3 text-right">{t('inventory.consumed')}</th>
                    <th className="p-3 text-right">{t('inventory.returned')}</th>
                    <th className="p-3 text-right">{t('inventory.wasted')}</th>
                    <th className="p-3 text-right">{t('inventory.remaining')}</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {materials.map((m) => {
                    const remaining = m.remainingQty ?? m.currentStock;
                    const consumed = m.consumedQty ?? m.issuedQty ?? 0;
                    const received = m.receivedQty ?? 0;
                    const allocated = m.allocatedQty ?? 0;
                    const returned = m.returnedQty ?? 0;
                    return (
                      <tr key={m.id} className="border-b border-slate-100">
                        <td className="p-3 font-mono text-xs font-bold">{m.code}</td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-1.5">
                            <span>{i18n.language === 'ta' && m.nameTa ? m.nameTa : m.name}</span>
                            {m.isCompanyPool && <StatusBadge label="POOL" tone="blue" />}
                          </div>
                          <div className="text-xs text-slate-500">
                            {m.category} {m.boqItem ? `· BOQ ${m.boqItem.itemCode}` : ''} · ₹{m.avgUnitRate || m.standardRate}/{m.unit}
                          </div>
                        </td>
                        <td className="p-3 text-right font-mono">{allocated}</td>
                        <td className="p-3 text-right font-mono">{received}</td>
                        <td className="p-3 text-right font-mono">{consumed}</td>
                        <td className="p-3 text-right font-mono">{returned}</td>
                        <td className="p-3 text-right font-mono">{m.wastedQty ?? 0}</td>
                        <td className="p-3 text-right font-bold">
                          {remaining} {m.unit}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1">
                            <StatusBadge label={m.lowStock ? 'LOW STOCK' : 'OK'} tone={m.lowStock ? 'red' : 'emerald'} />
                            {m.hasDiscrepancyAlert && (
                              <StatusBadge
                                label={`Discrepancy: ${m.deliveryDiscrepancyQty}`}
                                tone="amber"
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {materials.length === 0 && (
                    <tr>
                      <td colSpan={9} className="p-6 text-center text-slate-500">
                        No materials added yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {can('inventory:grn_issue') && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleMovement} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-600" aria-hidden="true" />
                  <span>{t('inventory.recordMovement')}</span>
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="inv-move-mat" className="block text-xs font-semibold text-slate-700 mb-1">Material</label>
                    <select
                      id="inv-move-mat"
                      value={moveForm.materialId}
                      onChange={(e) => setMoveForm({ ...moveForm, materialId: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    >
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>{m.code} — {m.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="inv-move-type" className="block text-xs font-semibold text-slate-700 mb-1">Movement Type</label>
                    <select
                      id="inv-move-type"
                      value={moveForm.movementType}
                      onChange={(e) => setMoveForm({ ...moveForm, movementType: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    >
                      <option value="SITE_RECEIPT">Site Receipt (+)</option>
                      <option value="SITE_ISSUE">Site Issue (-)</option>
                      <option value="RETURN">Return to Pool (-)</option>
                      <option value="WASTE">Waste / Scrap (-)</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="inv-move-qty" className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
                    <input
                      id="inv-move-qty"
                      type="number"
                      step="0.001"
                      required
                      value={moveForm.quantity}
                      onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="inv-move-boq" className="block text-xs font-semibold text-slate-700 mb-1">BOQ Item</label>
                    <select
                      id="inv-move-boq"
                      value={moveForm.boqItemId}
                      onChange={(e) => setMoveForm({ ...moveForm, boqItemId: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    >
                      <option value="">General Store</option>
                      {boqItems.map((b) => (
                        <option key={b.id} value={b.id}>{b.itemCode}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="inv-move-rem" className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                  <input
                    id="inv-move-rem"
                    value={moveForm.remarks}
                    onChange={(e) => setMoveForm({ ...moveForm, remarks: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <button type="submit" className="px-4 py-2.5 rounded-lg bg-amber-600 text-white text-sm font-bold">
                  Record Movement
                </button>
              </form>

              <form onSubmit={handleReconcile} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>{t('inventory.reconcile')}</span>
                </h2>
                <div>
                  <label htmlFor="inv-rec-mat" className="block text-xs font-semibold text-slate-700 mb-1">Material</label>
                  <select
                    id="inv-rec-mat"
                    value={reconcileForm.materialId}
                    onChange={(e) => setReconcileForm({ ...reconcileForm, materialId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  >
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>{m.code} — Book: {m.currentStock} {m.unit}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="inv-rec-phy" className="block text-xs font-semibold text-slate-700 mb-1">Physical Verified Count *</label>
                  <input
                    id="inv-rec-phy"
                    type="number"
                    step="0.001"
                    required
                    value={reconcileForm.physicalCount}
                    onChange={(e) => setReconcileForm({ ...reconcileForm, physicalCount: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="inv-rec-rem" className="block text-xs font-semibold text-slate-700 mb-1">Audit Note</label>
                  <input
                    id="inv-rec-rem"
                    value={reconcileForm.remarks}
                    onChange={(e) => setReconcileForm({ ...reconcileForm, remarks: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <button type="submit" className="px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-bold">
                  Post Reconciliation Adjustment
                </button>
              </form>
            </div>
          )}

          {can('inventory:req_po') && (
            <form onSubmit={handleCreateMaterial} className="bg-white rounded-xl border border-slate-200 p-5 grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label htmlFor="mat-code" className="block text-xs font-semibold text-slate-700 mb-1">Material Code *</label>
                <input id="mat-code" required value={matForm.code} onChange={(e) => setMatForm({ ...matForm, code: e.target.value })} placeholder="CEM-OPC53" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="mat-name" className="block text-xs font-semibold text-slate-700 mb-1">Name (EN) *</label>
                <input id="mat-name" required value={matForm.name} onChange={(e) => setMatForm({ ...matForm, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="mat-unit" className="block text-xs font-semibold text-slate-700 mb-1">Unit *</label>
                <input id="mat-unit" required value={matForm.unit} onChange={(e) => setMatForm({ ...matForm, unit: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="mat-rate" className="block text-xs font-semibold text-slate-700 mb-1">Std Rate (₹)</label>
                <input id="mat-rate" type="number" step="0.01" value={matForm.standardRate} onChange={(e) => setMatForm({ ...matForm, standardRate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="mat-open" className="block text-xs font-semibold text-slate-700 mb-1">Opening Stock</label>
                <input id="mat-open" type="number" step="0.001" value={matForm.openingStock} onChange={(e) => setMatForm({ ...matForm, openingStock: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="mat-reorder" className="block text-xs font-semibold text-slate-700 mb-1">Reorder Level</label>
                <input id="mat-reorder" type="number" step="0.001" value={matForm.reorderLevel} onChange={(e) => setMatForm({ ...matForm, reorderLevel: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="mat-ta" className="block text-xs font-semibold text-slate-700 mb-1">Name (Tamil)</label>
                <input id="mat-ta" value={matForm.nameTa} onChange={(e) => setMatForm({ ...matForm, nameTa: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <button type="submit" className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-bold">
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add Material</span>
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'procurement' && (
        <div className="space-y-6">
          {can('inventory:req_po') && (
            <form onSubmit={handleCreatePo} className="bg-white rounded-xl border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
              <div>
                <label htmlFor="po-num" className="block text-xs font-semibold text-slate-700 mb-1">PO Number *</label>
                <input id="po-num" required value={poForm.poNumber} onChange={(e) => setPoForm({ ...poForm, poNumber: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="po-ven" className="block text-xs font-semibold text-slate-700 mb-1">Vendor *</label>
                <select id="po-ven" required value={poForm.vendorId} onChange={(e) => setPoForm({ ...poForm, vendorId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                  {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="po-mat" className="block text-xs font-semibold text-slate-700 mb-1">Material *</label>
                <select id="po-mat" required value={poForm.materialId} onChange={(e) => setPoForm({ ...poForm, materialId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                  {materials.map((m) => <option key={m.id} value={m.id}>{m.code} — {m.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="po-qty" className="block text-xs font-semibold text-slate-700 mb-1">Qty *</label>
                <input id="po-qty" type="number" step="0.001" required value={poForm.orderedQty} onChange={(e) => setPoForm({ ...poForm, orderedQty: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="po-rate" className="block text-xs font-semibold text-slate-700 mb-1">Rate (₹) *</label>
                <input id="po-rate" type="number" step="0.01" required value={poForm.unitRate} onChange={(e) => setPoForm({ ...poForm, unitRate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <button type="submit" className="px-4 py-2.5 rounded-lg bg-amber-600 text-white text-sm font-bold">
                Issue PO
              </button>
            </form>
          )}

          {can('inventory:grn_issue') && (
            <form onSubmit={handleCreateGrn} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Truck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                <span>Goods Receipt Note (GRN Quality Check)</span>
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="grn-num" className="block text-xs font-semibold text-slate-700 mb-1">GRN No *</label>
                  <input id="grn-num" required value={grnForm.grnNumber} onChange={(e) => setGrnForm({ ...grnForm, grnNumber: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label htmlFor="grn-po" className="block text-xs font-semibold text-slate-700 mb-1">Against PO</label>
                  <select id="grn-po" value={grnForm.poId} onChange={(e) => setGrnForm({ ...grnForm, poId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                    <option value="">Direct Purchase</option>
                    {pos.map((p) => <option key={p.id} value={p.id}>{p.poNumber} ({p.vendor.name})</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="grn-ven" className="block text-xs font-semibold text-slate-700 mb-1">Vendor *</label>
                  <select id="grn-ven" required value={grnForm.vendorId} onChange={(e) => setGrnForm({ ...grnForm, vendorId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                    {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="grn-mat" className="block text-xs font-semibold text-slate-700 mb-1">Material *</label>
                  <select id="grn-mat" required value={grnForm.materialId} onChange={(e) => setGrnForm({ ...grnForm, materialId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                    {materials.map((m) => <option key={m.id} value={m.id}>{m.code} — {m.name}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="grn-del" className="block text-xs font-semibold text-slate-700 mb-1">Delivered Qty *</label>
                  <input id="grn-del" type="number" step="0.001" required value={grnForm.deliveredQty} onChange={(e) => setGrnForm({ ...grnForm, deliveredQty: e.target.value, acceptedQty: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label htmlFor="grn-acc" className="block text-xs font-semibold text-emerald-700 mb-1">Accepted Qty *</label>
                  <input id="grn-acc" type="number" step="0.001" required value={grnForm.acceptedQty} onChange={(e) => setGrnForm({ ...grnForm, acceptedQty: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-emerald-500 text-sm font-bold" />
                </div>
                <div>
                  <label htmlFor="grn-rej" className="block text-xs font-semibold text-red-700 mb-1">Rejected Qty</label>
                  <input id="grn-rej" type="number" step="0.001" value={grnForm.rejectedQty} onChange={(e) => setGrnForm({ ...grnForm, rejectedQty: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label htmlFor="grn-rate" className="block text-xs font-semibold text-slate-700 mb-1">Unit Rate (₹) *</label>
                  <input id="grn-rate" type="number" step="0.01" required value={grnForm.unitRate} onChange={(e) => setGrnForm({ ...grnForm, unitRate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
              </div>
              <button type="submit" className="px-4 py-2.5 rounded-lg bg-emerald-700 text-white text-sm font-bold">
                Verify Quality & Post GRN
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h3 className="font-bold text-slate-900 mb-3">Purchase Orders</h3>
              <div className="space-y-2">
                {pos.map((p) => (
                  <div key={p.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex justify-between items-center text-sm">
                    <div>
                      <div className="font-mono font-bold">{p.poNumber}</div>
                      <div className="text-xs text-slate-600">{p.vendor.name} · ₹{Number(p.totalAmount).toLocaleString('en-IN')}</div>
                    </div>
                    <StatusBadge label={p.status} />
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h3 className="font-bold text-slate-900 mb-3">Recent GRNs</h3>
              <div className="space-y-2">
                {grns.map((g) => (
                  <div key={g.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm">
                    <div className="flex justify-between">
                      <span className="font-mono font-bold">{g.grnNumber}</span>
                      <span className="text-xs text-slate-500">{String(g.receivedDate).slice(0, 10)}</span>
                    </div>
                    <div className="text-xs text-slate-600">
                      {g.vendor.name} {g.po ? `· PO ${g.po.poNumber}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'vendors' && (
        <div className="space-y-6">
          {can('inventory:req_po') && (
            <form onSubmit={handleCreateVendor} className="bg-white rounded-xl border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
              <div>
                <label htmlFor="ven-name" className="block text-xs font-semibold text-slate-700 mb-1">Vendor Name *</label>
                <input id="ven-name" required value={vendorForm.name} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="ven-gst" className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
                <input id="ven-gst" value={vendorForm.gstNumber} onChange={(e) => setVendorForm({ ...vendorForm, gstNumber: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="ven-cp" className="block text-xs font-semibold text-slate-700 mb-1">Contact Person</label>
                <input id="ven-cp" value={vendorForm.contactPerson} onChange={(e) => setVendorForm({ ...vendorForm, contactPerson: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label htmlFor="ven-phone" className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                <input id="ven-phone" value={vendorForm.phone} onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <button type="submit" className="px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-bold">
                Add Vendor
              </button>
            </form>
          )}

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 font-bold text-slate-900 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-slate-700" aria-hidden="true" />
              <span>Immutable Stock Ledger</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-700">
                    <th className="p-3">Time</th>
                    <th className="p-3">Material</th>
                    <th className="p-3">Movement</th>
                    <th className="p-3 text-right">Qty Delta</th>
                    <th className="p-3 text-right">Total Cost</th>
                    <th className="p-3">Remarks</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((l) => (
                    <tr key={l.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs">{String(l.occurredAt).slice(0, 10)}</td>
                      <td className="p-3 font-medium">{l.material.code} — {l.material.name}</td>
                      <td className="p-3"><StatusBadge label={l.movementType} /></td>
                      <td className={`p-3 text-right font-mono font-bold ${Number(l.quantityDelta) >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                        {Number(l.quantityDelta) > 0 ? `+${l.quantityDelta}` : l.quantityDelta}
                      </td>
                      <td className="p-3 text-right">₹{Number(l.totalCost).toLocaleString('en-IN')}</td>
                      <td className="p-3 text-xs text-slate-600">{l.remarks || '—'}</td>
                      <td className="p-3">
                        {l.isReversed ? (
                          <StatusBadge label={t('inventory.reversed')} tone="slate" />
                        ) : l.movementType === 'REVERSAL' ? (
                          <StatusBadge label="REVERSAL" tone="blue" />
                        ) : can('inventory:grn_issue') ? (
                          <button
                            type="button"
                            onClick={() => handleReverseLedger(l.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-300 bg-red-50 hover:bg-red-100 text-red-900 text-xs font-semibold"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{t('inventory.undo')}</span>
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
