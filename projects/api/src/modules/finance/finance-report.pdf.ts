import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
  type RGB,
} from 'pdf-lib';
import type { FinanceReport, ReportBudget } from './finance-report.js';

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 42;
const CONTENT = PAGE.width - MARGIN * 2;
const TOP = PAGE.height - MARGIN;
const FLOOR = MARGIN + 30;

const INK = hex('#1f242b');
const MUTED = hex('#6b7280');
const LINE = hex('#dde1e6');
const SOFT = hex('#f6f7f9');
const PAPER = rgb(1, 1, 1);
const INCOME = hex('#2e9e6b');
const EXPENSE = hex('#e26a6a');
const WARN = hex('#f0a81e');
const SLICES = [
  '#2e9e6b',
  '#f0a81e',
  '#e26a6a',
  '#5d7082',
  '#b47a5a',
  '#7a6ea8',
].map(hex);
const REST = hex('#c7ccd3');

const decimal = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

export async function renderFinanceReportPdf(
  report: FinanceReport,
): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Laporan Keuangan ${periodLabel(report)}`);
  pdf.setCreator('Satsy');
  pdf.setProducer('Satsy');
  const sheet = new Sheet(
    pdf,
    await pdf.embedFont(StandardFonts.Helvetica),
    await pdf.embedFont(StandardFonts.HelveticaBold),
  );

  drawHeader(sheet, report);
  drawTotals(sheet, report);
  drawHighlights(sheet, report);
  drawTrend(sheet, report);
  drawCategories(sheet, report);
  sheet.break();
  drawSources(sheet, report);
  drawBudgets(sheet, report);
  drawTopExpenses(sheet, report);
  drawTopPayees(sheet, report);
  if (report.includeTransactions) drawAppendix(sheet, report);
  drawFooters(sheet, report);

  return Buffer.from(await pdf.save());
}

/** A cursor over a stack of A4 pages: `y` is the top edge of the next block. */
class Sheet {
  readonly pages: PDFPage[] = [];
  page!: PDFPage;
  y = TOP;

  constructor(
    private readonly pdf: PDFDocument,
    readonly regular: PDFFont,
    readonly bold: PDFFont,
  ) {
    this.break();
  }

  break(): void {
    this.page = this.pdf.addPage([PAGE.width, PAGE.height]);
    this.pages.push(this.page);
    this.y = TOP;
  }

  ensure(height: number): void {
    if (this.y - height < FLOOR) this.break();
  }

  font(bold?: boolean): PDFFont {
    return bold ? this.bold : this.regular;
  }

  width(value: string, size: number, bold?: boolean): number {
    return this.font(bold).widthOfTextAtSize(safe(value), size);
  }

  /** `x` is the left edge, or the right/centre anchor when `align` says so. */
  text(
    value: string,
    x: number,
    baseline: number,
    options: {
      size?: number;
      bold?: boolean;
      color?: RGB;
      align?: 'left' | 'right' | 'center';
      max?: number;
    } = {},
  ): void {
    const size = options.size ?? 8.5;
    const text = options.max
      ? clip(safe(value), this.font(options.bold), size, options.max)
      : safe(value);
    if (!text) return;
    const width = this.font(options.bold).widthOfTextAtSize(text, size);
    const left =
      options.align === 'right'
        ? x - width
        : options.align === 'center'
          ? x - width / 2
          : x;
    this.page.drawText(text, {
      x: left,
      y: baseline,
      size,
      font: this.font(options.bold),
      color: options.color ?? INK,
    });
  }
}

function drawHeader(sheet: Sheet, report: FinanceReport): void {
  sheet.text('SATSY', MARGIN, sheet.y - 9, {
    size: 8,
    bold: true,
    color: MUTED,
  });
  sheet.text('Laporan Keuangan', MARGIN, sheet.y - 31, {
    size: 20,
    bold: true,
  });
  sheet.text(
    `${periodLabel(report)}  ·  ${report.timezone}`,
    MARGIN,
    sheet.y - 45,
    {
      size: 8.5,
      color: MUTED,
    },
  );

  const right = PAGE.width - MARGIN;
  sheet.text(report.owner.name, right, sheet.y - 9, {
    size: 9,
    bold: true,
    align: 'right',
    max: 220,
  });
  sheet.text(report.owner.email, right, sheet.y - 21, {
    size: 8,
    color: MUTED,
    align: 'right',
    max: 220,
  });
  sheet.text(
    `Dicetak ${stamp(report.printedAt, report.timezone)}`,
    right,
    sheet.y - 45,
    { size: 8, color: MUTED, align: 'right' },
  );

  sheet.y -= 56;
  rule(sheet);
  sheet.y -= 16;
}

function drawTotals(sheet: Sheet, report: FinanceReport): void {
  const gap = 10;
  const width = (CONTENT - gap * 3) / 4;
  const height = 70;
  const cards: { label: string; value: string; note: string; color: RGB }[] = [
    {
      label: 'PEMASUKAN',
      value: money(report.income),
      note: deltaNote(report.incomeDelta),
      color: INCOME,
    },
    {
      label: 'PENGELUARAN',
      value: money(report.expense),
      note: deltaNote(report.expenseDelta),
      color: EXPENSE,
    },
    {
      label: report.net < 0 ? 'DEFISIT' : 'SURPLUS',
      value: money(report.net),
      note:
        report.savingRate === null
          ? 'Belum ada pemasukan'
          : `Tingkat tabungan ${percent(report.savingRate, 1)}`,
      color: report.net < 0 ? EXPENSE : INCOME,
    },
    {
      label: 'TRANSAKSI',
      value: decimal.format(report.transactionCount),
      note: `${decimal.format(Math.round(report.days))} hari periode`,
      color: INK,
    },
  ];

  cards.forEach((card, index) => {
    const x = MARGIN + index * (width + gap);
    sheet.page.drawRectangle({
      x,
      y: sheet.y - height,
      width,
      height,
      color: SOFT,
      borderColor: LINE,
      borderWidth: 0.7,
    });
    sheet.page.drawRectangle({
      x,
      y: sheet.y - height,
      width: 2.5,
      height,
      color: card.color,
    });
    sheet.text(card.label, x + 11, sheet.y - 19, {
      size: 6.8,
      bold: true,
      color: MUTED,
    });
    sheet.text(card.value, x + 11, sheet.y - 38, {
      size: 13,
      bold: true,
      color: card.color,
      max: width - 20,
    });
    sheet.text(card.note, x + 11, sheet.y - 55, {
      size: 6.8,
      color: MUTED,
      max: width - 20,
    });
  });

  sheet.y -= height + 14;
}

function drawHighlights(sheet: Sheet, report: FinanceReport): void {
  const height = 52;
  const items: [string, string][] = [
    ['Rata-rata keluar / hari', money(report.expensePerDay)],
    [
      'Kategori terbesar',
      report.categories[0]
        ? `${title(report.categories[0].category)} · ${percent(report.categories[0].share)}`
        : '—',
    ],
    [
      report.bucket === 'day' ? 'Hari terboros' : 'Periode terboros',
      report.busiest
        ? `${bucketLabel(report.busiest.bucket, report.bucket)} · ${money(report.busiest.expense)}`
        : '—',
    ],
    ['Pengeluaran periode lalu', money(report.comparison.expense)],
  ];

  sheet.page.drawRectangle({
    x: MARGIN,
    y: sheet.y - height,
    width: CONTENT,
    height,
    borderColor: LINE,
    borderWidth: 0.7,
  });
  const width = CONTENT / items.length;
  items.forEach(([label, value], index) => {
    const x = MARGIN + index * width;
    if (index > 0)
      sheet.page.drawLine({
        start: { x, y: sheet.y - 10 },
        end: { x, y: sheet.y - height + 10 },
        thickness: 0.7,
        color: LINE,
      });
    sheet.text(label, x + 12, sheet.y - 19, { size: 6.8, color: MUTED });
    sheet.text(value, x + 12, sheet.y - 36, {
      size: 10,
      bold: true,
      max: width - 22,
    });
  });

  sheet.y -= height + 18;
}

function drawTrend(sheet: Sheet, report: FinanceReport): void {
  heading(sheet, 'Tren pemasukan & pengeluaran', trendCaption(report.bucket));
  const height = 168;
  sheet.ensure(height);

  const padding = { left: 58, right: 10, top: 16, bottom: 24 };
  const plotWidth = CONTENT - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const left = MARGIN + padding.left;
  const top = sheet.y - padding.top;
  const rows = report.timeline;
  const ceiling = niceCeil(
    Math.max(1, ...rows.map((row) => Math.max(row.income, row.expense))),
  );

  legend(sheet, PAGE.width - MARGIN, sheet.y - 6, [
    ['Pemasukan', INCOME],
    ['Pengeluaran', EXPENSE],
  ]);

  for (let step = 0; step <= 4; step += 1) {
    const y = top - (plotHeight * step) / 4;
    sheet.page.drawLine({
      start: { x: left, y },
      end: { x: left + plotWidth, y },
      thickness: 0.5,
      color: step === 4 ? LINE : SOFT,
    });
    sheet.text(shortMoney((ceiling * (4 - step)) / 4), left - 6, y - 2.4, {
      size: 6.5,
      color: MUTED,
      align: 'right',
    });
  }

  const at = (index: number) =>
    rows.length > 1 ? (index * plotWidth) / (rows.length - 1) : plotWidth / 2;
  const height0 = (value: number) =>
    plotHeight - (value / ceiling) * plotHeight;

  for (const [key, color] of [
    ['income', INCOME],
    ['expense', EXPENSE],
  ] as const) {
    const points = rows.map(
      (row, index) => `${at(index).toFixed(2)} ${height0(row[key]).toFixed(2)}`,
    );
    if (!points.length) continue;
    const line = `M ${points[0]} ${points
      .slice(1)
      .map((point) => `L ${point}`)
      .join(' ')}`;
    sheet.page.drawSvgPath(
      `${line} L ${at(rows.length - 1).toFixed(2)} ${plotHeight} L ${at(0).toFixed(2)} ${plotHeight} Z`,
      { x: left, y: top, color, opacity: 0.1, borderWidth: 0 },
    );
    sheet.page.drawSvgPath(line, {
      x: left,
      y: top,
      borderColor: color,
      borderWidth: 1.4,
      borderLineCap: 1,
    });
  }

  for (const index of labelStops(rows.length)) {
    sheet.text(
      bucketLabel(rows[index].bucket, report.bucket),
      left + at(index),
      top - plotHeight - 12,
      { size: 6.5, color: MUTED, align: 'center' },
    );
  }

  sheet.y -= height + 18;
}

function drawCategories(sheet: Sheet, report: FinanceReport): void {
  heading(sheet, 'Pengeluaran per kategori');
  const height = 186;
  sheet.ensure(height);

  const top = report.categories.slice(0, SLICES.length);
  const rest = report.categories.slice(SLICES.length);
  const restAmount = rest.reduce((sum, row) => sum + row.amount, 0);
  const rows = [
    ...top.map((row, index) => ({ ...row, color: SLICES[index] })),
    ...(restAmount > 0
      ? [
          {
            category: `${rest.length} kategori lainnya`,
            amount: restAmount,
            share: report.expense > 0 ? restAmount / report.expense : 0,
            color: REST,
          },
        ]
      : []),
  ];

  const size = 150;
  donut(
    sheet,
    MARGIN + 14,
    sheet.y - 12,
    size,
    rows.map((row) => ({ value: row.amount, color: row.color })),
  );
  sheet.text(
    money(report.expense),
    MARGIN + 14 + size / 2,
    sheet.y - 12 - size / 2 - 1,
    {
      size: 9.5,
      bold: true,
      align: 'center',
    },
  );
  sheet.text(
    'total keluar',
    MARGIN + 14 + size / 2,
    sheet.y - 12 - size / 2 - 12,
    {
      size: 6.5,
      color: MUTED,
      align: 'center',
    },
  );

  const listX = MARGIN + size + 42;
  const listWidth = PAGE.width - MARGIN - listX;
  let y = sheet.y - 12;
  if (!rows.length) {
    sheet.text('Belum ada pengeluaran pada periode ini.', listX, y - 10, {
      size: 8.5,
      color: MUTED,
    });
  }
  for (const row of rows) {
    sheet.page.drawRectangle({
      x: listX,
      y: y - 9,
      width: 7,
      height: 7,
      color: row.color,
    });
    sheet.text(title(row.category), listX + 13, y - 9, {
      size: 8.5,
      max: listWidth - 150,
    });
    sheet.text(money(row.amount), listX + listWidth - 44, y - 9, {
      size: 8.5,
      align: 'right',
      bold: true,
    });
    sheet.text(percent(row.share), listX + listWidth, y - 9, {
      size: 8.5,
      color: MUTED,
      align: 'right',
    });
    sheet.page.drawRectangle({
      x: listX + 13,
      y: y - 17,
      width: (listWidth - 13) * Math.min(row.share, 1),
      height: 2.5,
      color: row.color,
      opacity: 0.45,
    });
    y -= 25;
  }

  sheet.y -= height;
}

function drawSources(sheet: Sheet, report: FinanceReport): void {
  heading(
    sheet,
    'Sumber pembayaran',
    'Dompet, rekening, atau metode bayar yang tercatat.',
  );
  table(
    sheet,
    [
      { label: 'Sumber', width: 195 },
      { label: 'Transaksi', width: 70, align: 'right' },
      { label: 'Masuk', width: 123, align: 'right' },
      { label: 'Keluar', width: 123, align: 'right' },
    ],
    report.sources.map((row) => [
      { text: row.source ?? 'Tidak dicatat', muted: !row.source },
      { text: decimal.format(row.count) },
      {
        text: row.income ? money(row.income) : '—',
        color: row.income ? INCOME : MUTED,
      },
      {
        text: row.expense ? money(row.expense) : '—',
        color: row.expense ? EXPENSE : MUTED,
      },
    ]),
    'Belum ada sumber pembayaran tercatat.',
  );
  sheet.y -= 18;
}

function drawBudgets(sheet: Sheet, report: FinanceReport): void {
  heading(
    sheet,
    'Status budget',
    'Dihitung per siklus budget, bukan per periode laporan.',
  );
  if (!report.budgets.length) {
    empty(sheet, 'Belum ada budget aktif.');
    sheet.y -= 18;
    return;
  }

  for (const budget of report.budgets) {
    sheet.ensure(42);
    const spent = budget.spentIdr ?? 0;
    const ratio = budget.limitIdr > 0 ? spent / budget.limitIdr : 0;
    const color = ratio >= 1 ? EXPENSE : ratio >= 0.75 ? WARN : INCOME;
    sheet.text(budgetLabel(budget), MARGIN, sheet.y - 9, {
      size: 8.5,
      bold: true,
      max: CONTENT - 180,
    });
    sheet.text(
      `${money(spent)} dari ${money(budget.limitIdr)}`,
      PAGE.width - MARGIN - 44,
      sheet.y - 9,
      { size: 8.5, align: 'right' },
    );
    sheet.text(percent(ratio), PAGE.width - MARGIN, sheet.y - 9, {
      size: 8.5,
      bold: true,
      color,
      align: 'right',
    });
    sheet.page.drawRectangle({
      x: MARGIN,
      y: sheet.y - 20,
      width: CONTENT,
      height: 5,
      color: SOFT,
    });
    sheet.page.drawRectangle({
      x: MARGIN,
      y: sheet.y - 20,
      width: CONTENT * Math.min(Math.max(ratio, 0), 1),
      height: 5,
      color,
    });
    sheet.text(
      ratio >= 1
        ? `Lewat ${money(spent - budget.limitIdr)}`
        : `Sisa ${money(budget.limitIdr - spent)}`,
      MARGIN,
      sheet.y - 31,
      { size: 7, color: ratio >= 1 ? EXPENSE : MUTED },
    );
    sheet.text(
      `${budget.periodStart} s/d ${budget.periodEnd}`,
      PAGE.width - MARGIN,
      sheet.y - 31,
      { size: 7, color: MUTED, align: 'right' },
    );
    sheet.y -= 42;
  }
  sheet.y -= 6;
}

function drawTopExpenses(sheet: Sheet, report: FinanceReport): void {
  heading(sheet, 'Pengeluaran terbesar');
  table(
    sheet,
    [
      { label: 'Tanggal', width: 82 },
      { label: 'Keterangan', width: 231 },
      { label: 'Kategori', width: 90 },
      { label: 'Nominal', width: 108, align: 'right' },
    ],
    report.topExpenses.map((row) => [
      { text: stamp(row.occurredAt, report.timezone) },
      { text: row.merchant?.trim() || row.description?.trim() || '—' },
      { text: title(row.category) },
      { text: money(row.amountIdr), bold: true, color: EXPENSE },
    ]),
    'Belum ada pengeluaran pada periode ini.',
  );
  sheet.y -= 18;
}

function drawTopPayees(sheet: Sheet, report: FinanceReport): void {
  heading(sheet, 'Tujuan pengeluaran teratas');
  table(
    sheet,
    [
      { label: 'Tempat / tujuan', width: 285 },
      { label: 'Transaksi', width: 90, align: 'right' },
      { label: 'Total', width: 136, align: 'right' },
    ],
    report.topPayees.map((row) => [
      { text: row.name },
      { text: decimal.format(row.count) },
      { text: money(row.amount), bold: true },
    ]),
    'Belum ada data tempat atau tujuan.',
  );
}

function drawAppendix(sheet: Sheet, report: FinanceReport): void {
  sheet.break();
  heading(
    sheet,
    'Lampiran: daftar transaksi',
    `${decimal.format(report.transactions.length)} transaksi, urut dari yang terbaru.`,
  );
  table(
    sheet,
    [
      { label: 'Tanggal', width: 72 },
      { label: 'Jenis', width: 42 },
      { label: 'Kategori', width: 66 },
      { label: 'Keterangan', width: 165 },
      { label: 'Sumber', width: 62 },
      { label: 'Nominal', width: 104, align: 'right' },
    ],
    report.transactions.map((row) => [
      { text: stamp(row.occurredAt, report.timezone) },
      {
        text: row.type === 'income' ? 'Masuk' : 'Keluar',
        color: row.type === 'income' ? INCOME : EXPENSE,
      },
      { text: title(row.category) },
      {
        text: [row.merchant?.trim(), row.description?.trim()]
          .filter(Boolean)
          .join(' — '),
      },
      { text: row.paymentSource ?? '—', muted: !row.paymentSource },
      {
        text: `${row.type === 'income' ? '+' : '-'}${money(row.amountIdr)}`,
        bold: true,
        color: row.type === 'income' ? INCOME : EXPENSE,
      },
    ]),
    'Tidak ada transaksi sesuai filter.',
    {
      zebra: true,
      size: 7.5,
      subtotal: (from, to) => {
        const slice = report.transactions.slice(from, to + 1);
        const sum = (type: 'income' | 'expense') =>
          slice
            .filter((row) => row.type === type)
            .reduce((total, row) => total + row.amountIdr, 0);
        return `Subtotal halaman — masuk ${money(sum('income'))} · keluar ${money(sum('expense'))}`;
      },
    },
  );
  sheet.ensure(24);
  sheet.page.drawRectangle({
    x: MARGIN,
    y: sheet.y - 20,
    width: CONTENT,
    height: 20,
    color: SOFT,
  });
  sheet.text('TOTAL PERIODE', MARGIN + 8, sheet.y - 13.5, {
    size: 7.5,
    bold: true,
  });
  sheet.text(
    `masuk ${money(report.income)} · keluar ${money(report.expense)} · selisih ${money(report.net)}`,
    PAGE.width - MARGIN - 8,
    sheet.y - 13.5,
    { size: 7.5, bold: true, align: 'right' },
  );
  sheet.y -= 20;
}

function drawFooters(sheet: Sheet, report: FinanceReport): void {
  const total = sheet.pages.length;
  sheet.pages.forEach((page, index) => {
    page.drawLine({
      start: { x: MARGIN, y: MARGIN + 17 },
      end: { x: PAGE.width - MARGIN, y: MARGIN + 17 },
      thickness: 0.5,
      color: LINE,
    });
    const note = safe(
      `Satsy · ${periodLabel(report)} · dihitung dari transaksi yang tercatat`,
    );
    page.drawText(note, {
      x: MARGIN,
      y: MARGIN + 7,
      size: 6.8,
      font: sheet.regular,
      color: MUTED,
    });
    const pages = `Halaman ${index + 1} dari ${total}`;
    page.drawText(pages, {
      x: PAGE.width - MARGIN - sheet.regular.widthOfTextAtSize(pages, 6.8),
      y: MARGIN + 7,
      size: 6.8,
      font: sheet.regular,
      color: MUTED,
    });
  });
}

interface Column {
  label: string;
  width: number;
  align?: 'left' | 'right';
}

interface Cell {
  text: string;
  bold?: boolean;
  color?: RGB;
  muted?: boolean;
}

function table(
  sheet: Sheet,
  columns: Column[],
  rows: Cell[][],
  fallback: string,
  options: {
    zebra?: boolean;
    size?: number;
    /** Drawn before each page break, over the row index range left behind. */
    subtotal?: (from: number, to: number) => string;
  } = {},
): void {
  if (!rows.length) {
    empty(sheet, fallback);
    return;
  }
  const size = options.size ?? 8;
  const rowHeight = size + 8.5;
  const headerHeight = 18;
  sheet.ensure(headerHeight + rowHeight * 2);
  let first = 0;
  header(sheet, columns, headerHeight, size);

  rows.forEach((row, index) => {
    if (sheet.y - rowHeight < FLOOR) {
      if (options.subtotal) {
        sheet.text(
          options.subtotal(first, index - 1),
          PAGE.width - MARGIN,
          sheet.y - 9,
          {
            size: size - 0.8,
            color: MUTED,
            align: 'right',
          },
        );
      }
      sheet.break();
      first = index;
      header(sheet, columns, headerHeight, size);
    }
    if (options.zebra && index % 2 === 1) {
      sheet.page.drawRectangle({
        x: MARGIN,
        y: sheet.y - rowHeight,
        width: CONTENT,
        height: rowHeight,
        color: SOFT,
      });
    }
    let x = MARGIN;
    columns.forEach((column, position) => {
      const cell = row[position];
      if (cell) {
        sheet.text(
          cell.text || '—',
          column.align === 'right' ? x + column.width - 6 : x + 6,
          sheet.y - rowHeight + 6,
          {
            size,
            bold: cell.bold,
            color: cell.color ?? (cell.muted ? MUTED : INK),
            align: column.align,
            max: column.width - 12,
          },
        );
      }
      x += column.width;
    });
    sheet.page.drawLine({
      start: { x: MARGIN, y: sheet.y - rowHeight },
      end: { x: PAGE.width - MARGIN, y: sheet.y - rowHeight },
      thickness: 0.4,
      color: LINE,
    });
    sheet.y -= rowHeight;
  });

  if (options.subtotal) {
    sheet.ensure(14);
    sheet.text(
      options.subtotal(first, rows.length - 1),
      PAGE.width - MARGIN,
      sheet.y - 9,
      {
        size: size - 0.8,
        color: MUTED,
        align: 'right',
      },
    );
    sheet.y -= 14;
  }
}

function header(
  sheet: Sheet,
  columns: Column[],
  height: number,
  size: number,
): void {
  sheet.page.drawRectangle({
    x: MARGIN,
    y: sheet.y - height,
    width: CONTENT,
    height,
    color: SOFT,
    borderColor: LINE,
    borderWidth: 0.5,
  });
  let x = MARGIN;
  for (const column of columns) {
    sheet.text(
      column.label.toUpperCase(),
      column.align === 'right' ? x + column.width - 6 : x + 6,
      sheet.y - height + 6,
      { size: size - 1.2, bold: true, color: MUTED, align: column.align },
    );
    x += column.width;
  }
  sheet.y -= height;
}

function heading(sheet: Sheet, text: string, subtitle?: string): void {
  sheet.ensure(subtitle ? 38 : 26);
  sheet.text(text, MARGIN, sheet.y - 11, { size: 11.5, bold: true });
  sheet.y -= 16;
  if (subtitle) {
    sheet.text(subtitle, MARGIN, sheet.y - 8, { size: 7.5, color: MUTED });
    sheet.y -= 11;
  }
  sheet.y -= 5;
}

function empty(sheet: Sheet, text: string): void {
  sheet.ensure(26);
  sheet.page.drawRectangle({
    x: MARGIN,
    y: sheet.y - 26,
    width: CONTENT,
    height: 26,
    color: SOFT,
    borderColor: LINE,
    borderWidth: 0.5,
  });
  sheet.text(text, MARGIN + 10, sheet.y - 17, { size: 8, color: MUTED });
  sheet.y -= 26;
}

function rule(sheet: Sheet): void {
  sheet.page.drawLine({
    start: { x: MARGIN, y: sheet.y },
    end: { x: PAGE.width - MARGIN, y: sheet.y },
    thickness: 0.8,
    color: INK,
  });
}

function legend(
  sheet: Sheet,
  right: number,
  baseline: number,
  entries: [string, RGB][],
): void {
  let x = right;
  for (const [label, color] of [...entries].reverse()) {
    sheet.text(label, x, baseline, { size: 7, color: MUTED, align: 'right' });
    x -= sheet.width(label, 7) + 6;
    sheet.page.drawRectangle({
      x: x - 6,
      y: baseline - 0.5,
      width: 6,
      height: 6,
      color,
    });
    x -= 16;
  }
}

/** Anchored at the box's top-left corner; pdf-lib flips the y axis for SVG paths. */
function donut(
  sheet: Sheet,
  x: number,
  top: number,
  size: number,
  slices: { value: number; color: RGB }[],
): void {
  const outer = size / 2;
  const inner = outer * 0.6;
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  if (total <= 0) {
    sheet.page.drawSvgPath(ring(outer, outer, outer, inner, 0, Math.PI * 2), {
      x,
      y: top,
      color: SOFT,
      borderColor: LINE,
      borderWidth: 0.6,
    });
    return;
  }
  let angle = -Math.PI / 2;
  for (const slice of slices) {
    const sweep = (slice.value / total) * Math.PI * 2;
    if (sweep <= 0) continue;
    sheet.page.drawSvgPath(
      ring(outer, outer, outer, inner, angle, angle + sweep),
      {
        x,
        y: top,
        color: slice.color,
        borderColor: PAPER,
        borderWidth: slices.length > 1 ? 1.4 : 0,
      },
    );
    angle += sweep;
  }
}

function ring(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  from: number,
  to: number,
): string {
  return [
    `M ${point(cx, cy, outer, from)}`,
    ...arc(cx, cy, outer, from, to),
    `L ${point(cx, cy, inner, to)}`,
    ...arc(cx, cy, inner, to, from),
    'Z',
  ].join(' ');
}

/** Circular arcs as cubic Béziers — pdf-lib's own arc support is not worth the risk. */
function arc(
  cx: number,
  cy: number,
  radius: number,
  from: number,
  to: number,
): string[] {
  const steps = Math.max(1, Math.ceil(Math.abs(to - from) / (Math.PI / 2)));
  const step = (to - from) / steps;
  const handle = (4 / 3) * Math.tan(step / 4) * radius;
  const segments: string[] = [];
  for (let index = 0; index < steps; index += 1) {
    const a = from + step * index;
    const b = a + step;
    const ax = cx + radius * Math.cos(a);
    const ay = cy + radius * Math.sin(a);
    const bx = cx + radius * Math.cos(b);
    const by = cy + radius * Math.sin(b);
    segments.push(
      `C ${ax - handle * Math.sin(a)} ${ay + handle * Math.cos(a)} ${bx + handle * Math.sin(b)} ${by - handle * Math.cos(b)} ${bx} ${by}`,
    );
  }
  return segments;
}

function point(cx: number, cy: number, radius: number, angle: number): string {
  return `${cx + radius * Math.cos(angle)} ${cy + radius * Math.sin(angle)}`;
}

function hex(value: string): RGB {
  const int = Number.parseInt(value.slice(1), 16);
  return rgb(
    ((int >> 16) & 255) / 255,
    ((int >> 8) & 255) / 255,
    (int & 255) / 255,
  );
}

function money(value: number): string {
  const rounded = Math.round(value);
  return `${rounded < 0 ? '-' : ''}Rp${decimal.format(Math.abs(rounded))}`;
}

function shortMoney(value: number): string {
  if (value >= 1e9) return `${compact.format(value / 1e9)} M`;
  if (value >= 1e6) return `${compact.format(value / 1e6)} jt`;
  if (value >= 1e3) return `${compact.format(value / 1e3)} rb`;
  return decimal.format(value);
}

function percent(value: number, digits = 0): string {
  return `${new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value * 100)}%`;
}

function deltaNote(value: number | null): string {
  if (value === null) return 'Tidak ada pembanding';
  const direction = value > 0 ? 'naik' : value < 0 ? 'turun' : 'sama';
  return value === 0
    ? 'Sama dengan periode lalu'
    : `${direction} ${percent(Math.abs(value))} vs periode lalu`;
}

function periodLabel(report: {
  from: string;
  to: string;
  timezone: string;
}): string {
  const options: Intl.DateTimeFormatOptions = {
    timeZone: report.timezone,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  };
  const format = new Intl.DateTimeFormat('id-ID', options);
  const start = format.format(new Date(report.from));
  const end = format.format(new Date(Date.parse(report.to) - 1));
  return start === end ? start : `${start} - ${end}`;
}

function trendCaption(bucket: 'day' | 'week' | 'month'): string {
  return bucket === 'day'
    ? 'Dikelompokkan per hari.'
    : bucket === 'week'
      ? 'Dikelompokkan per minggu (tanggal awal minggu).'
      : 'Dikelompokkan per bulan.';
}

function bucketLabel(
  bucket: string,
  granularity: 'day' | 'week' | 'month',
): string {
  const date = new Date(`${bucket}T12:00:00Z`);
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'UTC',
    ...(granularity === 'month'
      ? { month: 'short', year: '2-digit' }
      : { day: '2-digit', month: 'short' }),
  }).format(date);
}

function stamp(value: Date | string, timezone: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: timezone,
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value));
}

function budgetLabel(budget: ReportBudget): string {
  const cadence =
    budget.cadence === 'daily'
      ? 'harian'
      : budget.cadence === 'weekly'
        ? 'mingguan'
        : budget.cadence === 'monthly'
          ? 'bulanan'
          : 'sekali';
  return `${budget.category ? title(budget.category) : 'Semua kategori'} · ${cadence}`;
}

function title(value: string): string {
  return value.replace(/(^|\s)\p{Ll}/gu, (match) => match.toUpperCase());
}

function niceCeil(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5]) {
    if (value <= step * magnitude) return step * magnitude;
  }
  return 10 * magnitude;
}

/** At most eight ticks, and never the last two crammed on top of each other. */
function labelStops(count: number): number[] {
  if (count < 2) return count === 1 ? [0] : [];
  const every = Math.max(1, Math.ceil(count / 8));
  const stops: number[] = [];
  for (let index = 0; index < count; index += every) stops.push(index);
  const last = count - 1;
  if (stops[stops.length - 1] !== last) {
    if (last - stops[stops.length - 1] < every) stops.pop();
    stops.push(last);
  }
  return stops;
}

function clip(value: string, font: PDFFont, size: number, max: number): string {
  if (font.widthOfTextAtSize(value, size) <= max) return value;
  let text = value;
  while (text.length > 1 && font.widthOfTextAtSize(`${text}...`, size) > max) {
    text = text.slice(0, -1);
  }
  return `${text.trimEnd()}...`;
}

/**
 * The standard fonts speak WinAnsi only, and pdf-lib throws on anything else —
 * one emoji in a merchant name would otherwise fail the whole export.
 */
function safe(value: unknown): string {
  return String(value ?? '')
    .replace(/[\u2018\u2019\u201a]/g, "'")
    .replace(/[\u201c\u201d\u201e]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\s+/g, ' ')
    .split('')
    .filter((character) => {
      const code = character.charCodeAt(0);
      return (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff);
    })
    .join('')
    .trim();
}
