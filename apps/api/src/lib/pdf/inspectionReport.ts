import {
  PDFDocument,
  PDFFont,
  PDFPage,
  StandardFonts,
  rgb,
  pushGraphicsState,
  popGraphicsState,
  translate,
  scale as scaleOp,
  moveTo,
  lineTo,
  appendBezierCurve,
  closePath,
  fill,
  setFillingRgbColor,
} from 'pdf-lib';
import { shapeLine, wrapText, measure, fontUnit } from './arabic';

/**
 * The inspection report as a real PDF file.
 *
 * Every figure comes from the same report object the screen renders, so the paper
 * and the screen cannot drift apart. Arabic is drawn from HarfBuzz glyph outlines
 * (the shaping engine browsers use); Latin text uses the standard fonts.
 */

export type ReportLang = 'ar' | 'en';

const PAGE = { width: 595, height: 842 };
const MARGIN = 44;
const CONTENT_WIDTH = PAGE.width - MARGIN * 2;

const COLORS = {
  ink: rgb(0.09, 0.1, 0.13),
  muted: rgb(0.42, 0.45, 0.5),
  line: rgb(0.85, 0.87, 0.9),
  accent: rgb(0.05, 0.55, 0.55),
  warn: rgb(0.72, 0.22, 0.22),
  panel: rgb(0.96, 0.97, 0.98),
};

const LABELS = {
  en: {
    title: 'Inspection report',
    subtitle: 'Field engineering record',
    reportId: 'Report',
    generated: 'Generated',
    inspected: 'Inspected',
    inspector: 'Inspector',
    asset: 'Asset',
    site: 'Site',
    location: 'Location',
    capacity: 'Site capacity',
    module: 'Module',
    manufacturer: 'Manufacturer',
    model: 'Model',
    ratedPower: 'Rated power',
    area: 'Area',
    result: 'Classifier result',
    predicted: 'Predicted condition',
    confidence: 'Confidence',
    modelVersion: 'Model',
    mock: 'Demo fallback (no trained model loaded)',
    real: 'Real inference',
    probabilities: 'Class probabilities',
    telemetry: 'Electrical measurements',
    voltage: 'Voltage',
    current: 'Current',
    irradiance: 'Irradiance',
    ambient: 'Ambient temperature',
    power: 'Measured power',
    efficiency: 'Conversion efficiency',
    expected: 'Expected (datasheet)',
    performanceRatio: 'Performance ratio',
    moduleEfficiency: 'Module efficiency',
    cellTemp: 'Cell temperature',
    photo: 'Inspection photograph',
    photoMissing: 'The photograph stored with this inspection could not be attached to this file.',
    ambientDefault: ' (assumed)',
    ambientNote:
      'Ambient temperature marked "assumed" was pre-filled by the app and is not necessarily a measurement.',
    warningTitle: 'These measurements do not agree with this module',
    noTelemetry: 'No electrical measurements were recorded for this inspection.',
    recommendations: 'Recommended actions',
    notes: 'Inspector notes',
    disclaimer:
      'Decision support only. Image predictions and computed figures are not a certified electrical diagnostic and do not authorise any warranty claim. Photovoltaic systems carry lethal voltages and require on-site validation by a certified technician.',
    page: 'Page',
    of: 'of',
  },
  ar: {
    title: 'تقرير فحص',
    subtitle: 'سجل هندسي ميداني',
    reportId: 'رقم التقرير',
    generated: 'تاريخ الإصدار',
    inspected: 'تاريخ الفحص',
    inspector: 'الفاحص',
    asset: 'الأصل',
    site: 'الموقع',
    location: 'المكان',
    capacity: 'قدرة الموقع',
    module: 'اللوح',
    manufacturer: 'الشركة المصنّعة',
    model: 'الموديل',
    ratedPower: 'القدرة الاسمية',
    area: 'المساحة',
    result: 'نتيجة التصنيف',
    predicted: 'الحالة المكتشفة',
    confidence: 'الثقة',
    modelVersion: 'الموديل',
    mock: 'نتيجة بديلة تجريبية (لا يوجد موديل مدرَّب محمَّل)',
    real: 'استدلال حقيقي',
    probabilities: 'احتمالات الفئات الست',
    telemetry: 'القياسات الكهربائية',
    voltage: 'الجهد',
    current: 'التيار',
    irradiance: 'الإشعاع',
    ambient: 'حرارة الجو',
    power: 'القدرة المقاسة',
    efficiency: 'كفاءة التحويل',
    expected: 'المتوقع (ورقة البيانات)',
    performanceRatio: 'نسبة الأداء',
    moduleEfficiency: 'كفاءة اللوح',
    cellTemp: 'حرارة الخلية',
    photo: 'صورة الفحص',
    photoMissing: 'تعذّر إرفاق الصورة المحفوظة مع هذا الفحص.',
    ambientDefault: ' (افتراضي)',
    ambientNote: 'حرارة الجو المعلَّمة «افتراضي» قيمة يملأها التطبيق، وليست قياسًا بالضرورة.',
    warningTitle: 'هذه القياسات لا تتفق مع هذا اللوح',
    noTelemetry: 'لم تُسجَّل قياسات كهربائية مع هذا الفحص.',
    recommendations: 'الإجراءات الموصى بها',
    notes: 'ملاحظات الفاحص',
    disclaimer:
      'أداة مساعدة للقرار فقط. نتائج تصنيف الصور والأرقام المحسوبة ليست تشخيصًا كهربائيًا معتمدًا ولا تخوّل أي مطالبة ضمان. الأنظمة الكهروضوئية تحمل جهدًا قاتلًا وتحتاج تحققًا ميدانيًا من فني معتمد.',
    page: 'صفحة',
    of: 'من',
  },
} as const;


