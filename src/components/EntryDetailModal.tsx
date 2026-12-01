import React from 'react';
import { Copy, Paperclip, Pencil, Trash2, X } from 'lucide-react';
import {
  BudgetEntry,
  DOC_TYPE_LABELS,
  ENTRY_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
} from '../types';
import { formatFileSize, formatRupiah, formatTanggalID } from '../utils/format';

interface EntryDetailModalProps {
  entry: BudgetEntry | null;
  isBudgetActive: boolean;
  onClose: () => void;
  onEdit: (entry: BudgetEntry) => void;
  onDuplicate: (entry: BudgetEntry) => void;
  onDelete: (entry: BudgetEntry) => void;
  onPreviewAttachment: (entry: BudgetEntry) => void;
}

export const EntryDetailModal: React.FC<EntryDetailModalProps> = ({
  entry,
  isBudgetActive,
  onClose,
  onEdit,
  onDuplicate,
  onDelete,
  onPreviewAttachment,
}) => {
  if (!entry) return null;

  const isLocked = entry.entryStatus === 'reported' || !isBudgetActive;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-entry-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">
              {DOC_TYPE_LABELS[entry.docType]} · {ENTRY_STATUS_LABELS[entry.entryStatus]}
            </p>
            <h2 id="detail-entry-title" className="text-base font-semibold text-slate-900 truncate mt-0.5">
              {entry.vendor}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 shrink-0"
            aria-label="Tutup detail"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-sm">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-4">
            <span className="text-xs text-slate-500">Nominal Pengeluaran</span>
            <span className="text-xl font-mono font-bold tabular-nums text-slate-900">
              {formatRupiah(entry.amount)}
            </span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs">
            <div>
              <dt className="text-slate-500">Tanggal Transaksi</dt>
              <dd className="mt-0.5 font-mono text-slate-900">
                {formatTanggalID(entry.transactionDate)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">No. Kwitansi / Nota</dt>
              <dd className="mt-0.5 font-mono text-slate-900">{entry.receiptNumber || '-'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Kategori Anggaran</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{entry.category}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Metode Pembayaran</dt>
              <dd className="mt-0.5 text-slate-900">{PAYMENT_METHOD_LABELS[entry.paymentMethod]}</dd>
            </div>
          </dl>

          <div className="pt-2 border-t border-slate-100">
            <p className="text-xs text-slate-500">Uraian Pengeluaran</p>
            <p className="mt-1 text-sm text-slate-900 leading-relaxed">{entry.description}</p>
          </div>

          {entry.notes && (
            <div>
              <p className="text-xs text-slate-500">Catatan Pemeriksaan</p>
              <p className="mt-1 text-xs text-slate-700 leading-relaxed">{entry.notes}</p>
            </div>
          )}

          {entry.attachmentName && (
            <div>
              <p className="text-xs text-slate-500 mb-1.5">Lampiran Berkas</p>
              <button
                type="button"
                onClick={() => onPreviewAttachment(entry)}
                className="px-3 py-2 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 inline-flex items-center gap-2"
              >
                <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                <span>{entry.attachmentName}</span>
                <span className="font-mono text-slate-400">
                  ({formatFileSize(entry.attachmentSize)})
                </span>
              </button>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isBudgetActive && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDuplicate(entry);
                }}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplikat ke Draft</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!isLocked && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDelete(entry);
                  }}
                  className="px-3 py-2 text-xs font-medium text-red-600 bg-white border border-slate-200 rounded-lg hover:bg-red-50 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(entry);
                  }}
                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Ubah Data</span>
                </button>
              </>
            )}
            {isLocked && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Tutup
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
