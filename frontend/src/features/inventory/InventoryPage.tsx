import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Package,
  Plus,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  RotateCcw,
  LayoutDashboard,
  Database,
  BarChart3,
  Lock,
  WifiOff,
  Trash2,
} from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { FormAlert, StatusBadge } from '../../components/StatusBadge';
import { SearchableSelect } from '../../components/SearchableSelect';
import { queueOfflineMutation, refreshOfflineBootstrap } from '../../offline/syncService';
import { InventoryDashboardPanel } from './InventoryDashboardPanel';
import { InventoryMastersPanel } from './InventoryMastersPanel';
import { MaterialsInPanel } from './MaterialsInPanel';
import { InventoryReportsPanel } from './InventoryReportsPanel';

interface MaterialRow {
  id: string;
  code: string;
  name: string;
  nameTa: string | null;
  category: string;
  unit: string;
  standardRate: number | null;
  defaultGstRate?: number;
  reorderLevel: number;
  currentStock: number;
  allocatedQty?: number;
  receivedQty?: number;
  consumedQty?: number;
  returnedQty?: number;
  wastedQty: number;
  remainingQty?: number;
  deliveryDiscrepancyQty?: number;
  hasDiscrepancyAlert?: boolean;
  isCompanyPool?: boolean;
  avgUnitRate: number | null;
  issuedQty: number;
  wastePct: number;
  lowStock: boolean;
  boqItem?: { id: string; itemCode: string; description: string } | null;
}

interface RequisitionRow {
  id: string;
  reqNumber: string;
  status: string;
  neededByDate?: string | null;
  notes?: string | null;
  items: Array<{ id: string; materialId: string; quantity: string | number; estimatedRate: string | number; material: { code: string; name: string; unit: string } }>;
}

interface DsrRef {
  id: string;
  reportDate: string;
  weather: string | null;
  status?: string;
  summaryEn?: string | null;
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
  taxableAmount?: number | null;
  gstAmount?: number | null;
  totalAmount: string | number | null;
  vendor: { id: string; name: string };
  items: Array<{ id: string; materialId: string; orderedQty: string; unitRate: string | null; gstRate?: string; material: { code: string; name: string; unit: string } }>;
}

interface GrnRow {
  id: string;
  grnNumber: string;
  receivedDate: string;
  challanNo: string | null;
  vehicleNo: string | null;
  invoiceNumber?: string | null;
  totalAmount?: number | null;
  vendor: { name: string };
  po?: { poNumber: string } | null;
  items: Array<{ id: string; deliveredQty: string; acceptedQty: string; rejectedQty: string; qualityStatus: string; material: { code: string; name: string } }>;
}

interface LedgerRow {
  id: string;
  movementType: string;
  quantityDelta: string;
  unitRate: string | null;
  totalCost: string | null;
  voucherNumber?: string | null;
  condition?: string | null;
  recipientName?: string | null;
  remarks: string | null;
  occurredAt: string;
  isReversed?: boolean;
  reversedTransactionId?: string | null;
  material: { code: string; name: string; unit: string };
  boqItem?: { itemCode: string } | null;
  report?: { id: string; reportDate: string } | null;
}

interface BoqRef {
  id: string;
  itemCode: string;
  description: string;
}

