const THUMB_WIDTH = 420;

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | undefined;

function loadPdfjs() {
  pdfjsPromise ??= import("pdfjs-dist").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
    return pdfjs;
  });
  return pdfjsPromise;
}

/**
 * Rendert Vorschaubilder für jede Seite eines PDFs. pdf.js wird ausschließlich
 * für die Vorschau gebraucht – fast-pdf erzeugt PDFs, zeigt sie aber nicht an.
 */
export async function renderPdfThumbnails(
  bytes: Uint8Array,
  onPage: (page: number, url: string) => void,
): Promise<void> {
  const pdfjs = await loadPdfjs();
  // pdf.js übernimmt den Puffer – deshalb eine Kopie, das Original braucht fast-pdf noch.
  const task = pdfjs.getDocument({ data: bytes.slice() });
  try {
    const doc = await task.promise;
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: THUMB_WIDTH / Math.max(base.width, base.height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.8),
      );
      if (blob) onPage(n, URL.createObjectURL(blob));
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
}
