import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  BudgetEntry,
  BudgetPlan,
  DOC_TYPE_LABELS,
  ENTRY_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  ReportBatch,
} from '../types';
import { formatRupiah, formatTanggalID } from './format';

export type PaperSizeOption = 'a4' | 'f4' | 'letter';
export type OrientationOption = 'portrait' | 'landscape';
export type ReportTemplateStyle = 'full' | 'summary_only' | 'receipts_only';

export interface PrintExportOptions {
  paperSize: PaperSizeOption;
  orientation: OrientationOption;
  templateStyle: ReportTemplateStyle;
  includeBudgetSummary: boolean;
  includeCategoryRecap: boolean;
  includeNotesColumn: boolean;
  includeSignatures: boolean;
  customTitle: string;
  preparerName: string;
  approverName: string;
}

export interface ExportDocumentInput {
  budget: BudgetPlan;
  entries: BudgetEntry[];
  activeReportBatch: ReportBatch | null;
  options: PrintExportOptions;
}

function buildSafeFilename(base: string, ext: string): string {
  const cleaned = base
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return `${cleaned || 'Laporan_Anggaran'}.${ext}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function computeCategorySummary(entries: BudgetEntry[]) {
  const map = new Map<string, { count: number; total: number }>();
  for (const item of entries) {
    const cur = map.get(item.category) || { count: 0, total: 0 };
    cur.count += 1;
    cur.total += item.amount;
    map.set(item.category, cur);
  }
  return Array.from(map.entries()).sort((a, b) => b[1].total - a[1].total);
}

function getPaperDimensionsMm(paperSize: PaperSizeOption): [number, number] {
  if (paperSize === 'f4') return [215, 330];
  if (paperSize === 'letter') return [215.9, 279.4];
  return [210, 297]; // A4
}

export function exportToExcel({
  budget,
  entries,
  activeReportBatch,
  options,
}: ExportDocumentInput): void {
  const workbook = XLSX.utils.book_new();
  const totalAmount = entries.reduce((sum, item) => sum + item.amount, 0);
  const remaining = budget.allocatedAmount - totalAmount;
  const title =
    options.customTitle.trim() ||
    activeReportBatch?.title ||
    `Laporan Penggunaan Anggaran - ${budget.title}`;
  const period = activeReportBatch?.period || budget.period;
  const printDate = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  // Sheet 1: Rincian Kwitansi & Nota
  if (options.templateStyle !== 'summary_only') {
    const headerRow = [
      'No',
      'Tanggal',
      'Jenis Bukti',
      'No. Kwitansi/Nota',
      'Toko / Rekanan',
      'Uraian Pengeluaran',
      'Kategori',
      'Metode Bayar',
      'Nominal (Rp)',
      'Status',
      ...(options.includeNotesColumn ? ['Lampiran', 'Catatan'] : []),
    ];

    const dataRows = entries.map((item, idx) => [
      idx + 1,
      item.transactionDate,
      DOC_TYPE_LABELS[item.docType],
      item.receiptNumber || '-',
      item.vendor,
      item.description,
      item.category,
      PAYMENT_METHOD_LABELS[item.paymentMethod],
      item.amount,
      ENTRY_STATUS_LABELS[item.entryStatus],
      ...(options.includeNotesColumn ? [item.attachmentName || '-', item.notes || ''] : []),
    ]);

    const aoa: (string | number)[][] = [
      [title],
      [
        `Pos: ${budget.title}${budget.code ? ` (${budget.code})` : ''}`,
        '',
        `Periode: ${period}`,
        '',
        `Dicetak: ${printDate}`,
      ],
      [],
      headerRow,
      ...dataRows,
      ['', '', '', '', '', 'TOTAL REALISASI PENGELUARAN', '', '', totalAmount, ''],
    ];

    if (options.includeSignatures) {
      aoa.push(
        [],
        ['Disusun Oleh,', '', '', '', '', 'Mengetahui / Pemeriksa,'],
        [],
        [],
        [
          options.preparerName || 'Penyusun Laporan',
          '',
          '',
          '',
          '',
          options.approverName || 'Bendahara / Penanggung Jawab',
        ]
      );
    }

    const detailSheet = XLSX.utils.aoa_to_sheet(aoa);
    detailSheet['!cols'] = [
      { wch: 5 },
      { wch: 13 },
      { wch: 16 },
      { wch: 18 },
      { wch: 24 },
      { wch: 34 },
      { wch: 22 },
      { wch: 15 },
      { wch: 16 },
      { wch: 14 },
      ...(options.includeNotesColumn ? [{ wch: 22 }, { wch: 26 }] : []),
    ];
    XLSX.utils.book_append_sheet(workbook, detailSheet, 'Rincian Bukti');
  }

  // Sheet 2: Rekap Kategori
  if (options.includeCategoryRecap || options.templateStyle === 'summary_only') {
    const categories = computeCategorySummary(entries);
    const catAoa: (string | number)[][] = [
      ['REKAPITULASI PENGGUNAAN PER KATEGORI'],
      [`${title} (${period})`],
      [],
      ['No', 'Kategori Anggaran', 'Jumlah Bukti', 'Subtotal (Rp)', 'Persentase dari Total'],
      ...categories.map(([cat, stat], idx) => [
        idx + 1,
        cat,
        stat.count,
        stat.total,
        totalAmount > 0 ? Number(((stat.total / totalAmount) * 100).toFixed(1)) : 0,
      ]),
      ['', 'TOTAL', entries.length, totalAmount, totalAmount > 0 ? 100 : 0],
    ];
    const catSheet = XLSX.utils.aoa_to_sheet(catAoa);
    catSheet['!cols'] = [
      { wch: 5 },
      { wch: 28 },
      { wch: 14 },
      { wch: 18 },
      { wch: 20 },
    ];
    XLSX.utils.book_append_sheet(workbook, catSheet, 'Rekap Kategori');
  }

  // Sheet 3: Ringkasan Pos Anggaran
  if (options.includeBudgetSummary || options.templateStyle === 'summary_only') {
    const summaryAoa: (string | number)[][] = [
      ['RINGKASAN POS ANGGARAN'],
      [],
      ['Judul Laporan', title],
      ['Pos Anggaran', budget.title],
      ['Kode Pos', budget.code || '-'],
      ['Periode', period],
      ['Nomor Laporan', activeReportBatch?.reportNumber || '-'],
      ['Pagu Anggaran (Rp)', budget.allocatedAmount],
      ['Total Realisasi (Rp)', totalAmount],
      ['Sisa Anggaran (Rp)', remaining],
      ['Jumlah Bukti Kwitansi/Nota', entries.length],
      ['Disusun Oleh', options.preparerName || '-'],
      ['Mengetahui / Pemeriksa', options.approverName || '-'],
    ];
    const summarySheet = XLSX.utils.aoa_to_sheet(summaryAoa);
    summarySheet['!cols'] = [{ wch: 28 }, { wch: 42 }];
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Ringkasan');
  }

  const baseName = activeReportBatch?.reportNumber || `Laporan_${budget.title}`;
  XLSX.writeFile(workbook, buildSafeFilename(baseName, 'xlsx'));
}

export function exportToPdf({
  budget,
  entries,
  activeReportBatch,
  options,
}: ExportDocumentInput): void {
  const [w, h] = getPaperDimensionsMm(options.paperSize);
  const doc = new jsPDF({
    orientation: options.orientation,
    unit: 'mm',
    format: [w, h],
  });

  const totalAmount = entries.reduce((sum, item) => sum + item.amount, 0);
  const remaining = budget.allocatedAmount - totalAmount;
  const title =
    options.customTitle.trim() ||
    activeReportBatch?.title ||
    `Laporan Penggunaan Anggaran — ${budget.title}`;
  const period = activeReportBatch?.period || budget.period;
  const printDate = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const pageWidth = doc.internal.pageSize.getWidth();
  let cursorY = 16;

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(title, 14, cursorY, { maxWidth: pageWidth - 28 });
  cursorY += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const metaLine = [
    activeReportBatch ? `No: ${activeReportBatch.reportNumber}` : null,
    `Periode: ${period}`,
    budget.code ? `Kode Pos: ${budget.code}` : null,
    `Dicetak: ${printDate}`,
  ]
    .filter(Boolean)
    .join('  ·  ');
  doc.text(metaLine, 14, cursorY);
  cursorY += 4;

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.line(14, cursorY, pageWidth - 14, cursorY);
  cursorY += 6;

  // Budget summary box
  if (options.includeBudgetSummary) {
    autoTable(doc, {
      startY: cursorY,
      head: [['Pagu Anggaran', `Total Realisasi (${entries.length} bukti)`, 'Sisa Anggaran']],
      body: [
        [
          formatRupiah(budget.allocatedAmount),
          formatRupiah(totalAmount),
          formatRupiah(remaining),
        ],
      ],
      theme: 'grid',
      styles: {
        fontSize: 9,
        cellPadding: 3,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
      },
      headStyles: {
        fillColor: [248, 250, 252],
        textColor: [71, 85, 105],
        fontStyle: 'bold',
      },
      margin: { left: 14, right: 14 },
    });
    const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY;
    cursorY = (lastY || cursorY + 18) + 7;
  }

  // Detail Table
  if (options.templateStyle !== 'summary_only') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Rincian Bukti Kwitansi & Nota Pengeluaran', 14, cursorY);
    cursorY += 3;

    const headCols = [
      'No',
      'Tanggal',
      'Bukti / Nomor',
      'Rekanan & Uraian',
      'Kategori',
      'Metode',
      ...(options.includeNotesColumn ? ['Catatan'] : []),
      'Nominal',
    ];

    const bodyRows = entries.map((item, idx) => [
      String(idx + 1),
      formatTanggalID(item.transactionDate),
      `${DOC_TYPE_LABELS[item.docType]}\n${item.receiptNumber || '-'}`,
      `${item.vendor}\n${item.description}`,
      item.category,
      PAYMENT_METHOD_LABELS[item.paymentMethod],
      ...(options.includeNotesColumn ? [item.notes || '-'] : []),
      formatRupiah(item.amount),
    ]);

    const footRow = [
      '',
      '',
      '',
      'Total Realisasi Pengeluaran',
      '',
      '',
      ...(options.includeNotesColumn ? [''] : []),
      formatRupiah(totalAmount),
    ];

    autoTable(doc, {
      startY: cursorY,
      head: [headCols],
      body: bodyRows,
      foot: [footRow],
      theme: 'grid',
      styles: {
        fontSize: 8,
        cellPadding: 2.5,
        textColor: [15, 23, 42],
        lineColor: [226, 232, 240],
        valign: 'top',
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        1: { cellWidth: 22 },
        [headCols.length - 1]: { halign: 'right', fontStyle: 'bold', cellWidth: 28 },
      },
      margin: { left: 14, right: 14 },
    });
    const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY;
    cursorY = (lastY || cursorY + 25) + 8;
  }

  // Category Recap
  if (options.includeCategoryRecap || options.templateStyle === 'summary_only') {
    const categories = computeCategorySummary(entries);
    if (cursorY > doc.internal.pageSize.getHeight() - 45) {
      doc.addPage();
      cursorY = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Rekapitulasi per Kategori', 14, cursorY);
    cursorY += 3;

    autoTable(doc, {
      startY: cursorY,
      head: [['Kategori', 'Jumlah Bukti', 'Subtotal']],
      body: categories.map(([cat, stat]) => [
        cat,
        String(stat.count),
        formatRupiah(stat.total),
      ]),
      foot: [['Total', String(entries.length), formatRupiah(totalAmount)]],
      theme: 'grid',
      styles: {
        fontSize: 8.5,
        cellPadding: 2.5,
        textColor: [15, 23, 42],
        lineColor: [226, 232, 240],
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
      },
      footStyles: {
        fillColor: [248, 250, 252],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
      },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right', fontStyle: 'bold' },
      },
      tableWidth: 120,
      margin: { left: 14, right: 14 },
    });
    const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY;
    cursorY = (lastY || cursorY + 25) + 12;
  }

  // Signature block
  if (options.includeSignatures) {
    if (cursorY > doc.internal.pageSize.getHeight() - 36) {
      doc.addPage();
      cursorY = 20;
    }
    const rightColX = pageWidth / 2 + 12;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text('Disusun Oleh,', 14, cursorY);
    doc.text('Mengetahui / Pemeriksa,', rightColX, cursorY);

    cursorY += 18;
    doc.setDrawColor(148, 163, 184);
    doc.line(14, cursorY, 74, cursorY);
    doc.line(rightColX, cursorY, rightColX + 60, cursorY);
    cursorY += 4.5;

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(options.preparerName || 'Penyusun Laporan', 14, cursorY);
    doc.text(options.approverName || 'Bendahara / Penanggung Jawab', rightColX, cursorY);
  }

  const baseName = activeReportBatch?.reportNumber || `Laporan_${budget.title}`;
  doc.save(buildSafeFilename(baseName, 'pdf'));
}

function makeWordCell(
  text: string,
  options?: { bold?: boolean; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; fill?: string; widthPct?: number }
): TableCell {
  return new TableCell({
    shading: options?.fill ? { fill: options.fill } : undefined,
    width: options?.widthPct
      ? { size: options.widthPct, type: WidthType.PERCENTAGE }
      : undefined,
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
    children: [
      new Paragraph({
        alignment: options?.align ?? AlignmentType.LEFT,
        children: [
          new TextRun({
            text,
            bold: options?.bold ?? false,
            size: 19,
            font: 'Calibri',
            color: '0F172A',
          }),
        ],
      }),
    ],
  });
}

export async function exportToWord({
  budget,
  entries,
  activeReportBatch,
  options,
}: ExportDocumentInput): Promise<void> {
  const totalAmount = entries.reduce((sum, item) => sum + item.amount, 0);
  const remaining = budget.allocatedAmount - totalAmount;
  const title =
    options.customTitle.trim() ||
    activeReportBatch?.title ||
    `Laporan Penggunaan Anggaran — ${budget.title}`;
  const period = activeReportBatch?.period || budget.period;
  const printDate = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const [wMm, hMm] = getPaperDimensionsMm(options.paperSize);
  const mmToTwips = (mm: number) => Math.round((mm / 25.4) * 1440);
  const isLandscape = options.orientation === 'landscape';

  const children: (Paragraph | Table)[] = [];

  if (activeReportBatch) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `NOMOR LAPORAN: ${activeReportBatch.reportNumber}`,
            size: 18,
            color: '475569',
            font: 'Calibri',
          }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: title,
          bold: true,
          size: 30,
          color: '0F172A',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 200 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 12, color: '0F172A' },
      },
      children: [
        new TextRun({
          text: `Pos: ${budget.title}${budget.code ? ` (${budget.code})` : ''}  ·  Periode: ${period}  ·  Dicetak: ${printDate}`,
          size: 20,
          color: '475569',
          font: 'Calibri',
        }),
      ],
    })
  );

  // Summary Table
  if (options.includeBudgetSummary) {
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeWordCell('Pagu Anggaran', { bold: true, fill: 'F8FAFC', widthPct: 33 }),
              makeWordCell(`Total Realisasi (${entries.length} bukti)`, {
                bold: true,
                fill: 'F8FAFC',
                widthPct: 34,
              }),
              makeWordCell('Sisa Anggaran', { bold: true, fill: 'F8FAFC', widthPct: 33 }),
            ],
          }),
          new TableRow({
            children: [
              makeWordCell(formatRupiah(budget.allocatedAmount), { bold: true }),
              makeWordCell(formatRupiah(totalAmount), { bold: true }),
              makeWordCell(formatRupiah(remaining), { bold: true }),
            ],
          }),
        ],
      }),
      new Paragraph({ spacing: { after: 180 }, text: '' })
    );
  }

  // Detail Table
  if (options.templateStyle !== 'summary_only') {
    children.push(
      new Paragraph({
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: 'Rincian Bukti Kwitansi & Nota Pengeluaran',
            bold: true,
            size: 22,
            font: 'Calibri',
          }),
        ],
      })
    );

    const headerCells = [
      makeWordCell('No', { bold: true, fill: 'F1F5F9', align: AlignmentType.CENTER }),
      makeWordCell('Tanggal', { bold: true, fill: 'F1F5F9' }),
      makeWordCell('Bukti / Nomor', { bold: true, fill: 'F1F5F9' }),
      makeWordCell('Rekanan & Uraian', { bold: true, fill: 'F1F5F9' }),
      makeWordCell('Kategori', { bold: true, fill: 'F1F5F9' }),
      makeWordCell('Metode', { bold: true, fill: 'F1F5F9' }),
      ...(options.includeNotesColumn
        ? [makeWordCell('Catatan', { bold: true, fill: 'F1F5F9' })]
        : []),
      makeWordCell('Nominal', { bold: true, fill: 'F1F5F9', align: AlignmentType.RIGHT }),
    ];

    const detailRows = entries.map(
      (item, idx) =>
        new TableRow({
          children: [
            makeWordCell(String(idx + 1), { align: AlignmentType.CENTER }),
            makeWordCell(formatTanggalID(item.transactionDate)),
            makeWordCell(
              `${DOC_TYPE_LABELS[item.docType]}${item.receiptNumber ? ` (${item.receiptNumber})` : ''}`
            ),
            makeWordCell(`${item.vendor} — ${item.description}`),
            makeWordCell(item.category),
            makeWordCell(PAYMENT_METHOD_LABELS[item.paymentMethod]),
            ...(options.includeNotesColumn ? [makeWordCell(item.notes || '-')] : []),
            makeWordCell(formatRupiah(item.amount), { bold: true, align: AlignmentType.RIGHT }),
          ],
        })
    );

    const totalRow = new TableRow({
      children: [
        makeWordCell('', { fill: 'F8FAFC' }),
        makeWordCell('', { fill: 'F8FAFC' }),
        makeWordCell('', { fill: 'F8FAFC' }),
        makeWordCell('TOTAL REALISASI PENGELUARAN', { bold: true, fill: 'F8FAFC' }),
        makeWordCell('', { fill: 'F8FAFC' }),
        makeWordCell('', { fill: 'F8FAFC' }),
        ...(options.includeNotesColumn ? [makeWordCell('', { fill: 'F8FAFC' })] : []),
        makeWordCell(formatRupiah(totalAmount), {
          bold: true,
          fill: 'F8FAFC',
          align: AlignmentType.RIGHT,
        }),
      ],
    });

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [new TableRow({ children: headerCells }), ...detailRows, totalRow],
      }),
      new Paragraph({ spacing: { after: 200 }, text: '' })
    );
  }

  // Category Recap
  if (options.includeCategoryRecap || options.templateStyle === 'summary_only') {
    const categories = computeCategorySummary(entries);
    children.push(
      new Paragraph({
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: 'Rekapitulasi per Kategori',
            bold: true,
            size: 22,
            font: 'Calibri',
          }),
        ],
      }),
      new Table({
        width: { size: 70, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeWordCell('Kategori', { bold: true, fill: 'F1F5F9' }),
              makeWordCell('Jumlah Bukti', {
                bold: true,
                fill: 'F1F5F9',
                align: AlignmentType.RIGHT,
              }),
              makeWordCell('Subtotal', {
                bold: true,
                fill: 'F1F5F9',
                align: AlignmentType.RIGHT,
              }),
            ],
          }),
          ...categories.map(
            ([cat, stat]) =>
              new TableRow({
                children: [
                  makeWordCell(cat),
                  makeWordCell(String(stat.count), { align: AlignmentType.RIGHT }),
                  makeWordCell(formatRupiah(stat.total), {
                    bold: true,
                    align: AlignmentType.RIGHT,
                  }),
                ],
              })
          ),
        ],
      }),
      new Paragraph({ spacing: { after: 240 }, text: '' })
    );
  }

  // Signature table
  if (options.includeSignatures) {
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: 'Disusun Oleh,', size: 20, font: 'Calibri' })],
                  }),
                  new Paragraph({ spacing: { before: 700 }, text: '' }),
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: options.preparerName || 'Penyusun Laporan',
                        bold: true,
                        underline: {},
                        size: 20,
                        font: 'Calibri',
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({ text: 'Mengetahui / Pemeriksa,', size: 20, font: 'Calibri' }),
                    ],
                  }),
                  new Paragraph({ spacing: { before: 700 }, text: '' }),
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: options.approverName || 'Bendahara / Penanggung Jawab',
                        bold: true,
                        underline: {},
                        size: 20,
                        font: 'Calibri',
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  }

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: mmToTwips(isLandscape ? hMm : wMm),
              height: mmToTwips(isLandscape ? wMm : hMm),
              orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: {
              top: mmToTwips(16),
              bottom: mmToTwips(16),
              left: mmToTwips(16),
              right: mmToTwips(16),
            },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  const baseName = activeReportBatch?.reportNumber || `Laporan_${budget.title}`;
  triggerBlobDownload(blob, buildSafeFilename(baseName, 'docx'));
}
