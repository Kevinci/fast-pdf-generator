export type SourceKind = "image" | "pdf" | "docx";

/** Eine hochgeladene Datei. DOCX liegt hier bereits als (mit fast-pdf erzeugtes) PDF vor. */
export interface Source {
  id: string;
  name: string;
  kind: SourceKind;
  /** Bild: PNG/JPEG-Bytes. PDF/DOCX: PDF-Bytes. */
  bytes: Uint8Array;
  pageCount: number;
  /** Nur Bilder: Größe in Pixeln. */
  width?: number;
  height?: number;
}

/** Eine einzelne Seite im Ergebnis – die Einheit, die in der Vorschau sortiert wird. */
export interface PageItem {
  id: string;
  sourceId: string;
  /** 1-basierte Seitennummer in der Quelle (Bilder: immer 1). */
  page: number;
}

/** Wie Bilder auf die Seite kommen. */
export type ImageMode = "a4" | "original";

export const thumbKey = (sourceId: string, page: number) => `${sourceId}:${page}`;
