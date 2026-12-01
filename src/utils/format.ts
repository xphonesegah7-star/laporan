import {
  BudgetEntry,
  DOC_TYPE_LABELS,
  ENTRY_STATUS_LABELS,
  FIELD_LIMITS,
  PAYMENT_METHOD_LABELS,
} from '../types';

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatTanggalID(isoDate: string): string {
  if (!isoDate || !FIELD_LIMITS.datePattern.test(isoDate)) return isoDate || '-';
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createFirestoreId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12);
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'doc';
  return `${cleanPrefix}_${Date.now().toString(36)}_${rand}`.slice(0, FIELD_LIMITS.idMax);
}

export function clampString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function parseNominalInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(parsed, FIELD_LIMITS.amountMax);
}

export function formatInputRibuan(value: string | number): string {
  const digits = typeof value === 'number' ? String(Math.round(value)) : value.replace(/[^\d]/g, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function exportEntriesToCsv(
  entries: BudgetEntry[],
  filenamePrefix: string,
  budgetTitle: string
): void {
  const headers = [
    'No',
    'Tanggal',
    'Jenis Bukti',
    'No. Kwitansi/Nota',
    'Rekanan / Toko',
    'Uraian Pengeluaran',
    'Kategori',
    'Metode Pembayaran',
    'Nominal (IDR)',
    'Status',
    'Lampiran',
    'Catatan',
  ];

  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = entries.map((item, index) => [
    index + 1,
    item.transactionDate,
    DOC_TYPE_LABELS[item.docType],
    item.receiptNumber || '-',
    item.vendor,
    item.description,
    item.category,
    PAYMENT_METHOD_LABELS[item.paymentMethod],
    item.amount,
    ENTRY_STATUS_LABELS[item.entryStatus],
    item.attachmentName || '-',
    item.notes || '',
  ]);

  const total = entries.reduce((sum, item) => sum + item.amount, 0);
  const summaryRow = ['', '', '', '', '', `Total (${budgetTitle})`, '', '', total, '', '', ''];

  const csvContent =
    '\uFEFF' +
    [headers, ...rows, summaryRow].map((row) => row.map(escapeCell).join(',')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${filenamePrefix.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
