import fs from 'fs';
import path from 'path';

/**
 * Arabic text in a PDF has to be shaped by a real shaping engine: mapping letters to
 * their joined forms by hand produces broken words (verified by rendering). This
 * module wraps HarfBuzz, compiled to WebAssembly, and returns positioned glyphs so
 * the renderer can draw outlines.
 */

export interface PositionedGlyph {
  /** SVG path data in font units, y up, origin on the baseline. */
  path: string;
  advance: number;
  xOffset: number;
  yOffset: number;
}

export interface ShapedLine {
  glyphs: PositionedGlyph[];
  /** Width of the whole run in font units. */
  width: number;
  /** True when the run reads right to left, so the pen starts at the right edge. */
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

const isArabic = (text: string) => /[\u0600-\u06FF]/.test(text);

/** Shape one run of text; Latin runs go through the same path so mixed lines keep order. */
export const shapeText = async (text: string): Promise<ShapedLine> => {
  const { font } = await loadHarfBuzz();
  const hb = await dynamicImport('harfbuzzjs');
  const buffer = new hb.Buffer();
  buffer.addText(text);
  buffer.guessSegmentProperties();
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

  return { glyphs, width, rtl: isArabic(text) };
};

/** Width of a run in points at a given font size. */
export const measure = async (text: string, size: number): Promise<number> => {
  const shaped = await shapeText(text);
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
