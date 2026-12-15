const THUMB_SIZE = 480;

export interface PreparedImage {
  bytes: Uint8Array;
  width: number;
  height: number;
  thumbUrl: string;
}

const isJpeg = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8;
const isPng = (b: Uint8Array) =>
  b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
/** Byte 28 des IHDR-Chunks: 1 = Adam7-Interlacing (kann fast-pdf nicht einbetten). */
const isInterlacedPng = (b: Uint8Array) => isPng(b) && b[28] === 1;

/** EXIF-Orientierung eines JPEGs (1 = aufrecht). fast-pdf bettet JPEGs unverändert ein. */
function jpegOrientation(b: Uint8Array): number {
  try {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let o = 2;
    while (o + 4 <= b.length) {
      if (v.getUint8(o) !== 0xff) return 1;
      const marker = v.getUint8(o + 1);
      if (marker === 0xda) return 1;
      const size = v.getUint16(o + 2);
      if (marker === 0xe1 && v.getUint32(o + 4) === 0x45786966) {
        const tiff = o + 10;
        const le = v.getUint16(tiff) === 0x4949;
        const ifd = tiff + v.getUint32(tiff + 4, le);
        const count = v.getUint16(ifd, le);
        for (let i = 0; i < count; i++) {
          const entry = ifd + 2 + i * 12;
          if (v.getUint16(entry, le) === 0x0112) return v.getUint16(entry + 8, le);
        }
        return 1;
      }
      o += 2 + size;
    }
  } catch {
    /* beschädigte EXIF-Daten: als aufrecht behandeln */
  }
  return 1;
}

function draw(bitmap: ImageBitmap, width: number, height: number, background?: string) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas nicht verfügbar");
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Bild konnte nicht kodiert werden"))),
      type,
      quality,
    ),
  );
}

/**
 * Bereitet ein Bild für fast-pdf vor: liest die Größe, erzeugt ein Vorschaubild
 * und kodiert nur dann neu, wenn fast-pdf die Datei nicht 1:1 einbetten kann
 * (gedrehtes JPEG, Interlaced-PNG, fremdes Format).
 */
export async function prepareImage(input: Uint8Array): Promise<PreparedImage> {
  let bytes = input;
  const type = isJpeg(bytes) ? "image/jpeg" : "image/png";
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes as BlobPart]));
  } catch {
    throw new Error("Bild konnte nicht gelesen werden");
  }
  try {
    const { width, height } = bitmap;
    const needsReencode =
      (!isJpeg(bytes) && !isPng(bytes)) ||
      isInterlacedPng(bytes) ||
      (isJpeg(bytes) && jpegOrientation(bytes) > 1);
    if (needsReencode) {
      const blob = await toBlob(draw(bitmap, width, height), type, 0.92);
      bytes = new Uint8Array(await blob.arrayBuffer());
    }
    const scale = Math.min(1, THUMB_SIZE / Math.max(width, height));
    const thumb = await toBlob(draw(bitmap, width * scale, height * scale, "#fff"), "image/jpeg", 0.8);
    return { bytes, width, height, thumbUrl: URL.createObjectURL(thumb) };
  } finally {
    bitmap.close();
  }
}
