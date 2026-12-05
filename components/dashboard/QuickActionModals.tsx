'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Debt, Product } from './AgroChemistDashboard';
import {
  SMART_PRODUCT_TEMPLATES,
  analyzeProductImageFile,
  mapAgroCategoryToListingCategory,
  rememberSmartProductPrice,
  switchDetectedTemplate,
  type SmartImageDetectionResult,
  type SmartProductTemplate,
} from '@/lib/agroCommerce';

/* ============================================================
   Quick-action dialogs for the Agro-Chemist overview:
   Add stock · Record debt · New eTIMS invoice.
   Each dialog validates its own input and hands a clean, typed
   entry to the parent, which owns the data.
   ============================================================ */

export type StockEntry = {
  productId: string | null;
  newProduct?: {
    name: string;
    category: 'Feed' | 'Drugs' | 'Supplements' | 'Equipment';
    sellPrice: number;
    minStock: number;
    emoji: string;
    publishedOnline?: boolean;
    negotiable?: boolean;
    minNegotiablePrice?: number;
    imageUrl?: string;
    packSize?: string;
    description?: string;
    dosageOrUsage?: string;
    withdrawalPeriod?: string;
    targetSpecies?: string;
    deliveryAvailable?: boolean;
    deliveryFeeKsh?: number;
    bulkMinQty?: number;
    bulkDiscountPct?: number;
  };
  qty: number;
  buyPrice: number;
  sellPrice: number;
  negotiable?: boolean;
  minNegotiablePrice?: number;
  publishedOnline?: boolean;
  imageUrl?: string;
  packSize?: string;
  description?: string;
  dosageOrUsage?: string;
  withdrawalPeriod?: string;
  targetSpecies?: string;
  supplier: string;
  ref: string;
  date: string;
  notes: string;
  // Wholesale Supplier Purchase & Credit Terms
  paymentClassification?: 'Cash' | 'Credit' | 'Split';
  creditDays?: number;
  depositPaid?: number;
  paymentMode?: 'M-Pesa Paybill' | 'M-Pesa Till' | 'Bank Transfer (RTGS/EFT)' | 'Cheque' | 'Cash';
  paymentRef?: string;
  batchNo?: string;
  expiryDate?: string;
};

export type DebtorOption = { id: string; name: string; phone: string };

export type DebtEntry = {
  customerId: string | null; name: string; phone: string; amount: number;
  item: string; date: string; dueDays: number; notify: boolean; notes: string;
};

export type ExpenseEntry = {
  date: string; category: string; desc: string; amount: number; method: string;
};

export type InvoiceLine = { desc: string; qty: number; price: number; taxCode: string; rate: number };

export type InvoiceEntry = {
  customerId: string | null; customerName: string; buyerPhone: string; buyerPin: string; date: string;
  payment: string; transmit: boolean; ref: string; notes: string;
  lines: InvoiceLine[]; subtotal: number; vat: number; total: number;
};