interface DrawContext {
  pdf: PDFDocument;
  page: PDFPage;
  lang: ReportLang;
  font: PDFFont;
  bold: PDFFont;
  /** Baseline of the next line, measured up from the bottom of the page. */
  y: number;
  /** Text repeated at the top of every page after the first, at the two margins. */
  runningLeft: string;
  runningRight: string;
}

const pathOps = (d: string) => {
  const ops: any[] = [];
  // HarfBuzz writes absolute commands and plain decimals, but relative commands and
  // exponent notation are cheap to accept and keep the parser from mangling a glyph.
  const tokens = d.match(/[MLQCZmlqcz]|-?\d*\.?\d+(?:[eE][-+]?\d+)?/g) || [];
  let i = 0;
  let cmd: string | null = null;
  let cur = [0, 0];
  let start = [0, 0];
  const num = () => parseFloat(tokens[i++]);

  while (i < tokens.length) {
    if (/[MLQCZmlqcz]/.test(tokens[i])) cmd = tokens[i++];
    if (!cmd) {
      i++;
      continue;
    }
    const rel = cmd === cmd.toLowerCase() && cmd !== 'z';
    const dx = rel ? cur[0] : 0;
    const dy = rel ? cur[1] : 0;
    if (cmd === 'M' || cmd === 'm') {
      const x = num() + dx;
      const y = num() + dy;
      cur = [x, y];
      start = [x, y];
      ops.push(moveTo(x, y));
      cmd = rel ? 'l' : 'L';
    } else if (cmd === 'L' || cmd === 'l') {
      const x = num() + dx;
      const y = num() + dy;
      cur = [x, y];
      ops.push(lineTo(x, y));
    } else if (cmd === 'Q' || cmd === 'q') {
      const x1 = num() + dx;
      const y1 = num() + dy;
      const x = num() + dx;
      const y = num() + dy;
      ops.push(
        appendBezierCurve(
          cur[0] + (2 / 3) * (x1 - cur[0]),
          cur[1] + (2 / 3) * (y1 - cur[1]),
          x + (2 / 3) * (x1 - x),
          y + (2 / 3) * (y1 - y),
          x,
          y
        )
      );
      cur = [x, y];
    } else if (cmd === 'C' || cmd === 'c') {
      const x1 = num() + dx;
      const y1 = num() + dy;
      const x2 = num() + dx;
      const y2 = num() + dy;
      const x = num() + dx;
      const y = num() + dy;
      ops.push(appendBezierCurve(x1, y1, x2, y2, x, y));
      cur = [x, y];
    } else if (cmd === 'Z' || cmd === 'z') {
      ops.push(closePath());
      cur = [...start];
      cmd = null;
    } else {
      i++;
    }
  }
  return ops;
};

const isArabicText = (text: string) => /[\u0600-\u06FF]/.test(text);

