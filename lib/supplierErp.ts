/* ============================================================================
   AGRO-CHEMIST ERP: SUPPLIER DEBT, CREDIT & DELIVERY MANAGEMENT (P2P / AP)
   Covers:
   1. Supplier Master Profiles (Tax PINs, Bank/M-Pesa Paybill, Credit Days, Limits)
   2. Individual Delivery Tracking (GRN with Batch, Expiry, UoM & Variances)
   3. Cash vs. Credit vs. Split Payment Classification
   4. Supplier Invoices & Automated Running Debt Ledger with Aging
   5. Debit Notes (Expired/Damaged Returns & Overcharges) & Credit Notes (Rebates)
   6. Full & Partial Installment Payments (FIFO or Specific Invoice Allocation)
   7. Manager Approvals, Edit Locks, Immutable Audit Trail & Executive Reports
   ============================================================================ */

export type UnitOfMeasure =
  | '50kg Bag'
  | '25kg Bag'
  | '10kg Block'
  | 'kg'
  | 'Litre'
  | '500ml Bottle'
  | '100ml Vial'
  | 'Sachet'
  | 'Piece';

export type PaymentClassification = 'Cash' | 'Credit' | 'Split';

export type SupplierPaymentChannel =
  | 'M-Pesa Paybill'
  | 'M-Pesa Till'
  | 'Bank Transfer (RTGS/EFT)'
  | 'Cheque'
  | 'Cash';

export type SupplierMaster = {
  id: string;
  name: string;
  kraPin: string;
  kvmdLicense?: string;
  contactPerson: string;
  phone: string;
  email: string;
  location: string;
  mpesaPaybill?: string;
  mpesaAccount?: string;
  mpesaTill?: string;
  bankName?: string;
  bankBranch?: string;
  bankAccountNo?: string;
  creditDays: number; // e.g., 0, 14, 30, 45, 60, 90
  creditLimit: number; // KSh
  openingBalance: number; // KSh
  status: 'Active' | 'On Hold' | 'Suspended';
  createdAt: string;
};

export type GrnLineItem = {
  id: string;
  productId: string;
  productName: string;
  category: 'Feed' | 'Drugs' | 'Supplements' | 'Equipment';
  uom: UnitOfMeasure;
  batchNo: string;
  expiryDate: string; // YYYY-MM-DD or '' for non-perishable equipment
  orderedQty: number;
  receivedGoodQty: number;
  damagedQty: number;
  shortQty: number; // Math.max(0, orderedQty - receivedGoodQty - damagedQty)
  varianceReason?: string;
  unitCost: number;
  lineTotal: number; // receivedGoodQty * unitCost (or billed total before Debit Note)
};

export type GoodsReceivedNote = {
  id: string; // e.g., GRN-2026-001
  supplierId: string;
  supplierName: string;
  deliveryNoteNo: string;
  supplierInvoiceNo: string;
  receivedDate: string; // YYYY-MM-DD
  receivedBy: string;
  verifiedBy?: string;
  paymentClassification: PaymentClassification;
  lines: GrnLineItem[];
  totalOrderedValue: number;
  totalAcceptedValue: number;
  totalVarianceValue: number;
  depositPaid: number;
  paymentMode?: SupplierPaymentChannel;
  paymentReference?: string;
  status: 'Draft' | 'Pending Manager Approval' | 'Verified & Locked';
  locked: boolean;
  lockedAt?: string;
  notes?: string;
};

export type SupplierInvoice = {
  id: string; // e.g., PINV-2026-001
  supplierInvoiceNo: string; // Physical Supplier Invoice / eTIMS CU No.
  grnId: string;
  supplierId: string;
  supplierName: string;
  invoiceDate: string; // YYYY-MM-DD
  dueDate: string; // Auto-calculated: invoiceDate + creditDays (or invoiceDate if Cash)
  paymentClassification: PaymentClassification;
  totalAmount: number;
  depositPaidOnEntry: number;
  debitCreditAdjustments: number; // Total reduced via Debit/Credit Notes
  installmentsPaid: number; // Cumulative payments allocated after entry
  locked: boolean;
  approvedBy?: string;
  notes?: string;
};

export type NoteLineItem = {
  productId: string;
  productName: string;
  batchNo: string;
  uom: UnitOfMeasure;
  qty: number;
  unitCost: number;
  lineTotal: number;
  deductFromStock: boolean;
};

