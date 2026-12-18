'use client';

import React, { useMemo, useState } from 'react';
import type { Product } from './AgroChemistDashboard';
import {
  addDaysIso,
  computeInvoiceAging,
  computeInvoiceBalance,
  computeSupplierLedgerSummary,
  daysBetweenIso,
  type DebitCreditNote,
  type GoodsReceivedNote,
  type GrnLineItem,
  type PaymentAllocation,
  type PaymentClassification,
  type SupplierAuditLog,
  type SupplierErpState,
  type SupplierInvoice,
  type SupplierMaster,
  type SupplierPayment,
  type SupplierPaymentChannel,
  type UnitOfMeasure,
} from '@/lib/supplierErp';

const UOM_OPTIONS: UnitOfMeasure[] = [
  '50kg Bag',
  '25kg Bag',
  '10kg Block',
  'kg',
  'Litre',
  '500ml Bottle',
  '100ml Vial',
  'Sachet',
  'Piece',
];

const PAYMENT_CHANNELS: SupplierPaymentChannel[] = [
  'M-Pesa Paybill',
  'M-Pesa Till',
  'Bank Transfer (RTGS/EFT)',
  'Cheque',
  'Cash',
];

const KRA_PIN_REGEX = /^[AP]\d{9}[A-Z]$/i;

function formatKsh(n: number): string {
  return 'Ksh ' + Math.round(n).toLocaleString('en-KE');
}

function createAuditEntryId(entityId: string): string {
  return `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${entityId}`;
}

type ErpTab = 'suppliers' | 'grn' | 'invoices' | 'notes' | 'reports';