/**
 * Draw one line of shaped text. HarfBuzz returns glyphs in visual order with the outlines
 * already pointing the same way as the page, so the pen walks right and the outlines are
 * scaled as they are. A right-to-left line is simply placed so its first run ends at the
 * right margin, and its runs are laid out from the left edge inwards.
 */
const drawArabicLine = async (
  ctx: DrawContext,
  text: string,
  opts: { x: number; y: number; size: number; color?: any; align?: 'left' | 'right' }
) => {
  const { x, y, size, color = COLORS.ink, align = 'right' } = opts;
  const shaped = await shapeLine(text);
  const unit = fontUnit();
  const s = size / unit;
  const width = (shaped.width / unit) * size;
  const ordered = shaped.rtl ? [...shaped.runs].reverse() : shaped.runs;
  let pen = align === 'right' ? x - width : x;

  for (const run of ordered) {
    for (const glyph of run.glyphs) {
      if (glyph.path) {
        ctx.page.pushOperators(
          pushGraphicsState(),
          translate(pen + glyph.xOffset * s, y + glyph.yOffset * s),
          scaleOp(s, s),
          setFillingRgbColor(color.red, color.green, color.blue),
          ...pathOps(glyph.path),
          fill(),
          popGraphicsState()
        );
      }
      pen += glyph.advance * s;
    }
  }
  return width;
};

/** One line of text, in the report's language, aligned to its margin. */
const drawLine = async (
  ctx: DrawContext,
  text: string,
  opts: { x: number; y: number; size: number; color?: any; bold?: boolean; align?: 'left' | 'right' }
) => {
  const { x, y, size, color = COLORS.ink, bold = false, align } = opts;
  const alignTo = align ?? (ctx.lang === 'ar' ? 'right' : 'left');

  if (isArabicText(text)) {
    return drawArabicLine(ctx, text, { x, y, size, color, align: alignTo });
  }

  const font = bold ? ctx.bold : ctx.font;
  const width = font.widthOfTextAtSize(text, size);
  ctx.page.drawText(text, { x: alignTo === 'right' ? x - width : x, y, size, font, color });
  return width;
};

/** Width of a line at a given size, whichever way it is drawn. */
const measureLine = async (ctx: DrawContext, text: string, size: number) => {
  if (isArabicText(text)) return measure(text, size);
  return ctx.font.widthOfTextAtSize(text, size);
};

/**
 * Break a paragraph for the current font. Latin runs are measured by the embedded
 * PDF font; only Arabic needs the shaping engine, so plain text never pays for it.
 */
const wrapForContext = async (ctx: DrawContext, text: string, size: number, maxWidth: number): Promise<string[]> => {
  if (isArabicText(text)) return wrapText(text, size, maxWidth);

  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.font.widthOfTextAtSize(candidate, size) > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
};

/**
 * A value that has to stay on one line: the type is reduced until it fits, and only a
 * value that still does not fit at the smallest size is cut short.
 */
const drawFitted = async (
  ctx: DrawContext,
  text: string,
  opts: { x: number; y: number; size: number; maxWidth: number; color?: any; bold?: boolean; align?: 'left' | 'right' }
) => {
  const { maxWidth } = opts;
  let size = opts.size;
  let value = text;
  let width = await measureLine(ctx, value, size);

  while (width > maxWidth && size > 7) {
    size -= 0.5;
    width = await measureLine(ctx, value, size);
  }

  if (width > maxWidth) {
    const chars = value.split('');
    while (chars.length > 1 && width > maxWidth) {
      chars.pop();
      value = `${chars.join('')}…`;
      width = await measureLine(ctx, value, size);
    }
  }

  await drawLine(ctx, value, { ...opts, size });
  return size;
};

/** Footer geometry: content stops above the rule, the page number sits in the margin. */
const FOOTER = {
  ruleY: MARGIN + 34,
  disclaimerY: MARGIN + 24,
  pageNumberY: MARGIN - 12,
  limit: MARGIN + 48,
};

const TOP = PAGE.height - MARGIN;

