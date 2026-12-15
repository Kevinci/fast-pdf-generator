import { PDFDocument } from "fast-pdf";
import type { ImageMode, PageItem, Source } from "./types";

/** CSS-Pixel → PDF-Punkt (96 dpi → 72 dpi). */
const PX_TO_PT = 0.75;

interface BuildOptions {
  title: string;
  imageMode: ImageMode;
}

function imagePage(source: Source, mode: ImageMode) {
  const width = source.width ?? 1;
  const height = source.height ?? 1;
  return mode === "a4"
    ? { format: "A4" as const, landscape: width > height, margins: 0 }
    : { format: { width: width * PX_TO_PT, height: height * PX_TO_PT }, landscape: false, margins: 0 };
}

/**
 * Ein neues PDFDocument beginnt immer mit einer leeren Seite, und append() hängt
 * dahinter an. Beginnt das Ergebnis mit einer PDF-Seite, bliebe vorn ein leeres
 * Blatt stehen. fast-pdf 1.2 hat dafür keine öffentliche API, deshalb wird die
 * unbenutzte Startseite hier über das interne `pages`-Array entfernt.
 */
function dropUnusedFirstPage(pdf: PDFDocument) {
  const pages = (pdf as unknown as { pages?: unknown[] }).pages;
  if (Array.isArray(pages) && pages.length > 1) pages.shift();
}

/** Setzt die sortierten Seiten mit fast-pdf zu einem Dokument zusammen. */
export async function buildPdf(
  items: PageItem[],
  sources: Record<string, Source>,
  { title, imageMode }: BuildOptions,
): Promise<PDFDocument> {
  if (items.length === 0) throw new Error("Keine Seiten vorhanden");
  const first = sources[items[0].sourceId];
  const pdf = new PDFDocument({
    metadata: { title, creator: "fast-pdf generator" },
    ...(first.kind === "image" ? imagePage(first, imageMode) : { margins: 0 }),
  });

  let i = 0;
  while (i < items.length) {
    const source = sources[items[i].sourceId];

    if (source.kind === "image") {
      if (i > 0) pdf.addPage(imagePage(source, imageMode));
      const { width, height } = pdf.pageSize;
      pdf.image(source.bytes, { x: 0, y: 0, width, height, fit: "contain" });
      i++;
      continue;
    }

    // Aufeinanderfolgende Seiten derselben Datei in einem append() bündeln:
    // gemeinsam genutzte Schriften und Bilder landen so nur einmal im Ergebnis.
    const pages: number[] = [];
    const start = i;
    while (i < items.length && items[i].sourceId === source.id) pages.push(items[i++].page);
    await pdf.append(source.bytes, { pages, fit: "keep" });
    if (start === 0) dropUnusedFirstPage(pdf);
  }
  return pdf;
}

/** Macht aus der Eingabe einen sicheren Dateinamen mit .pdf-Endung. */
export function toPdfFileName(input: string): string {
  const base = input
    .replace(/\.pdf$/i, "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "")
    .trim();
  return `${base || "dokument"}.pdf`;
}
