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
import { shapeLine, wrapText, fontUnit } from './arabic';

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
  page: PDFPage;
  lang: ReportLang;
  font: PDFFont;
  bold: PDFFont;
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

/** A paragraph that wraps inside the content width. */
const drawParagraph = async (
  ctx: DrawContext,
  text: string,
  opts: { x: number; y: number; size: number; color?: any; maxWidth?: number; lineGap?: number }
) => {
  const { x, y, size, color = COLORS.ink, maxWidth = CONTENT_WIDTH, lineGap = size * 0.55 } = opts;
  const lines = await wrapForContext(ctx, text, size, maxWidth);
  let cursor = y;
  for (const line of lines) {
    await drawLine(ctx, line, { x, y: cursor, size, color });
    cursor -= size + lineGap;
  }
  return cursor;
};

const sectionTitle = async (ctx: DrawContext, text: string, y: number) => {
  await drawLine(ctx, text, {
    x: ctx.lang === 'ar' ? PAGE.width - MARGIN : MARGIN,
    y,
    size: 10.5,
    color: COLORS.accent,
    bold: true,
  });
  ctx.page.drawLine({
    start: { x: MARGIN, y: y - 6 },
    end: { x: PAGE.width - MARGIN, y: y - 6 },
    thickness: 0.7,
    color: COLORS.line,
  });
  return y - (ctx.lang === 'ar' ? 26 : 22);
};

const kv = async (ctx: DrawContext, label: string, value: string, y: number, column: 0 | 1) => {
  const colWidth = CONTENT_WIDTH / 2;
  const x = ctx.lang === 'ar' ? PAGE.width - MARGIN - column * colWidth : MARGIN + column * colWidth;
  await drawLine(ctx, label, { x, y, size: 8.5, color: COLORS.muted });
  // The second column is anchored to the far margin, so a long value grows leftwards
  // instead of running off the paper.
  const valueX = column === 0 ? x : ctx.lang === 'ar' ? MARGIN : PAGE.width - MARGIN;
  const valueAlign = column === 0 ? undefined : ctx.lang === 'ar' ? 'left' : 'right';
  await drawLine(ctx, value, { x: valueX, y: y - (ctx.lang === 'ar' ? 15 : 12), size: 10.5, bold: true, align: valueAlign });
  return y;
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
  recommendations: string[];
  recommendationsAr?: string[];
  notes: string;
  notesAr?: string;
  disclaimer: string;
}

const fmtDate = (iso: string, lang: ReportLang) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const fmtNumber = (value: number, digits = 2) =>
  Number.isFinite(value) ? value.toLocaleString('en-US', { maximumFractionDigits: digits }) : '—';