export type DebitCreditNote = {
  id: string; // DN-2026-001 or CN-2026-001
  type: 'DEBIT_NOTE' | 'CREDIT_NOTE';
  supplierId: string;
  supplierName: string;
  invoiceId: string;
  supplierInvoiceNo: string;
  grnId?: string;
  date: string;
  reasonCategory:
    | 'Expired Batch Return'
    | 'Damaged on Arrival'
    | 'Short Delivery Variance'
    | 'Invoice Price Overcharge'
    | 'Supplier Volume Rebate';
  supplierCreditNoteRef?: string; // Official CN number from supplier (for CREDIT_NOTE)
  items: NoteLineItem[];
  amount: number;
  affectInventory: boolean;
  status: 'Pending Manager Approval' | 'Approved & Locked';
  locked: boolean;
  createdBy: string;
  approvedBy?: string;
  notes?: string;
};

export type PaymentAllocation = {
  invoiceId: string;
  supplierInvoiceNo: string;
  allocatedAmount: number;
};

export type SupplierPayment = {
  id: string; // SPAY-2026-001
  supplierId: string;
  supplierName: string;
  paymentDate: string;
  amount: number;
  paymentMode: SupplierPaymentChannel;
  referenceCode: string;
  allocationMethod: 'Specific Invoice' | 'Oldest First (FIFO)';
  allocations: PaymentAllocation[];
  recordedBy: string;
  approvedBy?: string;
  locked: boolean;
  notes?: string;
};

export type SupplierAuditLog = {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: 'Manager' | 'Receiving Clerk';
  entityType: 'SUPPLIER' | 'GRN' | 'INVOICE' | 'DEBIT_NOTE' | 'CREDIT_NOTE' | 'PAYMENT';
  entityId: string;
  action:
    | 'CREATED'
    | 'APPROVED_AND_LOCKED'
    | 'STOCK_INCREMENTED'
    | 'STOCK_DEDUCTED_RETURN'
    | 'PAYMENT_ALLOCATED'
    | 'CREDIT_LIMIT_ALERT';
  summary: string;
};

export type SupplierErpState = {
  suppliers: SupplierMaster[];
  grns: GoodsReceivedNote[];
  invoices: SupplierInvoice[];
  notes: DebitCreditNote[];
  payments: SupplierPayment[];
  auditLogs: SupplierAuditLog[];
};

const STORAGE_KEY_PREFIX = 'olerai_supplier_erp_v2_';

export function addDaysIso(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2] + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const t1 = new Date(y1, (m1 || 1) - 1, d1 || 1).getTime();
  const t2 = new Date(y2, (m2 || 1) - 1, d2 || 1).getTime();
  return Math.round((t2 - t1) / 86_400_000);
}

export function computeInvoiceBalance(inv: SupplierInvoice): number {
  return Math.max(
    0,
    Math.round(
      inv.totalAmount - inv.depositPaidOnEntry - inv.debitCreditAdjustments - inv.installmentsPaid,
    ),
  );
}

export type InvoiceAgingStatus =
  | 'Paid'
  | 'Current'
  | 'Due Soon (≤7d)'
  | 'Overdue (1–30d)'
  | 'Overdue (31–60d)'
  | 'Critical (60d+)';

export function computeInvoiceAging(inv: SupplierInvoice, todayIso: string): {
  balance: number;
  daysOverdue: number;
  daysUntilDue: number;
  status: InvoiceAgingStatus;
} {
  const balance = computeInvoiceBalance(inv);
  if (balance <= 0) {
    return { balance: 0, daysOverdue: 0, daysUntilDue: 0, status: 'Paid' };
  }
  const diff = daysBetweenIso(inv.dueDate, todayIso); // positive if today > dueDate
  if (diff > 60) {
    return { balance, daysOverdue: diff, daysUntilDue: 0, status: 'Critical (60d+)' };
  }
  if (diff > 30) {
    return { balance, daysOverdue: diff, daysUntilDue: 0, status: 'Overdue (31–60d)' };
  }
  if (diff > 0) {
    return { balance, daysOverdue: diff, daysUntilDue: 0, status: 'Overdue (1–30d)' };
  }
  const untilDue = Math.abs(diff);
  if (untilDue <= 7) {
    return { balance, daysOverdue: 0, daysUntilDue: untilDue, status: 'Due Soon (≤7d)' };
  }
  return { balance, daysOverdue: 0, daysUntilDue: untilDue, status: 'Current' };
}

