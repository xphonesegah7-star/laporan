import React, { useRef, useState } from 'react';
import { FileText, Paperclip, Plus, RotateCcw, Upload, X } from 'lucide-react';
import {
  BUDGET_CATEGORIES,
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
  formatRupiah,
  getTodayIsoDate,
  parseNominalInput,
} from '../utils/format';

export interface DraftSubmitPayload {
  docType: DocType;
  receiptNumber: string;
  transactionDate: string;
  vendor: string;
  description: string;
  category: string;
  amount: number;
  paymentMethod: PaymentMethod;
  notes: string;
  file: File | null;
}

interface QuickDraftFormProps {
  budgetTitle: string;
  categories: string[];
  isBudgetClosed: boolean;
  isSaving: boolean;
  onSubmitDraft: (payload: DraftSubmitPayload) => Promise<void>;
  onOpenCategoryManager?: () => void;
  onClosePanel?: () => void;
}

export const QuickDraftForm: React.FC<QuickDraftFormProps> = ({
  budgetTitle,
  categories,
  isBudgetClosed,
  isSaving,
  onSubmitDraft,
  onOpenCategoryManager,
  onClosePanel,
}) => {
  const [docType, setDocType] = useState<DocType>('kwitansi');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [transactionDate, setTransactionDate] = useState(getTodayIsoDate());
  const [vendor, setVendor] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(categories[0] || BUDGET_CATEGORIES[0]);
  const [nominalText, setNominalText] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('tunai');
  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const vendorInputRef = useRef<HTMLInputElement | null>(null);

  const parsedAmount = parseNominalInput(nominalText);

  const handleFileChange = (file: File | null) => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > FIELD_LIMITS.attachmentSizeMax) {
      setFormError('Ukuran file lampiran maksimal 50 MB.');
      return;
    }
    setFormError('');
    setSelectedFile(file);
    if (file.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const resetForm = (keepBatchContext: boolean) => {
    setReceiptNumber('');
    setVendor('');
    setDescription('');
    setNominalText('');
    setNotes('');
    handleFileChange(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!keepBatchContext) {
      setDocType('kwitansi');
      setTransactionDate(getTodayIsoDate());
      setCategory(categories[0] || BUDGET_CATEGORIES[0]);
      setPaymentMethod('tunai');
    } else {
      vendorInputRef.current?.focus();
    }
  };

  const handleSave = async (keepBatchContext: boolean) => {
    if (isBudgetClosed) {
      setFormError('Pos anggaran ini sudah ditutup dan tidak dapat menerima draft baru.');
      return;
    }

    const cleanVendor = clampString(vendor, FIELD_LIMITS.vendorMax);
    const cleanDescription = clampString(description, FIELD_LIMITS.descriptionMax);
    const cleanDate = transactionDate.trim();

    if (!FIELD_LIMITS.datePattern.test(cleanDate)) {
      setFormError('Tanggal transaksi harus diisi dengan format yang valid.');
      return;
    }
    if (!cleanVendor) {
      setFormError('Nama toko, penerima, atau rekanan wajib diisi.');
      return;
    }
    if (!cleanDescription) {
      setFormError('Uraian pengeluaran wajib diisi.');
      return;
    }
    if (parsedAmount <= 0) {
      setFormError('Nominal pengeluaran harus lebih dari Rp 0.');
      return;
    }

    setFormError('');
    await onSubmitDraft({
      docType,
      receiptNumber: clampString(receiptNumber, FIELD_LIMITS.receiptNumberMax),
      transactionDate: cleanDate,
      vendor: cleanVendor,
      description: cleanDescription,
      category: clampString(category, FIELD_LIMITS.categoryMax),
      amount: parsedAmount,
      paymentMethod,
      notes: clampString(notes, FIELD_LIMITS.notesMax),
      file: selectedFile,
    });

    resetForm(keepBatchContext);
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Input Cepat ke Draft Masuk
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Catat bahan kwitansi atau nota untuk pos <span className="font-medium text-slate-700">{budgetTitle}</span> sebelum disusun ke laporan.
          </p>
        </div>
        {onClosePanel && (
          <button
            type="button"
            onClick={onClosePanel}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="Tutup form input"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {isBudgetClosed ? (
        <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-600">
          Pos anggaran ini berstatus ditutup. Buka pos anggaran aktif atau buat pos baru untuk mencatat draft pengeluaran.
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave(false);
          }}
          className="mt-5 space-y-4"
        >
          {/* Row 1: Jenis Bukti & Tanggal & No Bukti */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-5">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Jenis Bahan Bukti
              </label>
              <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                {(['kwitansi', 'nota', 'struk', 'lainnya'] as DocType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setDocType(type)}
                    className={`px-2 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                      docType === type
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {type === 'nota' ? 'Nota' : type === 'struk' ? 'Struk' : type === 'lainnya' ? 'Lainnya' : 'Kwitansi'}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-3">
              <label htmlFor="draft-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                Tanggal Bukti
              </label>
              <input
                id="draft-date"
                type="date"
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                required
              />
            </div>

            <div className="lg:col-span-4">
              <label htmlFor="draft-receipt-no" className="block text-xs font-medium text-slate-700 mb-1.5">
                No. {DOC_TYPE_LABELS[docType]} (Opsional)
              </label>
              <input
                id="draft-receipt-no"
                type="text"
                maxLength={FIELD_LIMITS.receiptNumberMax}
                value={receiptNumber}
                onChange={(e) => setReceiptNumber(e.target.value)}
                placeholder="Mis. KWT-2026-014"
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>
          </div>

          {/* Row 2: Rekanan, Uraian, Nominal */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4">
              <label htmlFor="draft-vendor" className="block text-xs font-medium text-slate-700 mb-1.5">
                Toko / Penerima / Rekanan
              </label>
              <input
                ref={vendorInputRef}
                id="draft-vendor"
                type="text"
                maxLength={FIELD_LIMITS.vendorMax}
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder="Mis. Toko ATK Jaya / RM Sederhana"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                required
              />
            </div>

            <div className="lg:col-span-5">
              <label htmlFor="draft-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
                Uraian Pengeluaran
              </label>
              <input
                id="draft-desc"
                type="text"
                maxLength={FIELD_LIMITS.descriptionMax}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mis. Pembelian kertas A4 5 rim dan tinta printer"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                required
              />
            </div>

            <div className="lg:col-span-3">
              <label htmlFor="draft-amount" className="block text-xs font-medium text-slate-700 mb-1.5">
                Nominal (Rp)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-500">
                  Rp
                </span>
                <input
                  id="draft-amount"
                  type="text"
                  inputMode="numeric"
                  value={nominalText}
                  onChange={(e) => setNominalText(formatInputRibuan(e.target.value))}
                  placeholder="0"
                  className="w-full h-10 pl-9 pr-3 text-sm font-mono tabular-nums text-right bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  required
                />
              </div>
            </div>
          </div>

          {/* Row 3: Kategori, Metode Bayar, Catatan, Lampiran */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-3">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="draft-category" className="block text-xs font-medium text-slate-700">
                  Kategori Anggaran
                </label>
                {onOpenCategoryManager && (
                  <button
                    type="button"
                    onClick={onOpenCategoryManager}
                    className="text-[11px] font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
                  >
                    Kelola
                  </button>
                )}
              </div>
              <select
                id="draft-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="draft-method" className="block text-xs font-medium text-slate-700 mb-1.5">
                Pembayaran
              </label>
              <select
                id="draft-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              >
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((method) => (
                  <option key={method} value={method}>
                    {PAYMENT_METHOD_LABELS[method]}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3">
              <label htmlFor="draft-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
                Catatan (Opsional)
              </label>
              <input
                id="draft-notes"
                type="text"
                maxLength={FIELD_LIMITS.notesMax}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Mis. Nota asli di map biru"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>

            <div className="lg:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Foto / Scan Kwitansi atau Nota
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf"
                onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                className="hidden"
              />
              {!selectedFile ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-10 px-3 flex items-center justify-center gap-2 text-xs font-medium text-slate-700 bg-slate-50 border border-dashed border-slate-300 rounded-lg hover:bg-slate-100 hover:border-slate-400 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Lampirkan Gambar / PDF</span>
                </button>
              ) : (
                <div className="h-10 px-3 flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2 min-w-0">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt="Pratinjau lampiran"
                        className="w-6 h-6 rounded object-cover shrink-0 border border-slate-200"
                      />
                    ) : (
                      <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <span className="text-xs text-slate-700 truncate">{selectedFile.name}</span>
                    <span className="text-xs font-mono text-slate-400 shrink-0">
                      {formatFileSize(selectedFile.size)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleFileChange(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors shrink-0"
                    aria-label="Hapus lampiran"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {formError && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {formError}
            </p>
          )}

          {/* Footer actions */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Paperclip className="w-3.5 h-3.5 text-slate-400" />
              <span>
                Masuk sebagai <strong className="font-medium text-slate-700">Draft Masuk</strong>
              </span>
              {parsedAmount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {formatRupiah(parsedAmount)}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => resetForm(false)}
                disabled={isSaving}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSave(true)}
                disabled={isSaving}
                className="px-4 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {isSaving ? 'Menyimpan...' : 'Simpan & Tambah Lagi'}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Menyimpan...' : 'Simpan ke Draft'}</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
};