/* ---------- helpers ---------- */
function money(n: number) {
  return 'Ksh ' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function wholeMoney(n: number) {
  return 'Ksh ' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysBetweenToday(iso: string, todayIso: string): number {
  const start = new Date(`${iso}T00:00:00`);
  const end = new Date(`${todayIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 86_400_000));
}

function formatLongDate(iso: string, plusDays = 0) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d + plusDays);
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Accepts 07xx / 01xx / +2547xx / 2547xx and returns "+254 7xx xxx xxx", or null when invalid. */
export function normalisePhone(raw: string): string | null {
  const cleaned = raw.replace(/[^\d+]/g, '');
  const m = cleaned.match(/^(?:\+?254|0)([17]\d{8})$/);
  return m ? `+254 ${m[1].slice(0, 3)} ${m[1].slice(3, 6)} ${m[1].slice(6)}` : null;
}

const KRA_PIN = /^[AP]\d{9}[A-Z]$/i;

const TAX_CLASSES = [
  { code: 'B', label: 'B · Standard 16% VAT', rate: 0.16 },
  { code: 'E', label: 'E · Reduced 8% VAT', rate: 0.08 },
  { code: 'C', label: 'C · Zero-rated 0%', rate: 0 },
  { code: 'A', label: 'A · Exempt', rate: 0 },
];

/* ---------- shared building blocks ---------- */
function ModalShell({ title, subtitle, onClose, children }: {
  title: string; subtitle: string; onClose: () => void; children: React.ReactNode;
}) {
  const titleId = useId();
  return (
    <div className="modal-overlay">
      <div className="modal wide" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <button className="modal-close" type="button" onClick={onClose} aria-label="Close dialog">✕</button>
        <h2 id={titleId}>{title}</h2>
        <p>{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

function FormField({ label, htmlFor, error, hint, optional, children }: {
  label: string; htmlFor: string; error?: string; hint?: string; optional?: boolean; children: React.ReactNode;
}) {
  return (
    <div className={`form-group${error ? ' has-error' : ''}`}>
      <label className="form-label" htmlFor={htmlFor}>
        {label}{optional && <span className="form-optional"> · optional</span>}
      </label>
      {children}
      {error ? <div className="form-error" role="alert">{error}</div> : hint ? <div className="form-hint">{hint}</div> : null}
    </div>
  );
}

function SummaryRow({ label, value, tone }: { label: string; value: React.ReactNode; tone?: 'good' | 'warn' | 'bad' | 'strong' }) {
  return (
    <div className={`summary-row${tone ? ` ${tone}` : ''}`}>
      <span>{label}</span><strong>{value}</strong>
    </div>
  );
}

function DialogActions({ onCancel, submitLabel }: { onCancel: () => void; submitLabel: string }) {
  return (
    <div className="dialog-actions">
      <button className="btn btn-outline" type="button" onClick={onCancel}>Cancel</button>
      <button className="btn btn-primary" type="submit">{submitLabel}</button>
    </div>
  );
}

/* ============================================================
   ADD STOCK / NEW PRODUCT
   ============================================================ */
const CATEGORY_META: { value: Product['category']; label: string; emoji: string }[] = [
  { value: 'Feed', label: '🌾 Feed', emoji: '🌾' },
  { value: 'Drugs', label: '💊 Drugs', emoji: '💊' },
  { value: 'Supplements', label: '🧂 Supplements', emoji: '🧂' },
  { value: 'Equipment', label: '🛠️ Equipment', emoji: '🛠️' },
];

export function AddStockModal({
  products,
  supplierNames = [],
  defaultMode,
  defaultPaymentClassification = 'Cash',
  defaultDeliveryFeeKsh = 150,
  initialProductId,
  initialImageFile,
  onClose,
  onSave,
}: {
  products: Product[];
  supplierNames?: string[];
  defaultMode?: 'existing' | 'new';
  defaultPaymentClassification?: 'Cash' | 'Credit' | 'Split';
  defaultDeliveryFeeKsh?: number;
  initialProductId?: string;
  initialImageFile?: File | null;
  onClose: () => void;
  onSave: (entry: StockEntry) => void;
}) {
  const uid = useId();
  const [today] = useState(todayLocal);
  const suggested = (p: Product) => Math.max(1, p.minStock * 2 - p.stock);
  const urgent = useMemo(
    () => products.filter(p => p.stock <= p.minStock).sort((a, b) => a.stock / Math.max(1, a.minStock) - b.stock / Math.max(1, b.minStock)),
    [products],
  );
  const first = (initialProductId ? products.find(p => p.id === initialProductId) : undefined) ?? urgent[0] ?? products[0];

  const [mode, setMode] = useState<'existing' | 'new'>(defaultMode ?? (products.length > 0 ? 'existing' : 'new'));
  const [productId, setProductId] = useState(first?.id ?? '');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<Product['category']>('Feed');
  const [minStock, setMinStock] = useState('10');
  const [qty, setQty] = useState(mode === 'existing' && first ? String(suggested(first)) : '');
  const [buyPrice, setBuyPrice] = useState(mode === 'existing' && first ? String(first.buyPrice) : '');
  const [sellPrice, setSellPrice] = useState(mode === 'existing' && first ? String(first.sellPrice) : '');
  const [supplier, setSupplier] = useState(mode === 'existing' ? (first?.supplier ?? supplierNames[0] ?? '') : (supplierNames[0] ?? ''));
  const [ref, setRef] = useState('');
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState('');
  // Wholesale Supplier Purchase & Credit Terms state
  const [paymentClassification, setPaymentClassification] = useState<'Cash' | 'Credit' | 'Split'>(defaultPaymentClassification);
  const [creditDays, setCreditDays] = useState('30');
  const [depositPaid, setDepositPaid] = useState('');
  const [paymentMode, setPaymentMode] = useState<'M-Pesa Paybill' | 'M-Pesa Till' | 'Bank Transfer (RTGS/EFT)' | 'Cheque' | 'Cash'>('M-Pesa Paybill');
  const [paymentRef, setPaymentRef] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  // Shop Record Authority & Price Negotiability fields
  const [publishedOnline, setPublishedOnline] = useState<boolean>(
    mode === 'existing' && first ? Boolean(first.publishedOnline) : false,
  );
  const [negotiable, setNegotiable] = useState<boolean>(
    mode === 'existing' && first ? Boolean(first.negotiable) : false,
  );
  const [minNegotiablePrice, setMinNegotiablePrice] = useState<string>(
    mode === 'existing' && first?.minNegotiablePrice ? String(first.minNegotiablePrice) : '',
  );
  const [imageUrl, setImageUrl] = useState<string>(
    mode === 'existing' && first?.imageUrl ? first.imageUrl : '',
  );
  const [packSize, setPackSize] = useState(mode === 'existing' && first?.packSize ? first.packSize : '');
  const [targetSpecies, setTargetSpecies] = useState(
    mode === 'existing' && first?.targetSpecies ? first.targetSpecies : 'All livestock',
  );
  const [dosageOrUsage, setDosageOrUsage] = useState(
    mode === 'existing' && first?.dosageOrUsage ? first.dosageOrUsage : '',
  );
  const [withdrawalPeriod, setWithdrawalPeriod] = useState(
    mode === 'existing' && first?.withdrawalPeriod ? first.withdrawalPeriod : '',
  );
  const [description, setDescription] = useState(
    mode === 'existing' && first?.description ? first.description : '',
  );
  const [deliveryAvailable, setDeliveryAvailable] = useState(true);
  const [deliveryFeeKsh, setDeliveryFeeKsh] = useState(String(defaultDeliveryFeeKsh));
  const [bulkMinQty, setBulkMinQty] = useState('5');
  const [bulkDiscountPct, setBulkDiscountPct] = useState('5');
  const [submitted, setSubmitted] = useState(false);

  // Smart Image Recognition & Price Memory state
  const [detectingImage, setDetectingImage] = useState(Boolean(initialImageFile));
  const [detectedResult, setDetectedResult] = useState<SmartImageDetectionResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sellPriceInputRef = useRef<HTMLInputElement>(null);

  const applyDetectedToForm = (res: SmartImageDetectionResult) => {
    setDetectedResult(res);
    setImageUrl(res.imageUrl);
    setPackSize(res.packSize);
    setTargetSpecies(res.targetSpecies);
    setDosageOrUsage(res.dosageOrUsage);
    setWithdrawalPeriod(res.withdrawalPeriod);
    setDescription(res.description);
    if (!notes.trim()) setNotes(res.description);

    // Check if this item already exists in the shop's current product list
    const existingMatch =
      (res.existingProductId ? products.find(p => p.id === res.existingProductId) : undefined) ??
      products.find(p => p.name.toLowerCase() === res.name.toLowerCase());

    if (existingMatch) {
      setMode('existing');
      setProductId(existingMatch.id);
      setQty(String(suggested(existingMatch)));
      setBuyPrice(String(res.rememberedBuyPrice ?? existingMatch.buyPrice));
      setSellPrice(String(res.rememberedSellPrice ?? existingMatch.sellPrice));
      setSupplier(existingMatch.supplier || res.supplier);
      setPublishedOnline(Boolean(existingMatch.publishedOnline));
      setNegotiable(Boolean(existingMatch.negotiable));
      setMinNegotiablePrice(existingMatch.minNegotiablePrice ? String(existingMatch.minNegotiablePrice) : '');
    } else {
      setMode('new');
      setNewName(res.name);
      setNewCategory(res.agroCategory);
      setMinStock(String(res.minStock));
      setQty(String(res.suggestedQty));
      setSupplier(res.supplier);
      if (res.negotiable !== undefined) setNegotiable(res.negotiable);
      if (res.minNegotiablePrice) setMinNegotiablePrice(String(res.minNegotiablePrice));

      if (res.rememberedPrice && res.rememberedSellPrice) {
        setBuyPrice(String(res.rememberedBuyPrice ?? res.referenceBuyPrice));
        setSellPrice(String(res.rememberedSellPrice));
      } else {
        // System does not have a remembered previous price from this user yet:
        // Pre-fill cost & reference retail price AND focus the selling price input so user can quickly edit/confirm it
        setBuyPrice(String(res.referenceBuyPrice));
        setSellPrice(String(res.referenceSellPrice));
        setTimeout(() => {
          sellPriceInputRef.current?.focus();
          sellPriceInputRef.current?.select();
        }, 80);
      }
    }
  };

  useEffect(() => {
    if (!initialImageFile) return;
    let active = true;
    analyzeProductImageFile(initialImageFile, {
      existingProducts: products,
      preferredRole: 'agro-chemist',
    })
      .then(res => {
        if (!active) return;
        applyDetectedToForm(res);
        setDetectingImage(false);
      })
      .catch(() => {
        if (active) setDetectingImage(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialImageFile]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDetectingImage(true);
    analyzeProductImageFile(file, {
      existingProducts: products,
      preferredRole: 'agro-chemist',
    })
      .then(res => {
        applyDetectedToForm(res);
        setDetectingImage(false);
      })
      .catch(() => {
        setDetectingImage(false);
      });
  };

  const handleSwitchDetectedTemplate = (tpl: SmartProductTemplate) => {
    if (!detectedResult) return;
    const nextRes = switchDetectedTemplate(tpl, detectedResult, products);
    applyDetectedToForm(nextRes);
  };

  const product = mode === 'existing' ? products.find(p => p.id === productId) : undefined;
  const qtyN = Number(qty);
  const priceN = Number(buyPrice);
  const sellN = Number(sellPrice);
  const minStockN = Number(minStock);

  const pick = (id: string) => {
    const p = products.find(x => x.id === id);
    setProductId(id);
    if (p) {
      setQty(String(suggested(p)));
      setBuyPrice(String(p.buyPrice));
      setSellPrice(String(p.sellPrice));
      setSupplier(p.supplier);
      setPublishedOnline(Boolean(p.publishedOnline));
      setNegotiable(Boolean(p.negotiable));
      setMinNegotiablePrice(p.minNegotiablePrice ? String(p.minNegotiablePrice) : '');
      setImageUrl(p.imageUrl ?? '');
      setPackSize(p.packSize ?? '');
      setTargetSpecies(p.targetSpecies ?? 'All livestock');
      setDosageOrUsage(p.dosageOrUsage ?? '');
      setWithdrawalPeriod(p.withdrawalPeriod ?? '');
      setDescription(p.description ?? '');
      setDetectedResult(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const switchMode = (next: 'existing' | 'new') => {
    setMode(next);
    setSubmitted(false);
    if (next === 'existing' && first) {
      pick(first.id);
    } else if (next === 'new') {
      setQty('');
      setBuyPrice('');
      setSellPrice('');
      setSupplier('');
      setPublishedOnline(false);
      setNegotiable(false);
      setMinNegotiablePrice('');
      setImageUrl('');
      setPackSize('');
      setTargetSpecies('All livestock');
      setDosageOrUsage('');
      setWithdrawalPeriod('');
      setDescription('');
      setDetectedResult(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const errors: Record<string, string> = {};
  if (mode === 'existing') {
    if (!product) errors.product = 'Select the product you received.';
  } else {
    if (newName.trim().length < 2) errors.newName = 'Enter the product name.';
    else if (products.some(p => p.name.toLowerCase() === newName.trim().toLowerCase())) {
      errors.newName = 'This product is already in your catalog — switch to "Existing product".';
    }
    if (!Number.isInteger(minStockN) || minStockN < 0) errors.minStock = 'Enter a whole minimum stock alert (0 or more).';
  }
  if (!Number.isInteger(qtyN) || qtyN < 1) errors.qty = 'Enter a whole quantity of at least 1.';
  else if (qtyN > 100000) errors.qty = 'That quantity looks too large — please double-check.';
  if (!(priceN > 0)) errors.buyPrice = 'Enter the unit cost price.';
  if (!(sellN > 0)) errors.sellPrice = 'Enter the unit selling price.';
  if (negotiable && minNegotiablePrice.trim() !== '') {
    const minNegVal = Number(minNegotiablePrice);
    if (!(minNegVal > 0) || (sellN > 0 && minNegVal >= sellN)) {
      errors.sellPrice = 'Minimum negotiable price must be lower than the selling price.';
    }
  }
  if (supplier.trim().length < 2) errors.supplier = 'Enter the supplier name.';
  if (!date) errors.date = 'Select the delivery date.';
  else if (date > today) errors.date = "The delivery date can't be in the future.";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    const minNegNum = negotiable && Number(minNegotiablePrice) > 0 ? Number(minNegotiablePrice) : undefined;
    const catMeta = CATEGORY_META.find(c => c.value === newCategory) ?? CATEGORY_META[0];
    const targetName = mode === 'existing' ? (product?.name ?? '') : newName.trim();
    const targetCat = mode === 'existing' ? (product?.category ?? 'Feed') : newCategory;

    // Persist in Smart Price & Product Memory so next time the price is remembered automatically
    rememberSmartProductPrice({
      imageHash: detectedResult?.imageHash,
      fileNameKey: detectedResult?.fileName,
      name: targetName,
      agroCategory: targetCat,
      farmerCategory: mapAgroCategoryToListingCategory(targetCat),
      emoji: mode === 'existing' ? (product?.emoji ?? '📦') : catMeta.emoji,
      packSize: packSize.trim() || undefined,
      supplier: supplier.trim(),
      targetSpecies: targetSpecies.trim() || undefined,
      dosageOrUsage: dosageOrUsage.trim() || undefined,
      withdrawalPeriod: withdrawalPeriod.trim() || undefined,
      description: description.trim() || notes.trim() || undefined,
      buyPrice: priceN,
      sellPrice: sellN,
      negotiable,
      minNegotiablePrice: minNegNum,
    });

    const totalPurchaseCost = Math.round(qtyN * priceN);
    const rawCreditDays = Number(creditDays);
    const parsedCreditDays =
      creditDays.trim() !== '' && Number.isFinite(rawCreditDays) ? Math.max(0, rawCreditDays) : 30;
    const parsedDeposit =
      paymentClassification === 'Cash'
        ? totalPurchaseCost
        : paymentClassification === 'Split'
          ? Math.min(totalPurchaseCost, Math.max(0, Math.round(Number(depositPaid) || 0)))
          : 0;

    if (mode === 'existing') {
      if (!product) return;
      onSave({
        productId: product.id,
        qty: qtyN,
        buyPrice: priceN,
        sellPrice: sellN,
        negotiable,
        minNegotiablePrice: minNegNum,
        publishedOnline,
        imageUrl: imageUrl || undefined,
        packSize: packSize.trim() || undefined,
        targetSpecies: targetSpecies.trim() || undefined,
        dosageOrUsage: dosageOrUsage.trim() || undefined,
        withdrawalPeriod: withdrawalPeriod.trim() || undefined,
        description: description.trim() || undefined,
        supplier: supplier.trim(),
        ref: ref.trim(),
        date,
        notes: notes.trim(),
        paymentClassification,
        creditDays: parsedCreditDays,
        depositPaid: parsedDeposit,
        paymentMode,
        paymentRef: paymentRef.trim() || undefined,
        batchNo: batchNo.trim() || undefined,
        expiryDate: expiryDate || undefined,
      });
    } else {
      onSave({
        productId: null,
        newProduct: {
          name: newName.trim(),
          category: newCategory,
          sellPrice: sellN,
          minStock: minStockN,
          emoji: catMeta.emoji,
          publishedOnline,
          negotiable,
          minNegotiablePrice: minNegNum,
          imageUrl: imageUrl || undefined,
          packSize: packSize.trim() || undefined,
          targetSpecies: targetSpecies.trim() || undefined,
          dosageOrUsage: dosageOrUsage.trim() || undefined,
          withdrawalPeriod: withdrawalPeriod.trim() || undefined,
          description: description.trim() || notes.trim() || undefined,
          deliveryAvailable,
          deliveryFeeKsh: deliveryAvailable ? Math.max(0, Number(deliveryFeeKsh) || 0) : 0,
          bulkMinQty: Number(bulkMinQty) > 1 ? Number(bulkMinQty) : undefined,
          bulkDiscountPct: Number(bulkDiscountPct) > 0 ? Number(bulkDiscountPct) : undefined,
        },
        qty: qtyN,
        buyPrice: priceN,
        sellPrice: sellN,
        negotiable,
        minNegotiablePrice: minNegNum,
        publishedOnline,
        imageUrl: imageUrl || undefined,
        packSize: packSize.trim() || undefined,
        targetSpecies: targetSpecies.trim() || undefined,
        dosageOrUsage: dosageOrUsage.trim() || undefined,
        withdrawalPeriod: withdrawalPeriod.trim() || undefined,
        description: description.trim() || undefined,
        supplier: supplier.trim(),
        ref: ref.trim(),
        date,
        notes: notes.trim(),
        paymentClassification,
        creditDays: parsedCreditDays,
        depositPaid: parsedDeposit,
        paymentMode,
        paymentRef: paymentRef.trim() || undefined,
        batchNo: batchNo.trim() || undefined,
        expiryDate: expiryDate || undefined,
      });
    }
  };

  const err = (k: string) => (submitted ? errors[k] : undefined);
  const currentStock = mode === 'existing' ? (product?.stock ?? 0) : 0;
  const targetMin = mode === 'existing' ? (product?.minStock ?? 0) : (Number.isInteger(minStockN) ? minStockN : 0);
  const newLevel = Number.isInteger(qtyN) && qtyN > 0 ? currentStock + qtyN : null;
  const effectiveSell = sellN > 0 ? sellN : (product?.sellPrice ?? 0);
  const unitMargin = effectiveSell > 0 && priceN > 0 ? effectiveSell - priceN : null;

  return (
    <ModalShell
      title={mode === 'new' ? '📦 Add New Product & Stock' : '📦 Add Stock'}
      subtitle="Upload a product photo to auto-detect item details & remember previous prices, or enter stock details manually."
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate>
        {/* SMART IMAGE UPLOAD & AUTO-DETECT ENGINE */}
        <div
          style={{
            marginBottom: 16,
            padding: 14,
            borderRadius: 12,
            border: detectedResult
              ? '1.5px solid rgba(52, 211, 153, 0.55)'
              : '1.5px dashed rgba(52, 211, 153, 0.45)',
            background: detectedResult
              ? 'linear-gradient(135deg, rgba(16, 46, 33, 0.85), rgba(13, 28, 22, 0.9))'
              : 'rgba(16, 38, 27, 0.45)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', minWidth: 0 }}>
              {imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imageUrl}
                  alt="Uploaded item"
                  style={{
                    width: 58,
                    height: 58,
                    borderRadius: 10,
                    objectFit: 'cover',
                    border: '2px solid #34d399',
                    flexShrink: 0,
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: 10,
                    background: 'rgba(52, 211, 153, 0.14)',
                    border: '1px solid rgba(52, 211, 153, 0.35)',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: '1.55rem',
                    flexShrink: 0,
                  }}
                >
                  📸
                </div>
              )}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.84rem', fontWeight: 900, color: '#6ee7b7' }}>
                    ✨ Smart Photo Upload · Auto-Detect Product &amp; Price Memory
                  </span>
                  {detectingImage && (
                    <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: 999, background: 'rgba(34, 211, 238, 0.18)', color: '#67e8f9', fontWeight: 800 }}>
                      🔍 Analyzing item photo…
                    </span>
                  )}
                  {detectedResult && !detectingImage && (
                    <span
                      style={{
                        fontSize: '0.68rem',
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: 'rgba(52, 211, 153, 0.2)',
                        color: '#34d399',
                        fontWeight: 800,
                      }}
                    >
                      ✅ {detectedResult.confidencePct}% Match · {detectedResult.agroCategory} ({mapAgroCategoryToListingCategory(detectedResult.agroCategory)} Cluster)
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 3 }}>
                  {detectedResult
                    ? `Auto-detected "${detectedResult.name}" (${detectedResult.packSize}) · Supplier: ${detectedResult.supplier}.`
                    : 'Upload a photo of any feed, medicine, supplement, or equipment — details & remembered prices fill automatically!'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <input
                ref={fileRef}
                id={`${uid}-smart-photo`}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                style={{ display: 'none' }}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => fileRef.current?.click()}
              >
                📷 {imageUrl ? 'Scan Another Photo' : 'Upload Item Photo'}
              </button>
              {imageUrl && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setImageUrl('');
                    setDetectedResult(null);
                    if (fileRef.current) fileRef.current.value = '';
                  }}
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {detectedResult && (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(52, 211, 153, 0.22)' }}>
              {/* Price Memory Status Banner */}
              <div
                style={{
                  padding: '8px 11px',
                  borderRadius: 8,
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  marginBottom: 8,
                  background: detectedResult.rememberedPrice
                    ? 'rgba(52, 211, 153, 0.14)'
                    : 'rgba(251, 191, 36, 0.14)',
                  border: detectedResult.rememberedPrice
                    ? '1px solid rgba(52, 211, 153, 0.38)'
                    : '1px solid rgba(251, 191, 36, 0.45)',
                  color: detectedResult.rememberedPrice ? '#6ee7b7' : '#fcd34d',
                }}
              >
                {detectedResult.rememberedPrice ? (
                  <>
                    🧠 <strong>Remembered Previous Price:</strong> Cost{' '}
                    <strong>{wholeMoney(detectedResult.rememberedBuyPrice ?? priceN)}</strong> · Selling Price{' '}
                    <strong>{wholeMoney(detectedResult.rememberedSellPrice ?? sellN)}</strong>{' '}
                    {detectedResult.matchSource === 'catalog-match'
                      ? '(Matched existing item in your shop catalog — ready to update stock & details!)'
                      : '(Restored from your saved price memory — no manual entry needed!)'}
                  </>
                ) : (
                  <>
                    ✏️ <strong>First Time Seeing This Item:</strong> All product details were auto-filled! Please verify or edit your{' '}
                    <strong>Selling Price ({wholeMoney(sellN || detectedResult.referenceSellPrice)})</strong> below — the system will remember it automatically next time.
                  </>
                )}
              </div>

              {/* Quick 1-click visual template switcher if image had a generic filename */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                  🎯 Detected Item (click to switch if photo is a different item):
                </span>
                {SMART_PRODUCT_TEMPLATES.filter(t => t.farmerCategory !== 'Livestock' && t.farmerCategory !== 'Produce').map(tpl => {
                  const isSelected = detectedResult.templateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSwitchDetectedTemplate(tpl)}
                      style={{
                        fontSize: '0.67rem',
                        padding: '3px 8px',
                        borderRadius: 999,
                        border: isSelected ? '1.5px solid #34d399' : '1px solid var(--border)',
                        background: isSelected ? 'rgba(52, 211, 153, 0.2)' : 'var(--surface)',
                        color: isSelected ? '#6ee7b7' : 'var(--text-muted)',
                        fontWeight: isSelected ? 800 : 600,
                        cursor: 'pointer',
                      }}
                    >
                      {tpl.emoji} {tpl.name.split(' (')[0]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="seg" role="tablist" aria-label="Stock entry mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'existing'}
            className={`seg-btn${mode === 'existing' ? ' active' : ''}`}
            onClick={() => switchMode('existing')}
            disabled={products.length === 0}
          >
            Existing product ({products.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'new'}
            className={`seg-btn${mode === 'new' ? ' active' : ''}`}
            onClick={() => switchMode('new')}
          >
            + New product
          </button>
        </div>

        {mode === 'existing' ? (
          <>
            {urgent.length > 0 && (
              <div className="form-group">
                <div className="form-label">Needs restocking</div>
                <div className="chip-row">
                  {urgent.map(p => (
                    <button key={p.id} type="button" className={`chip${productId === p.id ? ' active' : ''}`} onClick={() => pick(p.id)}>
                      {p.emoji} {p.name} <span className="chip-meta">{p.stock} left</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <FormField label="Product" htmlFor={`${uid}-product`} error={err('product')}>
              <select id={`${uid}-product`} className="form-select" value={productId} onChange={e => pick(e.target.value)} autoFocus>
                {products.map(p => <option key={p.id} value={p.id}>{p.emoji} {p.name} — {p.stock} in stock</option>)}
              </select>
            </FormField>
          </>
        ) : (
          <div className="form-grid">
            <FormField label="Product name" htmlFor={`${uid}-newname`} error={err('newName')}>
              <input id={`${uid}-newname`} className="form-input" type="text" value={newName} onChange={e => setNewName(e.target.value)} placeholder="e.g. Dairy Meal 50kg" autoFocus />
            </FormField>
            <FormField label="Category" htmlFor={`${uid}-newcat`}>
              <select id={`${uid}-newcat`} className="form-select" value={newCategory} onChange={e => setNewCategory(e.target.value as Product['category'])}>
                {CATEGORY_META.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </FormField>
          </div>
        )}

        <div className="form-grid">
          <FormField
            label={mode === 'new' ? 'Opening quantity (units)' : 'Quantity received'}
            htmlFor={`${uid}-qty`}
            error={err('qty')}
            hint={mode === 'existing' && product ? `Suggested: ${suggested(product)} to reach 2× minimum` : undefined}
          >
            <input id={`${uid}-qty`} className="form-input" type="number" inputMode="numeric" min={1} step={1} value={qty} onChange={e => setQty(e.target.value)} placeholder="e.g. 25" />
          </FormField>
          {mode === 'new' ? (
            <FormField label="Minimum stock alert (units)" htmlFor={`${uid}-minstock`} error={err('minStock')} hint="Low-stock alert triggers at or below this">
              <input id={`${uid}-minstock`} className="form-input" type="number" inputMode="numeric" min={0} step={1} value={minStock} onChange={e => setMinStock(e.target.value)} />
            </FormField>
          ) : (
            <FormField label="Supplier" htmlFor={`${uid}-supplier`} error={err('supplier')}>
              <input
                id={`${uid}-supplier`}
                list={`${uid}-supplier-datalist`}
                className="form-input"
                type="text"
                value={supplier}
                onChange={e => setSupplier(e.target.value)}
                placeholder="e.g. Unga Farm Care (EA) Ltd"
              />
            </FormField>
          )}
        </div>

        <div className="form-grid">
          <FormField
            label={detectedResult ? (detectedResult.rememberedPrice ? 'Unit cost price (Ksh) · 🧠 Remembered' : 'Unit cost price (Ksh) · ✏️ Verify/Edit') : 'Unit cost price (Ksh)'}
            htmlFor={`${uid}-price`}
            error={err('buyPrice')}
            hint={product ? `Current cost: ${wholeMoney(product.buyPrice)}` : 'What you paid per unit'}
          >
            <input id={`${uid}-price`} className="form-input" type="number" inputMode="decimal" min={0} step="0.01" value={buyPrice} onChange={e => setBuyPrice(e.target.value)} placeholder="0.00" />
          </FormField>
          <FormField
            label={detectedResult ? (detectedResult.rememberedPrice ? 'Unit selling price (Ksh) · 🧠 Remembered' : 'Unit selling price (Ksh) · ✏️ Edit if needed') : 'Unit selling price (Ksh)'}
            htmlFor={`${uid}-sell`}
            error={err('sellPrice')}
            hint={
              detectedResult && !detectedResult.rememberedPrice
                ? 'New item — edit price if needed (will be remembered next time)'
                : product
                  ? `Current retail: ${wholeMoney(product.sellPrice)}`
                  : 'Retail price per unit'
            }
          >
            <input
              ref={sellPriceInputRef}
              id={`${uid}-sell`}
              className="form-input"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={sellPrice}
              onChange={e => setSellPrice(e.target.value)}
              placeholder="0.00"
              style={
                detectedResult && !detectedResult.rememberedPrice
                  ? { borderColor: '#fbbf24', boxShadow: '0 0 0 2px rgba(251, 191, 36, 0.2)' }
                  : undefined
              }
            />
          </FormField>
        </div>

        <div className="form-grid">
          {mode === 'new' && (
            <FormField label="Supplier" htmlFor={`${uid}-supplier`} error={err('supplier')}>
              <input
                id={`${uid}-supplier`}
                list={`${uid}-supplier-datalist`}
                className="form-input"
                type="text"
                value={supplier}
                onChange={e => setSupplier(e.target.value)}
                placeholder="e.g. Unga Farm Care (EA) Ltd"
              />
            </FormField>
          )}
          <FormField label="Delivery date" htmlFor={`${uid}-date`} error={err('date')}>
            <input id={`${uid}-date`} className="form-input" type="date" max={today} value={date} onChange={e => setDate(e.target.value)} />
          </FormField>
          <FormField label="Supplier invoice / delivery note no." htmlFor={`${uid}-ref`} optional>
            <input id={`${uid}-ref`} className="form-input" type="text" value={ref} onChange={e => setRef(e.target.value)} placeholder="e.g. ETIMS-UG-2026-908" />
          </FormField>
        </div>

        <datalist id={`${uid}-supplier-datalist`}>
          {supplierNames.map(sName => (
            <option key={sName} value={sName} />
          ))}
        </datalist>

        {/* ==================== SUPPLIER PURCHASE & CREDIT TERMS ==================== */}
        <div
          style={{
            marginTop: 14,
            marginBottom: 14,
            padding: 14,
            borderRadius: 12,
            border:
              paymentClassification === 'Credit'
                ? '1.5px solid rgba(239, 68, 68, 0.5)'
                : paymentClassification === 'Split'
                  ? '1.5px solid rgba(251, 191, 36, 0.5)'
                  : '1.5px solid rgba(52, 211, 153, 0.45)',
            background:
              paymentClassification === 'Credit'
                ? 'rgba(239, 68, 68, 0.06)'
                : paymentClassification === 'Split'
                  ? 'rgba(251, 191, 36, 0.06)'
                  : 'rgba(16, 185, 129, 0.06)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 900, color: 'var(--text)' }}>
                🚚 Supplier &amp; How Stock Was Bought (Cash vs. Credit)
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                Record whether these items were paid in Cash on delivery, supplied on Credit (Debt), or bought via Split Payment.
              </div>
            </div>
            {qtyN > 0 && priceN > 0 && (
              <span
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 900,
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--brand-light)',
                }}
              >
                Total Stock Purchase: {wholeMoney(qtyN * priceN)}
              </span>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: 8, marginBottom: 12 }}>
            <button
              type="button"
              onClick={() => setPaymentClassification('Cash')}
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                textAlign: 'left',
                cursor: 'pointer',
                border: paymentClassification === 'Cash' ? '2px solid #34d399' : '1px solid var(--border)',
                background: paymentClassification === 'Cash' ? 'rgba(52, 211, 153, 0.16)' : 'var(--surface)',
              }}
            >
              <div style={{ fontSize: '0.78rem', fontWeight: 900, color: paymentClassification === 'Cash' ? '#34d399' : 'var(--text)' }}>
                💵 Bought on Cash / M-Pesa {paymentClassification === 'Cash' && '✓'}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2 }}>
                Paid supplier in full upon delivery (Ksh 0 debt)
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPaymentClassification('Credit')}
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                textAlign: 'left',
                cursor: 'pointer',
                border: paymentClassification === 'Credit' ? '2px solid #ef4444' : '1px solid var(--border)',
                background: paymentClassification === 'Credit' ? 'rgba(239, 68, 68, 0.16)' : 'var(--surface)',
              }}
            >
              <div style={{ fontSize: '0.78rem', fontWeight: 900, color: paymentClassification === 'Credit' ? '#f87171' : 'var(--text)' }}>
                📝 Supplied on Credit (Debt) {paymentClassification === 'Credit' && '✓'}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2 }}>
                Supplied on credit — payable later to supplier
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setPaymentClassification('Split');
                if (!depositPaid && qtyN > 0 && priceN > 0) {
                  setDepositPaid(String(Math.round((qtyN * priceN) / 2)));
                }
              }}
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                textAlign: 'left',
                cursor: 'pointer',
                border: paymentClassification === 'Split' ? '2px solid #fbbf24' : '1px solid var(--border)',
                background: paymentClassification === 'Split' ? 'rgba(251, 191, 36, 0.16)' : 'var(--surface)',
              }}
            >
              <div style={{ fontSize: '0.78rem', fontWeight: 900, color: paymentClassification === 'Split' ? '#fbbf24' : 'var(--text)' }}>
                ⚖️ Split (Deposit + Credit) {paymentClassification === 'Split' && '✓'}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2 }}>
                Paid partial deposit now · Remaining balance on credit
              </div>
            </button>
          </div>

          <div className="form-grid" style={{ marginBottom: 8 }}>
            {(paymentClassification === 'Cash' || paymentClassification === 'Split') && (
              <>
                <FormField label="Payment Channel Used" htmlFor={`${uid}-paymode`} optional>
                  <select
                    id={`${uid}-paymode`}
                    className="form-select"
                    value={paymentMode}
                    onChange={e => setPaymentMode(e.target.value as typeof paymentMode)}
                  >
                    <option value="M-Pesa Paybill">📱 M-Pesa Paybill</option>
                    <option value="M-Pesa Till">📱 M-Pesa Buy Goods Till</option>
                    <option value="Bank Transfer (RTGS/EFT)">🏦 Bank Transfer (RTGS/EFT)</option>
                    <option value="Cash">💵 Physical Cash</option>
                    <option value="Cheque">🧾 Company Cheque</option>
                  </select>
                </FormField>
                <FormField label="Payment Transaction Ref" htmlFor={`${uid}-payref`} optional>
                  <input
                    id={`${uid}-payref`}
                    className="form-input"
                    type="text"
                    value={paymentRef}
                    onChange={e => setPaymentRef(e.target.value)}
                    placeholder="e.g. QK89P2M1TZ or EFT-9920"
                  />
                </FormField>
              </>
            )}

            {paymentClassification === 'Split' && (
              <FormField
                label="Deposit Paid Now (Ksh)"
                htmlFor={`${uid}-deposit`}
                hint={
                  qtyN > 0 && priceN > 0
                    ? `Remaining supplier credit debt: ${wholeMoney(Math.max(0, qtyN * priceN - (Number(depositPaid) || 0)))}`
                    : 'Amount paid on delivery'
                }
              >
                <input
                  id={`${uid}-deposit`}
                  className="form-input"
                  type="number"
                  min={0}
                  value={depositPaid}
                  onChange={e => setDepositPaid(e.target.value)}
                  placeholder="e.g. 15000"
                />
              </FormField>
            )}

            {(paymentClassification === 'Credit' || paymentClassification === 'Split') && (
              <FormField
                label="Agreed Supplier Credit Period"
                htmlFor={`${uid}-creditdays`}
                hint={date ? `Due date: ${formatLongDate(date, Number(creditDays) || 30)}` : undefined}
              >
                <select
                  id={`${uid}-creditdays`}
                  className="form-select"
                  value={creditDays}
                  onChange={e => setCreditDays(e.target.value)}
                >
                  <option value="14">14 Days Credit</option>
                  <option value="30">30 Days Credit (Net 30)</option>
                  <option value="45">45 Days Credit (Net 45)</option>
                  <option value="60">60 Days Credit (Net 60)</option>
                  <option value="90">90 Days Credit (Net 90)</option>
                </select>
              </FormField>
            )}
          </div>

          <div className="form-grid" style={{ marginBottom: 0 }}>
            <FormField label="Batch / Lot Number" htmlFor={`${uid}-batch`} optional>
              <input
                id={`${uid}-batch`}
                className="form-input"
                type="text"
                value={batchNo}
                onChange={e => setBatchNo(e.target.value)}
                placeholder="e.g. BN-2026-884"
              />
            </FormField>
            <FormField label="Batch Expiry Date" htmlFor={`${uid}-expiry`} optional>
              <input
                id={`${uid}-expiry`}
                className="form-input"
                type="date"
                value={expiryDate}
                onChange={e => setExpiryDate(e.target.value)}
              />
            </FormField>
          </div>
        </div>

        <FormField label="Notes" htmlFor={`${uid}-notes`} optional>
          <textarea id={`${uid}-notes`} className="form-textarea" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Condition on arrival, receiving clerk notes…" />
        </FormField>

        {/* Price Negotiability & Shop vs Marketplace Authority */}
        <div style={{ marginTop: 14, marginBottom: 14, padding: 14, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--surface-2)' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 900, color: 'var(--text)', marginBottom: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <span>🤝 Price Negotiability &amp; Shop Record Authority</span>
            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700 }}>
               Agro-Vet Authority Control
            </span>
          </div>

          <div className="form-grid" style={{ marginBottom: 10 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Pricing Terms</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(130px, 100%), 1fr))', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setNegotiable(false)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: !negotiable ? '1.5px solid #34d399' : '1px solid var(--border)',
                    background: !negotiable ? 'rgba(52, 211, 153, 0.14)' : 'var(--surface)',
                    color: !negotiable ? '#34d399' : 'var(--text-muted)',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  🔒 Fixed Price
                </button>
                <button
                  type="button"
                  onClick={() => setNegotiable(true)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: negotiable ? '1.5px solid #fbbf24' : '1px solid var(--border)',
                    background: negotiable ? 'rgba(251, 191, 36, 0.15)' : 'var(--surface)',
                    color: negotiable ? '#fbbf24' : 'var(--text-muted)',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  🤝 Negotiable
                </button>
              </div>
            </div>

            {negotiable ? (
              <FormField
                label="Minimum Acceptable Price (Ksh)"
                htmlFor={`${uid}-minneg`}
                optional
                hint={priceN > 0 ? `Unit cost is ${wholeMoney(priceN)} — keep floor above cost` : 'Floor price for farmer negotiation'}
              >
                <input
                  id={`${uid}-minneg`}
                  className="form-input"
                  type="number"
                  min={0}
                  step="1"
                  value={minNegotiablePrice}
                  onChange={e => setMinNegotiablePrice(e.target.value)}
                  placeholder={sellN > 0 ? String(Math.max(priceN || 1, Math.round(sellN * 0.9))) : 'e.g. 1800'}
                />
              </FormField>
            ) : (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Pricing Policy</label>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', padding: '8px 10px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  Retail price is fixed at {sellN > 0 ? wholeMoney(sellN) : 'listed price'}. Switch to &ldquo;Negotiable&rdquo; to allow price offers.
                </div>
              </div>
            )}
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Where should this item be visible? (Agro-Vet Authority)</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: 10 }}>
              <button
                type="button"
                onClick={() => setPublishedOnline(false)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  textAlign: 'left',
                  border: !publishedOnline ? '2px solid #60a5fa' : '1px solid var(--border)',
                  background: !publishedOnline ? 'rgba(96, 165, 250, 0.14)' : 'var(--surface)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontSize: '0.78rem', fontWeight: 900, color: !publishedOnline ? '#93c5fd' : 'var(--text)' }}>
                  🏪 Record in My Shop Only {!publishedOnline && '✓'}
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Keep in internal shop inventory, POS &amp; stock records only (Not shown on Farmer Marketplace)
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPublishedOnline(true)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  textAlign: 'left',
                  border: publishedOnline ? '2px solid #34d399' : '1px solid var(--border)',
                  background: publishedOnline ? 'rgba(52, 211, 153, 0.14)' : 'var(--surface)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontSize: '0.78rem', fontWeight: 900, color: publishedOnline ? '#6ee7b7' : 'var(--text)' }}>
                  🌐 Shop Record + Farmer Marketplace {publishedOnline && '✓'}
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Update shop stock records AND authorize online visibility &amp; ordering on Farmer Dashboard
                </div>
              </button>
            </div>
          </div>
        </div>

        {mode === 'new' && publishedOnline && (
          <div style={{ marginTop: 14, marginBottom: 14, padding: 14, borderRadius: 12, border: '1px solid rgba(52, 211, 153, 0.35)', background: 'rgba(16, 38, 27, 0.55)' }}>
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 900, color: '#34d399', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span>🌐 Farmer Marketplace Storefront Details</span>
                <span style={{ fontSize: '0.66rem', padding: '2px 8px', borderRadius: 999, background: 'rgba(52, 211, 153, 0.16)', color: '#6ee7b7' }}>
                  Authorized for Online Sale
                </span>
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 2 }}>
                Add photo, pack size, dosage guide, and delivery details for farmers browsing your online storefront.
              </div>
            </div>

            <div className="form-grid">
              <FormField label="Product Photo (Upload)" htmlFor={`${uid}-photo`} optional>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imageUrl} alt="Product preview" style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--border)' }} />
                  ) : (
                    <div style={{ width: 44, height: 44, borderRadius: 8, background: 'var(--surface-2)', display: 'grid', placeItems: 'center', fontSize: '1.3rem', border: '1px solid var(--border)' }}>
                      {(CATEGORY_META.find(c => c.value === newCategory) ?? CATEGORY_META[0]).emoji}
                    </div>
                  )}
                  <input
                    ref={fileRef}
                    id={`${uid}-photo`}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoChange}
                    style={{ display: 'none' }}
                  />
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => fileRef.current?.click()}>
                    📷 {imageUrl ? 'Change Photo' : 'Upload Photo'}
                  </button>
                  {imageUrl && (
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setImageUrl('')}>
                      Remove
                    </button>
                  )}
                </div>
              </FormField>

              <FormField label="Pack Size / Unit" htmlFor={`${uid}-pack`} optional>
                <input
                  id={`${uid}-pack`}
                  className="form-input"
                  type="text"
                  value={packSize}
                  onChange={e => setPackSize(e.target.value)}
                  placeholder="e.g. 50kg Bag, 100ml Vial, 1L"
                />
              </FormField>
            </div>

            <div className="form-grid">
              <FormField label="Target Livestock" htmlFor={`${uid}-species`} optional>
                <select id={`${uid}-species`} className="form-select" value={targetSpecies} onChange={e => setTargetSpecies(e.target.value)}>
                  <option value="All livestock">All livestock</option>
                  <option value="Cattle">Cattle (Dairy &amp; Beef)</option>
                  <option value="Goats & Sheep">Goats &amp; Sheep</option>
                  <option value="Poultry">Poultry</option>
                  <option value="Pigs">Pigs</option>
                </select>
              </FormField>
              <FormField label="Dosage / Usage Guide" htmlFor={`${uid}-dosage`} optional>
                <input
                  id={`${uid}-dosage`}
                  className="form-input"
                  type="text"
                  value={dosageOrUsage}
                  onChange={e => setDosageOrUsage(e.target.value)}
                  placeholder="e.g. 1ml per 10kg body weight / 2kg per milking"
                />
              </FormField>
            </div>

            <div className="form-grid">
              <FormField label="Withdrawal Period (Milk/Meat)" htmlFor={`${uid}-withdraw`} optional>
                <input
                  id={`${uid}-withdraw`}
                  className="form-input"
                  type="text"
                  value={withdrawalPeriod}
                  onChange={e => setWithdrawalPeriod(e.target.value)}
                  placeholder="e.g. Milk: 72 hrs · Meat: 14 days (or None)"
                />
              </FormField>
              <FormField label="Bulk Discount Offer (Min Qty / % Off)" htmlFor={`${uid}-bulk`} optional>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(130px, 100%), 1fr))', gap: 8 }}>
                  <input
                    id={`${uid}-bulk`}
                    className="form-input"
                    type="number"
                    min={2}
                    value={bulkMinQty}
                    onChange={e => setBulkMinQty(e.target.value)}
                    placeholder="Min qty (e.g. 5)"
                    title="Minimum quantity for bulk discount"
                  />
                  <input
                    className="form-input"
                    type="number"
                    min={0}
                    max={40}
                    value={bulkDiscountPct}
                    onChange={e => setBulkDiscountPct(e.target.value)}
                    placeholder="% Off (e.g. 5)"
                    title="Discount percentage for bulk orders"
                  />
                </div>
              </FormField>
            </div>

            <div className="form-grid">
              <FormField label="Farm Delivery Option" htmlFor={`${uid}-deliv`} optional>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 38, padding: '4px 0', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer' }}>
                  <input
                    id={`${uid}-deliv`}
                    type="checkbox"
                    checked={deliveryAvailable}
                    onChange={e => setDeliveryAvailable(e.target.checked)}
                    style={{ width: 16, height: 16, accentColor: '#34d399' }}
                  />
                  🚚 Offer Boda / Pickup Delivery to Farms
                </label>
              </FormField>
              {deliveryAvailable && (
                <FormField label="Delivery Fee (Ksh)" htmlFor={`${uid}-delivfee`} optional>
                  <input
                    id={`${uid}-delivfee`}
                    className="form-input"
                    type="number"
                    min={0}
                    step={10}
                    value={deliveryFeeKsh}
                    onChange={e => setDeliveryFeeKsh(e.target.value)}
                    placeholder="150"
                  />
                </FormField>
              )}
            </div>

            <FormField label="Marketplace Description for Farmers" htmlFor={`${uid}-desc`} optional>
              <textarea
                id={`${uid}-desc`}
                className="form-textarea"
                rows={2}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Highlight benefits, active ingredients, storage instructions, or why farmers love this product…"
              />
            </FormField>
          </div>
        )}

        {newLevel !== null && (
          <div className="summary-box" aria-live="polite">
            {mode === 'existing' && product && <SummaryRow label="Current stock" value={`${product.stock} units`} />}
            <SummaryRow label={mode === 'new' ? 'Opening stock' : 'Adding'} value={`+ ${qtyN} units`} />
            <SummaryRow label="New stock level" value={`${newLevel} units`} tone={newLevel > targetMin ? 'good' : 'warn'} />
            {priceN > 0 && <SummaryRow label="Purchase cost" value={money(qtyN * priceN)} tone="strong" />}
            {priceN > 0 && (
              <SummaryRow
                label="How stock was bought"
                value={
                  paymentClassification === 'Cash'
                    ? `💵 Paid in full via ${paymentMode} (Ksh 0 owed)`
                    : paymentClassification === 'Credit'
                      ? `📝 Supplied on Credit (${creditDays}d · Owes ${wholeMoney(qtyN * priceN)})`
                      : `⚖️ Split: Paid ${wholeMoney(Number(depositPaid) || 0)} · Credit Owed ${wholeMoney(Math.max(0, qtyN * priceN - (Number(depositPaid) || 0)))}`
                }
                tone={paymentClassification === 'Cash' ? 'good' : 'warn'}
              />
            )}
            {effectiveSell > 0 && <SummaryRow label="Retail value of delivery" value={money(qtyN * effectiveSell)} />}
            {unitMargin !== null && effectiveSell > 0 && (
              <SummaryRow
                label="Margin per unit"
                value={`${wholeMoney(unitMargin)} (${Math.round((unitMargin / effectiveSell) * 100)}%)`}
                tone={unitMargin > 0 ? 'good' : 'bad'}
              />
            )}
            {newLevel <= targetMin && <div className="summary-note warn">At or below the minimum alert threshold of {targetMin} units.</div>}
            {unitMargin !== null && unitMargin <= 0 && <div className="summary-note bad">Cost is at or above the selling price — check your pricing before saving.</div>}
            {mode === 'existing' && product && priceN > 0 && priceN !== product.buyPrice && (
              <div className="summary-note">Cost price will update from {wholeMoney(product.buyPrice)} to {wholeMoney(priceN)}.</div>
            )}
          </div>
        )}

        <DialogActions onCancel={onClose} submitLabel={mode === 'new' ? 'Add product & stock' : 'Save stock entry'} />
      </form>
    </ModalShell>
  );
}

/* ============================================================
   RECORD DEBT
   ============================================================ */
export function RecordDebtModal({ debtors, debts, onClose, onSave }: {
  debtors: DebtorOption[]; debts: Debt[]; onClose: () => void; onSave: (entry: DebtEntry) => void;
}) {
  const uid = useId();
  const [today] = useState(todayLocal);
  const [mode, setMode] = useState<'existing' | 'new'>(debtors.length > 0 ? 'existing' : 'new');
  const [customerId, setCustomerId] = useState(debtors[0]?.id ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [item, setItem] = useState('');
  const [date, setDate] = useState(today);
  const [dueDays, setDueDays] = useState(14);
  const [notify, setNotify] = useState(true);
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const amountN = Number(amount);
  const selected = debtors.find(d => d.id === customerId);
  const customerOpenDebts = mode === 'existing' ? debts.filter(d => d.customerId === customerId) : [];
  const existingDebt = customerOpenDebts[0];
  const existingDebtTotal = customerOpenDebts.reduce((sum, d) => sum + d.amount, 0);
  const existingDebtAgeDays = customerOpenDebts.reduce(
    (maxAge, d) => Math.max(maxAge, daysBetweenToday(d.since, today)),
    0,
  );
  const normalisedPhone = normalisePhone(phone);

  const errors: Record<string, string> = {};
  if (mode === 'existing') {
    if (!selected) errors.customer = 'Select the farmer who owes you.';
  } else {
    if (name.trim().length < 2) errors.name = "Enter the farmer's full name.";
    if (!normalisedPhone) errors.phone = 'Enter a valid Kenyan number, e.g. 0712 345 678 or +254 712 345 678.';
    else if (debtors.some(d => d.phone === normalisedPhone)) errors.phone = 'A farmer with this number already exists — choose them from the list instead.';
  }
  if (!(amountN > 0)) errors.amount = 'Enter the amount owed.';
  else if (amountN > 5_000_000) errors.amount = 'That amount looks too large — please double-check.';
  if (item.trim().length < 3) errors.item = 'Describe what was sold on credit.';
  if (!date) errors.date = 'Select the date of the credit sale.';
  else if (date > today) errors.date = "The date can't be in the future.";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    onSave({
      customerId: mode === 'existing' ? customerId : null,
      name: mode === 'existing' ? (selected?.name ?? '') : name.trim(),
      phone: mode === 'existing' ? (selected?.phone ?? '') : (normalisedPhone ?? ''),
      amount: amountN, item: item.trim(), date, dueDays, notify, notes: notes.trim(),
    });
  };

  const err = (k: string) => (submitted ? errors[k] : undefined);
  const dueLabel = date ? formatLongDate(date, dueDays) : '—';

  return (
    <ModalShell title="💸 Record Debt" subtitle="Log goods sold on credit so you can track and collect what each farmer owes." onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="seg" role="tablist" aria-label="Farmer type">
          <button type="button" role="tab" aria-selected={mode === 'existing'} className={`seg-btn${mode === 'existing' ? ' active' : ''}`} onClick={() => setMode('existing')} disabled={debtors.length === 0}>Existing farmer</button>
          <button type="button" role="tab" aria-selected={mode === 'new'} className={`seg-btn${mode === 'new' ? ' active' : ''}`} onClick={() => setMode('new')}>New farmer</button>
        </div>

        {mode === 'existing' ? (
          <FormField label="Farmer" htmlFor={`${uid}-customer`} error={err('customer')}>
            <select id={`${uid}-customer`} className="form-select" value={customerId} onChange={e => setCustomerId(e.target.value)} autoFocus>
              {debtors.map(d => <option key={d.id} value={d.id}>👤 {d.name} · {d.phone}</option>)}
            </select>
          </FormField>
        ) : (
          <div className="form-grid">
            <FormField label="Full name" htmlFor={`${uid}-name`} error={err('name')}>
              <input id={`${uid}-name`} className="form-input" type="text" value={name} onChange={e => setName(e.target.value)} autoComplete="off" autoFocus />
            </FormField>
            <FormField label="Phone number" htmlFor={`${uid}-phone`} error={err('phone')} hint="Used for payment reminders">
              <input id={`${uid}-phone`} className="form-input" type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="0712 345 678" autoComplete="off" />
            </FormField>
          </div>
        )}

        {existingDebt && (
          <div className={`summary-note ${existingDebtAgeDays > 14 ? 'bad' : 'warn'}`} style={{ marginBottom: 16 }}>
            {existingDebt.name} already owes {wholeMoney(existingDebtTotal)} (oldest balance {existingDebtAgeDays} day{existingDebtAgeDays === 1 ? '' : 's'} old).
            {existingDebtAgeDays > 14 && ' This debt is overdue — consider collecting before extending more credit.'}
          </div>
        )}

        <div className="form-grid">
          <FormField label="Amount owed (Ksh)" htmlFor={`${uid}-amount`} error={err('amount')}>
            <input id={`${uid}-amount`} className="form-input" type="number" inputMode="decimal" min={0} step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" />
          </FormField>
          <FormField label="Date of credit sale" htmlFor={`${uid}-date`} error={err('date')}>
            <input id={`${uid}-date`} className="form-input" type="date" max={today} value={date} onChange={e => setDate(e.target.value)} />
          </FormField>
        </div>

        <FormField label="Items sold on credit" htmlFor={`${uid}-item`} error={err('item')}>
          <input id={`${uid}-item`} className="form-input" type="text" value={item} onChange={e => setItem(e.target.value)} placeholder="e.g. 4x Dairy Meal 50kg" />
        </FormField>

        <div className="form-group">
          <div className="form-label">Repayment due in</div>
          <div className="chip-row">
            {[7, 14, 30, 60].map(d => (
              <button key={d} type="button" className={`chip${dueDays === d ? ' active' : ''}`} aria-pressed={dueDays === d} onClick={() => setDueDays(d)}>{d} days</button>
            ))}
          </div>
          <div className="form-hint">Due date: {dueLabel}</div>
        </div>

        <FormField label="Notes" htmlFor={`${uid}-notes`} optional>
          <textarea id={`${uid}-notes`} className="form-textarea" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Agreed repayment plan, guarantor, harvest/milk-payment date…" />
        </FormField>

        <label className="check-row">
          <input type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} />
          <span>Send the farmer an SMS confirming this debt and the due date</span>
        </label>

        {amountN > 0 && (
          <div className="summary-box" aria-live="polite">
            {existingDebt && <SummaryRow label="Current balance" value={wholeMoney(existingDebtTotal)} />}
            <SummaryRow label="This debt" value={`+ ${money(amountN)}`} />
            <SummaryRow label="Total owed after saving" value={money(amountN + existingDebtTotal)} tone="bad" />
            <SummaryRow label="Repayment due" value={dueLabel} />
          </div>
        )}

        <DialogActions onCancel={onClose} submitLabel="Record debt" />
      </form>
    </ModalShell>
  );
}

/* ============================================================
   NEW eTIMS INVOICE
   ============================================================ */
type LineDraft = { key: number; desc: string; qty: string; price: string; taxCode: string };

export function InvoiceModal({ products, buyers, nextNumber, onClose, onSave }: {
  products: Product[]; buyers: DebtorOption[]; nextNumber: string; onClose: () => void; onSave: (entry: InvoiceEntry) => void;
}) {
  const uid = useId();
  const keyRef = useRef(1);
  const [today] = useState(todayLocal);
  const [customerId, setCustomerId] = useState('walkin');
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerPin, setBuyerPin] = useState('');
  const [date, setDate] = useState(today);
  const [payment, setPayment] = useState('M-Pesa');
  const [ref, setRef] = useState('');
  const [notes, setNotes] = useState('');
  const transmit = false;
  const [lines, setLines] = useState<LineDraft[]>([{ key: 0, desc: '', qty: '1', price: '', taxCode: 'B' }]);
  const [submitted, setSubmitted] = useState(false);

  const buyer = buyers.find(b => b.id === customerId);
  const normalisedBuyerPhone = normalisePhone(buyerPhone);
  const isBlank = (l: LineDraft) => l.desc.trim() === '' && l.price.trim() === '';
  const filled = lines.filter(l => !isBlank(l));

  const lineError = (l: LineDraft) => {
    if (l.desc.trim().length < 2) return 'Describe the item.';
    const q = Number(l.qty);
    if (!Number.isInteger(q) || q < 1) return 'Quantity must be a whole number ≥ 1.';
    if (!(Number(l.price) > 0)) return 'Enter the unit price (excluding VAT).';
    return '';
  };

  const updateLine = (key: number, patch: Partial<LineDraft>) => setLines(ls => ls.map(l => (l.key === key ? { ...l, ...patch } : l)));

  const onDescChange = (key: number, value: string) => {
    const match = products.find(p => p.name.toLowerCase() === value.trim().toLowerCase());
    setLines(ls => ls.map(l => (l.key === key ? { ...l, desc: value, price: l.price.trim() === '' && match ? String(match.sellPrice) : l.price } : l)));
  };

  const addLine = () => {
    if (lines.length >= 15) return;
    const key = keyRef.current++;
    setLines(ls => [...ls, { key, desc: '', qty: '1', price: '', taxCode: 'B' }]);
  };
  const removeLine = (key: number) => setLines(ls => (ls.length === 1 ? [{ ...ls[0], desc: '', qty: '1', price: '' }] : ls.filter(l => l.key !== key)));

  const computed = filled.filter(l => lineError(l) === '').map(l => {
    const tax = TAX_CLASSES.find(t => t.code === l.taxCode) ?? TAX_CLASSES[0];
    const qty = Number(l.qty);
    const price = Number(l.price);
    const net = qty * price;
    return { desc: l.desc.trim(), qty, price, taxCode: tax.code, rate: tax.rate, net, vat: net * tax.rate };
  });
  const subtotal = computed.reduce((a, l) => a + l.net, 0);
  const vat = computed.reduce((a, l) => a + l.vat, 0);
  const total = subtotal + vat;

  const errors: Record<string, string> = {};
  if (filled.length === 0) errors.lines = 'Add at least one invoice line.';
  else if (filled.some(l => lineError(l) !== '')) errors.lines = 'Complete or remove the highlighted lines.';
  if (customerId === 'other' && buyerName.trim().length < 2) errors.buyer = "Enter the buyer's name.";
  if (customerId === 'other' && buyerPhone.trim() !== '' && !normalisedBuyerPhone) {
    errors.phone = 'Enter a valid Kenyan phone number, e.g. 0712 345 678.';
  }
  if (buyerPin.trim() !== '' && !KRA_PIN.test(buyerPin.trim())) errors.pin = 'KRA PIN format is a letter, 9 digits and a letter, e.g. A012345678Z.';
  if (payment === 'Credit' && !buyer && !(customerId === 'other' && buyerName.trim().length >= 2 && normalisedBuyerPhone)) {
    errors.payment = 'Credit invoices need a registered farmer or a new buyer with a valid phone number so the debt can be tracked.';
  }
  if (!date) errors.date = 'Select the invoice date.';
  else if (date > today) errors.date = "The invoice date can't be in the future.";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    onSave({
      customerId: buyer ? buyer.id : null,
      customerName: buyer ? buyer.name : buyerName.trim() || 'Walk-in',
      buyerPhone: buyer ? buyer.phone : (normalisedBuyerPhone ?? ''),
      buyerPin: buyerPin.trim().toUpperCase(), date, payment, transmit, ref: ref.trim(), notes: notes.trim(),
      lines: computed.map(l => ({ desc: l.desc, qty: l.qty, price: l.price, taxCode: l.taxCode, rate: l.rate })),
      subtotal, vat, total,
    });
  };

  const err = (k: string) => (submitted ? errors[k] : undefined);

  return (
    <ModalShell title="🧾 New eTIMS Invoice" subtitle={`Issue a KRA tax invoice manually · Invoice no. ${nextNumber}`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="form-grid">
          <FormField label="Buyer" htmlFor={`${uid}-buyer`} error={err('buyer')}>
            <select id={`${uid}-buyer`} className="form-select" value={customerId} onChange={e => setCustomerId(e.target.value)} autoFocus>
              <option value="walkin">🚶 Walk-in customer</option>
              {buyers.map(b => <option key={b.id} value={b.id}>👤 {b.name}</option>)}
              <option value="other">✍️ New / other buyer</option>
            </select>
          </FormField>
          <FormField label="Buyer KRA PIN" htmlFor={`${uid}-pin`} error={err('pin')} optional hint="Required by KRA for business buyers">
            <input id={`${uid}-pin`} className="form-input mono" type="text" value={buyerPin} onChange={e => setBuyerPin(e.target.value.toUpperCase())} placeholder="A012345678Z" maxLength={11} autoComplete="off" />
          </FormField>
        </div>

        {customerId === 'other' && (
          <div className="form-grid">
            <FormField label="Buyer name" htmlFor={`${uid}-bname`} error={err('buyer')}>
              <input id={`${uid}-bname`} className="form-input" type="text" value={buyerName} onChange={e => setBuyerName(e.target.value)} placeholder="e.g. James Kiprop" />
            </FormField>
            <FormField label="Buyer phone" htmlFor={`${uid}-bphone`} error={err('phone')} optional={payment !== 'Credit'} hint={payment === 'Credit' ? 'Required for credit invoices' : 'Saves buyer to your farmer network'}>
              <input id={`${uid}-bphone`} className="form-input" type="tel" value={buyerPhone} onChange={e => setBuyerPhone(e.target.value)} placeholder="0712 345 678" />
            </FormField>
          </div>
        )}

        <div className="form-grid">
          <FormField label="Invoice date" htmlFor={`${uid}-date`} error={err('date')}>
            <input id={`${uid}-date`} className="form-input" type="date" max={today} value={date} onChange={e => setDate(e.target.value)} />
          </FormField>
          <FormField label="Payment method" htmlFor={`${uid}-pay`} error={err('payment')}>
            <select id={`${uid}-pay`} className="form-select" value={payment} onChange={e => setPayment(e.target.value)}>
              <option value="M-Pesa">📱 M-Pesa</option>
              <option value="Cash">💵 Cash</option>
              <option value="Bank Transfer">🏦 Bank Transfer</option>
              <option value="Credit">📝 Credit (Debt)</option>
            </select>
          </FormField>
        </div>

        <div className="form-group">
          <div className="form-label">Invoice lines</div>
          <datalist id={`${uid}-catalog`}>
            {products.map(p => <option key={p.id} value={p.name} />)}
          </datalist>
          <div className="invoice-lines">
            <div className="invoice-line invoice-line-head" aria-hidden="true">
              <span>Description</span><span>Qty</span><span>Unit price</span><span>Tax class</span><span />
            </div>
            {lines.map((l, i) => {
              const e = submitted && !isBlank(l) ? lineError(l) : '';
              return (
                <div key={l.key} className={`invoice-line${e ? ' invalid' : ''}`}>
                  <input className="form-input" type="text" list={`${uid}-catalog`} value={l.desc} onChange={ev => onDescChange(l.key, ev.target.value)} placeholder="Item or service" aria-label={`Line ${i + 1} description`} />
                  <input className="form-input" type="number" inputMode="numeric" min={1} step={1} value={l.qty} onChange={ev => updateLine(l.key, { qty: ev.target.value })} placeholder="Qty" aria-label={`Line ${i + 1} quantity`} />
                  <input className="form-input" type="number" inputMode="decimal" min={0} step="0.01" value={l.price} onChange={ev => updateLine(l.key, { price: ev.target.value })} placeholder="0.00" aria-label={`Line ${i + 1} unit price`} />
                  <select className="form-select" value={l.taxCode} onChange={ev => updateLine(l.key, { taxCode: ev.target.value })} aria-label={`Line ${i + 1} tax class`}>
                    {TAX_CLASSES.map(t => <option key={t.code} value={t.code}>{t.label}</option>)}
                  </select>
                  <button type="button" className="pos-remove" onClick={() => removeLine(l.key)} aria-label={`Remove line ${i + 1}`}>✕</button>
                  {e && <div className="form-error invoice-line-error" role="alert">{e}</div>}
                </div>
              );
            })}
          </div>
          <div className="invoice-lines-foot">
            <button type="button" className="btn btn-outline btn-sm" onClick={addLine} disabled={lines.length >= 15}>+ Add line</button>
            <span className="form-hint">Prices exclude VAT. Confirm each item&apos;s tax class with KRA before issuing.</span>
          </div>
          {err('lines') && <div className="form-error" role="alert">{err('lines')}</div>}
        </div>

        <FormField label="PO / reference no." htmlFor={`${uid}-ref`} optional>
          <input id={`${uid}-ref`} className="form-input" type="text" value={ref} onChange={e => setRef(e.target.value)} />
        </FormField>
        <FormField label="Notes to appear on invoice" htmlFor={`${uid}-notes`} optional>
          <textarea id={`${uid}-notes`} className="form-textarea" value={notes} onChange={e => setNotes(e.target.value)} />
        </FormField>

        <div className="etims-box">
          <span style={{ fontSize: '1.3rem', flexShrink: 0 }}>🧾</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: '0.85rem' }}>Transmit to KRA eTIMS now</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>KRA eTIMS is not connected. This invoice will be saved as pending.</div>
          </div>
          <button type="button" role="switch" aria-checked={false} aria-label="Transmit to KRA eTIMS now" className="switch" disabled title="KRA eTIMS integration is not configured" />
        </div>

        <div className="summary-box" aria-live="polite">
          <SummaryRow label="Subtotal (excl. VAT)" value={money(subtotal)} />
          <SummaryRow label="VAT" value={money(vat)} />
          <SummaryRow label="Invoice total" value={money(total)} tone="strong" />
        </div>

        <DialogActions onCancel={onClose} submitLabel="Save invoice as pending" />
      </form>
    </ModalShell>
  );
}