/** Start a page, and give every page after the first a running head. */
const startPage = async (ctx: DrawContext) => {
  const page = ctx.pdf.addPage([PAGE.width, PAGE.height]);
  ctx.page = page;
  ctx.y = TOP;

  if (ctx.pdf.getPageCount() > 1) {
    await drawLine(ctx, ctx.runningLeft, { x: MARGIN, y: TOP - 2, size: 7.5, color: COLORS.muted, align: 'left' });
    await drawLine(ctx, ctx.runningRight, { x: PAGE.width - MARGIN, y: TOP - 2, size: 7.5, color: COLORS.muted, align: 'right' });
    page.drawLine({
      start: { x: MARGIN, y: TOP - 8 },
      end: { x: PAGE.width - MARGIN, y: TOP - 8 },
      thickness: 0.5,
      color: COLORS.line,
    });
    ctx.y = TOP - 26;
  }
  return page;
};

/** Move to a new page when the next block would not fit above the footer. */
const ensure = async (ctx: DrawContext, height: number) => {
  if (ctx.y - height < FOOTER.limit) await startPage(ctx);
};

const edgeOf = (ctx: DrawContext) => (ctx.lang === 'ar' ? PAGE.width - MARGIN : MARGIN);

/** A paragraph that wraps inside the content width and flows onto the next page. */
const drawParagraph = async (
  ctx: DrawContext,
  text: string,
  opts: { size: number; color?: any; maxWidth?: number; lineGap?: number; indent?: number }
) => {
  const { size, color = COLORS.ink, maxWidth = CONTENT_WIDTH, lineGap = size * 0.55, indent = 0 } = opts;
  const lines = await wrapForContext(ctx, text, size, maxWidth - indent);
  const step = size + lineGap;

  for (const line of lines) {
    await ensure(ctx, step);
    await drawLine(ctx, line, { x: edgeOf(ctx), y: ctx.y, size, color });
    ctx.y -= step;
  }
};

/** A section heading, moved to the next page together with the block that follows it. */
const sectionTitle = async (ctx: DrawContext, text: string, keepWith = 0) => {
  await ensure(ctx, 34 + keepWith);
  const y = ctx.y;
  await drawLine(ctx, text, { x: edgeOf(ctx), y, size: 10.5, color: COLORS.accent, bold: true });
  ctx.page.drawLine({
    start: { x: MARGIN, y: y - 6 },
    end: { x: PAGE.width - MARGIN, y: y - 6 },
    thickness: 0.7,
    color: COLORS.line,
  });
  ctx.y = y - (ctx.lang === 'ar' ? 26 : 22);
};

/** One row of label/value pairs: the first pair at the near margin, the second across. */
const rowHeightFor = (ctx: DrawContext) => (ctx.lang === 'ar' ? 34 : 30);

const kvRow = async (ctx: DrawContext, pairs: [string, string, any?][]) => {
  const rowHeight = rowHeightFor(ctx);
  await ensure(ctx, rowHeight);
  const colWidth = CONTENT_WIDTH / 2;
  const y = ctx.y;

  for (let column = 0; column < pairs.length; column++) {
    const [label, value, color] = pairs[column];
    // Each column keeps its label directly above its own value, anchored to the same
    // margin, so a value can never be read against the other column's label.
    const anchorX = column === 0 ? edgeOf(ctx) : ctx.lang === 'ar' ? MARGIN : PAGE.width - MARGIN;
    const align = column === 0 ? undefined : ctx.lang === 'ar' ? 'left' : 'right';
    await drawLine(ctx, label, { x: anchorX, y, size: 8.5, color: COLORS.muted, align });
    await drawFitted(ctx, value, {
      x: anchorX,
      y: y - (ctx.lang === 'ar' ? 15 : 12),
      size: 10.5,
      maxWidth: colWidth - 10,
      bold: true,
      color,
      align,
    });
  }

  ctx.y = y - rowHeight;
};

const drawFooters = async (ctx: DrawContext, L: (typeof LABELS)[ReportLang]) => {
  const pages = ctx.pdf.getPages();
  const total = pages.length;
  const current = ctx.page;

  for (let index = 0; index < total; index++) {
    const page = pages[index];
    ctx.page = page;
    page.drawLine({
      start: { x: MARGIN, y: FOOTER.ruleY },
      end: { x: PAGE.width - MARGIN, y: FOOTER.ruleY },
      thickness: 0.6,
      color: COLORS.line,
    });

    const lines = await wrapForContext(ctx, L.disclaimer, 7, CONTENT_WIDTH);
    let dy = FOOTER.disclaimerY;
    for (const line of lines.slice(0, 3)) {
      await drawLine(ctx, line, { x: edgeOf(ctx), y: dy, size: 7, color: COLORS.muted });
      dy -= 9.5;
    }

    await drawLine(ctx, `${L.page} ${index + 1} ${L.of} ${total}`, {
      x: edgeOf(ctx),
      y: FOOTER.pageNumberY,
      size: 7.5,
      color: COLORS.muted,
    });
  }

  ctx.page = current;
};

