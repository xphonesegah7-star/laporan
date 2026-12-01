import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { BUDGET_CATEGORIES, BudgetCategory, FIELD_LIMITS } from '../types';
import { clampString } from '../utils/format';

interface CategoryManagerModalProps {
  isOpen: boolean;
  customCategories: BudgetCategory[];
  isSaving: boolean;
  onClose: () => void;
  onCreateCategory: (name: string, description: string) => Promise<void>;
  onUpdateCategory: (category: BudgetCategory, name: string, description: string) => Promise<void>;
  onDeleteCategory: (category: BudgetCategory) => Promise<void>;
}

export const CategoryManagerModal: React.FC<CategoryManagerModalProps> = ({
  isOpen,
  customCategories,
  isSaving,
  onClose,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [editing, setEditing] = useState<BudgetCategory | null>(null);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const resetEditor = () => {
    setName('');
    setDescription('');
    setEditing(null);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = clampString(name, FIELD_LIMITS.categoryMax);
    const cleanDesc = clampString(description, FIELD_LIMITS.categoryDescriptionMax);

    if (!cleanName) {
      setError('Nama kategori wajib diisi.');
      return;
    }

    const duplicateBuiltIn = BUDGET_CATEGORIES.some(
      (c) => c.toLowerCase() === cleanName.toLowerCase()
    );
    const duplicateCustom = customCategories.some(
      (c) => c.id !== editing?.id && c.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicateBuiltIn || duplicateCustom) {
      setError('Nama kategori tersebut sudah tersedia.');
      return;
    }

    setError('');
    if (editing) {
      await onUpdateCategory(editing, cleanName, cleanDesc);
    } else {
      await onCreateCategory(cleanName, cleanDesc);
    }
    resetEditor();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cat-manager-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 id="cat-manager-title" className="text-base font-semibold text-slate-900">
              Kelola Kategori Anggaran
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tambah, ubah, atau hapus kategori pengeluaran sesuai kebutuhan pos Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetEditor();
              onClose();
            }}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 border-b border-slate-100 space-y-3 bg-slate-50/70">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {editing ? 'Ubah Nama Kategori' : 'Nama Kategori Baru'}
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.categoryMax}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Mis. Pajak & Perizinan"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg text-slate-900"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Keterangan (Opsional)
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.categoryDescriptionMax}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mis. Materai, retribusi, pajak daerah"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
          </div>

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <div className="flex items-center justify-end gap-2">
            {editing && (
              <button
                type="button"
                onClick={resetEditor}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Batal Ubah
              </button>
            )}
            <button
              type="submit"
              disabled={isSaving}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{editing ? 'Simpan Kategori' : 'Tambah Kategori'}</span>
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-slate-500 mb-2">
              Kategori Kustom Anda ({customCategories.length})
            </h3>
            {customCategories.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 border border-dashed border-slate-200 rounded-lg text-center">
                Belum ada kategori kustom. Gunakan form di atas untuk menambahkan.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {customCategories.map((cat) => (
                  <div
                    key={cat.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{cat.name}</p>
                      {cat.description && (
                        <p className="text-xs text-slate-500 truncate">{cat.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(cat);
                          setName(cat.name);
                          setDescription(cat.description);
                          setError('');
                        }}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded"
                        aria-label={`Ubah kategori ${cat.name}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteCategory(cat)}
                        disabled={isSaving}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                        aria-label={`Hapus kategori ${cat.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-500 mb-2">
              Kategori Bawaan ({BUDGET_CATEGORIES.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600">
              {BUDGET_CATEGORIES.map((cat) => (
                <div
                  key={cat}
                  className="px-3 py-2 bg-slate-50 border border-slate-100 rounded-lg truncate"
                >
                  {cat}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