export function InventoryPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { t, i18n } = useTranslation();
  const { can, user } = useAuth();
  const financialRedacted = user?.role === 'STOREKEEPER' && !can('inventory:valuation:read');

  const [tab, setTab] = useState<'dashboard' | 'stock' | 'procurement' | 'vendors' | 'masters' | 'reports'>('stock');
  const [materials, setMaterials] = useState<MaterialRow[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [pos, setPos] = useState<PoRow[]>([]);
  const [grns, setGrns] = useState<GrnRow[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [boqItems, setBoqItems] = useState<BoqRef[]>([]);
  const [requisitions, setRequisitions] = useState<RequisitionRow[]>([]);
  const [dsrs, setDsrs] = useState<DsrRef[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [moveForm, setMoveForm] = useState({
    materialId: '',
    boqItemId: '',
    reportId: '',
    movementType: 'SITE_ISSUE',
    quantity: '',
    voucherNumber: '',
    condition: 'GOOD',
    recipientName: '',
    remarks: '',
  });

  const [bulkMode, setBulkMode] = useState(false);
  const [bulkRows, setBulkRows] = useState<Array<{ key: string; materialId: string; movementType: string; quantity: string; boqItemId: string; remarks: string }>>([
    { key: '1', materialId: '', movementType: 'SITE_ISSUE', quantity: '', boqItemId: '', remarks: '' },
  ]);

  const [reqForm, setReqForm] = useState({
    reqNumber: `REQ-${String(Math.floor(Math.random() * 900) + 100)}`,
    materialId: '',
    quantity: '',
    estimatedRate: '0',
    neededByDate: '',
    notes: '',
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
    requisitionId: '',
    taxMode: 'INTRA_STATE' as 'INTRA_STATE' | 'INTER_STATE',
    orderDate: new Date().toISOString().slice(0, 10),
    items: [{ key: 'po-1', materialId: '', orderedQty: '', unitRate: '', gstRate: '18' }],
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
    const [mRes, vRes, pRes, gRes, lRes, bRes, rRes, dRes] = await Promise.allSettled([
      api.get(`/inventory/projects/${projectId}/materials`),
      api.get(`/inventory/projects/${projectId}/vendors`),
      api.get(`/inventory/projects/${projectId}/purchase-orders`),
      api.get(`/inventory/projects/${projectId}/grns`),
      api.get(`/inventory/projects/${projectId}/ledger`),
      api.get(`/boq/projects/${projectId}/items`),
      api.get(`/inventory/projects/${projectId}/requisitions`),
      api.get(`/site-reports/projects/${projectId}`),
    ]);

    const mats: MaterialRow[] = mRes.status === 'fulfilled' ? mRes.value.data?.data || [] : [];
    const vens: VendorRow[] = vRes.status === 'fulfilled' ? vRes.value.data?.data || [] : [];
    setMaterials(mats);
    setVendors(vens);
    setPos(pRes.status === 'fulfilled' ? pRes.value.data?.data || [] : []);
    setGrns(gRes.status === 'fulfilled' ? gRes.value.data?.data || [] : []);
    setLedger(lRes.status === 'fulfilled' ? lRes.value.data?.data || [] : []);
    setBoqItems(bRes.status === 'fulfilled' ? bRes.value.data?.data || [] : []);
    setRequisitions(rRes.status === 'fulfilled' ? rRes.value.data?.data || [] : []);
    setDsrs(dRes.status === 'fulfilled' && Array.isArray(dRes.value.data?.data) ? dRes.value.data.data : []);

    if (mats.length > 0) {
      if (!moveForm.materialId) setMoveForm((f) => ({ ...f, materialId: mats[0].id }));
      if (!reconcileForm.materialId) setReconcileForm((f) => ({ ...f, materialId: mats[0].id }));
      if (!reqForm.materialId) setReqForm((f) => ({ ...f, materialId: mats[0].id, estimatedRate: String(mats[0].standardRate ?? 0) }));
      setPoForm((f) => ({
        ...f,
        items: f.items.map((it, idx) =>
          idx === 0 && !it.materialId
            ? {
                ...it,
                materialId: mats[0].id,
                unitRate: String(mats[0].standardRate ?? 0),
                gstRate: String(mats[0].defaultGstRate ?? 18),
              }
            : it
        ),
      }));
    }
    if (vens.length > 0 && !poForm.vendorId) {
      setPoForm((f) => ({ ...f, vendorId: vens[0].id }));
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
    const payload = {
      materialId: moveForm.materialId,
      boqItemId: moveForm.boqItemId || null,
      reportId: moveForm.reportId || null,
      movementType: moveForm.movementType,
      quantity: Number(moveForm.quantity),
      voucherNumber: moveForm.voucherNumber || null,
      condition: moveForm.condition || null,
      recipientName: moveForm.recipientName || null,
      remarks: moveForm.remarks || null,
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await queueOfflineMutation(projectId, 'STOCK_MOVEMENT', payload);
      setSuccess('Offline detected: stock movement queued cleanly in Dexie for sync.');
      setMoveForm((f) => ({ ...f, quantity: '', remarks: '' }));
      return;
    }

    try {
      await api.post(`/inventory/projects/${projectId}/stock-movement`, payload);
      setSuccess('Stock movement recorded in immutable ledger.');
      setMoveForm((f) => ({ ...f, quantity: '', remarks: '', voucherNumber: '' }));
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Stock update failed.');
    }
  };

  const handleQueueOfflineMovement = async () => {
    if (!projectId || !moveForm.materialId || !(Number(moveForm.quantity) > 0)) {
      setError('Select material and valid quantity before queuing offline.');
      return;
    }
    await queueOfflineMutation(projectId, 'STOCK_MOVEMENT', {
      materialId: moveForm.materialId,
      boqItemId: moveForm.boqItemId || null,
      reportId: moveForm.reportId || null,
      movementType: moveForm.movementType,
      quantity: Number(moveForm.quantity),
      voucherNumber: moveForm.voucherNumber || null,
      condition: moveForm.condition || null,
      recipientName: moveForm.recipientName || null,
      remarks: moveForm.remarks || null,
    });
    setSuccess('Saved in Pending Offline Sync queue. It will validate against server stock on reconnect.');
    setMoveForm((f) => ({ ...f, quantity: '', remarks: '' }));
  };

  const handleBulkMovements = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    const valid = bulkRows.filter((r) => r.materialId && Number(r.quantity) > 0);
    if (valid.length === 0) {
      setError('Add at least one valid bulk movement row.');
      return;
    }
    try {
      await api.post(`/inventory/projects/${projectId}/stock-movements/bulk`, {
        reportId: moveForm.reportId || null,
        items: valid.map((v) => ({
          materialId: v.materialId,
          movementType: v.movementType,
          quantity: Number(v.quantity),
          boqItemId: v.boqItemId || null,
          remarks: v.remarks || null,
        })),
      });
      setSuccess(`Posted ${valid.length} bulk stock movement line(s) atomically.`);
      setBulkRows([{ key: String(Date.now()), materialId: materials[0]?.id || '', movementType: 'SITE_ISSUE', quantity: '', boqItemId: '', remarks: '' }]);
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Bulk movement submission failed.');
    }
  };

  const handleCacheOffline = async () => {
    if (!projectId) return;
    try {
      await refreshOfflineBootstrap(projectId);
      setSuccess('Project & pool inventory masters cached in IndexedDB for offline access.');
    } catch {
      setError('Unable to refresh offline cache while disconnected.');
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

  const handleCreateRequisition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    try {
      await api.post(`/inventory/projects/${projectId}/requisitions`, {
        reqNumber: reqForm.reqNumber,
        neededByDate: reqForm.neededByDate || null,
        notes: reqForm.notes || null,
        items: [
          {
            materialId: reqForm.materialId,
            quantity: Number(reqForm.quantity),
            estimatedRate: Number(reqForm.estimatedRate) || 0,
          },
        ],
      });
      setSuccess('Material requisition raised.');
      setReqForm((f) => ({ ...f, reqNumber: `REQ-${String(Math.floor(Math.random() * 900) + 100)}`, quantity: '', notes: '' }));
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Requisition creation failed.');
    }
  };

  const handleRequisitionStatus = async (reqId: string, status: 'APPROVED' | 'REJECTED') => {
    if (!projectId) return;
    setError('');
    setSuccess('');
    try {
      await api.patch(`/inventory/projects/${projectId}/requisitions/${reqId}/status`, { status });
      setSuccess(`Requisition marked ${status}.`);
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Status transition blocked.');
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setError('');
    setSuccess('');
    if (!poForm.vendorId) {
      setError('Select a Vendor before issuing a Purchase Order.');
      return;
    }
    const validItems = poForm.items.filter((i) => i.materialId && Number(i.orderedQty) > 0);
    if (validItems.length === 0) {
      setError('Add at least one PO line item with ordered quantity > 0.');
      return;
    }
    try {
      await api.post(`/inventory/projects/${projectId}/purchase-orders`, {
        poNumber: poForm.poNumber,
        vendorId: poForm.vendorId,
        requisitionId: poForm.requisitionId || null,
        taxMode: poForm.taxMode,
        orderDate: poForm.orderDate,
        items: validItems.map((i) => ({
          materialId: i.materialId,
          orderedQty: Number(i.orderedQty),
          unitRate: Number(i.unitRate) || 0,
          gstRate: Number(i.gstRate) || 0,
        })),
      });
      setSuccess('Purchase Order issued with GST snapshot.');
      setPoForm((f) => ({
        ...f,
        poNumber: `PO-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 900) + 100)}`,
        requisitionId: '',
        items: [{ key: `po-${Date.now()}`, materialId: '', orderedQty: '', unitRate: '', gstRate: '18' }],
      }));
      await loadAll();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'PO creation failed.');
    }
  };

  const lowCount = materials.filter((m) => m.lowStock).length;
  const poTotals = poForm.items.reduce(
    (acc, it) => {
      const q = Number(it.orderedQty) || 0;
      const r = Number(it.unitRate) || 0;
      const g = Number(it.gstRate) || 0;
      const taxable = q * r;
      const gst = (taxable * g) / 100;
      return {
        taxable: acc.taxable + taxable,
        gst: acc.gst + gst,
        total: acc.total + taxable + gst,
      };
    },
    { taxable: 0, gst: 0, total: 0 }
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('inventory.title')}</h1>
          <p className="text-sm text-slate-600">
            Vendors, POs, GRN quality verification, immutable stock ledger & reconciliation
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {lowCount > 0 && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              <span>{lowCount} Low Stock Alerts</span>
            </div>
          )}
          <button
            type="button"
            onClick={handleCacheOffline}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800"
          >
            <WifiOff className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
            <span>Sync Offline Cache</span>
          </button>
        </div>
      </div>

      {financialRedacted && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900">
          <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t('inventory.redactedNotice')}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('dashboard')}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold ${tab === 'dashboard' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300 text-slate-800'}`}
          >
            <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
            <span>{t('inventory.dashboardTab')}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('stock')}
            className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold ${tab === 'stock' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300 text-slate-800'}`}
          >
            {t('inventory.stockBalance')}
          </button>
          <button
            type="button"
            onClick={() => setTab('procurement')}
            className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold ${tab === 'procurement' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300 text-slate-800'}`}
          >
            {t('inventory.poGrn')}
          </button>
          <button
            type="button"
            onClick={() => setTab('vendors')}
            className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold ${tab === 'vendors' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300 text-slate-800'}`}
          >
            {t('inventory.vendorsLedger')}
          </button>
          <button
            type="button"
            onClick={() => setTab('masters')}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold ${tab === 'masters' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300 text-slate-800'}`}
          >
            <Database className="w-4 h-4" aria-hidden="true" />
            <span>{t('inventory.mastersTab')}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold ${tab === 'reports' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300 text-slate-800'}`}
          >
            <BarChart3 className="w-4 h-4" aria-hidden="true" />
            <span>{t('inventory.reportsTab')}</span>
          </button>
      </div>

      {error && <FormAlert type="error" message={error} />}
      {success && <FormAlert type="success" message={success} />}

      {tab === 'dashboard' && <InventoryDashboardPanel fixedProjectId={projectId} />}
      {tab === 'masters' && <InventoryMastersPanel fixedProjectId={projectId} onChanged={loadAll} />}
      {tab === 'reports' && <InventoryReportsPanel fixedProjectId={projectId} />}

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
                            {m.category} {m.boqItem ? `· BOQ ${m.boqItem.itemCode}` : ''} ·{' '}
                            {financialRedacted || (m.avgUnitRate === null && m.standardRate === null)
                              ? 'Rate REDACTED'
                              : `₹${m.avgUnitRate || m.standardRate}/${m.unit}`}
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
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Package className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    <span>{t('inventory.recordMovement')}</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setBulkMode((v) => !v)}
                    className="min-h-[36px] px-3 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800"
                  >
                    {bulkMode ? 'Single Entry' : 'Bulk Consumption / Issues'}
                  </button>
                </div>

                {!bulkMode ? (
                  <form onSubmit={handleMovement} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <SearchableSelect
                        id="inv-move-mat"
                        label="Material"
                        placeholder="Search material code/name..."
                        value={moveForm.materialId}
                        onChange={(val) => setMoveForm({ ...moveForm, materialId: val })}
                        options={materials.map((m) => ({
                          value: m.id,
                          code: m.code,
                          label: m.name,
                          subtitle: `Avail: ${m.remainingQty ?? m.currentStock} ${m.unit}`,
                        }))}
                      />
                      <div>
                        <label htmlFor="inv-move-type" className="block text-xs font-semibold text-slate-700 mb-1">Movement Type</label>
                        <select
                          id="inv-move-type"
                          value={moveForm.movementType}
                          onChange={(e) => setMoveForm({ ...moveForm, movementType: e.target.value })}
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        >
                          <option value="SITE_RECEIPT">Site Receipt (+ Pool)</option>
                          <option value="SITE_ISSUE">Site Consumption / Issue (-)</option>
                          <option value="RETURN">Return Material</option>
                          <option value="WASTE">Waste / Scrap (-)</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="inv-move-qty" className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
                        <input
                          id="inv-move-qty"
                          type="number"
                          step="0.001"
                          required
                          value={moveForm.quantity}
                          onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })}
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="inv-move-boq" className="block text-xs font-semibold text-slate-700 mb-1">BOQ Item</label>
                        <select
                          id="inv-move-boq"
                          value={moveForm.boqItemId}
                          onChange={(e) => setMoveForm({ ...moveForm, boqItemId: e.target.value })}
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        >
                          <option value="">General Store</option>
                          {boqItems.map((b) => (
                            <option key={b.id} value={b.id}>{b.itemCode}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="inv-move-dsr" className="block text-xs font-semibold text-slate-700 mb-1">Daily Site Report</label>
                        <select
                          id="inv-move-dsr"
                          value={moveForm.reportId}
                          onChange={(e) => setMoveForm({ ...moveForm, reportId: e.target.value })}
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        >
                          <option value="">Optional DSR link</option>
                          {dsrs.map((d) => {
                            const notes = d.summaryEn?.trim();
                            const suffix = notes
                              ? ` — ${notes.slice(0, 32)}${notes.length > 32 ? '…' : ''}`
                              : ` · #${d.id.slice(0, 6)}`;
                            return (
                              <option key={d.id} value={d.id}>
                                {String(d.reportDate).slice(0, 10)} ({d.weather || 'N/A'}{d.status ? ` · ${d.status}` : ''}){suffix}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="inv-move-vch" className="block text-xs font-semibold text-slate-700 mb-1">Voucher / Slip #</label>
                        <input
                          id="inv-move-vch"
                          value={moveForm.voucherNumber}
                          onChange={(e) => setMoveForm({ ...moveForm, voucherNumber: e.target.value })}
                          placeholder="SLIP-01"
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 text-xs"
                        />
                      </div>
                      {moveForm.movementType === 'RETURN' && (
                        <div>
                          <label htmlFor="inv-move-cond" className="block text-xs font-semibold text-slate-700 mb-1">Return Condition</label>
                          <select
                            id="inv-move-cond"
                            value={moveForm.condition}
                            onChange={(e) => setMoveForm({ ...moveForm, condition: e.target.value })}
                            className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                          >
                            <option value="GOOD">Usable (Restock)</option>
                            <option value="DAMAGED">Damaged (Scrap)</option>
                          </select>
                        </div>
                      )}
                      <div>
                        <label htmlFor="inv-move-rem" className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                        <input
                          id="inv-move-rem"
                          value={moveForm.remarks}
                          onChange={(e) => setMoveForm({ ...moveForm, remarks: e.target.value })}
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="submit" className="min-h-[44px] px-4 py-2.5 rounded-lg bg-amber-600 text-white text-sm font-bold">
                        Record Movement
                      </button>
                      <button
                        type="button"
                        onClick={handleQueueOfflineMovement}
                        className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800"
                      >
                        Queue Offline
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleBulkMovements} className="space-y-2.5">
                    {bulkRows.map((row, idx) => (
                      <div key={row.key} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="sm:col-span-5">
                          <SearchableSelect
                            label={`Mat #${idx + 1}`}
                            value={row.materialId}
                            onChange={(val) => setBulkRows((p) => p.map((r, i) => (i === idx ? { ...r, materialId: val } : r)))}
                            options={materials.map((m) => ({ value: m.id, code: m.code, label: m.name, subtitle: `${m.remainingQty ?? m.currentStock} ${m.unit}` }))}
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label htmlFor={`bm-t-${row.key}`} className="block text-[11px] font-semibold text-slate-700 mb-1">Type</label>
                          <select id={`bm-t-${row.key}`} value={row.movementType} onChange={(e) => setBulkRows((p) => p.map((r, i) => (i === idx ? { ...r, movementType: e.target.value } : r)))} className="w-full min-h-[44px] px-2 py-2 rounded-lg border border-slate-300 text-xs bg-white">
                            <option value="SITE_ISSUE">Consume</option>
                            <option value="SITE_RECEIPT">Receipt</option>
                            <option value="RETURN">Return</option>
                            <option value="WASTE">Waste</option>
                          </select>
                        </div>
                        <div className="sm:col-span-3">
                          <label htmlFor={`bm-q-${row.key}`} className="block text-[11px] font-semibold text-slate-700 mb-1">Qty *</label>
                          <input id={`bm-q-${row.key}`} type="number" step="0.001" required value={row.quantity} onChange={(e) => setBulkRows((p) => p.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))} className="w-full min-h-[44px] px-2 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          {bulkRows.length > 1 && (
                            <button type="button" onClick={() => setBulkRows((p) => p.filter((_, i) => i !== idx))} aria-label="Remove row" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded border border-red-200 bg-red-50 text-red-700">
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setBulkRows((p) => [...p, { key: String(Date.now()), materialId: '', movementType: 'SITE_ISSUE', quantity: '', boqItemId: '', remarks: '' }])} className="min-h-[44px] px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold">
                        + Row
                      </button>
                      <button type="submit" className="min-h-[44px] px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-bold">
                        Post Bulk Movements
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <form onSubmit={handleReconcile} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>{t('inventory.reconcile')}</span>
                </h2>
                <SearchableSelect
                  id="inv-rec-mat"
                  label="Material"
                  value={reconcileForm.materialId}
                  onChange={(val) => setReconcileForm({ ...reconcileForm, materialId: val })}
                  options={materials.map((m) => ({
                    value: m.id,
                    code: m.code,
                    label: m.name,
                    subtitle: `Book: ${m.remainingQty ?? m.currentStock} ${m.unit}`,
                  }))}
                />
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
          {/* Purchase Requisitions */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Material Requisitions</h2>
            {can('inventory:req_po') && (
              <form onSubmit={handleCreateRequisition} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-2">
                  <label htmlFor="req-num" className="block text-xs font-semibold text-slate-700 mb-1">Req # *</label>
                  <input id="req-num" required value={reqForm.reqNumber} onChange={(e) => setReqForm({ ...reqForm, reqNumber: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-mono" />
                </div>
                <div className="md:col-span-4">
                  <SearchableSelect
                    id="req-mat"
                    label="Material *"
                    value={reqForm.materialId}
                    onChange={(val) => setReqForm({ ...reqForm, materialId: val })}
                    options={materials.map((m) => ({ value: m.id, code: m.code, label: m.name, subtitle: m.unit }))}
                  />
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="req-qty" className="block text-xs font-semibold text-slate-700 mb-1">Qty *</label>
                  <input id="req-qty" type="number" step="0.001" required value={reqForm.quantity} onChange={(e) => setReqForm({ ...reqForm, quantity: e.target.value })} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs" />
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="req-notes" className="block text-xs font-semibold text-slate-700 mb-1">Needed By / Notes</label>
                  <input id="req-notes" value={reqForm.notes} onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })} placeholder="Urgent site need" className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs" />
                </div>
                <button type="submit" className="md:col-span-2 min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold">
                  Raise Requisition
                </button>
              </form>
            )}
            {requisitions.length === 0 ? (
              <p className="text-xs text-slate-500">No material requisitions raised yet for this project.</p>
            ) : (
              <div className="space-y-2">
                {requisitions.map((r) => (
                  <div key={r.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap justify-between items-center gap-2 text-xs">
                    <div>
                      <span className="font-mono font-bold mr-2">{r.reqNumber}</span>
                      <span>{r.items.map((it) => `${it.material.code}: ${it.quantity} ${it.material.unit}`).join(', ')}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge label={r.status} tone={r.status === 'ORDERED' ? 'emerald' : r.status === 'REJECTED' ? 'red' : 'amber'} />
                      {can('inventory:req_po') && r.status === 'PENDING' && (
                        <>
                          <button type="button" onClick={() => handleRequisitionStatus(r.id, 'APPROVED')} className="px-2.5 py-1 rounded bg-emerald-700 text-white font-bold">Approve</button>
                          <button type="button" onClick={() => handleRequisitionStatus(r.id, 'REJECTED')} className="px-2.5 py-1 rounded bg-red-100 text-red-900 font-bold">Reject</button>
                        </>
                      )}
                      {can('inventory:req_po') && (r.status === 'PENDING' || r.status === 'APPROVED') && r.items.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPoForm((p) => ({
                              ...p,
                              requisitionId: r.id,
                              items: r.items.map((it, i) => ({
                                key: `po-req-${i}`,
                                materialId: it.materialId,
                                orderedQty: String(it.quantity),
                                unitRate: String(it.estimatedRate || 0),
                                gstRate: '18',
                              })),
                            }))
                          }
                          className="px-2.5 py-1 rounded bg-amber-600 text-white font-bold"
                        >
                          Use in PO
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {can('inventory:req_po') && (
            <form onSubmit={handleCreatePo} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">Issue Purchase Order (Multi-Line + GST)</h2>
                <button
                  type="button"
                  onClick={() =>
                    setPoForm((p) => ({
                      ...p,
                      items: [...p.items, { key: String(Date.now()), materialId: '', orderedQty: '', unitRate: '0', gstRate: '18' }],
                    }))
                  }
                  className="min-h-[44px] px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold"
                >
                  + Add PO Row
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="po-num" className="block text-xs font-semibold text-slate-700 mb-1">PO Number *</label>
                  <input id="po-num" required value={poForm.poNumber} onChange={(e) => setPoForm({ ...poForm, poNumber: e.target.value })} className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <SearchableSelect
                  id="po-ven"
                  label="Vendor *"
                  value={poForm.vendorId}
                  onChange={(val) => setPoForm({ ...poForm, vendorId: val })}
                  options={vendors.map((v) => ({ value: v.id, label: v.name, subtitle: v.gstNumber || undefined }))}
                />
                <div>
                  <label htmlFor="po-tmode" className="block text-xs font-semibold text-slate-700 mb-1">Tax Mode</label>
                  <select id="po-tmode" value={poForm.taxMode} onChange={(e) => setPoForm({ ...poForm, taxMode: e.target.value as 'INTRA_STATE' | 'INTER_STATE' })} className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 text-xs">
                    <option value="INTRA_STATE">Intra-State (CGST + SGST)</option>
                    <option value="INTER_STATE">Inter-State (IGST)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                {poForm.items.map((item, idx) => (
                  <div key={item.key} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="sm:col-span-5">
                      <SearchableSelect
                        label={`Material #${idx + 1}`}
                        value={item.materialId}
                        onChange={(val) => {
                          const mat = materials.find((m) => m.id === val);
                          setPoForm((p) => ({
                            ...p,
                            items: p.items.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    materialId: val,
                                    unitRate: String(mat?.standardRate ?? 0),
                                    gstRate: String(mat?.defaultGstRate ?? 18),
                                  }
                                : r
                            ),
                          }));
                        }}
                        options={materials.map((m) => ({ value: m.id, code: m.code, label: m.name, subtitle: m.unit }))}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor={`po-qty-${item.key}`} className="block text-xs font-semibold text-slate-700 mb-1">Qty *</label>
                      <input id={`po-qty-${item.key}`} type="number" step="0.001" required value={item.orderedQty} onChange={(e) => setPoForm((p) => ({ ...p, items: p.items.map((r, i) => (i === idx ? { ...r, orderedQty: e.target.value } : r)) }))} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor={`po-rt-${item.key}`} className="block text-xs font-semibold text-slate-700 mb-1">Rate ₹ *</label>
                      <input id={`po-rt-${item.key}`} type="number" step="0.01" required value={item.unitRate} onChange={(e) => setPoForm((p) => ({ ...p, items: p.items.map((r, i) => (i === idx ? { ...r, unitRate: e.target.value } : r)) }))} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor={`po-gst-${item.key}`} className="block text-xs font-semibold text-slate-700 mb-1">GST %</label>
                      <input id={`po-gst-${item.key}`} type="number" step="0.5" value={item.gstRate} onChange={(e) => setPoForm((p) => ({ ...p, items: p.items.map((r, i) => (i === idx ? { ...r, gstRate: e.target.value } : r)) }))} className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      {poForm.items.length > 1 && (
                        <button type="button" aria-label="Remove PO row" onClick={() => setPoForm((p) => ({ ...p, items: p.items.filter((_, i) => i !== idx) }))} className="min-h-[44px] min-w-[36px] inline-flex items-center justify-center rounded border border-red-200 bg-red-50 text-red-700">
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {!financialRedacted && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  <div className="text-slate-600">
                    Taxable: <span className="font-semibold text-slate-900">₹{poTotals.taxable.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    {' · '}
                    {poForm.taxMode === 'INTRA_STATE' ? (
                      <>
                        CGST + SGST: <span className="font-semibold text-slate-900">₹{(poTotals.gst / 2).toLocaleString('en-IN', { maximumFractionDigits: 2 })} + ₹{(poTotals.gst / 2).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                      </>
                    ) : (
                      <>
                        IGST: <span className="font-semibold text-slate-900">₹{poTotals.gst.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                      </>
                    )}
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    PO Total: ₹{poTotals.total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </div>
                </div>
              )}

              <button type="submit" className="min-h-[44px] px-5 py-2.5 rounded-lg bg-amber-600 text-white text-sm font-bold">
                Issue PO
              </button>
            </form>
          )}

          {can('inventory:grn_issue') && (
            <MaterialsInPanel fixedProjectId={projectId} pos={pos as any} onPosted={loadAll} />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h3 className="font-bold text-slate-900 mb-3">Purchase Orders</h3>
              {pos.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No Purchase Orders issued yet.</p>
              ) : (
                <div className="space-y-2">
                  {pos.map((p) => (
                    <div key={p.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex justify-between items-center text-sm">
                      <div>
                        <div className="font-mono font-bold">{p.poNumber}</div>
                        <div className="text-xs text-slate-600">
                          {p.vendor.name} ·{' '}
                          {financialRedacted || p.totalAmount === null
                            ? 'Amount REDACTED'
                            : `₹${Number(p.totalAmount).toLocaleString('en-IN')}`}
                        </div>
                      </div>
                      <StatusBadge label={p.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h3 className="font-bold text-slate-900 mb-3">Recent GRNs</h3>
              {grns.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No GRNs recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {grns.map((g) => (
                    <div key={g.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm">
                      <div className="flex justify-between">
                        <span className="font-mono font-bold">{g.grnNumber}</span>
                        <span className="text-xs text-slate-500">{String(g.receivedDate).slice(0, 10)}</span>
                      </div>
                      <div className="text-xs text-slate-600">
                        {g.vendor.name} {g.po ? `· PO ${g.po.poNumber}` : ''}
                        {!financialRedacted && g.totalAmount !== null && g.totalAmount !== undefined
                          ? ` · ₹${Number(g.totalAmount).toLocaleString('en-IN')}`
                          : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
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
                      <td className="p-3 text-right">
                        {financialRedacted || l.totalCost === null
                          ? 'REDACTED'
                          : `₹${Number(l.totalCost).toLocaleString('en-IN')}`}
                      </td>
                      <td className="p-3 text-xs text-slate-600">
                        {l.voucherNumber ? `[${l.voucherNumber}] ` : ''}
                        {l.remarks || '—'}
                      </td>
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