export function computeSupplierLedgerSummary(
  supplier: SupplierMaster,
  invoices: SupplierInvoice[],
  notes: DebitCreditNote[],
  payments: SupplierPayment[],
  todayIso: string,
) {
  const supInvoices = invoices.filter(i => i.supplierId === supplier.id);
  const supNotes = notes.filter(n => n.supplierId === supplier.id);
  const supPayments = payments.filter(p => p.supplierId === supplier.id);

  const totalPurchases = supInvoices.reduce((s, i) => s + i.totalAmount, 0);
  const cashOnDeliveryTotal = supInvoices
    .filter(i => i.paymentClassification === 'Cash')
    .reduce((s, i) => s + i.depositPaidOnEntry, 0);
  const splitDepositsTotal = supInvoices
    .filter(i => i.paymentClassification === 'Split')
    .reduce((s, i) => s + i.depositPaidOnEntry, 0);
  const creditInvoicedTotal = supInvoices.reduce(
    (s, i) => s + Math.max(0, i.totalAmount - i.debitCreditAdjustments - i.depositPaidOnEntry),
    0,
  );
  const totalInstallmentsPaid = supInvoices.reduce((s, i) => s + i.installmentsPaid, 0);
  const totalNotesAdjusted = supInvoices.reduce((s, i) => s + i.debitCreditAdjustments, 0);

  let currentBucket = 0;
  let bucket1to30 = 0;
  let bucket31to60 = 0;
  let bucket61to90 = 0;
  let bucket90Plus = 0;
  let overdueCount = 0;

  supInvoices.forEach(inv => {
    const { balance, daysOverdue } = computeInvoiceAging(inv, todayIso);
    if (balance <= 0) return;
    if (daysOverdue <= 0) {
      currentBucket += balance;
    } else {
      overdueCount += 1;
      if (daysOverdue <= 30) bucket1to30 += balance;
      else if (daysOverdue <= 60) bucket31to60 += balance;
      else if (daysOverdue <= 90) bucket61to90 += balance;
      else bucket90Plus += balance;
    }
  });

  const runningBalance =
    supplier.openingBalance +
    currentBucket +
    bucket1to30 +
    bucket31to60 +
    bucket61to90 +
    bucket90Plus;

  const overdueBalance = bucket1to30 + bucket31to60 + bucket61to90 + bucket90Plus;
  const creditUtilizationPct =
    supplier.creditLimit > 0 ? Math.round((runningBalance / supplier.creditLimit) * 100) : 0;

  return {
    totalPurchases,
    cashOnDeliveryTotal,
    splitDepositsTotal,
    creditInvoicedTotal,
    totalInstallmentsPaid,
    totalNotesAdjusted,
    runningBalance,
    overdueBalance,
    overdueCount,
    currentBucket,
    bucket1to30,
    bucket31to60,
    bucket61to90,
    bucket90Plus,
    creditUtilizationPct,
    invoiceCount: supInvoices.length,
    noteCount: supNotes.length,
    paymentCount: supPayments.length,
  };
}

export function buildDefaultSupplierErpState(_todayIso?: string): SupplierErpState {
  void _todayIso;
  return {
    suppliers: [],
    grns: [],
    invoices: [],
    notes: [],
    payments: [],
    auditLogs: [],
  };
}

export function loadSupplierErpState(email: string, todayIso: string): SupplierErpState {
  if (typeof window === 'undefined') return buildDefaultSupplierErpState(todayIso);
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${email.toLowerCase()}`);
    if (!raw) return buildDefaultSupplierErpState(todayIso);
    const parsed = JSON.parse(raw) as Partial<SupplierErpState>;
    const fallback = buildDefaultSupplierErpState(todayIso);
    return {
      suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : fallback.suppliers,
      grns: Array.isArray(parsed.grns) ? parsed.grns : fallback.grns,
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : fallback.invoices,
      notes: Array.isArray(parsed.notes) ? parsed.notes : fallback.notes,
      payments: Array.isArray(parsed.payments) ? parsed.payments : fallback.payments,
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : fallback.auditLogs,
    };
  } catch {
    return buildDefaultSupplierErpState(todayIso);
  }
}

export function saveSupplierErpState(email: string, state: SupplierErpState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${email.toLowerCase()}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
