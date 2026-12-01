import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { BudgetEntry, BudgetPlan, FIELD_LIMITS } from '../types';
import { clampString, formatRupiah } from '../utils/format';

export interface FinalizeReportPayload {
  reportNumber: string;
  title: string;
  period: string;
  preparerName: string;
  approverName: string;
  notes: string;
}

interface FinalizeReportModalProps {
  isOpen: boolean;
  budget: BudgetPlan | null;
  selectedEntries: BudgetEntry[];
  defaultPreparerName: string;
  existingReportCount: number;
  isSaving: boolean;
  onClose: () => void;
  onConfirm: (payload: FinalizeReportPayload) => Promise<void>;
}

export const FinalizeReportModal: React.FC<FinalizeReportModalProps> = ({
  isOpen,
  budget,
  selectedEntries,
  defaultPreparerName,
  existingReportCount,
  isSaving,
  onClose,
  onConfirm,
}) => {
  const [reportNumber, setReportNumber] = useState('');
  const [title, setTitle] = useState('');
  const [period, setPeriod] = useState('');
  const [preparerName, setPreparerName] = useState('');
  const [approverName, setApproverName] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen && budget) {
      const year = new Date().getFullYear();
      const seq = String(existingReportCount + 1).padStart(3, '0');
      setReportNumber(`LPA-${year}-${seq}`);
      setTitle(`Laporan Penggunaan Anggaran — ${budget.title}`);
      setPeriod(budget.period);
      setPreparerName(defaultPreparerName || '');
      setApproverName('');
      setNotes('');
      setError('');
    }
  }, [isOpen, budget, defaultPreparerName, existingReportCount]);

  if (!isOpen || !budget) return null;

  const totalAmount = selectedEntries.reduce((sum, item) => sum + item.amount, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNumber = clampString(reportNumber, FIELD_LIMITS.reportNumberMax);
    const cleanTitle = clampString(title, FIELD_LIMITS.reportTitleMax);
    const cleanPeriod = clampString(period, FIELD_LIMITS.periodMax);
    const cleanPreparer = clampString(preparerName, FIELD_LIMITS.displayNameMax);

    if (!cleanNumber || !cleanTitle || !cleanPeriod || !cleanPreparer) {
      setError('Nomor laporan, judul, periode, dan nama penyusun wajib diisi.');
      return;
    }
    if (selectedEntries.length === 0) {
      setError('Pilih minimal satu item kwitansi/nota untuk difinalisasi.');
      return;
    }

    setError('');
    await onConfirm({
      reportNumber: cleanNumber,
      title: cleanTitle,
      period: cleanPeriod,
      preparerName: cleanPreparer,
      approverName: clampString(approverName, FIELD_LIMITS.approverNameMax),
      notes: clampString(notes, FIELD_LIMITS.notesMax),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="finalize-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 id="finalize-modal-title" className="text-base font-semibold text-slate-900">
            Finalisasi Laporan Penggunaan Anggaran
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500">Item Dipilih untuk Laporan</p>
              <p className="text-sm font-semibold text-slate-900 mt-0.5">
                {selectedEntries.length} bukti kwitansi / nota
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Total Realisasi</p>
              <p className="text-sm font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                {formatRupiah(totalAmount)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nomor Laporan
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.reportNumberMax}
                value={reportNumber}
                onChange={(e) => setReportNumber(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Periode Laporan
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.periodMax}
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Judul Laporan
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.reportTitleMax}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Disusun Oleh
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.displayNameMax}
                value={preparerName}
                onChange={(e) => setPreparerName(e.target.value)}
                placeholder="Nama pembuat laporan"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Mengetahui / Pemeriksa (Opsional)
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.approverNameMax}
                value={approverName}
                onChange={(e) => setApproverName(e.target.value)}
                placeholder="Nama bendahara / atasan"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Catatan Laporan (Opsional)
            </label>
            <textarea
              rows={2}
              maxLength={FIELD_LIMITS.notesMax}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ringkasan pemeriksaan berkas fisik atau catatan serah terima"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
            />
          </div>

          <p className="text-xs text-slate-500">
            Item yang difinalisasi akan dikunci ke dalam arsip laporan resmi agar data pertanggungjawaban tetap konsisten.
          </p>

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
              {isSaving ? 'Memproses...' : 'Finalisasi Laporan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
