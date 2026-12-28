import fs from 'fs';
import path from 'path';

/**
 * Where the inspection photographs live, and how to read one back.
 *
 * The upload route and the PDF renderer both need the same directory and the same
 * format table: a report that embeds a photo has to find exactly the file the
 * inspection stored, under the same guard against a path escaping the directory.
 */
export const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

export const IMAGE_CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
};

export interface StoredImage {
  data: Buffer;
  mime: string;
  filename: string;
}

/** The stored photo for an inspection, or null when it is gone or not a format we can embed. */
export const readStoredImage = (imagePath: string | null | undefined): StoredImage | null => {
  if (!imagePath) return null;
  const filename = path.basename(imagePath);
  const filePath = path.resolve(UPLOAD_DIR, filename);
  if (!fs.existsSync(filePath)) return null;
  const mime = IMAGE_CONTENT_TYPES[path.extname(filename).toLowerCase()];
  if (!mime) return null;
  try {
    return { data: fs.readFileSync(filePath), mime, filename };
  } catch {
    return null;
  }
};

/** Mime type for a file name, or null when the format is one we cannot serve or embed. */
export const mimeForFilename = (filename: string): string | null =>
  IMAGE_CONTENT_TYPES[path.extname(filename).toLowerCase()] ?? null;