export interface InspectionReportData {
  reportId: string;
  generatedAt: string;
  inspectionDate: string;
  inspector: string;
  organization?: { name: string } | null;
  site: { name: string; location: string; capacityKw: number };
  panel: { panelCode: string; manufacturer: string; modelNumber: string; ratedPowerWatts: number; surfaceAreaM2: number };
  aiInspection: {
    modelName: string;
    modelArchitecture: string;
    predictedClass: string;
    confidencePercent: number;
    probabilities: Record<string, number>;
    isMockMode: boolean;
  };
  physicalTelemetry: any | null;
  imagePath?: string | null;
  imageFilename?: string | null;
  recommendations: string[];
  recommendationsAr?: string[];
  notes: string;
  notesAr?: string;
  disclaimer: string;
}

const fmtDate = (iso: string, lang: ReportLang, timeZone?: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    // The screen shows the inspector's local time; the paper has to show the same one.
    ...(timeZone ? { timeZone } : {}),
  });
};

const fmtNumber = (value: number, digits = 2) =>
  Number.isFinite(value) ? value.toLocaleString('en-US', { maximumFractionDigits: digits }) : '—';

export interface RenderOptions {
  /** IANA zone the inspector's screen is showing; the paper prints the same clock. */
  timeZone?: string;
  /** The inspection photo, already read from the upload directory. */
  image?: { data: Uint8Array; mime: string } | null;
}