export const renderInspectionReportPdf = async (
  report: InspectionReportData,
  lang: ReportLang = 'en'
): Promise<Uint8Array> => {
  const L = LABELS[lang];
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([PAGE.width, PAGE.height]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ctx: DrawContext = { page, lang, font, bold };

  pdf.setTitle(`${L.title} ${report.reportId}`);
  pdf.setAuthor(report.organization?.name || 'SolarMind');
  pdf.setSubject(`${report.site.name} — ${report.panel.panelCode}`);

  const edgeX = lang === 'ar' ? PAGE.width - MARGIN : MARGIN;
  const gap = (n: number) => (lang === 'ar' ? Math.round(n * 1.4) : n);
  let y = PAGE.height - MARGIN;

  // ---- header
  await drawLine(ctx, report.organization?.name || 'SolarMind', { x: edgeX, y, size: 10, color: COLORS.accent, bold: true });
  y -= gap(26);
  await drawLine(ctx, L.title, { x: edgeX, y, size: 22, bold: true });
  y -= gap(16);
  await drawLine(ctx, L.subtitle, { x: edgeX, y, size: 10, color: COLORS.muted });
  y -= 14;
  // Two lines rather than one: a line that mixes Arabic with a Latin id puts the two
  // scripts side by side, and each reads better on its own.
  await drawLine(ctx, `${L.reportId}: ${report.reportId}`, { x: edgeX, y, size: 9, color: COLORS.muted });
  y -= 12;
  await drawLine(ctx, `${L.generated}: ${fmtDate(report.generatedAt, lang)}`, {
    x: edgeX,
    y,
    size: 9,
    color: COLORS.muted,
  });
  y -= 8;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE.width - MARGIN, y }, thickness: 1.2, color: COLORS.accent });
  y -= gap(26);

  // ---- asset
  y = await sectionTitle(ctx, L.asset, y);
  await kv(ctx, L.site, report.site.name, y, 0);
  await kv(ctx, L.location, report.site.location, y, 1);
  y -= gap(30);
  await kv(ctx, L.capacity, `${fmtNumber(report.site.capacityKw)} kW`, y, 0);
  await kv(ctx, L.module, report.panel.panelCode, y, 1);
  y -= gap(30);
  await kv(ctx, L.manufacturer, report.panel.manufacturer, y, 0);
  await kv(ctx, L.model, report.panel.modelNumber, y, 1);
  y -= gap(30);
  await kv(ctx, L.ratedPower, `${fmtNumber(report.panel.ratedPowerWatts, 0)} W`, y, 0);
  await kv(ctx, L.area, `${fmtNumber(report.panel.surfaceAreaM2)} m²`, y, 1);
  y -= gap(30);
  await kv(ctx, L.inspected, fmtDate(report.inspectionDate, lang), y, 0);
  await kv(ctx, L.inspector, report.inspector, y, 1);
  y -= gap(40);

  // ---- classifier result
  y = await sectionTitle(ctx, L.result, y);
  const boxTop = y + 4;
  const boxHeight = lang === 'ar' ? 96 : 74;
  page.drawRectangle({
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
  await drawLine(ctx, L.modelVersion, { x: lang === 'ar' ? rightX : leftX, y: boxTop - 58, size: 8, color: COLORS.muted });
  await drawLine(ctx, report.aiInspection.modelName, {
    x: lang === 'ar' ? rightX : leftX,
    y: boxTop - 69,
    size: 8,
    color: COLORS.ink,
  });
  await drawLine(ctx, report.aiInspection.isMockMode ? L.mock : L.real, {
    x: confX,
    y: boxTop - 69,
    size: 8,
    color: report.aiInspection.isMockMode ? COLORS.warn : COLORS.accent,
    bold: true,
  });
  y = boxTop - boxHeight - 22;

  // ---- probabilities
  y = await sectionTitle(ctx, L.probabilities, y);
  const entries = Object.entries(report.aiInspection.probabilities || {});
  for (const [name, value] of entries) {
    const fraction = Number(value) || 0;
    const labelWidth = 108;
    const barX = lang === 'ar' ? MARGIN + 46 : MARGIN + labelWidth;
    const barWidth = CONTENT_WIDTH - labelWidth - 60;
    page.drawRectangle({ x: barX, y: y - 2, width: barWidth, height: 7, color: rgb(0.9, 0.92, 0.94) });
    page.drawRectangle({ x: barX, y: y - 2, width: Math.max(1, barWidth * fraction), height: 7, color: COLORS.accent });
    await drawLine(ctx, name, { x: lang === 'ar' ? PAGE.width - MARGIN : MARGIN, y: y - 1, size: 9 });
    await drawLine(ctx, `${(fraction * 100).toFixed(1)}%`, {
      x: lang === 'ar' ? MARGIN : PAGE.width - MARGIN,
      y: y - 1,
      size: 9,
      color: COLORS.muted,
    });
    y -= 16;
  }
  y -= 12;

  // ---- telemetry
  y = await sectionTitle(ctx, L.telemetry, y);
  const t = report.physicalTelemetry;
  if (t) {
    await kv(ctx, L.voltage, `${fmtNumber(t.voltageVolts)} V`, y, 0);
    await kv(ctx, L.current, `${fmtNumber(t.currentAmperes)} A`, y, 1);
    y -= 30;
    await kv(ctx, L.irradiance, `${fmtNumber(t.irradianceWm2, 0)} W/m²`, y, 0);
    await kv(ctx, L.ambient, `${fmtNumber(t.ambientTempC, 1)} °C`, y, 1);
    y -= gap(30);
    await kv(ctx, L.power, `${fmtNumber(t.electricalPowerWatts, 0)} W`, y, 0);
    await kv(ctx, L.efficiency, `${fmtNumber(t.conversionEfficiencyPercent, 2)} %`, y, 1);
    y -= 34;
  } else {
    await drawLine(ctx, L.noTelemetry, { x: edgeX, y, size: 9.5, color: COLORS.muted });
    y -= 24;
  }

  // ---- recommendations
  const footerTop = MARGIN + 96;
  if (y > footerTop) {
    y = await sectionTitle(ctx, L.recommendations, y);
    const recommendationLines = lang === 'ar' && report.recommendationsAr?.length ? report.recommendationsAr : report.recommendations;
  for (const line of recommendationLines) {
      if (y < footerTop) break;
      const next = await drawParagraph(ctx, `• ${line}`, { x: edgeX, y, size: 9.5, maxWidth: CONTENT_WIDTH - 8 });
      y = next - 6;
    }
  }

  if (report.notes && y > footerTop + 40) {
    y -= 6;
    y = await sectionTitle(ctx, L.notes, y);
    const notes = lang === 'ar' && report.notesAr ? report.notesAr : report.notes;
    y = await drawParagraph(ctx, notes, { x: edgeX, y, size: 9.5 });
  }

  // ---- footer
  const footerY = MARGIN + 34;
  page.drawLine({
    start: { x: MARGIN, y: footerY + 16 },
    end: { x: PAGE.width - MARGIN, y: footerY + 16 },
    thickness: 0.6,
    color: COLORS.line,
  });
  const disclaimerLines = await wrapForContext(ctx, L.disclaimer, 7.5, CONTENT_WIDTH);
  let dy = footerY + 6;
  for (const line of disclaimerLines.slice(0, 4)) {
    await drawLine(ctx, line, { x: lang === 'ar' ? PAGE.width - MARGIN : MARGIN, y: dy, size: 7.5, color: COLORS.muted });
    dy -= 10;
  }
  await drawLine(ctx, `${L.page} 1 ${L.of} 1`, {
    x: lang === 'ar' ? PAGE.width - MARGIN : MARGIN,
    y: MARGIN - 8,
    size: 7.5,
    color: COLORS.muted,
  });

  return pdf.save();
};