export function SupplierErpWorkspace({
  erpState,
  onChangeErpState,
  products,
  onAdjustProductStock,
  todayIso,
  managerName,
  toast,
}: {
  erpState: SupplierErpState;
  onChangeErpState: React.Dispatch<React.SetStateAction<SupplierErpState>>;
  products: Product[];
  onAdjustProductStock: (
    productId: string,
    qtyDelta: number,
    newBuyPrice?: number,
    supplierName?: string,
    newProductMeta?: {
      name: string;
      category: string;
      paymentClassification?: PaymentClassification;
      invoiceNo?: string;
    },
  ) => void;
  todayIso: string;
  managerName: string;
  toast: (msg: string, icon?: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<ErpTab>('suppliers');
  const [operatorRole, setOperatorRole] = useState<'Manager' | 'Receiving Clerk'>('Manager');

  // Filter states
  const [selectedSupplierFilter, setSelectedSupplierFilter] = useState<string>('');
  const [invoiceClassFilter, setInvoiceClassFilter] = useState<'ALL' | PaymentClassification>('ALL');
  const [invoiceAgingFilter, setInvoiceAgingFilter] = useState<string>('ALL');

  // Modals
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierMaster | null>(null);
  const [grnModalOpen, setGrnModalOpen] = useState(false);
  const [defaultGrnSupplierId, setDefaultGrnSupplierId] = useState<string>('');
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [defaultNoteInvoiceId, setDefaultNoteInvoiceId] = useState<string>('');
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [defaultPaymentSupplierId, setDefaultPaymentSupplierId] = useState<string>('');
  const [defaultPaymentInvoiceId, setDefaultPaymentInvoiceId] = useState<string>('');
  const [statementSupplierId, setStatementSupplierId] = useState<string | null>(null);

  const actorName = operatorRole === 'Manager' ? `${managerName} (Manager)` : 'Peter Korir (Receiving Clerk)';

  const appendAudit = (
    entityType: SupplierAuditLog['entityType'],
    entityId: string,
    action: SupplierAuditLog['action'],
    summary: string,
  ): SupplierAuditLog => ({
    id: createAuditEntryId(entityId),
    timestamp: new Date().toISOString(),
    actorName: operatorRole === 'Manager' ? managerName : 'Peter Korir',
    actorRole: operatorRole,
    entityType,
    entityId,
    action,
    summary,
  });

  // Compute per-supplier summaries
  const supplierSummaries = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeSupplierLedgerSummary>>();
    erpState.suppliers.forEach(s => {
      map.set(
        s.id,
        computeSupplierLedgerSummary(s, erpState.invoices, erpState.notes, erpState.payments, todayIso),
      );
    });
    return map;
  }, [erpState.suppliers, erpState.invoices, erpState.notes, erpState.payments, todayIso]);

  // Global KPI totals
  const globalMetrics = useMemo(() => {
    let totalPayableDebt = 0;
    let totalOverdueDebt = 0;
    let overdueInvoicesCount = 0;
    let totalCashPurchases = 0;
    let totalSplitDeposits = 0;
    let totalCreditFinanced = 0;
    let totalNotesRecovered = 0;

    erpState.suppliers.forEach(s => {
      const sum = supplierSummaries.get(s.id);
      if (!sum) return;
      totalPayableDebt += sum.runningBalance;
      totalOverdueDebt += sum.overdueBalance;
      overdueInvoicesCount += sum.overdueCount;
      totalCashPurchases += sum.cashOnDeliveryTotal;
      totalSplitDeposits += sum.splitDepositsTotal;
      totalCreditFinanced += sum.creditInvoicedTotal;
      totalNotesRecovered += sum.totalNotesAdjusted;
    });

    const totalVarianceLoss = erpState.grns.reduce((s, g) => s + g.totalVarianceValue, 0);
    const pendingApprovals =
      erpState.grns.filter(g => !g.locked).length +
      erpState.invoices.filter(i => !i.locked).length +
      erpState.notes.filter(n => !n.locked).length;

    return {
      totalPayableDebt,
      totalOverdueDebt,
      overdueInvoicesCount,
      totalCashPurchases,
      totalSplitDeposits,
      totalCreditFinanced,
      totalNotesRecovered,
      totalVarianceLoss,
      pendingApprovals,
    };
  }, [erpState.suppliers, erpState.grns, erpState.invoices, erpState.notes, supplierSummaries]);

  // Manager Lock / Approval handlers
  const handleApproveAndLockGrn = (grnId: string) => {
    if (operatorRole !== 'Manager') {
      toast('Switch to Manager Mode to approve and lock finalized GRN records.', '🔒');
      return;
    }
    onChangeErpState(prev => {
      const target = prev.grns.find(g => g.id === grnId);
      if (!target || target.locked) return prev;
      const log = appendAudit(
        'GRN',
        grnId,
        'APPROVED_AND_LOCKED',
        `Manager approved and locked ${grnId} (Delivery Note ${target.deliveryNoteNo}) & linked invoice ${target.supplierInvoiceNo}.`,
      );
      return {
        ...prev,
        grns: prev.grns.map(g =>
          g.id === grnId
            ? {
                ...g,
                status: 'Verified & Locked',
                locked: true,
                verifiedBy: actorName,
                lockedAt: todayIso,
              }
            : g,
        ),
        invoices: prev.invoices.map(inv =>
          inv.grnId === grnId ? { ...inv, locked: true, approvedBy: actorName } : inv,
        ),
        auditLogs: [log, ...prev.auditLogs],
      };
    });
    toast(`GRN ${grnId} & linked invoice verified and locked 🔒`, '✅');
  };

  const handleApproveAndLockNote = (noteId: string) => {
    if (operatorRole !== 'Manager') {
      toast('Switch to Manager Mode to approve Debit/Credit Notes.', '🔒');
      return;
    }
    onChangeErpState(prev => {
      const target = prev.notes.find(n => n.id === noteId);
      if (!target || target.locked) return prev;
      const log = appendAudit(
        target.type,
        noteId,
        'APPROVED_AND_LOCKED',
        `Manager approved and locked ${noteId} (${formatKsh(target.amount)}) against invoice ${target.supplierInvoiceNo}.`,
      );
      return {
        ...prev,
        notes: prev.notes.map(n =>
          n.id === noteId
            ? { ...n, status: 'Approved & Locked', locked: true, approvedBy: actorName }
            : n,
        ),
        auditLogs: [log, ...prev.auditLogs],
      };
    });
    toast(`Note ${noteId} approved & locked 🔒`, '✅');
  };

  return (
    <div>
      {/* ERP Role Governance & Quick Actions Bar */}
      <div className="panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div style={{ minWidth: 0 }}>
          <div className="panel-title">🔐 P2P Governance &amp; Actions</div>
          <div className="panel-sub">
            Switch between Manager Approval &amp; Receiving Clerk mode, log deliveries, issue notes, or settle supplier balances.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', maxWidth: '100%' }}>
          {/* Role Governance Switch */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              maxWidth: '100%',
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              borderRadius: 12,
              padding: 3,
              gap: 4,
            }}
            title="Switch active staff role to test Clerk Draft Entry vs Manager Approval & Edit Locks"
          >
            <button
              type="button"
              onClick={() => {
                setOperatorRole('Manager');
                toast('Switched to Manager Authority (Approvals & Edit Locks enabled)', '👨‍⚕️');
              }}
              style={{
                border: 'none',
                borderRadius: 999,
                padding: '5px 11px',
                fontSize: '0.72rem',
                fontWeight: 800,
                cursor: 'pointer',
                background: operatorRole === 'Manager' ? 'rgba(52, 211, 153, 0.2)' : 'transparent',
                color: operatorRole === 'Manager' ? '#34d399' : 'var(--text-muted)',
              }}
            >
              👨‍⚕️ Manager Mode (Approve &amp; Lock)
            </button>
            <button
              type="button"
              onClick={() => {
                setOperatorRole('Receiving Clerk');
                toast('Switched to Receiving Clerk Mode (Entries require Manager Lock)', '👷');
              }}
              style={{
                border: 'none',
                borderRadius: 999,
                padding: '5px 11px',
                fontSize: '0.72rem',
                fontWeight: 800,
                cursor: 'pointer',
                background: operatorRole === 'Receiving Clerk' ? 'rgba(251, 191, 36, 0.2)' : 'transparent',
                color: operatorRole === 'Receiving Clerk' ? '#fbbf24' : 'var(--text-muted)',
              }}
            >
              👷 Receiving Clerk
            </button>
          </div>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setEditingSupplier(null);
              setSupplierModalOpen(true);
            }}
          >
            + Supplier Profile
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setDefaultGrnSupplierId(erpState.suppliers[0]?.id ?? '');
              setGrnModalOpen(true);
            }}
          >
            📥 Receive Delivery (GRN)
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setDefaultNoteInvoiceId(erpState.invoices[0]?.id ?? '');
              setNoteModalOpen(true);
            }}
          >
            🔄 Debit / Credit Note
          </button>
          <button
            type="button"
            className="btn btn-green btn-sm"
            onClick={() => {
              setDefaultPaymentSupplierId(erpState.suppliers[0]?.id ?? '');
              setDefaultPaymentInvoiceId('');
              setPaymentModalOpen(true);
            }}
          >
            💸 Pay Supplier
          </button>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="stat-grid">
        <div className="stat-card">
          <div className="sc-head">
            <span className="sc-label">Total Supplier Debt (AP)</span>
            <div className="sc-icon red">🏦</div>
          </div>
          <div className="sc-value" style={{ color: '#f87171' }}>{formatKsh(globalMetrics.totalPayableDebt)}</div>
          <div className="sc-sub">
            Across {erpState.suppliers.length} registered wholesale suppliers
          </div>
        </div>

        <div className="stat-card">
          <div className="sc-head">
            <span className="sc-label">Overdue Supplier Balances</span>
            <div className="sc-icon gold">⏰</div>
          </div>
          <div className="sc-value" style={{ color: globalMetrics.totalOverdueDebt > 0 ? '#f87171' : '#34d399' }}>
            {formatKsh(globalMetrics.totalOverdueDebt)}
          </div>
          <div className="sc-sub">
            {globalMetrics.overdueInvoicesCount} invoice{globalMetrics.overdueInvoicesCount === 1 ? '' : 's'} past agreed credit period
          </div>
        </div>

        <div className="stat-card">
          <div className="sc-head">
            <span className="sc-label">Cash vs Credit Purchases</span>
            <div className="sc-icon blue">⚖️</div>
          </div>
          <div className="sc-value">
            {formatKsh(globalMetrics.totalCashPurchases + globalMetrics.totalSplitDeposits)} Cash
          </div>
          <div className="sc-sub">
            {formatKsh(globalMetrics.totalCreditFinanced)} financed on Supplier Credit
          </div>
        </div>

        <div className="stat-card">
          <div className="sc-head">
            <span className="sc-label">Debit / Credit Note Savings</span>
            <div className="sc-icon green">🛡️</div>
          </div>
          <div className="sc-value" style={{ color: '#34d399' }}>{formatKsh(globalMetrics.totalNotesRecovered)}</div>
          <div className="sc-sub">
            Deducted for damages, expired returns &amp; rebates ({globalMetrics.pendingApprovals} pending lock)
          </div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          flexWrap: 'wrap',
          marginBottom: 16,
          padding: 6,
          borderRadius: 12,
          background: 'var(--surface)',
          border: '1px solid var(--border)',
        }}
      >
        {(
          [
            { id: 'suppliers', label: `1. Supplier Master Profiles (${erpState.suppliers.length})`, icon: '🏢' },
            { id: 'grn', label: `2. Individual Deliveries / GRN (${erpState.grns.length})`, icon: '📥' },
            { id: 'invoices', label: `3. Supplier Invoices & Debt Ledger (${erpState.invoices.length})`, icon: '🧾' },
            { id: 'notes', label: `4. Debit & Credit Notes (${erpState.notes.length})`, icon: '🔄' },
            { id: 'reports', label: '5. Settlements, Aging & Loss Reports', icon: '📊' },
          ] as const
        ).map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '9px 14px',
              borderRadius: 8,
              border: activeTab === tab.id ? '1.5px solid #34d399' : '1px solid transparent',
              background: activeTab === tab.id ? 'rgba(52, 211, 153, 0.15)' : 'transparent',
              color: activeTab === tab.id ? '#6ee7b7' : 'var(--text-muted)',
              fontSize: '0.78rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ====================================================================
          TAB 1: SUPPLIER MASTER PROFILES
          ==================================================================== */}
      {activeTab === 'suppliers' && (
        <div className="panel">
          <div className="panel-head">
            <div>
              <div className="panel-title">🏢 Supplier Master Profiles, Payment Channels &amp; Credit Limits</div>
              <div className="panel-sub">
                Stores KRA Tax PINs, KVMD wholesale licenses, Bank &amp; M-Pesa Paybill channels, agreed credit periods (14/30/45/60 days), and live credit limit utilization.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setEditingSupplier(null);
                setSupplierModalOpen(true);
              }}
            >
              + Add New Supplier
            </button>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Supplier &amp; Tax PIN</th>
                  <th>Contact Person</th>
                  <th>Payment Channels (Bank &amp; M-Pesa)</th>
                  <th>Credit Terms &amp; Limit</th>
                  <th>Running Debt Balance</th>
                  <th>Overdue</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {erpState.suppliers.map(sup => {
                  const sum = supplierSummaries.get(sup.id)!;
                  const utilPct = Math.min(100, sum.creditUtilizationPct);
                  const overLimit = sum.runningBalance > sup.creditLimit;
                  return (
                    <tr key={sup.id}>
                      <td data-label="Supplier & PIN">
                        <div style={{ fontWeight: 800, color: 'var(--text)' }}>{sup.name}</div>
                        <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>
                          PIN: <strong>{sup.kraPin}</strong> {sup.kvmdLicense ? `· ${sup.kvmdLicense}` : ''}
                        </div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>📍 {sup.location}</div>
                      </td>
                      <td data-label="Contact">
                        <div style={{ fontWeight: 700 }}>{sup.contactPerson}</div>
                        <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>📞 {sup.phone}</div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', wordBreak: 'break-all' }}>✉️ {sup.email}</div>
                      </td>
                      <td data-label="Payment Channels">
                        {sup.mpesaPaybill && (
                          <div style={{ fontSize: '0.73rem', marginBottom: 3 }}>
                            📱 <strong>Paybill:</strong> <span className="mono">{sup.mpesaPaybill}</span> · Acc:{' '}
                            <span className="mono" style={{ color: '#6ee7b7' }}>{sup.mpesaAccount || sup.name}</span>
                          </div>
                        )}
                        {sup.mpesaTill && (
                          <div style={{ fontSize: '0.73rem', marginBottom: 3 }}>
                            📱 <strong>Buy Goods Till:</strong> <span className="mono">{sup.mpesaTill}</span>
                          </div>
                        )}
                        {sup.bankName && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            🏦 {sup.bankName} ({sup.bankBranch}) · Acc: <span className="mono">{sup.bankAccountNo}</span>
                          </div>
                        )}
                      </td>
                      <td data-label="Credit Terms">
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                          <span className="tag-pill">{sup.creditDays} Days Credit</span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            Limit: <strong>{formatKsh(sup.creditLimit)}</strong>
                          </span>
                        </div>
                        <div style={{ marginTop: 6, width: '100%', maxWidth: 180 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.66rem', marginBottom: 2 }}>
                            <span>Utilization</span>
                            <strong style={{ color: overLimit ? '#ef4444' : utilPct > 80 ? '#fbbf24' : '#34d399' }}>
                              {sum.creditUtilizationPct}%
                            </strong>
                          </div>
                          <div style={{ height: 6, borderRadius: 999, background: 'var(--surface-3)', overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${utilPct}%`,
                                height: '100%',
                                background: overLimit ? '#ef4444' : utilPct > 80 ? '#fbbf24' : '#34d399',
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td data-label="Running Debt">
                        <div className="mono" style={{ fontSize: '0.92rem', fontWeight: 900, color: sum.runningBalance > 0 ? '#f87171' : '#34d399' }}>
                          {formatKsh(sum.runningBalance)}
                        </div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                          Total Purchased: {formatKsh(sum.totalPurchases)}
                        </div>
                      </td>
                      <td data-label="Overdue">
                        {sum.overdueBalance > 0 ? (
                          <span className="etims-badge etims-pending" style={{ background: 'rgba(239,68,68,0.16)', color: '#f87171' }}>
                            ⚠️ {formatKsh(sum.overdueBalance)} ({sum.overdueCount})
                          </span>
                        ) : (
                          <span className="etims-badge etims-ok">✅ 0 Overdue</span>
                        )}
                      </td>
                      <td data-label="Actions">
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              setDefaultGrnSupplierId(sup.id);
                              setGrnModalOpen(true);
                            }}
                          >
                            📥 Receive GRN
                          </button>
                          <button
                            type="button"
                            className="btn btn-green btn-sm"
                            disabled={sum.runningBalance <= 0}
                            onClick={() => {
                              setDefaultPaymentSupplierId(sup.id);
                              setDefaultPaymentInvoiceId('');
                              setPaymentModalOpen(true);
                            }}
                          >
                            💸 Pay
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => setStatementSupplierId(sup.id)}
                          >
                            📄 Statement
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setEditingSupplier(sup);
                              setSupplierModalOpen(true);
                            }}
                          >
                            ✏️ Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 2: INDIVIDUAL DELIVERIES (GRN) & BATCH/EXPIRY TRACKING
          ==================================================================== */}
      {activeTab === 'grn' && (
        <div className="panel">
          <div className="panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div className="panel-title">📥 Individual Goods Received Notes (GRN) · Batch, Expiry &amp; Variance Tracking</div>
              <div className="panel-sub">
                Every delivery is logged with Delivery Note No., Receiving Staff, Batch No., Expiry Date, Unit of Measure, Ordered vs Received Good vs Damaged/Short Variances, and Cash/Credit/Split classification.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', width: '100%' }}>
              <select
                className="form-select"
                style={{ width: 'auto', minWidth: 0, maxWidth: '100%', flex: '1 1 180px' }}
                value={selectedSupplierFilter}
                onChange={e => setSelectedSupplierFilter(e.target.value)}
              >
                <option value="">All Suppliers ({erpState.grns.length})</option>
                {erpState.suppliers.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setDefaultGrnSupplierId(selectedSupplierFilter || erpState.suppliers[0]?.id || '');
                  setGrnModalOpen(true);
                }}
              >
                + Record New Delivery (GRN)
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {erpState.grns
              .filter(g => !selectedSupplierFilter || g.supplierId === selectedSupplierFilter)
              .map(grn => (
                <div
                  key={grn.id}
                  style={{
                    borderRadius: 12,
                    border: grn.locked ? '1px solid var(--border)' : '1.5px solid rgba(251, 191, 36, 0.5)',
                    background: 'var(--surface-2)',
                    padding: 14,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className="tag-pill" style={{ fontWeight: 900 }}>{grn.id}</span>
                        <strong style={{ fontSize: '0.92rem', color: 'var(--text)' }}>{grn.supplierName}</strong>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            padding: '2px 9px',
                            borderRadius: 999,
                            fontWeight: 800,
                            background:
                              grn.paymentClassification === 'Cash'
                                ? 'rgba(52, 211, 153, 0.16)'
                                : grn.paymentClassification === 'Split'
                                  ? 'rgba(34, 211, 238, 0.16)'
                                  : 'rgba(251, 191, 36, 0.16)',
                            color:
                              grn.paymentClassification === 'Cash'
                                ? '#34d399'
                                : grn.paymentClassification === 'Split'
                                  ? '#22d3ee'
                                  : '#fbbf24',
                          }}
                        >
                          {grn.paymentClassification === 'Cash'
                            ? '💵 Cash (Paid on Delivery)'
                            : grn.paymentClassification === 'Split'
                              ? `⚖️ Split (Deposit ${formatKsh(grn.depositPaid)} + Credit)`
                              : '📝 Credit / Debt Delivery'}
                        </span>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            padding: '2px 8px',
                            borderRadius: 999,
                            fontWeight: 800,
                            background: grn.locked ? 'rgba(52, 211, 153, 0.14)' : 'rgba(251, 191, 36, 0.16)',
                            color: grn.locked ? '#6ee7b7' : '#fcd34d',
                          }}
                        >
                          {grn.locked ? '🔒 Verified & Edit-Locked' : '⏳ Pending Manager Approval'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 4 }}>
                        📄 Delivery Note: <strong>{grn.deliveryNoteNo}</strong> · 🧾 Supplier Invoice: <strong>{grn.supplierInvoiceNo}</strong> · 📅 Date: <strong>{grn.receivedDate}</strong> · 👷 Received by: <strong>{grn.receivedBy}</strong>
                        {grn.verifiedBy && <> · ✅ Verified by: <strong>{grn.verifiedBy}</strong></>}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Accepted Stock Value</div>
                        <div className="mono" style={{ fontSize: '0.95rem', fontWeight: 900, color: '#34d399' }}>
                          {formatKsh(grn.totalAcceptedValue)}
                        </div>
                        {grn.totalVarianceValue > 0 && (
                          <div style={{ fontSize: '0.68rem', color: '#f87171', fontWeight: 700 }}>
                            ⚠️ Variance Rejected: {formatKsh(grn.totalVarianceValue)}
                          </div>
                        )}
                      </div>
                      {!grn.locked && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleApproveAndLockGrn(grn.id)}
                        >
                          🔒 Manager Approve &amp; Lock
                        </button>
                      )}
                    </div>
                  </div>

                  {/* GRN Line Items Table */}
                  <div className="table-wrap">
                    <table className="data-table" style={{ fontSize: '0.76rem' }}>
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>UoM</th>
                          <th>Batch No.</th>
                          <th>Expiry Date</th>
                          <th>Ordered</th>
                          <th>Received Good (+Stock)</th>
                          <th>Damaged</th>
                          <th>Short</th>
                          <th>Unit Cost</th>
                          <th>Accepted Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {grn.lines.map(line => {
                          const daysToExpiry = line.expiryDate ? daysBetweenIso(todayIso, line.expiryDate) : null;
                          return (
                            <tr key={line.id}>
                              <td data-label="Product"><strong>{line.productName}</strong></td>
                              <td data-label="UoM"><span className="tag-pill">{line.uom}</span></td>
                              <td data-label="Batch No." className="mono">{line.batchNo}</td>
                              <td data-label="Expiry Date">
                                {line.expiryDate ? (
                                  <span
                                    style={{
                                      color:
                                        daysToExpiry !== null && daysToExpiry <= 0
                                          ? '#ef4444'
                                          : daysToExpiry !== null && daysToExpiry <= 90
                                            ? '#fbbf24'
                                            : '#34d399',
                                      fontWeight: 700,
                                    }}
                                  >
                                    {line.expiryDate} ({daysToExpiry !== null && daysToExpiry <= 0 ? 'EXPIRED' : `${daysToExpiry}d`})
                                  </span>
                                ) : (
                                  <span style={{ color: 'var(--text-muted)' }}>N/A (Equipment)</span>
                                )}
                              </td>
                              <td data-label="Ordered" className="mono">{line.orderedQty}</td>
                              <td data-label="Received Good" className="mono"><strong style={{ color: '#34d399' }}>+{line.receivedGoodQty}</strong></td>
                              <td data-label="Damaged" className="mono" style={{ color: line.damagedQty > 0 ? '#ef4444' : 'var(--text-muted)', fontWeight: line.damagedQty > 0 ? 800 : 400 }}>
                                {line.damagedQty}
                              </td>
                              <td data-label="Short" className="mono" style={{ color: line.shortQty > 0 ? '#fbbf24' : 'var(--text-muted)', fontWeight: line.shortQty > 0 ? 800 : 400 }}>
                                {line.shortQty}
                              </td>
                              <td data-label="Unit Cost" className="mono">{formatKsh(line.unitCost)}</td>
                              <td data-label="Accepted Value" className="mono"><strong>{formatKsh(line.receivedGoodQty * line.unitCost)}</strong></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {grn.notes && (
                    <div style={{ marginTop: 8, fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                      📝 <strong>Receiving Note:</strong> {grn.notes}
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 3: SUPPLIER INVOICES & RUNNING DEBT LEDGER
          ==================================================================== */}
      {activeTab === 'invoices' && (
        <div className="panel">
          <div className="panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div className="panel-title">🧾 Supplier Invoices &amp; Automated Running Debt Ledger</div>
              <div className="panel-sub">
                Links physical supplier invoices to verified GRNs, calculates automatic due dates from supplier credit periods, and flags overdue balances.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', width: '100%' }}>
              <select
                className="form-select"
                style={{ width: 'auto', minWidth: 0, maxWidth: '100%', flex: '1 1 160px' }}
                value={selectedSupplierFilter}
                onChange={e => setSelectedSupplierFilter(e.target.value)}
              >
                <option value="">All Suppliers</option>
                {erpState.suppliers.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <select
                className="form-select"
                style={{ width: 'auto', minWidth: 0, maxWidth: '100%', flex: '1 1 150px' }}
                value={invoiceClassFilter}
                onChange={e => setInvoiceClassFilter(e.target.value as 'ALL' | PaymentClassification)}
              >
                <option value="ALL">All Classifications</option>
                <option value="Cash">💵 Cash (Paid on Delivery)</option>
                <option value="Credit">📝 Credit / Debt</option>
                <option value="Split">⚖️ Split Payment</option>
              </select>
              <select
                className="form-select"
                style={{ width: 'auto', minWidth: 0, maxWidth: '100%', flex: '1 1 150px' }}
                value={invoiceAgingFilter}
                onChange={e => setInvoiceAgingFilter(e.target.value)}
              >
                <option value="ALL">All Aging Statuses</option>
                <option value="OVERDUE">⚠️ Overdue Only</option>
                <option value="UNPAID">⏳ All Unpaid Balances</option>
                <option value="PAID">✅ Fully Settled</option>
              </select>
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice / GRN</th>
                  <th>Supplier</th>
                  <th>Class</th>
                  <th>Invoice Date</th>
                  <th>Auto Due Date</th>
                  <th>Billed Total</th>
                  <th>Deposit Paid</th>
                  <th>DN/CN Adjusted</th>
                  <th>Installments</th>
                  <th>Balance Due</th>
                  <th>Aging Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {erpState.invoices
                  .filter(inv => {
                    if (selectedSupplierFilter && inv.supplierId !== selectedSupplierFilter) return false;
                    if (invoiceClassFilter !== 'ALL' && inv.paymentClassification !== invoiceClassFilter) return false;
                    const aging = computeInvoiceAging(inv, todayIso);
                    if (invoiceAgingFilter === 'OVERDUE' && aging.daysOverdue <= 0) return false;
                    if (invoiceAgingFilter === 'UNPAID' && aging.balance <= 0) return false;
                    if (invoiceAgingFilter === 'PAID' && aging.balance > 0) return false;
                    return true;
                  })
                  .map(inv => {
                    const aging = computeInvoiceAging(inv, todayIso);
                    const isOverdue = aging.daysOverdue > 0;
                    return (
                      <tr key={inv.id}>
                        <td data-label="Invoice / GRN">
                          <div style={{ fontWeight: 800 }}>{inv.supplierInvoiceNo}</div>
                          <div className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            {inv.id} · Linked: {inv.grnId} {inv.locked ? '🔒' : '⏳'}
                          </div>
                        </td>
                        <td data-label="Supplier"><strong>{inv.supplierName}</strong></td>
                        <td data-label="Class">
                          <span className="tag-pill">{inv.paymentClassification}</span>
                        </td>
                        <td data-label="Invoice Date" className="mono">{inv.invoiceDate}</td>
                        <td data-label="Due Date" className="mono">
                          <div style={{ fontWeight: 700, color: isOverdue ? '#f87171' : 'var(--text)' }}>{inv.dueDate}</div>
                          {aging.balance > 0 && (
                            <div style={{ fontSize: '0.66rem', color: isOverdue ? '#ef4444' : '#34d399' }}>
                              {isOverdue ? `${aging.daysOverdue}d overdue` : `Due in ${aging.daysUntilDue}d`}
                            </div>
                          )}
                        </td>
                        <td data-label="Billed Total" className="mono">{formatKsh(inv.totalAmount)}</td>
                        <td data-label="Deposit Paid" className="mono" style={{ color: '#22d3ee' }}>{formatKsh(inv.depositPaidOnEntry)}</td>
                        <td data-label="DN/CN Adjusted" className="mono" style={{ color: inv.debitCreditAdjustments > 0 ? '#a855f7' : 'var(--text-muted)' }}>
                          {inv.debitCreditAdjustments > 0 ? `-${formatKsh(inv.debitCreditAdjustments)}` : 'Ksh 0'}
                        </td>
                        <td data-label="Installments" className="mono" style={{ color: '#34d399' }}>{formatKsh(inv.installmentsPaid)}</td>
                        <td data-label="Balance Due" className="mono">
                          <strong style={{ color: aging.balance > 0 ? '#f87171' : '#34d399' }}>
                            {formatKsh(aging.balance)}
                          </strong>
                        </td>
                        <td data-label="Aging Status">
                          <span
                            className="etims-badge"
                            style={{
                              background:
                                aging.status === 'Paid'
                                  ? 'rgba(52, 211, 153, 0.16)'
                                  : isOverdue
                                    ? 'rgba(239, 68, 68, 0.18)'
                                    : 'rgba(251, 191, 36, 0.16)',
                              color:
                                aging.status === 'Paid'
                                  ? '#34d399'
                                  : isOverdue
                                    ? '#f87171'
                                    : '#fbbf24',
                            }}
                          >
                            {aging.status}
                          </span>
                        </td>
                        <td data-label="Actions">
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {aging.balance > 0 && (
                              <button
                                type="button"
                                className="btn btn-green btn-sm"
                                onClick={() => {
                                  setDefaultPaymentSupplierId(inv.supplierId);
                                  setDefaultPaymentInvoiceId(inv.id);
                                  setPaymentModalOpen(true);
                                }}
                              >
                                💸 Pay
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => {
                                setDefaultNoteInvoiceId(inv.id);
                                setNoteModalOpen(true);
                              }}
                            >
                              🔄 DN/CN
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 4: DEBIT NOTES & CREDIT NOTES
          ==================================================================== */}
      {activeTab === 'notes' && (
        <div className="panel">
          <div className="panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div className="panel-title">🔄 Supplier Debit Notes &amp; Credit Notes Register</div>
              <div className="panel-sub">
                Issue <strong>Debit Notes</strong> for returned expired/damaged goods or invoice overcharges (automatically deducting stock &amp; supplier debt) and record supplier-issued <strong>Credit Notes</strong> for approved returns or volume rebates.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setDefaultNoteInvoiceId(erpState.invoices[0]?.id ?? '');
                setNoteModalOpen(true);
              }}
            >
              + Issue Debit Note / Record Credit Note
            </button>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Note ID &amp; Type</th>
                  <th>Date</th>
                  <th>Supplier &amp; Linked Invoice</th>
                  <th>Reason &amp; Items Returned</th>
                  <th>Inventory Impact</th>
                  <th>Debt Reduction</th>
                  <th>Approval &amp; Lock</th>
                </tr>
              </thead>
              <tbody>
                {erpState.notes.map(note => (
                  <tr key={note.id}>
                    <td data-label="Note ID & Type">
                      <div style={{ fontWeight: 800 }}>{note.id}</div>
                      <span
                        style={{
                          fontSize: '0.66rem',
                          padding: '2px 7px',
                          borderRadius: 999,
                          fontWeight: 800,
                          background: note.type === 'DEBIT_NOTE' ? 'rgba(251, 191, 36, 0.16)' : 'rgba(168, 85, 247, 0.16)',
                          color: note.type === 'DEBIT_NOTE' ? '#fbbf24' : '#c084fc',
                        }}
                      >
                        {note.type === 'DEBIT_NOTE' ? '📤 Debit Note (Issued)' : `📥 Credit Note (${note.supplierCreditNoteRef || 'Supplier'})`}
                      </span>
                    </td>
                    <td data-label="Date" className="mono">{note.date}</td>
                    <td data-label="Supplier & Invoice">
                      <div><strong>{note.supplierName}</strong></div>
                      <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        Invoice: {note.supplierInvoiceNo} {note.grnId ? `· ${note.grnId}` : ''}
                      </div>
                    </td>
                    <td data-label="Reason & Items">
                      <div style={{ fontWeight: 700 }}>{note.reasonCategory}</div>
                      {note.items.length > 0 && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          {note.items.map(it => `${it.qty}× ${it.productName} (${it.batchNo})`).join(', ')}
                        </div>
                      )}
                      {note.notes && <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{note.notes}</div>}
                    </td>
                    <td data-label="Inventory Impact">
                      {note.affectInventory ? (
                        <span style={{ color: '#f87171', fontWeight: 800, fontSize: '0.74rem' }}>
                          📉 Stock Deducted (-{note.items.reduce((s, i) => s + i.qty, 0)} units)
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                          Financial / Offloading Adjustment Only
                        </span>
                      )}
                    </td>
                    <td data-label="Debt Reduction" className="mono">
                      <strong style={{ color: '#34d399' }}>-{formatKsh(note.amount)}</strong>
                    </td>
                    <td data-label="Approval & Lock">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className={`etims-badge ${note.locked ? 'etims-ok' : 'etims-pending'}`}>
                          {note.locked ? '🔒 Approved & Locked' : '⏳ Pending Manager'}
                        </span>
                        {!note.locked && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleApproveAndLockNote(note.id)}
                          >
                            Approve &amp; Lock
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
      )}

      {/* ====================================================================
          TAB 5: SETTLEMENTS, AGING, CASH VS CREDIT & EXPIRY LOSS REPORTS
          ==================================================================== */}
      {activeTab === 'reports' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* REPORT 1: CREDITORS AGING REPORT + VISUAL BAR CHART STARTING AT 0 */}
          <div className="panel">
            <div className="panel-head">
              <div>
                <div className="panel-title">📊 Report 1: Creditors Aging Report &amp; Credit Limit Exposure</div>
                <div className="panel-sub">
                  Breaks down every supplier&apos;s unpaid debt across Current (Not Yet Due), 1–30 Days, 31–60 Days, 61–90 Days, and 90+ Days Overdue buckets (Chart starts from Ksh 0).
                </div>
              </div>
            </div>

            {/* Visual Power-BI Aging Chart Starting at 0 */}
            <div style={{ marginBottom: 16, padding: 14, borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 800, marginBottom: 10, color: 'var(--text)' }}>
                📈 Supplier Debt vs. Credit Limit Visual Comparison (Scale starts at Ksh 0)
              </div>
              {(() => {
                const maxScale = Math.max(
                  1,
                  ...erpState.suppliers.map(s => {
                    const sum = supplierSummaries.get(s.id)!;
                    return Math.max(s.creditLimit, sum.runningBalance);
                  }),
                );
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {erpState.suppliers.map(s => {
                      const sum = supplierSummaries.get(s.id)!;
                      const currentPct = (sum.currentBucket / maxScale) * 100;
                      const overduePct = (sum.overdueBalance / maxScale) * 100;
                      const limitPct = (s.creditLimit / maxScale) * 100;
                      return (
                        <div key={s.id}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4, fontSize: '0.74rem', marginBottom: 4 }}>
                            <strong>{s.name}</strong>
                            <span className="mono">
                              Balance: <strong>{formatKsh(sum.runningBalance)}</strong> (Overdue: {formatKsh(sum.overdueBalance)}) / Limit: {formatKsh(s.creditLimit)}
                            </span>
                          </div>
                          <div style={{ position: 'relative', height: 16, borderRadius: 6, background: 'var(--surface-3)', overflow: 'hidden', display: 'flex' }}>
                            <div
                              style={{ width: `${currentPct}%`, height: '100%', background: '#3b82f6' }}
                              title={`Current (Not Due): ${formatKsh(sum.currentBucket)}`}
                            />
                            <div
                              style={{ width: `${overduePct}%`, height: '100%', background: '#ef4444' }}
                              title={`Overdue: ${formatKsh(sum.overdueBalance)}`}
                            />
                            <div
                              style={{
                                position: 'absolute',
                                left: `${Math.min(99, limitPct)}%`,
                                top: 0,
                                bottom: 0,
                                width: 2,
                                background: '#fbbf24',
                              }}
                              title={`Credit Limit: ${formatKsh(s.creditLimit)}`}
                            />
                          </div>
                        </div>
                      );
                    })}
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 4 }}>
                      <span>Ksh 0 (Origin)</span>
                      <span>🔵 Current Debt · 🔴 Overdue Debt · 🟡 Credit Limit Marker</span>
                      <span>{formatKsh(maxScale)}</span>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Supplier</th>
                    <th>Credit Terms</th>
                    <th>Current (Not Due)</th>
                    <th>1–30 Days Overdue</th>
                    <th>31–60 Days Overdue</th>
                    <th>61–90 Days Overdue</th>
                    <th>90+ Days Overdue</th>
                    <th>Total Payable Balance</th>
                    <th>Statement</th>
                  </tr>
                </thead>
                <tbody>
                  {erpState.suppliers.map(s => {
                    const sum = supplierSummaries.get(s.id)!;
                    return (
                      <tr key={s.id}>
                        <td data-label="Supplier"><strong>{s.name}</strong></td>
                        <td data-label="Credit Terms">{s.creditDays} Days</td>
                        <td data-label="Current" className="mono">{formatKsh(sum.currentBucket)}</td>
                        <td data-label="1–30d Overdue" className="mono" style={{ color: sum.bucket1to30 > 0 ? '#fbbf24' : undefined, fontWeight: sum.bucket1to30 > 0 ? 800 : 400 }}>
                          {formatKsh(sum.bucket1to30)}
                        </td>
                        <td data-label="31–60d Overdue" className="mono" style={{ color: sum.bucket31to60 > 0 ? '#f97316' : undefined, fontWeight: sum.bucket31to60 > 0 ? 800 : 400 }}>
                          {formatKsh(sum.bucket31to60)}
                        </td>
                        <td data-label="61–90d Overdue" className="mono" style={{ color: sum.bucket61to90 > 0 ? '#ef4444' : undefined }}>
                          {formatKsh(sum.bucket61to90)}
                        </td>
                        <td data-label="90+d Overdue" className="mono" style={{ color: sum.bucket90Plus > 0 ? '#ef4444' : undefined }}>
                          {formatKsh(sum.bucket90Plus)}
                        </td>
                        <td data-label="Total Payable" className="mono">
                          <strong style={{ color: sum.runningBalance > 0 ? '#f87171' : '#34d399' }}>
                            {formatKsh(sum.runningBalance)}
                          </strong>
                        </td>
                        <td data-label="Statement">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => setStatementSupplierId(s.id)}
                          >
                            📄 Statement
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* REPORT 2: CASH VS CREDIT PURCHASE SUMMARY */}
          <div className="panel">
            <div className="panel-head">
              <div>
                <div className="panel-title">⚖️ Report 2: Cash vs. Credit Purchase Summary</div>
                <div className="panel-sub">
                  Analyzes working capital paid upfront on delivery vs. inventory financed through supplier credit lines.
                </div>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Supplier</th>
                    <th>Total Purchases (Billed)</th>
                    <th>Cash on Delivery (COD)</th>
                    <th>Split Payment Deposits</th>
                    <th>Financed on Credit</th>
                    <th>DN/CN Rebates &amp; Returns</th>
                    <th>Installments Settled</th>
                    <th>Closing Debt</th>
                  </tr>
                </thead>
                <tbody>
                  {erpState.suppliers.map(s => {
                    const sum = supplierSummaries.get(s.id)!;
                    return (
                      <tr key={s.id}>
                        <td data-label="Supplier"><strong>{s.name}</strong></td>
                        <td data-label="Total Billed" className="mono"><strong>{formatKsh(sum.totalPurchases)}</strong></td>
                        <td data-label="Cash (COD)" className="mono" style={{ color: '#34d399' }}>{formatKsh(sum.cashOnDeliveryTotal)}</td>
                        <td data-label="Split Deposits" className="mono" style={{ color: '#22d3ee' }}>{formatKsh(sum.splitDepositsTotal)}</td>
                        <td data-label="On Credit" className="mono" style={{ color: '#fbbf24' }}>{formatKsh(sum.creditInvoicedTotal)}</td>
                        <td data-label="DN/CN Rebates" className="mono" style={{ color: '#c084fc' }}>-{formatKsh(sum.totalNotesAdjusted)}</td>
                        <td data-label="Installments" className="mono" style={{ color: '#34d399' }}>{formatKsh(sum.totalInstallmentsPaid)}</td>
                        <td data-label="Closing Debt" className="mono"><strong>{formatKsh(sum.runningBalance)}</strong></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* REPORT 3: EXPIRY, DAMAGE & RETURN LOSS REPORT */}
          <div className="panel">
            <div className="panel-head">
              <div>
                <div className="panel-title">🧪 Report 3: Batch Expiry, Transit Damage &amp; Return Loss Report</div>
                <div className="panel-sub">
                  Monitors every received batch&apos;s shelf life, damaged/short delivery variances, and value recovered via Debit Notes.
                </div>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>GRN &amp; Date</th>
                    <th>Supplier</th>
                    <th>Product &amp; UoM</th>
                    <th>Batch No.</th>
                    <th>Expiry &amp; Shelf Life</th>
                    <th>Good Stocked</th>
                    <th>Damaged / Short</th>
                    <th>Variance Value</th>
                    <th>Recovery Status</th>
                  </tr>
                </thead>
                <tbody>
                  {erpState.grns.flatMap(g =>
                    g.lines.map(line => {
                      const daysLeft = line.expiryDate ? daysBetweenIso(todayIso, line.expiryDate) : null;
                      const varUnits = line.damagedQty + line.shortQty;
                      const varVal = varUnits * line.unitCost;
                      const hasNote = erpState.notes.some(
                        n => n.grnId === g.id || n.items.some(it => it.batchNo === line.batchNo),
                      );
                      return (
                        <tr key={`${g.id}-${line.id}`}>
                          <td data-label="GRN & Date" className="mono">{g.id} · {g.receivedDate}</td>
                          <td data-label="Supplier">{g.supplierName}</td>
                          <td data-label="Product & UoM"><strong>{line.productName}</strong> ({line.uom})</td>
                          <td data-label="Batch No." className="mono">{line.batchNo}</td>
                          <td data-label="Expiry & Shelf Life">
                            {line.expiryDate ? (
                              <span
                                style={{
                                  fontWeight: 800,
                                  color:
                                    daysLeft !== null && daysLeft <= 0
                                      ? '#ef4444'
                                      : daysLeft !== null && daysLeft <= 90
                                        ? '#fbbf24'
                                        : '#34d399',
                                }}
                              >
                                {line.expiryDate} ({daysLeft !== null && daysLeft <= 0 ? 'EXPIRED' : `${daysLeft} days left`})
                              </span>
                            ) : (
                              'Non-perishable'
                            )}
                          </td>
                          <td data-label="Good Stocked" className="mono">{line.receivedGoodQty}</td>
                          <td data-label="Damaged / Short" className="mono" style={{ color: varUnits > 0 ? '#f87171' : 'var(--text-muted)' }}>
                            {varUnits > 0 ? `${line.damagedQty} dmg / ${line.shortQty} short` : '0'}
                          </td>
                          <td data-label="Variance Value" className="mono">{formatKsh(varVal)}</td>
                          <td data-label="Recovery Status">
                            {varVal === 0 ? (
                              <span className="etims-badge etims-ok">✅ Zero Loss</span>
                            ) : hasNote ? (
                              <span className="etims-badge etims-ok">🛡️ Recovered via Debit Note</span>
                            ) : (
                              <span className="etims-badge etims-pending">⚠️ Unrecovered — Issue DN</span>
                            )}
                          </td>
                        </tr>
                      );
                    }),
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* SETTLEMENT REGISTER & IMMUTABLE USER AUDIT TRAIL */}
          <div className="panel">
            <div className="panel-head">
              <div>
                <div className="panel-title">🔐 Payment Vouchers &amp; Immutable User Audit Trail</div>
                <div className="panel-sub">
                  Full traceability of every GRN entry, stock adjustment, manager approval lock, and supplier payment allocation.
                </div>
              </div>
            </div>

            <div className="table-wrap" style={{ marginBottom: 16 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Voucher ID</th>
                    <th>Date</th>
                    <th>Supplier</th>
                    <th>Payment Mode &amp; Ref Code</th>
                    <th>Allocation Method</th>
                    <th>Invoices Settled</th>
                    <th>Amount Paid</th>
                  </tr>
                </thead>
                <tbody>
                  {erpState.payments.map(pay => (
                    <tr key={pay.id}>
                      <td data-label="Voucher ID" className="mono"><strong>{pay.id}</strong></td>
                      <td data-label="Date" className="mono">{pay.paymentDate}</td>
                      <td data-label="Supplier"><strong>{pay.supplierName}</strong></td>
                      <td data-label="Mode & Ref">
                        <div><strong>{pay.paymentMode}</strong></div>
                        <div className="mono" style={{ fontSize: '0.7rem', color: '#34d399' }}>Ref: {pay.referenceCode}</div>
                      </td>
                      <td data-label="Allocation"><span className="tag-pill">{pay.allocationMethod}</span></td>
                      <td data-label="Invoices Settled">
                        {pay.allocations.map(a => `${a.supplierInvoiceNo} (${formatKsh(a.allocatedAmount)})`).join(' + ')}
                      </td>
                      <td data-label="Amount Paid" className="mono"><strong style={{ color: '#34d399' }}>{formatKsh(pay.amount)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 800, marginBottom: 8 }}>📜 User Governance &amp; Audit Trail</div>
              {erpState.auditLogs.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
                  {erpState.auditLogs.map(log => (
                    <div
                      key={log.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                        padding: '8px 12px',
                        borderRadius: 8,
                        background: 'var(--surface-2)',
                        border: '1px solid var(--border)',
                        fontSize: '0.74rem',
                      }}
                    >
                      <div>
                        <span className="tag-pill" style={{ marginRight: 8 }}>{log.entityType} · {log.entityId}</span>
                        <strong>{log.actorName} ({log.actorRole}):</strong> {log.summary}
                      </div>
                      <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {log.timestamp.replace('T', ' ').slice(0, 16)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ padding: '16px 12px', borderRadius: 10, border: '1px dashed var(--border)', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  No recorded activity yet. Supplier profiles, GRNs, notes, and settlements will be logged here automatically.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODALS: SUPPLIER PROFILE, GRN, DEBIT/CREDIT NOTE, PAYMENT, STATEMENT
          ==================================================================== */}
      {supplierModalOpen && (
        <SupplierProfileModal
          initial={editingSupplier}
          todayIso={todayIso}
          onClose={() => setSupplierModalOpen(false)}
          onSave={sup => {
            onChangeErpState(prev => {
              const exists = prev.suppliers.some(s => s.id === sup.id);
              const nextSuppliers = exists
                ? prev.suppliers.map(s => (s.id === sup.id ? sup : s))
                : [sup, ...prev.suppliers];
              const log = appendAudit(
                'SUPPLIER',
                sup.id,
                'CREATED',
                `${exists ? 'Updated' : 'Created'} Supplier Master Profile for ${sup.name} (PIN ${sup.kraPin}, Credit: ${sup.creditDays}d, Limit: ${formatKsh(sup.creditLimit)}).`,
              );
              return { ...prev, suppliers: nextSuppliers, auditLogs: [log, ...prev.auditLogs] };
            });
            setSupplierModalOpen(false);
            toast(`Saved Supplier Master Profile: ${sup.name}`, '🏢');
          }}
        />
      )}

      {grnModalOpen && (
        <ReceiveGrnModal
          suppliers={erpState.suppliers}
          products={products}
          defaultSupplierId={defaultGrnSupplierId || erpState.suppliers[0]?.id || ''}
          supplierSummaries={supplierSummaries}
          nextGrnSeq={erpState.grns.length + 1}
          nextInvSeq={erpState.invoices.length + 1}
          nextNoteSeq={erpState.notes.length + 1}
          nextPaySeq={erpState.payments.length + 1}
          todayIso={todayIso}
          operatorRole={operatorRole}
          actorName={actorName}
          onClose={() => setGrnModalOpen(false)}
          onSave={({ grn, invoice, autoDebitNote, immediatePayment, newSupplier }) => {
            // 1. Update real shop inventory for each line's receivedGoodQty!
            grn.lines.forEach(line => {
              if (line.receivedGoodQty > 0) {
                onAdjustProductStock(
                  line.productId,
                  line.receivedGoodQty,
                  line.unitCost,
                  grn.supplierName,
                  {
                    name: line.productName,
                    category: line.category,
                    paymentClassification: grn.paymentClassification,
                    invoiceNo: grn.supplierInvoiceNo,
                  },
                );
              }
            });

            // 2. Save GRN, Supplier Invoice, optional Auto Debit Note, optional Cash/Split Payment, and optional New Supplier
            onChangeErpState(prev => {
              const logs: SupplierAuditLog[] = [
                appendAudit(
                  'GRN',
                  grn.id,
                  'STOCK_INCREMENTED',
                  `Recorded ${grn.id} (${grn.paymentClassification}) from ${grn.supplierName}. Stocked +${grn.lines.reduce((s, l) => s + l.receivedGoodQty, 0)} accepted units (${formatKsh(grn.totalAcceptedValue)}).`,
                ),
              ];
              if (newSupplier) {
                logs.unshift(
                  appendAudit(
                    'SUPPLIER',
                    newSupplier.id,
                    'CREATED',
                    `Auto-created Supplier Master Profile for ${newSupplier.name} during GRN ${grn.id}.`,
                  ),
                );
              }
              if (autoDebitNote) {
                logs.unshift(
                  appendAudit(
                    'DEBIT_NOTE',
                    autoDebitNote.id,
                    'CREATED',
                    `Auto-issued Debit Note ${autoDebitNote.id} (${formatKsh(autoDebitNote.amount)}) for damaged/short delivery variance on ${grn.id}.`,
                  ),
                );
              }
              if (immediatePayment) {
                logs.unshift(
                  appendAudit(
                    'PAYMENT',
                    immediatePayment.id,
                    'PAYMENT_ALLOCATED',
                    `Recorded ${grn.paymentClassification} payment ${immediatePayment.id} (${formatKsh(immediatePayment.amount)} via ${immediatePayment.paymentMode}, Ref ${immediatePayment.referenceCode}).`,
                  ),
                );
              }
              return {
                ...prev,
                suppliers: newSupplier && !prev.suppliers.some(s => s.id === newSupplier.id)
                  ? [newSupplier, ...prev.suppliers]
                  : prev.suppliers,
                grns: [grn, ...prev.grns],
                invoices: [invoice, ...prev.invoices],
                notes: autoDebitNote ? [autoDebitNote, ...prev.notes] : prev.notes,
                payments: immediatePayment ? [immediatePayment, ...prev.payments] : prev.payments,
                auditLogs: [...logs, ...prev.auditLogs],
              };
            });
            setGrnModalOpen(false);
            toast(
              `GRN ${grn.id} recorded! Shop stock updated (+${grn.lines.reduce((s, l) => s + l.receivedGoodQty, 0)} units) & Invoice ${invoice.supplierInvoiceNo} posted.`,
              '📥',
            );
          }}
        />
      )}

      {noteModalOpen && (
        <DebitCreditNoteModal
          suppliers={erpState.suppliers}
          invoices={erpState.invoices}
          products={products}
          defaultInvoiceId={defaultNoteInvoiceId || erpState.invoices[0]?.id || ''}
          nextSeq={erpState.notes.length + 1}
          todayIso={todayIso}
          operatorRole={operatorRole}
          actorName={actorName}
          onClose={() => setNoteModalOpen(false)}
          onSave={note => {
            // If physical stock return from shelves (`affectInventory`), deduct from shop inventory!
            if (note.affectInventory) {
              note.items.forEach(item => {
                if (item.deductFromStock && item.qty > 0) {
                  onAdjustProductStock(item.productId, -item.qty);
                }
              });
            }

            onChangeErpState(prev => {
              const log = appendAudit(
                note.type,
                note.id,
                note.affectInventory ? 'STOCK_DEDUCTED_RETURN' : 'CREATED',
                `Recorded ${note.id} (${note.reasonCategory}) for ${note.supplierName}: reduced invoice ${note.supplierInvoiceNo} debt by ${formatKsh(note.amount)}${note.affectInventory ? ' and deducted returned stock from inventory' : ''}.`,
              );
              return {
                ...prev,
                notes: [note, ...prev.notes],
                invoices: prev.invoices.map(inv =>
                  inv.id === note.invoiceId
                    ? { ...inv, debitCreditAdjustments: inv.debitCreditAdjustments + note.amount }
                    : inv,
                ),
                auditLogs: [log, ...prev.auditLogs],
              };
            });
            setNoteModalOpen(false);
            toast(`${note.id} recorded — Supplier debt reduced by ${formatKsh(note.amount)}`, '🔄');
          }}
        />
      )}

      {paymentModalOpen && (
        <SupplierPaymentModal
          suppliers={erpState.suppliers}
          invoices={erpState.invoices}
          defaultSupplierId={defaultPaymentSupplierId || erpState.suppliers[0]?.id || ''}
          defaultInvoiceId={defaultPaymentInvoiceId}
          nextSeq={erpState.payments.length + 1}
          todayIso={todayIso}
          actorName={actorName}
          onClose={() => setPaymentModalOpen(false)}
          onSave={payment => {
            onChangeErpState(prev => {
              const allocMap = new Map<string, number>();
              payment.allocations.forEach(a => {
                allocMap.set(a.invoiceId, (allocMap.get(a.invoiceId) ?? 0) + a.allocatedAmount);
              });
              const log = appendAudit(
                'PAYMENT',
                payment.id,
                'PAYMENT_ALLOCATED',
                `Paid ${formatKsh(payment.amount)} to ${payment.supplierName} via ${payment.paymentMode} (Ref: ${payment.referenceCode}) [${payment.allocationMethod}].`,
              );
              return {
                ...prev,
                payments: [payment, ...prev.payments],
                invoices: prev.invoices.map(inv => {
                  const addPaid = allocMap.get(inv.id) ?? 0;
                  return addPaid > 0 ? { ...inv, installmentsPaid: inv.installmentsPaid + addPaid } : inv;
                }),
                auditLogs: [log, ...prev.auditLogs],
              };
            });
            setPaymentModalOpen(false);
            toast(`Payment ${payment.id} (${formatKsh(payment.amount)}) recorded & allocated!`, '💸');
          }}
        />
      )}

      {statementSupplierId && (() => {
        const statementSupplier = erpState.suppliers.find(s => s.id === statementSupplierId);
        if (!statementSupplier) return null;
        return (
          <SupplierStatementModal
            supplier={statementSupplier}
            grns={erpState.grns.filter(g => g.supplierId === statementSupplierId)}
            invoices={erpState.invoices.filter(i => i.supplierId === statementSupplierId)}
            notes={erpState.notes.filter(n => n.supplierId === statementSupplierId)}
            payments={erpState.payments.filter(p => p.supplierId === statementSupplierId)}
            todayIso={todayIso}
            onClose={() => setStatementSupplierId(null)}
          />
        );
      })()}
    </div>
  );
}

/* ============================================================================
   MODAL 1: SUPPLIER MASTER PROFILE MODAL
   ============================================================================ */
function SupplierProfileModal({
  initial,
  todayIso,
  onClose,
  onSave,
}: {
  initial: SupplierMaster | null;
  todayIso: string;
  onClose: () => void;
  onSave: (s: SupplierMaster) => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [kraPin, setKraPin] = useState(initial?.kraPin ?? '');
  const [kvmdLicense, setKvmdLicense] = useState(initial?.kvmdLicense ?? '');
  const [contactPerson, setContactPerson] = useState(initial?.contactPerson ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [location, setLocation] = useState(initial?.location ?? '');
  const [mpesaPaybill, setMpesaPaybill] = useState(initial?.mpesaPaybill ?? '');
  const [mpesaAccount, setMpesaAccount] = useState(initial?.mpesaAccount ?? '');
  const mpesaTill = initial?.mpesaTill ?? '';
  const [bankName, setBankName] = useState(initial?.bankName ?? '');
  const bankBranch = initial?.bankBranch ?? '';
  const [bankAccountNo, setBankAccountNo] = useState(initial?.bankAccountNo ?? '');
  const [creditDays, setCreditDays] = useState(String(initial?.creditDays ?? 30));
  const [creditLimit, setCreditLimit] = useState(String(initial?.creditLimit ?? 200000));
  const [error, setError] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Enter the supplier company name.');
      return;
    }
    const cleanPin = kraPin.trim().toUpperCase() || 'P051000001A';
    if (!KRA_PIN_REGEX.test(cleanPin)) {
      setError('Enter a valid 11-character KRA Tax PIN (e.g. P051234567X) or leave blank to auto-assign.');
      return;
    }
    onSave({
      id: initial?.id ?? `SUP-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: name.trim(),
      kraPin: cleanPin,
      kvmdLicense: kvmdLicense.trim() || undefined,
      contactPerson: contactPerson.trim() || 'Accounts Desk',
      phone: phone.trim() || '+254 700 000 000',
      email: email.trim() || 'accounts@supplier.co.ke',
      location: location.trim() || 'Nairobi',
      mpesaPaybill: mpesaPaybill.trim() || undefined,
      mpesaAccount: mpesaAccount.trim() || undefined,
      mpesaTill: mpesaTill.trim() || undefined,
      bankName: bankName.trim() || undefined,
      bankBranch: bankBranch.trim() || undefined,
      bankAccountNo: bankAccountNo.trim() || undefined,
      creditDays: Math.max(0, Number(creditDays) || 0),
      creditLimit: Math.max(0, Number(creditLimit) || 0),
      openingBalance: initial?.openingBalance ?? 0,
      status: initial?.status ?? 'Active',
      createdAt: initial?.createdAt ?? todayIso,
    });
  };

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal wide" role="dialog" aria-modal="true">
        <button className="modal-close" type="button" onClick={onClose}>✕</button>
        <h2>🏢 {initial ? `Edit Supplier · ${initial.name}` : 'Register New Supplier Master Profile'}</h2>
        <p>Configure KRA PIN, payment channels (Bank &amp; M-Pesa Paybill/Till), agreed credit period, and credit limit.</p>
        {error && <div className="form-error" style={{ marginBottom: 10 }}>{error}</div>}
        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Supplier Legal / Trading Name *</label>
              <input className="form-input" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Ultravetis East Africa Ltd" />
            </div>
            <div className="form-group">
              <label className="form-label">KRA Tax PIN (e.g. P051234567X)</label>
              <input className="form-input" value={kraPin} onChange={e => setKraPin(e.target.value)} placeholder="e.g. P051234567X" />
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">KVMD / KEBS Supplier Permit</label>
              <input className="form-input" value={kvmdLicense} onChange={e => setKvmdLicense(e.target.value)} placeholder="e.g. KVMD/SUP/2026-019" />
            </div>
            <div className="form-group">
              <label className="form-label">Contact Person</label>
              <input className="form-input" value={contactPerson} onChange={e => setContactPerson(e.target.value)} placeholder="e.g. Dr. Peter Njoroge" />
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Phone Number</label>
              <input className="form-input" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+254 722 000 000" />
            </div>
            <div className="form-group">
              <label className="form-label">Email &amp; Depot Location</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: 8 }}>
                <input className="form-input" value={email} onChange={e => setEmail(e.target.value)} placeholder="credit@supplier.co.ke" />
                <input className="form-input" value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g. Nakuru / Industrial Area" />
              </div>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">M-Pesa Paybill &amp; Account Number</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: 8 }}>
                <input className="form-input" value={mpesaPaybill} onChange={e => setMpesaPaybill(e.target.value)} placeholder="Paybill (e.g. 514800)" />
                <input className="form-input" value={mpesaAccount} onChange={e => setMpesaAccount(e.target.value)} placeholder="Account No." />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Bank Name, Branch &amp; Account No.</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: 8 }}>
                <input className="form-input" value={bankName} onChange={e => setBankName(e.target.value)} placeholder="e.g. KCB Bank" />
                <input className="form-input" value={bankAccountNo} onChange={e => setBankAccountNo(e.target.value)} placeholder="Account No." />
              </div>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Agreed Credit Period (Days)</label>
              <select className="form-select" value={creditDays} onChange={e => setCreditDays(e.target.value)}>
                <option value="0">0 Days (Cash on Delivery Only)</option>
                <option value="14">14 Days Credit</option>
                <option value="30">30 Days Credit</option>
                <option value="45">45 Days Credit</option>
                <option value="60">60 Days Credit</option>
                <option value="90">90 Days Credit</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Maximum Credit Limit (Ksh)</label>
              <input className="form-input" type="number" min={0} step={5000} value={creditLimit} onChange={e => setCreditLimit(e.target.value)} />
            </div>
          </div>

          <div className="dialog-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Supplier Profile</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ============================================================================
   MODAL 2: RECEIVE DELIVERY (GRN) + CASH/CREDIT/SPLIT + AUTO DEBIT NOTE
   ============================================================================ */
