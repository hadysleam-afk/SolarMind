import fs from 'fs';
import path from 'path';

/**
 * Arabic text in a PDF has to be shaped by a real shaping engine: mapping letters to
 * their joined forms by hand produces broken words (verified by rendering). This
 * module wraps HarfBuzz, compiled to WebAssembly, and returns positioned glyphs so
 * the renderer can draw outlines.
 *
 * Two details decide whether the page is readable, and both were settled by looking at
 * a rendered page rather than by reasoning about the file:
 *
 * - HarfBuzz hands back glyphs in visual order, left to right, and the outlines are in
 *   font units with y pointing up, which is the same way a PDF page is measured. Drawing
 *   them in that order, with the pen moving right, keeps every word the right way round.
 * - HarfBuzz shapes one run at a time and does no bidirectional reordering, so a line that
 *   mixes Arabic with a report id or a number is split into runs first; the runs are then
 *   placed right to left for an Arabic line while each run keeps its own direction.
 */

export interface PositionedGlyph {
  /** SVG path data in font units, y up, origin on the baseline. */
  path: string;
  advance: number;
  xOffset: number;
  yOffset: number;
}

export interface ShapedRun {
  /** Glyphs in visual order, left to right. */
  glyphs: PositionedGlyph[];
  /** Width of the run in font units. */
  width: number;
  /** True when this run reads right to left. */
  rtl: boolean;
}

export interface ShapedLine {
  /** Runs in logical order: for a right-to-left line the first run sits furthest right. */
  runs: ShapedRun[];
  /** Width of the whole line in font units. */
  width: number;
  /** True when the line as a whole reads right to left. */
  rtl: boolean;
}

const FONT_DIR = path.join(__dirname, '..', '..', '..', 'assets', 'fonts');
const FONT_FILE = path.join(FONT_DIR, 'Cairo-Regular.ttf');

let hbFont: any = null;
let upem = 1000;

/** HarfBuzz ships as ESM; the API compiles to CommonJS, so the import stays dynamic. */
const dynamicImport = new Function('specifier', 'return import(specifier)') as (s: string) => Promise<any>;

const loadHarfBuzz = async () => {
  if (hbFont) return { font: hbFont, upem };
  const hb = await dynamicImport('harfbuzzjs');
  const data = fs.readFileSync(FONT_FILE);
  const face = new hb.Face(new hb.Blob(data));
  hbFont = new hb.Font(face);
  upem = face.upem;
  return { font: hbFont, upem };
};

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LTR_CHAR = /[A-Za-z\u00C0-\u024F\u0590-\u05FF0-9\u0660-\u0669\u06F0-\u06F9]/;

export const isArabic = (text: string) => ARABIC.test(text);

type Direction = 'rtl' | 'ltr' | 'neutral';

const directionOf = (char: string): Direction => {
  if (ARABIC.test(char)) return 'rtl';
  if (LTR_CHAR.test(char)) return 'ltr';
  return 'neutral';
};

/**
 * Split a line into runs that each read one way. Neutrals (spaces, punctuation) stay with
 * the run they follow, and a line that opens with neutrals gives them to the first run, so
 * a separator between two Arabic phrases does not start a run of its own.
 */
const splitRuns = (text: string): { text: string; rtl: boolean }[] => {
  const runs: { text: string; rtl: boolean }[] = [];
  let pending = '';

  for (const char of text) {
    const dir = directionOf(char);
    if (dir === 'neutral') {
      pending += char;
      continue;
    }
    const rtl = dir === 'rtl';
    const last = runs[runs.length - 1];
    if (last && last.rtl === rtl) {
      last.text += pending + char;
    } else if (last) {
      // A space between two runs of opposite direction belongs to the run it follows, so
      // it lands on the side of that run which faces the other one.
      last.text += pending;
      runs.push({ text: char, rtl });
    } else {
      runs.push({ text: pending + char, rtl });
    }
    pending = '';
  }

  if (pending) {
    const last = runs[runs.length - 1];
    if (last) last.text += pending;
    else runs.push({ text: pending, rtl: false });
  }

  return runs;
};

const shapeRun = async (hb: any, font: any, text: string, rtl: boolean): Promise<ShapedRun> => {
  const buffer = new hb.Buffer();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  // The JS binding takes HarfBuzz's numeric direction enum, not a string: a string
  // leaves the buffer unpositioned and every advance comes back as zero.
  buffer.setDirection(rtl ? 5 : 4);
  hb.shape(font, buffer);

  const infos = buffer.getGlyphInfos();
  const positions = buffer.getGlyphPositions();
  const glyphs: PositionedGlyph[] = [];
  let width = 0;

  for (let i = 0; i < infos.length; i++) {
    glyphs.push({
      path: font.glyphToPath(infos[i].codepoint) || '',
      advance: positions[i].xAdvance,
      xOffset: positions[i].xOffset,
      yOffset: positions[i].yOffset,
    });
    width += positions[i].xAdvance;
  }

  return { glyphs, width, rtl };
};

/** Shape one line of text into runs the renderer can place. */
export const shapeLine = async (text: string): Promise<ShapedLine> => {
  const { font } = await loadHarfBuzz();
  const hb = await dynamicImport('harfbuzzjs');
  const pieces = splitRuns(text);
  const runs: ShapedRun[] = [];

  for (const piece of pieces) {
    runs.push(await shapeRun(hb, font, piece.text, piece.rtl));
  }

  const width = runs.reduce((sum, run) => sum + run.width, 0);
  const firstStrong = runs.find((run) => run.glyphs.length > 0);
  return { runs, width, rtl: firstStrong ? firstStrong.rtl : false };
};

/** Kept for callers that only need the shaped glyphs of a single run. */
export const shapeText = async (text: string): Promise<ShapedLine> => shapeLine(text);

/** Width of a line in points at a given font size. */
export const measure = async (text: string, size: number): Promise<number> => {
  const shaped = await shapeLine(text);
  const { upem: unit } = await loadHarfBuzz();
  return (shaped.width / unit) * size;
};

/** Break a paragraph into lines that fit `maxWidth` points. */
export const wrapText = async (text: string, size: number, maxWidth: number): Promise<string[]> => {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    const width = await measure(candidate, size);
    if (width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
};

export const fontUnit = () => upem;
