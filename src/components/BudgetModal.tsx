import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { BudgetPlan, FIELD_LIMITS } from '../types';
import { clampString, formatInputRibuan, parseNominalInput } from '../utils/format';

export interface BudgetFormPayload {
  title: string;
  period: string;
  code: string;
  allocatedAmount: number;
  notes: string;
}

interface BudgetModalProps {
  isOpen: boolean;
  editingBudget: BudgetPlan | null;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (payload: BudgetFormPayload, existing?: BudgetPlan | null) => Promise<void>;
}

export const BudgetModal: React.FC<BudgetModalProps> = ({
  isOpen,
  editingBudget,
  isSaving,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [period, setPeriod] = useState('');
  const [code, setCode] = useState('');
  const [allocatedText, setAllocatedText] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (editingBudget) {
        setTitle(editingBudget.title);
        setPeriod(editingBudget.period);
        setCode(editingBudget.code);
        setAllocatedText(formatInputRibuan(editingBudget.allocatedAmount));
        setNotes(editingBudget.notes);
      } else {
        const now = new Date();
        const defaultPeriod = new Intl.DateTimeFormat('id-ID', {
          month: 'long',
          year: 'numeric',
        }).format(now);
        setTitle('');
        setPeriod(defaultPeriod);
        setCode('');
        setAllocatedText('');
        setNotes('');
      }
      setError('');
    }
  }, [isOpen, editingBudget]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = clampString(title, FIELD_LIMITS.budgetTitleMax);
    const cleanPeriod = clampString(period, FIELD_LIMITS.periodMax);
    const allocatedAmount = parseNominalInput(allocatedText);

    if (!cleanTitle || !cleanPeriod) {
      setError('Nama pos anggaran dan periode wajib diisi.');
      return;
    }

    setError('');
    await onSubmit(
      {
        title: cleanTitle,
        period: cleanPeriod,
        code: clampString(code, FIELD_LIMITS.codeMax),
        allocatedAmount,
        notes: clampString(notes, FIELD_LIMITS.notesMax),
      },
      editingBudget
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="budget-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 id="budget-modal-title" className="text-base font-semibold text-slate-900">
            {editingBudget ? 'Ubah Pos Anggaran' : 'Buat Pos Anggaran Baru'}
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
          <div>
            <label htmlFor="budget-title" className="block text-xs font-medium text-slate-700 mb-1.5">
              Nama Pos Anggaran / Kegiatan
            </label>
            <input
              id="budget-title"
              type="text"
              maxLength={FIELD_LIMITS.budgetTitleMax}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Mis. Operasional Kantor & Lapangan"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="budget-period" className="block text-xs font-medium text-slate-700 mb-1.5">
                Periode
              </label>
              <input
                id="budget-period"
                type="text"
                maxLength={FIELD_LIMITS.periodMax}
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                placeholder="Mis. November 2026"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
                required
              />
            </div>
            <div>
              <label htmlFor="budget-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                Kode Pos (Opsional)
              </label>
              <input
                id="budget-code"
                type="text"
                maxLength={FIELD_LIMITS.codeMax}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Mis. POS-OPS-11"
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="budget-amount" className="block text-xs font-medium text-slate-700 mb-1.5">
              Pagu Anggaran (Rp)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-500">
                Rp
              </span>
              <input
                id="budget-amount"
                type="text"
                inputMode="numeric"
                value={allocatedText}
                onChange={(e) => setAllocatedText(formatInputRibuan(e.target.value))}
                placeholder="0"
                className="w-full h-10 pl-9 pr-3 text-sm font-mono tabular-nums text-right bg-white border border-slate-200 rounded-lg text-slate-900"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="budget-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
              Keterangan (Opsional)
            </label>
            <textarea
              id="budget-notes"
              rows={2}
              maxLength={FIELD_LIMITS.notesMax}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan ruang lingkup atau penanggung jawab anggaran"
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
              {isSaving ? 'Menyimpan...' : editingBudget ? 'Simpan Perubahan' : 'Simpan Pos Anggaran'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
