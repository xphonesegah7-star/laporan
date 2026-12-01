import React, { useState } from 'react';
import { FileSpreadsheet, FileText, Printer, X } from 'lucide-react';
import { BudgetEntry, BudgetPlan, ReportBatch } from '../types';
import {
  OrientationOption,
  PaperSizeOption,
  PrintExportOptions,
  ReportTemplateStyle,
  exportToExcel,
  exportToPdf,
  exportToWord,
} from '../utils/documentExport';
import { exportEntriesToCsv, formatRupiah } from '../utils/format';

interface PrintExportModalProps {
  isOpen: boolean;
  budget: BudgetPlan | null;
  entries: BudgetEntry[];
  activeReportBatch: ReportBatch | null;
  options: PrintExportOptions;
  onChangeOptions: (next: PrintExportOptions) => void;
  onClose: () => void;
  onPrintDirect: () => void;
  onNotify: (message: string) => void;
}

export const PrintExportModal: React.FC<PrintExportModalProps> = ({
  isOpen,
  budget,
  entries,
  activeReportBatch,
  options,
  onChangeOptions,
  onClose,
  onPrintDirect,
  onNotify,
}) => {
  const [busyFormat, setBusyFormat] = useState<'word' | 'pdf' | 'excel' | null>(null);

  if (!isOpen || !budget) return null;

  const totalAmount = entries.reduce((sum, item) => sum + item.amount, 0);

  const update = <K extends keyof PrintExportOptions>(key: K, value: PrintExportOptions[K]) => {
    onChangeOptions({ ...options, [key]: value });
  };

  const handleExportPdf = () => {
    setBusyFormat('pdf');
    try {
      exportToPdf({ budget, entries, activeReportBatch, options });
      onNotify('File PDF laporan berhasil diunduh.');
    } finally {
      setBusyFormat(null);
    }
  };

  const handleExportWord = async () => {
    setBusyFormat('word');
    try {
      await exportToWord({ budget, entries, activeReportBatch, options });
      onNotify('File Microsoft Word (.docx) berhasil diunduh.');
    } finally {
      setBusyFormat(null);
    }
  };

  const handleExportExcel = () => {
    setBusyFormat('excel');
    try {
      exportToExcel({ budget, entries, activeReportBatch, options });
      onNotify('File Microsoft Excel (.xlsx) berhasil diunduh.');
    } finally {
      setBusyFormat(null);
    }
  };

  const handleExportCsv = () => {
    const baseName = activeReportBatch?.reportNumber || `Laporan_${budget.title}`;
    exportEntriesToCsv(entries, baseName, budget.title);
    onNotify('File CSV berhasil diunduh.');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-export-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 id="print-export-title" className="text-base font-semibold text-slate-900">
              Opsi Cetak &amp; Simpan Dokumen
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {entries.length} bukti kwitansi/nota · Total{' '}
              <span className="font-mono tabular-nums font-medium text-slate-700">
                {formatRupiah(totalAmount)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Paper & Orientation */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Ukuran Kertas
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'a4', label: 'A4' },
                    { id: 'f4', label: 'F4 / Folio' },
                    { id: 'letter', label: 'Letter' },
                  ] as { id: PaperSizeOption; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => update('paperSize', item.id)}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      options.paperSize === item.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Orientasi Halaman
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'portrait', label: 'Portrait (Tegak)' },
                    { id: 'landscape', label: 'Landscape (Lebar)' },
                  ] as { id: OrientationOption; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => update('orientation', item.id)}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      options.orientation === item.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Report Template Style */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Format / Gaya Isi Laporan
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'full', label: 'Laporan Lengkap' },
                  { id: 'summary_only', label: 'Ringkas Kategori' },
                  { id: 'receipts_only', label: 'Daftar Kwitansi Saja' },
                ] as { id: ReportTemplateStyle; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => update('templateStyle', item.id)}
                  className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    options.templateStyle === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Section Checkboxes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-lg">
            <label className="flex items-center gap-2.5 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={options.includeBudgetSummary}
                onChange={(e) => update('includeBudgetSummary', e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Sertakan Ringkasan Pagu &amp; Sisa</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={options.includeCategoryRecap}
                onChange={(e) => update('includeCategoryRecap', e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Sertakan Rekapitulasi Kategori</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={options.includeNotesColumn}
                onChange={(e) => update('includeNotesColumn', e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Sertakan Kolom Catatan Bukti</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={options.includeSignatures}
                onChange={(e) => update('includeSignatures', e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Sertakan Blok Tanda Tangan</span>
            </label>
          </div>

          {/* Custom Header & Signatures */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Judul Dokumen Cetak (Opsional)
              </label>
              <input
                type="text"
                value={options.customTitle}
                onChange={(e) => update('customTitle', e.target.value)}
                placeholder={
                  activeReportBatch?.title || `Laporan Penggunaan Anggaran — ${budget.title}`
                }
                className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            {options.includeSignatures && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Nama Penyusun
                  </label>
                  <input
                    type="text"
                    value={options.preparerName}
                    onChange={(e) => update('preparerName', e.target.value)}
                    placeholder="Nama pembuat laporan"
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Mengetahui / Pemeriksa
                  </label>
                  <input
                    type="text"
                    value={options.approverName}
                    onChange={(e) => update('approverName', e.target.value)}
                    placeholder="Nama bendahara / pimpinan"
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <p className="text-xs font-medium text-slate-600">
              Pilih Output Cetak atau Unduh File
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  window.setTimeout(() => onPrintDirect(), 80);
                }}
                disabled={entries.length === 0}
                className="px-3 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>Cetak</span>
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                disabled={entries.length === 0 || busyFormat !== null}
                className="px-3 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-red-600 shrink-0" />
                <span>{busyFormat === 'pdf' ? 'Menyusun...' : 'PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleExportWord()}
                disabled={entries.length === 0 || busyFormat !== null}
                className="px-3 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                <span>{busyFormat === 'word' ? 'Menyusun...' : 'Word'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={entries.length === 0 || busyFormat !== null}
                className="px-3 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>{busyFormat === 'excel' ? 'Menyusun...' : 'Excel'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={entries.length === 0}
                className="col-span-2 sm:col-span-1 px-3 py-2.5 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <span>CSV</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