export const renderInspectionReportPdf = async (
  report: InspectionReportData,
  lang: ReportLang = 'en',
  options: RenderOptions = {}
): Promise<Uint8Array> => {
  const L = LABELS[lang];
  const timeZone = options.timeZone;
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  pdf.setTitle(`${L.title} ${report.reportId}`);
  pdf.setAuthor(report.organization?.name || 'SolarMind');
  pdf.setSubject(`${report.site.name} — ${report.panel.panelCode}`);

  const ctx: DrawContext = {
    pdf,
    page: null as unknown as PDFPage,
    lang,
    font,
    bold,
    y: TOP,
    // Each running head stays inside one script so the two margins never have to share a
    // line: the Arabic title sits on the right, the Latin id on the left.
    runningLeft: lang === 'ar' ? `${report.organization?.name || 'SolarMind'} · ${report.reportId}` : L.title,
    runningRight: lang === 'ar' ? L.title : `${report.organization?.name || 'SolarMind'} · ${report.reportId}`,
  };
  const gap = (n: number) => (lang === 'ar' ? Math.round(n * 1.35) : n);

  await startPage(ctx);

  // ---- header
  await drawLine(ctx, report.organization?.name || 'SolarMind', { x: edgeOf(ctx), y: ctx.y, size: 10, color: COLORS.accent, bold: true });
  ctx.y -= gap(26);
  await drawLine(ctx, L.title, { x: edgeOf(ctx), y: ctx.y, size: 22, bold: true });
  ctx.y -= gap(16);
  await drawLine(ctx, L.subtitle, { x: edgeOf(ctx), y: ctx.y, size: 10, color: COLORS.muted });
  ctx.y -= 14;
  await drawLine(ctx, `${L.reportId}: ${report.reportId}`, { x: edgeOf(ctx), y: ctx.y, size: 9, color: COLORS.muted });
  ctx.y -= 12;
  await drawLine(ctx, `${L.generated}: ${fmtDate(report.generatedAt, lang, timeZone)}`, {
    x: edgeOf(ctx),
    y: ctx.y,
    size: 9,
    color: COLORS.muted,
  });
  ctx.y -= 8;
  ctx.page.drawLine({ start: { x: MARGIN, y: ctx.y }, end: { x: PAGE.width - MARGIN, y: ctx.y }, thickness: 1.2, color: COLORS.accent });
  ctx.y -= gap(26);

  // ---- asset
  await sectionTitle(ctx, L.asset);
  await kvRow(ctx, [
    [L.site, report.site.name],
    [L.location, report.site.location],
  ]);
  await kvRow(ctx, [
    [L.capacity, `${fmtNumber(report.site.capacityKw)} kW`],
    [L.module, report.panel.panelCode],
  ]);
  await kvRow(ctx, [
    [L.manufacturer, report.panel.manufacturer],
    [L.model, report.panel.modelNumber],
  ]);
  await kvRow(ctx, [
    [L.ratedPower, `${fmtNumber(report.panel.ratedPowerWatts, 0)} W`],
    [L.area, `${fmtNumber(report.panel.surfaceAreaM2)} m²`],
  ]);
  await kvRow(ctx, [
    [L.inspected, fmtDate(report.inspectionDate, lang, timeZone)],
    [L.inspector, report.inspector],
  ]);
  ctx.y -= 10;

  // ---- classifier result
  await sectionTitle(ctx, L.result);
  const boxHeight = lang === 'ar' ? 112 : 92;
  await ensure(ctx, boxHeight + 16);
  const boxTop = ctx.y + 4;
  ctx.page.drawRectangle({
    x: MARGIN,
    y: boxTop - boxHeight,
    width: CONTENT_WIDTH,
    height: boxHeight,
    color: COLORS.panel,
    borderColor: COLORS.line,
    borderWidth: 0.6,
  });
  const leftX = MARGIN + 12;
  const rightX = PAGE.width - MARGIN - 12;
  await drawLine(ctx, L.predicted, { x: lang === 'ar' ? rightX : leftX, y: boxTop - 18, size: 8.5, color: COLORS.muted });
  await drawLine(ctx, report.aiInspection.predictedClass, {
    x: lang === 'ar' ? rightX : leftX,
    y: boxTop - 40,
    size: 17,
    bold: true,
    color: report.aiInspection.isMockMode ? COLORS.warn : COLORS.ink,
  });
  const confX = lang === 'ar' ? PAGE.width - MARGIN - 230 : MARGIN + 218;
  await drawLine(ctx, L.confidence, { x: confX, y: boxTop - 18, size: 8.5, color: COLORS.muted });
  await drawLine(ctx, `${fmtNumber(report.aiInspection.confidencePercent, 1)}%`, {
    x: confX,
    y: boxTop - 40,
    size: 17,
    bold: true,
  });
  // The runtime label sits on the far side of the same line as its own label, so it can never
  // run into the model name. The name itself gets a full-width line: a MobileNet version
  // string does not fit in a half column, and truncating it made the record unverifiable.
  await drawLine(ctx, L.modelVersion, {
    x: lang === 'ar' ? rightX : leftX,
    y: boxTop - 58,
    size: 8,
    color: COLORS.muted,
  });
  await drawLine(ctx, report.aiInspection.isMockMode ? L.mock : L.real, {
    x: lang === 'ar' ? leftX : rightX,
    y: boxTop - 58,
    size: 8,
    color: report.aiInspection.isMockMode ? COLORS.warn : COLORS.accent,
    bold: true,
    align: lang === 'ar' ? 'left' : 'right',
  });
  await drawFitted(ctx, report.aiInspection.modelName, {
    x: lang === 'ar' ? rightX : leftX,
    y: boxTop - 72,
    size: 9,
    maxWidth: CONTENT_WIDTH - 24,
    color: COLORS.ink,
  });
  ctx.y = boxTop - boxHeight - 22;

  // ---- the photograph. A field record without the image cannot support a warranty claim.
  const photo = options.image;
  if (photo) {
    try {
      const embedded =
        photo.mime === 'image/png' ? await pdf.embedPng(photo.data) : await pdf.embedJpg(photo.data);
      // The photo takes the space that is left on this page rather than pushing a page of its
      // own: a heading at the foot of one page with its picture at the top of the next is the
      // same broken block, and a nearly blank page is worse than a smaller photograph.
      const room = ctx.y - FOOTER.limit - 34 - 16;
      const maxHeight = Math.min(230, Math.max(130, room));
      const scale = Math.min(CONTENT_WIDTH / embedded.width, maxHeight / embedded.height);
      const width = embedded.width * scale;
      const height = embedded.height * scale;
      await sectionTitle(ctx, L.photo, height + 12);
      await ensure(ctx, height + 10);
      const x = MARGIN + (CONTENT_WIDTH - width) / 2;
      ctx.page.drawImage(embedded, { x, y: ctx.y - height, width, height });
      ctx.page.drawRectangle({
        x,
        y: ctx.y - height,
        width,
        height,
        borderColor: COLORS.line,
        borderWidth: 0.6,
      });
      ctx.y -= height + 16;
    } catch {
      await ensure(ctx, 20);
      await drawLine(ctx, L.photoMissing, { x: edgeOf(ctx), y: ctx.y, size: 9, color: COLORS.muted });
      ctx.y -= 22;
    }
  } else if (report.imagePath) {
    await sectionTitle(ctx, L.photo);
    await drawParagraph(ctx, L.photoMissing, { size: 9, color: COLORS.muted });
    ctx.y -= 8;
  }

  // ---- probabilities
  const entries = Object.entries(report.aiInspection.probabilities || {});
  await sectionTitle(ctx, L.probabilities, entries.length * 16 + 6);
  for (const [name, value] of entries) {
    await ensure(ctx, 18);
    const fraction = Number(value) || 0;
    const labelWidth = 108;
    const barX = lang === 'ar' ? MARGIN + 46 : MARGIN + labelWidth;
    const barWidth = CONTENT_WIDTH - labelWidth - 60;
    const y = ctx.y;
    ctx.page.drawRectangle({ x: barX, y: y - 2, width: barWidth, height: 7, color: rgb(0.9, 0.92, 0.94) });
    ctx.page.drawRectangle({ x: barX, y: y - 2, width: Math.max(1, barWidth * fraction), height: 7, color: COLORS.accent });
    await drawLine(ctx, name, { x: lang === 'ar' ? PAGE.width - MARGIN : MARGIN, y: y - 1, size: 9 });
    await drawLine(ctx, `${(fraction * 100).toFixed(1)}%`, {
      x: lang === 'ar' ? MARGIN : PAGE.width - MARGIN,
      y: y - 1,
      size: 9,
      color: COLORS.muted,
    });
    ctx.y -= 16;
  }
  ctx.y -= 12;

  // ---- telemetry. The whole table is measured first and moved as one block: a table whose
  // first rows sit on one page and its totals on the next cannot be read.
  const t = report.physicalTelemetry;
  if (t) {
    const hasExpected = typeof t.expectedPowerWatts === 'number';
    const rows: [string, string, any?][][] = [
      [
        [L.voltage, `${fmtNumber(t.voltageVolts)} V`],
        [L.current, `${fmtNumber(t.currentAmperes)} A`],
      ],
      [
        [L.irradiance, `${fmtNumber(t.irradianceWm2, 0)} W/m²`],
        [L.ambient, `${fmtNumber(t.ambientTempC, 1)} °C${t.ambientTempIsDefault ? L.ambientDefault : ''}`],
      ],
      [
        [L.power, `${fmtNumber(t.electricalPowerWatts, 0)} W`],
        [L.efficiency, `${fmtNumber(t.conversionEfficiencyPercent, 2)} %`, t.efficiencyAboveModule ? COLORS.warn : undefined],
      ],
    ];
    if (hasExpected) {
      rows.push([
        [L.expected, `${fmtNumber(t.expectedPowerWatts, 1)} W`],
        [
          L.performanceRatio,
          typeof t.performanceRatio === 'number' ? t.performanceRatio.toFixed(3) : '—',
          t.prAboveRange ? COLORS.warn : undefined,
        ],
      ]);
    }
    if (typeof t.moduleEfficiencyPercent === 'number') {
      rows.push([
        [L.moduleEfficiency, `${fmtNumber(t.moduleEfficiencyPercent, 2)} %`],
        [L.cellTemp, typeof t.cellTempUsedC === 'number' ? `${fmtNumber(t.cellTempUsedC, 1)} °C` : '—'],
      ]);
    }

    const tableHeight = rows.length * rowHeightFor(ctx) + 6;
    await sectionTitle(ctx, L.telemetry, tableHeight);
    for (const row of rows) await kvRow(ctx, row);
    ctx.y -= 8;

    // A ratio above 1.05 or an efficiency above the module's own means the inputs, not the
    // module, are wrong. Say so in the record instead of printing the pair as fact.
    if (t.prAboveRange || t.efficiencyAboveModule) {
      const parts: string[] = [];
      if (t.prAboveRange && typeof t.performanceRatio === 'number') {
        parts.push(
          lang === 'ar'
            ? `القدرة المقاسة ${fmtNumber(t.electricalPowerWatts, 0)} واط مقابل ${fmtNumber(
                t.expectedPowerWatts,
                1
              )} واط متوقعة عند نفس الظروف (النسبة ${t.performanceRatio.toFixed(3)}).`
            : `Measured ${fmtNumber(t.electricalPowerWatts, 0)} W against ${fmtNumber(
                t.expectedPowerWatts,
                1
              )} W expected at these conditions (ratio ${t.performanceRatio.toFixed(3)}).`
        );
      }
      if (t.efficiencyAboveModule && typeof t.moduleEfficiencyPercent === 'number') {
        parts.push(
          lang === 'ar'
            ? `الكفاءة المحسوبة ${fmtNumber(t.conversionEfficiencyPercent, 2)}% أعلى من كفاءة اللوح ${fmtNumber(
                t.moduleEfficiencyPercent,
                2
              )}%.`
            : `The computed ${fmtNumber(t.conversionEfficiencyPercent, 2)}% conversion efficiency is above the module's own ${fmtNumber(
                t.moduleEfficiencyPercent,
                2
              )}%.`
        );
      }
      const closing =
        lang === 'ar'
          ? 'أحد المدخلات غير صحيح: أعد القياس قبل الاعتماد على هذا السجل في أي مطالبة ضمان.'
          : 'One of the inputs is wrong: re-measure before this record supports any warranty claim.';
      const warning = `${L.warningTitle}. ${parts.join(' ')} ${closing}`;
      const lines = await wrapForContext(ctx, warning, 9, CONTENT_WIDTH - 20);
      const boxH = lines.length * (9 + 9 * 0.55) + 14;
      await ensure(ctx, boxH);
      const top = ctx.y;
      ctx.page.drawRectangle({
        x: MARGIN,
        y: top - boxH,
        width: CONTENT_WIDTH,
        height: boxH,
        color: rgb(0.99, 0.95, 0.95),
        borderColor: COLORS.warn,
        borderWidth: 0.7,
      });
      let wy = top - 12;
      for (const line of lines) {
        await drawLine(ctx, line, { x: edgeOf(ctx), y: wy, size: 9, color: COLORS.warn });
        wy -= 9 + 9 * 0.55;
      }
      ctx.y = top - boxH - 10;
    }

    if (t.ambientTempIsDefault) {
      await drawParagraph(ctx, L.ambientNote, { size: 8, color: COLORS.muted });
      ctx.y -= 4;
    }
  } else {
    await ensure(ctx, 20);
    await drawLine(ctx, L.noTelemetry, { x: edgeOf(ctx), y: ctx.y, size: 9.5, color: COLORS.muted });
    ctx.y -= 24;
  }

  // ---- recommendations. The heading travels with its first item, and the list moves to a
  // fresh page whole when it fits there: two actions orphaned under no heading are not a
  // section, and a page holding them alone is not a page.
  const recommendationLines = lang === 'ar' && report.recommendationsAr?.length ? report.recommendationsAr : report.recommendations;
  if (recommendationLines.length > 0) {
    const size = 9.5;
    const heights: number[] = [];
    for (const line of recommendationLines) {
      const wrapped = await wrapForContext(ctx, `• ${line}`, size, CONTENT_WIDTH - 8);
      heights.push(wrapped.length * (size + size * 0.55) + 6);
    }
    const total = heights.reduce((sum, h) => sum + h, 0);
    const pageBody = TOP - FOOTER.limit;
    if (total + 34 > ctx.y - FOOTER.limit && total + 34 <= pageBody) await startPage(ctx);
    await sectionTitle(ctx, L.recommendations, Math.min(total, heights[0] + 6));
    for (const line of recommendationLines) {
      await drawParagraph(ctx, `• ${line}`, { size, maxWidth: CONTENT_WIDTH - 8 });
      ctx.y -= 6;
    }
  }

  if (report.notes) {
    ctx.y -= 4;
    await sectionTitle(ctx, L.notes, 40);
    const notes = lang === 'ar' && report.notesAr ? report.notesAr : report.notes;
    await drawParagraph(ctx, notes, { size: 9.5 });
  }

  await drawFooters(ctx, L);

  return pdf.save();
};