function ReceiveGrnModal({
  suppliers,
  products,
  defaultSupplierId,
  supplierSummaries,
  nextGrnSeq,
  nextInvSeq,
  nextNoteSeq,
  nextPaySeq,
  todayIso,
  operatorRole,
  actorName,
  onClose,
  onSave,
}: {
  suppliers: SupplierMaster[];
  products: Product[];
  defaultSupplierId: string;
  supplierSummaries: Map<string, ReturnType<typeof computeSupplierLedgerSummary>>;
  nextGrnSeq: number;
  nextInvSeq: number;
  nextNoteSeq: number;
  nextPaySeq: number;
  todayIso: string;
  operatorRole: 'Manager' | 'Receiving Clerk';
  actorName: string;
  onClose: () => void;
  onSave: (payload: {
    grn: GoodsReceivedNote;
    invoice: SupplierInvoice;
    autoDebitNote?: DebitCreditNote;
    immediatePayment?: SupplierPayment;
    newSupplier?: SupplierMaster;
  }) => void;
}) {
  const [supplierId, setSupplierId] = useState(
    defaultSupplierId || suppliers[0]?.id || '__NEW__',
  );
  const [newSupplierName, setNewSupplierName] = useState('');
  const [newSupplierCreditDays, setNewSupplierCreditDays] = useState('30');
  const [deliveryNoteNo, setDeliveryNoteNo] = useState(`DN-${todayIso.replace(/-/g, '').slice(2)}-${nextGrnSeq}`);
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState(`ETIMS-SUP-${todayIso.slice(0, 4)}-${100 + nextInvSeq}`);
  const [receivedDate, setReceivedDate] = useState(todayIso);
  const [receivedBy, setReceivedBy] = useState(actorName);
  const [paymentClassification, setPaymentClassification] = useState<PaymentClassification>('Credit');
  const [depositPaid, setDepositPaid] = useState('');
  const [paymentMode, setPaymentMode] = useState<SupplierPaymentChannel>('M-Pesa Paybill');
  const [paymentRef, setPaymentRef] = useState('');
  const [autoIssueDebitForVariance, setAutoIssueDebitForVariance] = useState(true);
  const [lockImmediately, setLockImmediately] = useState(operatorRole === 'Manager');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const firstProd = products[0];
  const [lines, setLines] = useState<GrnLineItem[]>([
    {
      id: 'L-1',
      productId: firstProd?.id ?? '__NEW__',
      productName: firstProd?.name ?? '',
      category: firstProd?.category ?? 'Feed',
      uom: firstProd?.category === 'Drugs' ? '100ml Vial' : firstProd?.category === 'Supplements' ? '10kg Block' : '50kg Bag',
      batchNo: `BN-${todayIso.slice(2, 7).replace('-', '')}-01`,
      expiryDate: addDaysIso(todayIso, 180),
      orderedQty: 25,
      receivedGoodQty: 25,
      damagedQty: 0,
      shortQty: 0,
      varianceReason: '',
      unitCost: firstProd?.buyPrice ?? 1500,
      lineTotal: 25 * (firstProd?.buyPrice ?? 1500),
    },
  ]);

  const isCreatingNewSupplier = suppliers.length === 0 || supplierId === '__NEW__';
  const supplier = isCreatingNewSupplier
    ? undefined
    : suppliers.find(s => s.id === supplierId) ?? suppliers[0];
  const currentSummary = supplier ? supplierSummaries.get(supplier.id) : undefined;

  const updateLine = (idx: number, patch: Partial<GrnLineItem>) => {
    setLines(prev =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, ...patch };
        if (patch.productId && patch.productId !== '__NEW__') {
          const p = products.find(x => x.id === patch.productId);
          if (p) {
            next.productName = p.name;
            next.category = p.category;
            next.unitCost = p.buyPrice;
          }
        }
        next.shortQty = Math.max(0, next.orderedQty - next.receivedGoodQty - next.damagedQty);
        next.lineTotal = next.orderedQty * next.unitCost;
        return next;
      }),
    );
  };

  const addLine = () => {
    const p = products[lines.length % Math.max(1, products.length)] ?? firstProd;
    setLines(prev => [
      ...prev,
      {
        id: `L-${prev.length + 1}`,
        productId: p?.id ?? '__NEW__',
        productName: p?.name ?? '',
        category: p?.category ?? 'Feed',
        uom: '50kg Bag',
        batchNo: `BN-${todayIso.slice(2, 7).replace('-', '')}-0${prev.length + 1}`,
        expiryDate: addDaysIso(todayIso, 180),
        orderedQty: 10,
        receivedGoodQty: 10,
        damagedQty: 0,
        shortQty: 0,
        unitCost: p?.buyPrice ?? 1000,
        lineTotal: 10 * (p?.buyPrice ?? 1000),
      },
    ]);
  };

  const totalOrderedValue = lines.reduce((s, l) => s + l.orderedQty * l.unitCost, 0);
  const totalAcceptedValue = lines.reduce((s, l) => s + l.receivedGoodQty * l.unitCost, 0);
  const totalVarianceValue = Math.max(0, totalOrderedValue - totalAcceptedValue);

  const invoiceBilledTotal = autoIssueDebitForVariance ? totalOrderedValue : totalAcceptedValue;
  const varianceDebitAmount = autoIssueDebitForVariance ? totalVarianceValue : 0;
  const effectivePayableBeforeDeposit = invoiceBilledTotal - varianceDebitAmount;

  const depositNum =
    paymentClassification === 'Cash'
      ? effectivePayableBeforeDeposit
      : paymentClassification === 'Split'
        ? Math.max(0, Number(depositPaid) || 0)
        : 0;

  const creditBalanceAdded = Math.max(0, effectivePayableBeforeDeposit - depositNum);
  const projectedSupplierDebt = (currentSummary?.runningBalance ?? 0) + creditBalanceAdded;
  const exceedsCreditLimit = supplier ? projectedSupplierDebt > supplier.creditLimit && creditBalanceAdded > 0 : false;
  const activeCreditDays = supplier ? supplier.creditDays : Math.max(1, Number(newSupplierCreditDays) || 30);
  const calculatedDueDate =
    paymentClassification === 'Cash'
      ? receivedDate
      : addDaysIso(receivedDate, activeCreditDays);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    let activeSupplier = supplier;
    let createdSupplier: SupplierMaster | undefined;

    if (!activeSupplier) {
      if (newSupplierName.trim().length < 2) {
        setError('Enter the Supplier name for this delivery.');
        return;
      }
      createdSupplier = {
        id: `SUP-${String(suppliers.length + 1).padStart(3, '0')}`,
        name: newSupplierName.trim(),
        kraPin: `P051${String(100000 + suppliers.length + 1).slice(-6)}A`,
        contactPerson: 'Accounts Desk',
        phone: '+254 700 000 000',
        email: 'accounts@supplier.co.ke',
        location: 'Kenya',
        creditDays: activeCreditDays,
        creditLimit: Math.max(300000, invoiceBilledTotal * 3),
        openingBalance: 0,
        status: 'Active',
        createdAt: receivedDate,
      };
      activeSupplier = createdSupplier;
    }

    if (lines.some(l => !l.productName.trim())) {
      setError('Enter a product name for every delivery line item.');
      return;
    }
    if (!deliveryNoteNo.trim() || !supplierInvoiceNo.trim()) {
      setError('Enter both the physical Delivery Note No. and Supplier Invoice No.');
      return;
    }
    if (paymentClassification === 'Split' && (depositNum <= 0 || depositNum >= effectivePayableBeforeDeposit)) {
      setError('For Split Payment, enter a partial deposit greater than 0 and less than the net invoice amount.');
      return;
    }

    const yearStr = receivedDate.slice(0, 4) || todayIso.slice(0, 4);
    const grnId = `GRN-${yearStr}-${String(nextGrnSeq).padStart(3, '0')}`;
    const invId = `PINV-${yearStr}-${String(nextInvSeq).padStart(3, '0')}`;
    const isLocked = operatorRole === 'Manager' && lockImmediately;

    const normalizedLines: GrnLineItem[] = lines.map((l, i) => ({
      ...l,
      productId: l.productId === '__NEW__' ? `P-GRN-${nextGrnSeq}-${i + 1}` : l.productId,
      productName: l.productName.trim(),
    }));

    const grn: GoodsReceivedNote = {
      id: grnId,
      supplierId: activeSupplier.id,
      supplierName: activeSupplier.name,
      deliveryNoteNo: deliveryNoteNo.trim(),
      supplierInvoiceNo: supplierInvoiceNo.trim(),
      receivedDate,
      receivedBy: receivedBy.trim() || actorName,
      verifiedBy: isLocked ? actorName : undefined,
      paymentClassification,
      lines: normalizedLines,
      totalOrderedValue,
      totalAcceptedValue,
      totalVarianceValue,
      depositPaid: depositNum,
      paymentMode: depositNum > 0 ? paymentMode : undefined,
      paymentReference: depositNum > 0 ? paymentRef.trim() : undefined,
      status: isLocked ? 'Verified & Locked' : 'Pending Manager Approval',
      locked: isLocked,
      lockedAt: isLocked ? todayIso : undefined,
      notes: notes.trim() || undefined,
    };

    const invoice: SupplierInvoice = {
      id: invId,
      supplierInvoiceNo: supplierInvoiceNo.trim(),
      grnId,
      supplierId: activeSupplier.id,
      supplierName: activeSupplier.name,
      invoiceDate: receivedDate,
      dueDate: calculatedDueDate,
      paymentClassification,
      totalAmount: invoiceBilledTotal,
      depositPaidOnEntry: depositNum,
      debitCreditAdjustments: varianceDebitAmount,
      installmentsPaid: 0,
      locked: isLocked,
      approvedBy: isLocked ? actorName : undefined,
      notes: notes.trim() || undefined,
    };

    let autoDebitNote: DebitCreditNote | undefined;
    if (autoIssueDebitForVariance && totalVarianceValue > 0) {
      const varLines = normalizedLines.filter(l => l.damagedQty + l.shortQty > 0);
      autoDebitNote = {
        id: `DN-${yearStr}-${String(nextNoteSeq).padStart(3, '0')}`,
        type: 'DEBIT_NOTE',
        supplierId: activeSupplier.id,
        supplierName: activeSupplier.name,
        invoiceId: invId,
        supplierInvoiceNo: supplierInvoiceNo.trim(),
        grnId,
        date: receivedDate,
        reasonCategory: varLines.some(l => l.damagedQty > 0) ? 'Damaged on Arrival' : 'Short Delivery Variance',
        items: varLines.map(l => ({
          productId: l.productId,
          productName: l.productName,
          batchNo: l.batchNo,
          uom: l.uom,
          qty: l.damagedQty + l.shortQty,
          unitCost: l.unitCost,
          lineTotal: (l.damagedQty + l.shortQty) * l.unitCost,
          deductFromStock: false,
        })),
        amount: totalVarianceValue,
        affectInventory: false,
        status: isLocked ? 'Approved & Locked' : 'Pending Manager Approval',
        locked: isLocked,
        createdBy: actorName,
        approvedBy: isLocked ? actorName : undefined,
        notes: `Auto-generated Debit Note from ${grnId} offloading variance.`,
      };
    }

    let immediatePayment: SupplierPayment | undefined;
    if (depositNum > 0) {
      immediatePayment = {
        id: `SPAY-${yearStr}-${String(nextPaySeq).padStart(3, '0')}`,
        supplierId: activeSupplier.id,
        supplierName: activeSupplier.name,
        paymentDate: receivedDate,
        amount: depositNum,
        paymentMode,
        referenceCode: paymentRef.trim() || 'CASH-COD',
        allocationMethod: 'Specific Invoice',
        allocations: [
          {
            invoiceId: invId,
            supplierInvoiceNo: supplierInvoiceNo.trim(),
            allocatedAmount: depositNum,
          },
        ],
        recordedBy: actorName,
        approvedBy: isLocked ? actorName : undefined,
        locked: isLocked,
        notes: `${paymentClassification} payment on delivery ${grnId}.`,
      };
    }

    onSave({ grn, invoice, autoDebitNote, immediatePayment, newSupplier: createdSupplier });
  };

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal wide" style={{ maxWidth: 880 }} role="dialog" aria-modal="true">
        <button className="modal-close" type="button" onClick={onClose}>✕</button>
        <h2>📥 Record Supplier Delivery (GRN) &amp; Invoice Classification</h2>
        <p>Log delivery note, batch &amp; expiry dates, damaged/short variances, and classify as Cash, Credit, or Split Payment.</p>
        {error && <div className="form-error" style={{ marginBottom: 10 }}>{error}</div>}

        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Supplier *</label>
              {suppliers.length > 0 && (
                <select
                  className="form-select"
                  value={supplierId}
                  onChange={e => setSupplierId(e.target.value)}
                  style={{ marginBottom: isCreatingNewSupplier ? 6 : 0 }}
                >
                  {suppliers.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.creditDays}d credit · Limit {formatKsh(s.creditLimit)})
                    </option>
                  ))}
                  <option value="__NEW__">+ Register New Supplier Inline…</option>
                </select>
              )}
              {isCreatingNewSupplier && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: 6 }}>
                  <input
                    className="form-input"
                    value={newSupplierName}
                    onChange={e => setNewSupplierName(e.target.value)}
                    placeholder="Enter Supplier Name (e.g. Ultravetis Ltd)"
                  />
                  <select
                    className="form-select"
                    value={newSupplierCreditDays}
                    onChange={e => setNewSupplierCreditDays(e.target.value)}
                  >
                    <option value="14">14d Credit</option>
                    <option value="30">30d Credit</option>
                    <option value="60">60d Credit</option>
                  </select>
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Physical Delivery Note No. &amp; Supplier Invoice No. *</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: 8 }}>
                <input className="form-input" value={deliveryNoteNo} onChange={e => setDeliveryNoteNo(e.target.value)} placeholder="Delivery Note No." />
                <input className="form-input" value={supplierInvoiceNo} onChange={e => setSupplierInvoiceNo(e.target.value)} placeholder="Supplier Invoice / eTIMS No." />
              </div>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Delivery Date &amp; Receiving Staff</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: 8 }}>
                <input className="form-input" type="date" max={todayIso} value={receivedDate} onChange={e => setReceivedDate(e.target.value)} />
                <input className="form-input" value={receivedBy} onChange={e => setReceivedBy(e.target.value)} placeholder="Receiving clerk name" />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Cash vs. Credit Classification *</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100px, 100%), 1fr))', gap: 6 }}>
                {(['Cash', 'Credit', 'Split'] as const).map(cls => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setPaymentClassification(cls)}
                    style={{
                      padding: '8px 8px',
                      borderRadius: 8,
                      border: paymentClassification === cls ? '1.5px solid #34d399' : '1px solid var(--border)',
                      background: paymentClassification === cls ? 'rgba(52, 211, 153, 0.16)' : 'var(--surface-2)',
                      color: paymentClassification === cls ? '#6ee7b7' : 'var(--text-muted)',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {cls === 'Cash' ? '💵 Cash (COD)' : cls === 'Credit' ? '📝 Credit/Debt' : '⚖️ Split Pay'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* GRN Line Items Builder */}
          <div style={{ marginBottom: 14, padding: 12, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 800 }}>📦 Delivery Line Items (Batch, Expiry, UoM &amp; Variances)</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={addLine}>+ Add Product Line</button>
            </div>

            {lines.map((line, idx) => (
              <div
                key={line.id}
                className="grn-line-grid"
              >
                <div>
                  <label className="form-label" style={{ fontSize: '0.65rem' }}>Product</label>
                  {products.length > 0 && line.productId !== '__NEW__' ? (
                    <select
                      className="form-select"
                      value={line.productId}
                      onChange={e => {
                        if (e.target.value === '__NEW__') {
                          updateLine(idx, { productId: '__NEW__', productName: '' });
                        } else {
                          updateLine(idx, { productId: e.target.value });
                        }
                      }}
                    >
                      {products.map(p => (
                        <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>
                      ))}
                      <option value="__NEW__">+ New Product…</option>
                    </select>
                  ) : (
                    <input
                      className="form-input"
                      value={line.productName}
                      onChange={e => updateLine(idx, { productId: '__NEW__', productName: e.target.value })}
                      placeholder="Product name (e.g. Dairy Meal)"
                    />
                  )}
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.65rem' }}>UoM</label>
                  <select
                    className="form-select"
                    value={line.uom}
                    onChange={e => updateLine(idx, { uom: e.target.value as UnitOfMeasure })}
                  >
                    {UOM_OPTIONS.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.65rem' }}>Batch No.</label>
                  <input
                    className="form-input"
                    value={line.batchNo}
                    onChange={e => updateLine(idx, { batchNo: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.65rem' }}>Expiry Date</label>
                  <input
                    className="form-input"
                    type="date"
                    value={line.expiryDate}
                    onChange={e => updateLine(idx, { expiryDate: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.65rem' }}>Ordered</label>
                  <input
                    className="form-input"
                    type="number"
                    min={1}
                    value={line.orderedQty}
                    onChange={e => updateLine(idx, { orderedQty: Math.max(1, Number(e.target.value) || 1) })}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.65rem', color: '#34d399' }}>Good Qty</label>
                  <input
                    className="form-input"
                    type="number"
                    min={0}
                    max={line.orderedQty}
                    value={line.receivedGoodQty}
                    onChange={e => updateLine(idx, { receivedGoodQty: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.65rem', color: '#f87171' }}>Damaged</label>
                  <input
                    className="form-input"
                    type="number"
                    min={0}
                    value={line.damagedQty}
                    onChange={e => updateLine(idx, { damagedQty: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.65rem' }}>Unit Cost (Ksh)</label>
                  <input
                    className="form-input"
                    type="number"
                    min={1}
                    value={line.unitCost}
                    onChange={e => updateLine(idx, { unitCost: Math.max(1, Number(e.target.value) || 1) })}
                  />
                </div>
              </div>
            ))}

            {totalVarianceValue > 0 && (
              <label className="check-row" style={{ marginTop: 8 }}>
                <input
                  type="checkbox"
                  checked={autoIssueDebitForVariance}
                  onChange={e => setAutoIssueDebitForVariance(e.target.checked)}
                />
                <span style={{ color: '#fcd34d', fontWeight: 700 }}>
                  🛡️ Variance detected ({formatKsh(totalVarianceValue)} damaged/short) — Automatically issue a linked Debit Note so supplier debt only reflects accepted stock.
                </span>
              </label>
            )}
          </div>

          {/* Payment Details for Cash or Split */}
          {(paymentClassification === 'Cash' || paymentClassification === 'Split') && (
            <div className="form-grid" style={{ marginBottom: 12 }}>
              {paymentClassification === 'Split' && (
                <div className="form-group">
                  <label className="form-label">Immediate Deposit Paid (Ksh) *</label>
                  <input
                    className="form-input"
                    type="number"
                    min={1}
                    max={effectivePayableBeforeDeposit - 1}
                    value={depositPaid}
                    onChange={e => setDepositPaid(e.target.value)}
                    placeholder={`e.g. ${Math.round(effectivePayableBeforeDeposit * 0.5)}`}
                  />
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Payment Mode</label>
                <select
                  className="form-select"
                  value={paymentMode}
                  onChange={e => setPaymentMode(e.target.value as SupplierPaymentChannel)}
                >
                  {PAYMENT_CHANNELS.map(ch => <option key={ch} value={ch}>{ch}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Transaction Reference Code</label>
                <input
                  className="form-input"
                  value={paymentRef}
                  onChange={e => setPaymentRef(e.target.value)}
                  placeholder="e.g. SGN82K41Q or EFT-9921"
                />
              </div>
            </div>
          )}

          {exceedsCreditLimit && (
            <div className="summary-note bad" style={{ marginBottom: 12 }}>
              ⚠️ <strong>Credit Limit Warning:</strong> This delivery brings {supplier?.name}&apos;s balance to{' '}
              <strong>{formatKsh(projectedSupplierDebt)}</strong>, exceeding their agreed credit limit of{' '}
              <strong>{formatKsh(supplier?.creditLimit ?? 0)}</strong>.
            </div>
          )}

          <div className="summary-box" style={{ marginBottom: 12 }}>
            <div className="summary-row">
              <span>Accepted Stock Value (+Inventory)</span>
              <strong style={{ color: '#34d399' }}>{formatKsh(totalAcceptedValue)}</strong>
            </div>
            {totalVarianceValue > 0 && (
              <div className="summary-row warn">
                <span>Damaged / Short Delivery Variance</span>
                <strong>{formatKsh(totalVarianceValue)} {autoIssueDebitForVariance ? '(Auto Debit Note)' : ''}</strong>
              </div>
            )}
            <div className="summary-row">
              <span>Immediate Payment / Deposit</span>
              <strong>{formatKsh(depositNum)}</strong>
            </div>
            <div className="summary-row strong">
              <span>Net Credit Balance Added to Supplier Debt (Due {calculatedDueDate})</span>
              <strong style={{ color: creditBalanceAdded > 0 ? '#f87171' : '#34d399' }}>
                {formatKsh(creditBalanceAdded)}
              </strong>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Receiving &amp; Inspection Notes</label>
            <input className="form-input" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Condition of seals, cold-chain temperature, driver name…" />
          </div>

          {operatorRole === 'Manager' && (
            <label className="check-row">
              <input type="checkbox" checked={lockImmediately} onChange={e => setLockImmediately(e.target.checked)} />
              <span>🔒 Approve and Edit-Lock this GRN &amp; Supplier Invoice immediately</span>
            </label>
          )}

          <div className="dialog-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save GRN &amp; Update Stock</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ============================================================================
   MODAL 3: DEBIT NOTE & CREDIT NOTE MODAL
   ============================================================================ */
function DebitCreditNoteModal({
  suppliers,
  invoices,
  products,
  defaultInvoiceId,
  nextSeq,
  todayIso,
  operatorRole,
  actorName,
  onClose,
  onSave,
}: {
  suppliers: SupplierMaster[];
  invoices: SupplierInvoice[];
  products: Product[];
  defaultInvoiceId: string;
  nextSeq: number;
  todayIso: string;
  operatorRole: 'Manager' | 'Receiving Clerk';
  actorName: string;
  onClose: () => void;
  onSave: (note: DebitCreditNote) => void;
}) {
  const [type, setType] = useState<'DEBIT_NOTE' | 'CREDIT_NOTE'>('DEBIT_NOTE');
  const [invoiceId, setInvoiceId] = useState(defaultInvoiceId);
  const [reasonCategory, setReasonCategory] = useState<DebitCreditNote['reasonCategory']>('Expired Batch Return');
  const [supplierCreditNoteRef, setSupplierCreditNoteRef] = useState('');
  const [productId, setProductId] = useState(products[0]?.id ?? 'P001');
  const [batchNo, setBatchNo] = useState('BN-EXP-01');
  const [qty, setQty] = useState('2');
  const [unitCost, setUnitCost] = useState(String(products[0]?.buyPrice ?? 1000));
  const [deductFromStock, setDeductFromStock] = useState(true);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const invoice = invoices.find(i => i.id === invoiceId) ?? invoices[0];
  const supplier = suppliers.find(s => s.id === invoice?.supplierId) ?? suppliers[0];
  const prod = products.find(p => p.id === productId);

  const qtyN = Math.max(1, Number(qty) || 1);
  const costN = Math.max(1, Number(unitCost) || 1);
  const totalAmount = qtyN * costN;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice || !supplier) {
      setError('Record a Supplier Delivery (GRN) or Stock Purchase first so there is an active Supplier Invoice to adjust.');
      return;
    }
    const prefix = type === 'DEBIT_NOTE' ? 'DN' : 'CN';
    const isLocked = operatorRole === 'Manager';

    onSave({
      id: `${prefix}-${todayIso.slice(0, 4)}-${String(nextSeq).padStart(3, '0')}`,
      type,
      supplierId: supplier.id,
      supplierName: supplier.name,
      invoiceId: invoice.id,
      supplierInvoiceNo: invoice.supplierInvoiceNo,
      grnId: invoice.grnId,
      date: todayIso,
      reasonCategory,
      supplierCreditNoteRef: type === 'CREDIT_NOTE' ? (supplierCreditNoteRef.trim() || `SUP-CN-${nextSeq}`) : undefined,
      items: prod
        ? [
            {
              productId: prod.id,
              productName: prod.name,
              batchNo: batchNo.trim() || 'BATCH-RET',
              uom: 'Piece',
              qty: qtyN,
              unitCost: costN,
              lineTotal: totalAmount,
              deductFromStock,
            },
          ]
        : [],
      amount: totalAmount,
      affectInventory: deductFromStock,
      status: isLocked ? 'Approved & Locked' : 'Pending Manager Approval',
      locked: isLocked,
      createdBy: actorName,
      approvedBy: isLocked ? actorName : undefined,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal wide" role="dialog" aria-modal="true">
        <button className="modal-close" type="button" onClick={onClose}>✕</button>
        <h2>🔄 Issue Debit Note / Record Supplier Credit Note</h2>
        <p>Reduce supplier debt for returned expired/damaged goods, invoice overcharges, or supplier volume rebates.</p>
        {error && <div className="form-error" style={{ marginBottom: 10 }}>{error}</div>}

        <form onSubmit={submit}>
          <div className="seg" style={{ marginBottom: 14 }}>
            <button
              type="button"
              className={`seg-btn${type === 'DEBIT_NOTE' ? ' active' : ''}`}
              onClick={() => setType('DEBIT_NOTE')}
            >
              📤 Issue Debit Note (Return / Overcharge)
            </button>
            <button
              type="button"
              className={`seg-btn${type === 'CREDIT_NOTE' ? ' active' : ''}`}
              onClick={() => {
                setType('CREDIT_NOTE');
                setReasonCategory('Supplier Volume Rebate');
                setDeductFromStock(false);
              }}
            >
              📥 Record Supplier Credit Note
            </button>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Target Supplier Invoice *</label>
              <select className="form-select" value={invoiceId} onChange={e => setInvoiceId(e.target.value)}>
                {invoices.map(inv => (
                  <option key={inv.id} value={inv.id}>
                    {inv.supplierInvoiceNo} · {inv.supplierName} (Bal: {formatKsh(computeInvoiceBalance(inv))})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Reason Category *</label>
              <select
                className="form-select"
                value={reasonCategory}
                onChange={e => setReasonCategory(e.target.value as DebitCreditNote['reasonCategory'])}
              >
                <option value="Expired Batch Return">Expired Batch Return</option>
                <option value="Damaged on Arrival">Damaged on Arrival</option>
                <option value="Short Delivery Variance">Short Delivery Variance</option>
                <option value="Invoice Price Overcharge">Invoice Price Overcharge</option>
                <option value="Supplier Volume Rebate">Supplier Volume Rebate</option>
              </select>
            </div>
          </div>

          {type === 'CREDIT_NOTE' && (
            <div className="form-group">
              <label className="form-label">Supplier&apos;s Official Credit Note Reference No.</label>
              <input
                className="form-input"
                value={supplierCreditNoteRef}
                onChange={e => setSupplierCreditNoteRef(e.target.value)}
                placeholder="e.g. NB-CRN-2026-104"
              />
            </div>
          )}

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Product &amp; Batch No.</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: 8 }}>
                <select
                  className="form-select"
                  value={productId}
                  onChange={e => {
                    setProductId(e.target.value);
                    const p = products.find(x => x.id === e.target.value);
                    if (p) setUnitCost(String(p.buyPrice));
                  }}
                >
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.emoji} {p.name} ({p.stock} in stock)</option>
                  ))}
                </select>
                <input className="form-input" value={batchNo} onChange={e => setBatchNo(e.target.value)} placeholder="Batch No." />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Quantity &amp; Unit Cost / Adjustment (Ksh)</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(130px, 100%), 1fr))', gap: 8 }}>
                <input className="form-input" type="number" min={1} value={qty} onChange={e => setQty(e.target.value)} />
                <input className="form-input" type="number" min={1} value={unitCost} onChange={e => setUnitCost(e.target.value)} />
              </div>
            </div>
          </div>

          <label className="check-row">
            <input type="checkbox" checked={deductFromStock} onChange={e => setDeductFromStock(e.target.checked)} />
            <span>
              📉 Physical return from shop shelves — automatically deduct <strong>{qtyN} units</strong> from shop inventory stock AND reduce supplier debt by <strong>{formatKsh(totalAmount)}</strong>
            </span>
          </label>

          <div className="form-group">
            <label className="form-label">Explanation / Return Waybill Notes</label>
            <input className="form-input" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Details of return, overcharge calculation, or rebate…" />
          </div>

          <div className="dialog-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">
              Save {type === 'DEBIT_NOTE' ? 'Debit Note' : 'Credit Note'} (-{formatKsh(totalAmount)})
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ============================================================================
   MODAL 4: SUPPLIER PAYMENT & FIFO / SPECIFIC INVOICE SETTLEMENT MODAL
   ============================================================================ */
function SupplierPaymentModal({
  suppliers,
  invoices,
  defaultSupplierId,
  defaultInvoiceId,
  nextSeq,
  todayIso,
  actorName,
  onClose,
  onSave,
}: {
  suppliers: SupplierMaster[];
  invoices: SupplierInvoice[];
  defaultSupplierId: string;
  defaultInvoiceId?: string;
  nextSeq: number;
  todayIso: string;
  actorName: string;
  onClose: () => void;
  onSave: (payment: SupplierPayment) => void;
}) {
  const [supplierId, setSupplierId] = useState(defaultSupplierId);
  const [allocationMethod, setAllocationMethod] = useState<'Oldest First (FIFO)' | 'Specific Invoice'>(
    defaultInvoiceId ? 'Specific Invoice' : 'Oldest First (FIFO)',
  );
  const [specificInvoiceId, setSpecificInvoiceId] = useState(defaultInvoiceId || '');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<SupplierPaymentChannel>('M-Pesa Paybill');
  const [referenceCode, setReferenceCode] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayIso);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const supplier = suppliers.find(s => s.id === supplierId) ?? suppliers[0];
  const unpaidInvoices = useMemo(
    () =>
      invoices
        .filter(i => i.supplierId === supplier?.id && computeInvoiceBalance(i) > 0)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [invoices, supplier],
  );

  const totalUnpaidForSupplier = unpaidInvoices.reduce((s, i) => s + computeInvoiceBalance(i), 0);
  const amountN = Math.max(0, Number(amount) || 0);

  // Compute live allocation preview
  const allocationsPreview: PaymentAllocation[] = useMemo(() => {
    if (amountN <= 0) return [];
    if (allocationMethod === 'Specific Invoice') {
      const target = unpaidInvoices.find(i => i.id === specificInvoiceId) ?? unpaidInvoices[0];
      if (!target) return [];
      const alloc = Math.min(amountN, computeInvoiceBalance(target));
      return [{ invoiceId: target.id, supplierInvoiceNo: target.supplierInvoiceNo, allocatedAmount: alloc }];
    }
    let rem = amountN;
    const result: PaymentAllocation[] = [];
    for (const inv of unpaidInvoices) {
      if (rem <= 0) break;
      const bal = computeInvoiceBalance(inv);
      const alloc = Math.min(rem, bal);
      if (alloc > 0) {
        result.push({ invoiceId: inv.id, supplierInvoiceNo: inv.supplierInvoiceNo, allocatedAmount: alloc });
        rem -= alloc;
      }
    }
    return result;
  }, [allocationMethod, amountN, specificInvoiceId, unpaidInvoices]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplier) return;
    if (allocationsPreview.length === 0) {
      setError('Enter a valid payment amount for an unpaid supplier invoice.');
      return;
    }
    if (!referenceCode.trim()) {
      setError('Enter the M-Pesa / Bank / Receipt transaction reference code.');
      return;
    }
    const allocatedSum = allocationsPreview.reduce((s, a) => s + a.allocatedAmount, 0);
    onSave({
      id: `SPAY-${(paymentDate || todayIso).slice(0, 4)}-${String(nextSeq).padStart(3, '0')}`,
      supplierId: supplier.id,
      supplierName: supplier.name,
      paymentDate,
      amount: allocatedSum,
      paymentMode,
      referenceCode: referenceCode.trim().toUpperCase(),
      allocationMethod,
      allocations: allocationsPreview,
      recordedBy: actorName,
      approvedBy: actorName,
      locked: true,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal wide" role="dialog" aria-modal="true">
        <button className="modal-close" type="button" onClick={onClose}>✕</button>
        <h2>💸 Supplier Payment &amp; Invoice Settlement</h2>
        <p>Pay full or partial installments against specific invoices or auto-allocate to oldest invoices first (FIFO).</p>
        {error && <div className="form-error" style={{ marginBottom: 10 }}>{error}</div>}

        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Supplier *</label>
              <select
                className="form-select"
                value={supplierId}
                onChange={e => {
                  setSupplierId(e.target.value);
                  setSpecificInvoiceId('');
                }}
              >
                {suppliers.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Allocation Method</label>
              <div className="seg">
                <button
                  type="button"
                  className={`seg-btn${allocationMethod === 'Oldest First (FIFO)' ? ' active' : ''}`}
                  onClick={() => setAllocationMethod('Oldest First (FIFO)')}
                >
                  ⏳ Oldest Invoices First (FIFO)
                </button>
                <button
                  type="button"
                  className={`seg-btn${allocationMethod === 'Specific Invoice' ? ' active' : ''}`}
                  onClick={() => setAllocationMethod('Specific Invoice')}
                >
                  🎯 Specific Invoice
                </button>
              </div>
            </div>
          </div>

          {allocationMethod === 'Specific Invoice' && (
            <div className="form-group">
              <label className="form-label">Select Target Invoice</label>
              <select
                className="form-select"
                value={specificInvoiceId || unpaidInvoices[0]?.id || ''}
                onChange={e => setSpecificInvoiceId(e.target.value)}
              >
                {unpaidInvoices.map(inv => (
                  <option key={inv.id} value={inv.id}>
                    {inv.supplierInvoiceNo} (Due {inv.dueDate}) — Balance: {formatKsh(computeInvoiceBalance(inv))}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">
                Payment Amount (Ksh) · Unpaid Total: {formatKsh(totalUnpaidForSupplier)}
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <input
                  className="form-input"
                  style={{ flex: '1 1 160px' }}
                  type="number"
                  min={1}
                  max={totalUnpaidForSupplier}
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  placeholder="Enter full or partial installment amount"
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setAmount(String(totalUnpaidForSupplier))}
                >
                  Full ({formatKsh(totalUnpaidForSupplier)})
                </button>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Payment Channel &amp; Date</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))', gap: 8 }}>
                <select
                  className="form-select"
                  value={paymentMode}
                  onChange={e => setPaymentMode(e.target.value as SupplierPaymentChannel)}
                >
                  {PAYMENT_CHANNELS.map(ch => <option key={ch} value={ch}>{ch}</option>)}
                </select>
                <input className="form-input" type="date" max={todayIso} value={paymentDate} onChange={e => setPaymentDate(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">M-Pesa / Bank / Cheque Transaction Ref Code *</label>
              <input className="form-input" value={referenceCode} onChange={e => setReferenceCode(e.target.value)} placeholder="e.g. SGP91M40K or KCB-RTGS-8821" />
            </div>
            <div className="form-group">
              <label className="form-label">Settlement Notes</label>
              <input className="form-input" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional remittance note…" />
            </div>
          </div>

          {allocationsPreview.length > 0 && (
            <div className="summary-box" style={{ marginBottom: 12 }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 800, marginBottom: 6 }}>📌 Invoice Allocation Breakdown:</div>
              {allocationsPreview.map(a => (
                <div key={a.invoiceId} className="summary-row">
                  <span>Invoice {a.supplierInvoiceNo}</span>
                  <strong style={{ color: '#34d399' }}>-{formatKsh(a.allocatedAmount)}</strong>
                </div>
              ))}
            </div>
          )}

          <div className="dialog-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">Confirm Payment &amp; Update Ledger</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ============================================================================
   MODAL 5: DOWNLOADABLE & PRINTABLE SUPPLIER STATEMENT MODAL
   ============================================================================ */
function SupplierStatementModal({
  supplier,
  grns,
  invoices,
  notes,
  payments,
  todayIso,
  onClose,
}: {
  supplier: SupplierMaster;
  grns: GoodsReceivedNote[];
  invoices: SupplierInvoice[];
  notes: DebitCreditNote[];
  payments: SupplierPayment[];
  todayIso: string;
  onClose: () => void;
}) {
  // Build chronological ledger events
  const ledgerRows = useMemo(() => {
    type RawEvent = {
      date: string;
      ref: string;
      type: string;
      description: string;
      debitBilled: number; // + increases what we owe supplier
      creditPaid: number; // - reduces what we owe supplier
    };
    const events: RawEvent[] = [];

    if (supplier.openingBalance > 0) {
      events.push({
        date: supplier.createdAt,
        ref: 'OPEN-BAL',
        type: 'Opening Balance',
        description: 'Balance brought forward',
        debitBilled: supplier.openingBalance,
        creditPaid: 0,
      });
    }

    invoices.forEach(inv => {
      events.push({
        date: inv.invoiceDate,
        ref: inv.supplierInvoiceNo,
        type: `Supplier Invoice (${inv.paymentClassification})`,
        description: `Linked to ${inv.grnId} · Due ${inv.dueDate}`,
        debitBilled: inv.totalAmount,
        creditPaid: 0,
      });
    });

    notes.forEach(n => {
      events.push({
        date: n.date,
        ref: n.id,
        type: n.type === 'DEBIT_NOTE' ? 'Debit Note' : 'Credit Note',
        description: `${n.reasonCategory} (Inv: ${n.supplierInvoiceNo})`,
        debitBilled: 0,
        creditPaid: n.amount,
      });
    });

    payments.forEach(p => {
      events.push({
        date: p.paymentDate,
        ref: `${p.id} (${p.referenceCode})`,
        type: `Payment (${p.paymentMode})`,
        description: `Allocated to: ${p.allocations.map(a => a.supplierInvoiceNo).join(', ')}`,
        debitBilled: 0,
        creditPaid: p.amount,
      });
    });

    events.sort((a, b) => a.date.localeCompare(b.date));

    return events.reduce<Array<RawEvent & { runningBalance: number }>>((acc, ev) => {
      const prevBal = acc.length > 0 ? acc[acc.length - 1].runningBalance : 0;
      const nextBal = Math.max(0, prevBal + ev.debitBilled - ev.creditPaid);
      acc.push({ ...ev, runningBalance: nextBal });
      return acc;
    }, []);
  }, [supplier, invoices, notes, payments]);

  const closingBalance = ledgerRows.length > 0 ? ledgerRows[ledgerRows.length - 1].runningBalance : 0;

  const downloadCsv = () => {
    const escapeCsv = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const header = ['Date', 'Reference', 'Transaction Type', 'Description', 'Billed / Debit (Ksh)', 'Paid / Credit (Ksh)', 'Running Balance (Ksh)'];
    const rows = ledgerRows.map(r => [
      escapeCsv(r.date),
      escapeCsv(r.ref),
      escapeCsv(r.type),
      escapeCsv(r.description),
      r.debitBilled,
      r.creditPaid,
      r.runningBalance,
    ]);
    const csv = [header.map(escapeCsv).join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Supplier_Statement_${supplier.name.replace(/\s+/g, '_')}_${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal wide" style={{ maxWidth: 860 }} role="dialog" aria-modal="true">
        <button className="modal-close" type="button" onClick={onClose}>✕</button>
        <h2>📄 Official Supplier Statement of Account · {supplier.name}</h2>
        <p>
          KRA PIN: <strong>{supplier.kraPin}</strong> · Agreed Terms: <strong>{supplier.creditDays} Days</strong> · Credit Limit: <strong>{formatKsh(supplier.creditLimit)}</strong> · Generated: <strong>{todayIso}</strong> ({grns.length} GRNs)
        </p>

        <div className="table-wrap" style={{ marginTop: 12, marginBottom: 14 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Reference</th>
                <th>Type</th>
                <th>Description</th>
                <th>Billed (+)</th>
                <th>Paid / Adjusted (-)</th>
                <th>Running Balance</th>
              </tr>
            </thead>
            <tbody>
              {ledgerRows.map((row, idx) => (
                <tr key={`${row.ref}-${idx}`}>
                  <td data-label="Date" className="mono">{row.date}</td>
                  <td data-label="Reference" className="mono"><strong>{row.ref}</strong></td>
                  <td data-label="Type">{row.type}</td>
                  <td data-label="Description">{row.description}</td>
                  <td data-label="Billed (+)" className="mono">{row.debitBilled > 0 ? formatKsh(row.debitBilled) : '—'}</td>
                  <td data-label="Paid / Adj (-)" className="mono" style={{ color: '#34d399' }}>
                    {row.creditPaid > 0 ? `-${formatKsh(row.creditPaid)}` : '—'}
                  </td>
                  <td data-label="Running Balance" className="mono"><strong>{formatKsh(row.runningBalance)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="summary-box" style={{ marginBottom: 14 }}>
          <div className="summary-row strong">
            <span>Closing Payable Balance Due to {supplier.name}</span>
            <strong style={{ color: closingBalance > 0 ? '#f87171' : '#34d399' }}>
              {formatKsh(closingBalance)}
            </strong>
          </div>
        </div>

        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={onClose}>Close</button>
          <button type="button" className="btn btn-outline" onClick={() => window.print()}>🖨️ Print Statement</button>
          <button type="button" className="btn btn-primary" onClick={downloadCsv}>⬇️ Download Statement (CSV)</button>
        </div>
      </div>
    </div>
  );
}
