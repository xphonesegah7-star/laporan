import React from 'react';
import {
  BudgetEntry,
  BudgetPlan,
  DOC_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  ReportBatch,
} from '../types';
import { PrintExportOptions } from '../utils/documentExport';
import { formatRupiah, formatTanggalID } from '../utils/format';

interface PrintReportSheetProps {
  budget: BudgetPlan | null;
  entries: BudgetEntry[];
  activeReportBatch: ReportBatch | null;
  options: PrintExportOptions;
}

export const PrintReportSheet: React.FC<PrintReportSheetProps> = ({
  budget,
  entries,
  activeReportBatch,
  options,
}) => {
  if (!budget) return null;

  const totalAmount = entries.reduce((sum, item) => sum + item.amount, 0);
  const remaining = budget.allocatedAmount - totalAmount;
  const printDate = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const title =
    options.customTitle.trim() ||
    activeReportBatch?.title ||
    `Laporan Penggunaan Anggaran — ${budget.title}`;
  const period = activeReportBatch?.period || budget.period;
  const preparer = options.preparerName.trim() || activeReportBatch?.preparerName || 'Penyusun Laporan';
  const approver =
    options.approverName.trim() || activeReportBatch?.approverName || 'Bendahara / Penanggung Jawab';

  const categoryTotals = entries.reduce<Record<string, { count: number; total: number }>>(
    (acc, item) => {
      if (!acc[item.category]) acc[item.category] = { count: 0, total: 0 };
      acc[item.category].count += 1;
      acc[item.category].total += item.amount;
      return acc;
    },
    {}
  );

  const pageSizeCss =
    options.paperSize === 'f4'
      ? '215mm 330mm'
      : options.paperSize === 'letter'
        ? 'letter'
        : 'A4';

  return (
    <div className="hidden print:block text-slate-900 bg-white">
      <style>
        {`@media print { @page { size: ${pageSizeCss} ${options.orientation}; margin: 14mm 14mm 16mm 14mm; } }`}
      </style>

      <div className="border-b-2 border-slate-900 pb-4 mb-5 flex items-start justify-between gap-6">
        <div>
          <p className="text-xs font-mono text-slate-500">
            {activeReportBatch
              ? `NO. LAPORAN: ${activeReportBatch.reportNumber}`
              : 'LAPORAN PENGGUNAAN ANGGARAN'}
          </p>
          <h1 className="text-xl font-bold text-slate-900 mt-1">{title}</h1>
          <p className="text-xs text-slate-600 mt-1">
            Periode: {period}
            {budget.code ? ` · Kode Pos: ${budget.code}` : ''} · Dicetak: {printDate}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-xs text-slate-500">Total Penggunaan</p>
          <p className="text-lg font-mono font-bold tabular-nums text-slate-900">
            {formatRupiah(totalAmount)}
          </p>
        </div>
      </div>

      {/* Ringkasan Pagu */}
      {options.includeBudgetSummary && (
        <div className="grid grid-cols-3 gap-4 mb-6 border border-slate-300 rounded-lg p-3 text-xs">
          <div>
            <p className="text-slate-500">Pagu Anggaran</p>
            <p className="font-mono font-semibold tabular-nums text-sm mt-0.5">
              {formatRupiah(budget.allocatedAmount)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Total Realisasi ({entries.length} bukti)</p>
            <p className="font-mono font-semibold tabular-nums text-sm mt-0.5">
              {formatRupiah(totalAmount)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Sisa Anggaran</p>
            <p className="font-mono font-semibold tabular-nums text-sm mt-0.5">
              {formatRupiah(remaining)}
            </p>
          </div>
        </div>
      )}

      {/* Tabel Rincian Kwitansi & Nota */}
      {options.templateStyle !== 'summary_only' && (
        <>
          <h2 className="text-xs font-semibold text-slate-900 mb-2">
            Rincian Bukti Kwitansi &amp; Nota Pengeluaran
          </h2>
          <table className="w-full border-collapse text-[11px] mb-6">
            <thead>
              <tr className="border-y border-slate-900 bg-slate-100 text-left">
                <th className="py-2 px-2 w-8">No</th>
                <th className="py-2 px-2 w-24">Tanggal</th>
                <th className="py-2 px-2 w-28">Bukti / Nomor</th>
                <th className="py-2 px-2">Rekanan &amp; Uraian</th>
                <th className="py-2 px-2 w-32">Kategori</th>
                <th className="py-2 px-2 w-20">Metode</th>
                {options.includeNotesColumn && <th className="py-2 px-2 w-32">Catatan</th>}
                <th className="py-2 px-2 w-28 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((item, idx) => (
                <tr key={item.id} className="border-b border-slate-200 align-top">
                  <td className="py-1.5 px-2 font-mono tabular-nums">{idx + 1}</td>
                  <td className="py-1.5 px-2 font-mono tabular-nums whitespace-nowrap">
                    {formatTanggalID(item.transactionDate)}
                  </td>
                  <td className="py-1.5 px-2">
                    <div className="font-medium">{DOC_TYPE_LABELS[item.docType]}</div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {item.receiptNumber || '-'}
                    </div>
                  </td>
                  <td className="py-1.5 px-2">
                    <div className="font-medium text-slate-900">{item.vendor}</div>
                    <div className="text-slate-600">{item.description}</div>
                  </td>
                  <td className="py-1.5 px-2 text-slate-700">{item.category}</td>
                  <td className="py-1.5 px-2 text-slate-700">
                    {PAYMENT_METHOD_LABELS[item.paymentMethod]}
                  </td>
                  {options.includeNotesColumn && (
                    <td className="py-1.5 px-2 text-slate-600">{item.notes || '-'}</td>
                  )}
                  <td className="py-1.5 px-2 font-mono tabular-nums text-right font-medium">
                    {formatRupiah(item.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-900 font-semibold">
                <td
                  colSpan={options.includeNotesColumn ? 7 : 6}
                  className="py-2 px-2 text-right"
                >
                  Total Realisasi Pengeluaran
                </td>
                <td className="py-2 px-2 font-mono tabular-nums text-right">
                  {formatRupiah(totalAmount)}
                </td>
              </tr>
            </tfoot>
          </table>
        </>
      )}

      {/* Rekap Kategori */}
      {(options.includeCategoryRecap || options.templateStyle === 'summary_only') && (
        <>
          <h2 className="text-xs font-semibold text-slate-900 mb-2">Rekapitulasi per Kategori</h2>
          <table className="w-full max-w-md border-collapse text-[11px] mb-10">
            <thead>
              <tr className="border-y border-slate-400 text-left">
                <th className="py-1.5 px-2">Kategori</th>
                <th className="py-1.5 px-2 text-right">Jumlah Bukti</th>
                <th className="py-1.5 px-2 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(categoryTotals).map(([cat, stat]) => (
                <tr key={cat} className="border-b border-slate-200">
                  <td className="py-1.5 px-2">{cat}</td>
                  <td className="py-1.5 px-2 font-mono tabular-nums text-right">{stat.count}</td>
                  <td className="py-1.5 px-2 font-mono tabular-nums text-right">
                    {formatRupiah(stat.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {/* Kolom Tanda Tangan */}
      {options.includeSignatures && (
        <div className="grid grid-cols-2 gap-12 pt-4 text-xs">
          <div>
            <p className="text-slate-600">Disusun Oleh,</p>
            <div className="h-16" />
            <p className="font-semibold text-slate-900 border-t border-slate-400 pt-1 inline-block min-w-[180px]">
              {preparer}
            </p>
          </div>
          <div>
            <p className="text-slate-600">Mengetahui / Pemeriksa,</p>
            <div className="h-16" />
            <p className="font-semibold text-slate-900 border-t border-slate-400 pt-1 inline-block min-w-[180px]">
              {approver}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
