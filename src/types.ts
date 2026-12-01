import { Timestamp } from 'firebase/firestore';

export type BudgetStatus = 'active' | 'closed';
export type EntryStatus = 'draft' | 'verified' | 'reported';
export type DocType = 'kwitansi' | 'nota' | 'struk' | 'lainnya';
export type PaymentMethod = 'tunai' | 'transfer' | 'kartu' | 'qris';

export const FIELD_LIMITS = {
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  optionalIdPattern: /^$|^[a-zA-Z0-9_-]+$/,
  datePattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  displayNameMax: 100,
  emailMax: 150,
  budgetTitleMax: 120,
  periodMax: 40,
  codeMax: 32,
  notesMax: 500,
  receiptNumberMax: 60,
  vendorMax: 120,
  descriptionMax: 300,
  categoryMax: 60,
  categoryDescriptionMax: 200,
  attachmentNameMax: 160,
  attachmentSizeMax: 50_000_000,
  amountMax: 100_000_000_000,
  reportNumberMax: 40,
  reportTitleMax: 140,
  approverNameMax: 100,
} as const;

export const BUDGET_CATEGORIES = [
  'ATK & Perlengkapan',
  'Konsumsi & Rapat',
  'Transportasi & BBM',
  'Akomodasi & Perjalanan',
  'Operasional & Utilitas',
  'Jasa & Honorarium',
  'Pemeliharaan & Perbaikan',
  'Dokumentasi & Publikasi',
  'Lain-lain',
] as const;

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  kwitansi: 'Kwitansi',
  nota: 'Nota Pengeluaran',
  struk: 'Struk Belanja',
  lainnya: 'Bukti Lainnya',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  tunai: 'Tunai',
  transfer: 'Transfer Bank',
  qris: 'QRIS',
  kartu: 'Kartu Debit/Kredit',
};

export const ENTRY_STATUS_LABELS: Record<EntryStatus, string> = {
  draft: 'Draft Masuk',
  verified: 'Siap Lapor',
  reported: 'Final Laporan',
};

export interface BudgetPlan {
  id: string;
  ownerId: string;
  title: string;
  period: string;
  code: string;
  allocatedAmount: number;
  status: BudgetStatus;
  notes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface BudgetEntry {
  id: string;
  ownerId: string;
  budgetId: string;
  entryStatus: EntryStatus;
  reportId: string;
  docType: DocType;
  receiptNumber: string;
  transactionDate: string;
  vendor: string;
  description: string;
  category: string;
  amount: number;
  paymentMethod: PaymentMethod;
  attachmentName: string;
  attachmentSize: number;
  notes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ReportBatch {
  id: string;
  ownerId: string;
  budgetId: string;
  reportNumber: string;
  title: string;
  period: string;
  preparerName: string;
  approverName: string;
  totalAmount: number;
  itemCount: number;
  status: 'finalized';
  notes: string;
  createdAt: Timestamp | null;
}

export interface BudgetCategory {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type AppView = 'overview' | 'drafts' | 'report' | 'archive';
