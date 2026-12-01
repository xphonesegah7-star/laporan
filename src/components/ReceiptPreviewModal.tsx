import React, { useEffect, useState } from 'react';
import { FileText, X } from 'lucide-react';
import { BudgetEntry, DOC_TYPE_LABELS } from '../types';
import { formatFileSize, formatRupiah, formatTanggalID } from '../utils/format';
import { getReceiptFile, StoredReceiptFile } from '../utils/receiptStorage';

interface ReceiptPreviewModalProps {
  entry: BudgetEntry | null;
  onClose: () => void;
}

export const ReceiptPreviewModal: React.FC<ReceiptPreviewModalProps> = ({ entry, onClose }) => {
  const [storedFile, setStoredFile] = useState<StoredReceiptFile | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!entry) {
      setStoredFile(null);
      return;
    }
    setLoading(true);
    void getReceiptFile(entry.id).then((res) => {
      if (!cancelled) {
        setStoredFile(res);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [entry]);

  if (!entry) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-receipt-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="min-w-0">
            <h2 id="preview-receipt-title" className="text-base font-semibold text-slate-900 truncate">
              Lampiran {DOC_TYPE_LABELS[entry.docType]} · {entry.vendor}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatTanggalID(entry.transactionDate)} · {entry.receiptNumber || 'Tanpa nomor'} ·{' '}
              <span className="font-mono tabular-nums">{formatRupiah(entry.amount)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 shrink-0"
            aria-label="Tutup pratinjau"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 bg-slate-50 max-h-[75vh] overflow-auto flex flex-col items-center justify-center min-h-[280px]">
          {loading ? (
            <p className="text-sm text-slate-500">Memuat berkas lampiran...</p>
          ) : storedFile && storedFile.type.startsWith('image/') ? (
            <img
              src={storedFile.dataUrl}
              alt={`Lampiran ${entry.vendor}`}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[60vh] object-contain rounded-lg border border-slate-200 bg-white"
            />
          ) : storedFile && storedFile.type === 'application/pdf' ? (
            <iframe
              src={storedFile.dataUrl}
              title={storedFile.name}
              className="w-full h-[60vh] rounded-lg border border-slate-200 bg-white"
            />
          ) : (
            <div className="text-center max-w-md py-6">
              <FileText className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="mt-3 text-sm font-medium text-slate-800">
                {entry.attachmentName || 'Tidak ada berkas gambar'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {entry.attachmentSize > 0
                  ? `Ukuran tercatat: ${formatFileSize(entry.attachmentSize)}. Pratinjau file disimpan di penyimpanan lokal peramban saat diunggah.`
                  : 'Item ini belum memiliki lampiran foto kwitansi atau nota.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
