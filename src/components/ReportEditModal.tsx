import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { FIELD_LIMITS, ReportBatch } from '../types';
import { clampString, formatRupiah } from '../utils/format';

export interface ReportUpdatePayload {
  reportNumber: string;
  title: string;
  period: string;
  preparerName: string;
  approverName: string;
  notes: string;
}

interface ReportEditModalProps {
  report: ReportBatch | null;
  isSaving: boolean;
  onClose: () => void;
  onSave: (report: ReportBatch, payload: ReportUpdatePayload) => Promise<void>;
}

export const ReportEditModal: React.FC<ReportEditModalProps> = ({
  report,
  isSaving,
  onClose,
  onSave,
}) => {
  const [reportNumber, setReportNumber] = useState('');
  const [title, setTitle] = useState('');
  const [period, setPeriod] = useState('');
  const [preparerName, setPreparerName] = useState('');
  const [approverName, setApproverName] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (report) {
      setReportNumber(report.reportNumber);
      setTitle(report.title);
      setPeriod(report.period);
      setPreparerName(report.preparerName);
      setApproverName(report.approverName);
      setNotes(report.notes);
      setError('');
    }
  }, [report]);

  if (!report) return null;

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

    setError('');
    await onSave(report, {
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
      aria-labelledby="edit-report-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 id="edit-report-title" className="text-base font-semibold text-slate-900">
              Ubah Informasi Laporan Final
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {report.itemCount} bukti ·{' '}
              <span className="font-mono tabular-nums">{formatRupiah(report.totalAmount)}</span>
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

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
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
                Periode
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
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Mengetahui / Pemeriksa
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.approverNameMax}
                value={approverName}
                onChange={(e) => setApproverName(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Catatan Laporan
            </label>
            <textarea
              rows={2}
              maxLength={FIELD_LIMITS.notesMax}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
            />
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
