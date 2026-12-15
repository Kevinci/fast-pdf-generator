import { pdfInfo } from "fast-pdf";
import { docxToPdf } from "./docx";
import { prepareImage } from "./images";
import type { Source, SourceKind } from "./types";

export const ACCEPT = ".png,.jpg,.jpeg,.pdf,.docx";

function kindOf(file: File): SourceKind | null {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "png" || ext === "jpg" || ext === "jpeg") return "image";
  if (ext === "pdf") return "pdf";
  if (ext === "docx") return "docx";
  if (file.type === "image/png" || file.type === "image/jpeg") return "image";
  if (file.type === "application/pdf") return "pdf";
  return null;
}

export interface Imported {
  source: Source;
  /** Nur Bilder: fertiges Vorschaubild. PDF-Vorschauen werden nachgeladen. */
  thumbUrl?: string;
}

/** Liest eine Datei ein und bringt sie in die Form, die fast-pdf verarbeitet. */
export async function importFile(file: File): Promise<Imported> {
  const kind = kindOf(file);
  if (!kind) throw new Error("Dateityp wird nicht unterstützt (erlaubt: PNG, JPG, PDF, DOCX)");
  const id = crypto.randomUUID();
  const data = await file.arrayBuffer();

  if (kind === "image") {
    const { bytes, width, height, thumbUrl } = await prepareImage(new Uint8Array(data));
    return { source: { id, name: file.name, kind, bytes, pageCount: 1, width, height }, thumbUrl };
  }

  let bytes: Uint8Array;
  if (kind === "docx") {
    try {
      bytes = await docxToPdf(data, file.name.replace(/\.docx$/i, ""));
    } catch {
      throw new Error("Word-Datei konnte nicht gelesen werden");
    }
  } else {
    bytes = new Uint8Array(data);
  }

  let info;
  try {
    info = await pdfInfo(bytes);
  } catch {
    throw new Error("PDF konnte nicht gelesen werden");
  }
  if (info.encrypted) throw new Error("PDF ist passwortgeschützt – bitte zuerst den Schutz entfernen");
  if (info.pageCount === 0) throw new Error("PDF enthält keine Seiten");
  return { source: { id, name: file.name, kind, bytes, pageCount: info.pageCount } };
}
