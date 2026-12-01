import React, { useEffect, useRef, useState } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import {
  BUDGET_CATEGORIES,
  BudgetEntry,
  DOC_TYPE_LABELS,
  DocType,
  FIELD_LIMITS,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
} from '../types';
import {
  clampString,
  formatFileSize,
  formatInputRibuan,
  parseNominalInput,
} from '../utils/format';

export interface EntryEditPayload {
  docType: DocType;
  receiptNumber: string;
  transactionDate: string;
  vendor: string;
  description: string;
  category: string;
  amount: number;
  paymentMethod: PaymentMethod;
  notes: string;
  newFile: File | null;
  removeAttachment: boolean;
}

interface EntryEditModalProps {
  entry: BudgetEntry | null;
  categories: string[];
  isSaving: boolean;
  onClose: () => void;
  onSave: (entry: BudgetEntry, payload: EntryEditPayload) => Promise<void>;
}

export const EntryEditModal: React.FC<EntryEditModalProps> = ({
  entry,
  categories,
  isSaving,
  onClose,
  onSave,
}) => {
  const [docType, setDocType] = useState<DocType>('kwitansi');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [transactionDate, setTransactionDate] = useState('');
  const [vendor, setVendor] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(BUDGET_CATEGORIES[0]);
  const [nominalText, setNominalText] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('tunai');
  const [notes, setNotes] = useState('');
  const [newFile, setNewFile] = useState<File | null>(null);
  const [removeAttachment, setRemoveAttachment] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (entry) {
      setDocType(entry.docType);
      setReceiptNumber(entry.receiptNumber);
      setTransactionDate(entry.transactionDate);
      setVendor(entry.vendor);
      setDescription(entry.description);
      setCategory(entry.category);
      setNominalText(formatInputRibuan(entry.amount));
      setPaymentMethod(entry.paymentMethod);
      setNotes(entry.notes);
      setNewFile(null);
      setRemoveAttachment(false);
      setError('');
    }
  }, [entry]);

  if (!entry) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseNominalInput(nominalText);
    const cleanVendor = clampString(vendor, FIELD_LIMITS.vendorMax);
    const cleanDesc = clampString(description, FIELD_LIMITS.descriptionMax);

    if (!FIELD_LIMITS.datePattern.test(transactionDate)) {
      setError('Tanggal transaksi tidak valid.');
      return;
    }
    if (!cleanVendor || !cleanDesc) {
      setError('Nama toko/rekanan dan uraian pengeluaran wajib diisi.');
      return;
    }
    if (amount <= 0) {
      setError('Nominal harus lebih besar dari Rp 0.');
      return;
    }

    setError('');
    await onSave(entry, {
      docType,
      receiptNumber: clampString(receiptNumber, FIELD_LIMITS.receiptNumberMax),
      transactionDate,
      vendor: cleanVendor,
      description: cleanDesc,
      category: clampString(category, FIELD_LIMITS.categoryMax),
      amount,
      paymentMethod,
      notes: clampString(notes, FIELD_LIMITS.notesMax),
      newFile,
      removeAttachment,
    });
  };

  const currentAttachmentLabel = newFile
    ? `${newFile.name} (${formatFileSize(newFile.size)})`
    : !removeAttachment && entry.attachmentName
      ? `${entry.attachmentName} (${formatFileSize(entry.attachmentSize)})`
      : '';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-entry-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 id="edit-entry-title" className="text-base font-semibold text-slate-900">
            Ubah Data Draft Bukti
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Jenis Bahan
              </label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as DocType)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
              >
                {(Object.keys(DOC_TYPE_LABELS) as DocType[]).map((t) => (
                  <option key={t} value={t}>
                    {DOC_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Tanggal Bukti
              </label>
              <input
                type="date"
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                No. Kwitansi / Nota
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.receiptNumberMax}
                value={receiptNumber}
                onChange={(e) => setReceiptNumber(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Toko / Penerima / Rekanan
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.vendorMax}
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nominal (Rp)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={nominalText}
                onChange={(e) => setNominalText(formatInputRibuan(e.target.value))}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums text-right bg-white border border-slate-200 rounded-lg text-slate-900"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Uraian Pengeluaran
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.descriptionMax}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Kategori Anggaran
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
              >
                {Array.from(new Set([...categories, ...(category ? [category] : [])])).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Metode Pembayaran
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
              >
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Catatan Pemeriksaan
            </label>
            <textarea
              rows={2}
              maxLength={FIELD_LIMITS.notesMax}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Lampiran Foto / Scan Bukti
            </label>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                if (file) {
                  setNewFile(file);
                  setRemoveAttachment(false);
                }
              }}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{currentAttachmentLabel ? 'Ganti Lampiran' : 'Unggah Lampiran'}</span>
              </button>
              {currentAttachmentLabel && (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                  <FileText className="w-3.5 h-3.5 text-slate-500" />
                  <span className="truncate max-w-[240px]">{currentAttachmentLabel}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setNewFile(null);
                      setRemoveAttachment(true);
                      if (fileRef.current) fileRef.current.value = '';
                    }}
                    className="text-slate-400 hover:text-red-600"
                    aria-label="Hapus lampiran"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              {isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
