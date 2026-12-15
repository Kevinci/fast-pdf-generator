"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { buildPdf, toPdfFileName } from "@/lib/build-pdf";
import { ACCEPT, importFile } from "@/lib/import-file";
import { renderPdfThumbnails } from "@/lib/thumbnails";
import { thumbKey, type ImageMode, type PageItem, type Source } from "@/lib/types";
import { PageCard } from "./PageCard";

interface Notice {
  id: string;
  kind: "error" | "success";
  text: string;
}

const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;

export function PdfGenerator() {
  const [sources, setSources] = useState<Record<string, Source>>({});
  const [items, setItems] = useState<PageItem[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [fileName, setFileName] = useState("");
  const [imageMode, setImageMode] = useState<ImageMode>("a4");
  const [importing, setImporting] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const dndId = useId();

  const notify = useCallback((kind: Notice["kind"], text: string) => {
    setNotices((list) => [...list.slice(-4), { id: crypto.randomUUID(), kind, text }]);
  }, []);

  const addFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setImporting((n) => n + files.length);
      // Nacheinander, damit die Reihenfolge der abgelegten Dateien erhalten bleibt.
      for (const file of files) {
        try {
          const { source, thumbUrl } = await importFile(file);
          setSources((map) => ({ ...map, [source.id]: source }));
          setItems((list) => [
            ...list,
            ...Array.from({ length: source.pageCount }, (_, i) => ({
              id: crypto.randomUUID(),
              sourceId: source.id,
              page: i + 1,
            })),
          ]);
          if (thumbUrl) {
            setThumbs((map) => ({ ...map, [thumbKey(source.id, 1)]: thumbUrl }));
          } else {
            void renderPdfThumbnails(source.bytes, (page, url) =>
              setThumbs((map) => ({ ...map, [thumbKey(source.id, page)]: url })),
            ).catch(() => notify("error", `${file.name}: Vorschau konnte nicht erzeugt werden`));
          }
        } catch (error) {
          notify("error", `${file.name}: ${error instanceof Error ? error.message : "Fehler"}`);
        } finally {
          setImporting((n) => n - 1);
        }
      }
    },
    [notify],
  );

  // Dateien dürfen überall im Fenster abgelegt werden.
  useEffect(() => {
    let depth = 0;
    const onEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth++;
      setDragging(true);
    };
    const onOver = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const onLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setDragging(false);
      void addFiles([...(event.dataTransfer?.files ?? [])]);
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [addFiles]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setItems((list) => {
      const from = list.findIndex((item) => item.id === active.id);
      const to = list.findIndex((item) => item.id === over.id);
      return from < 0 || to < 0 ? list : arrayMove(list, from, to);
    });
  };

  const removeItem = useCallback((id: string) => {
    setItems((list) => list.filter((item) => item.id !== id));
  }, []);

  const clearAll = () => {
    Object.values(thumbs).forEach((url) => URL.revokeObjectURL(url));
    setItems([]);
    setSources({});
    setThumbs({});
    setNotices([]);
  };

  const generate = async () => {
    if (items.length === 0 || generating) return;
    setGenerating(true);
    try {
      const name = toPdfFileName(fileName);
      const pdf = await buildPdf(items, sources, {
        title: name.replace(/\.pdf$/, ""),
        imageMode,
      });
      await pdf.save(name);
      notify("success", `${name} wurde erstellt (${pdf.pageCount} ${pdf.pageCount === 1 ? "Seite" : "Seiten"}).`);
    } catch (error) {
      notify("error", `PDF konnte nicht erstellt werden: ${error instanceof Error ? error.message : "Fehler"}`);
    } finally {
      setGenerating(false);
    }
  };

  const openPicker = () => inputRef.current?.click();
  const empty = items.length === 0;
  const hasImages = items.some((item) => sources[item.sourceId]?.kind === "image");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pb-40 pt-10 sm:px-8">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-accent">fast-pdf generator</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Dateien rein, ein PDF raus.
          </h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Bilder, PDFs und Word-Dateien ablegen, Seiten in die richtige Reihenfolge ziehen,
            generieren. Alles läuft in deinem Browser – es wird nichts hochgeladen.
          </p>
        </div>
        {!empty && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={openPicker}
              className="rounded-md bg-white px-3.5 py-2 text-sm font-medium text-ink ring-1 ring-line hover:ring-ink"
            >
              Dateien hinzufügen
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="rounded-md px-3.5 py-2 text-sm font-medium text-muted hover:text-accent"
            >
              Alle entfernen
            </button>
          </div>
        )}
      </header>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        onChange={(event) => {
          void addFiles([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />

      {notices.length > 0 && (
        <ul className="mb-6 space-y-2" aria-live="polite">
          {notices.map((notice) => (
            <li
              key={notice.id}
              className={`flex items-start justify-between gap-3 rounded-md px-3.5 py-2.5 text-sm ring-1 ${
                notice.kind === "error"
                  ? "bg-accent/8 text-ink ring-accent/40"
                  : "bg-white text-ink ring-line"
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                aria-label="Hinweis schließen"
                onClick={() => setNotices((list) => list.filter((n) => n.id !== notice.id))}
                className="shrink-0 text-muted hover:text-ink"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      {empty ? (
        <button
          type="button"
          onClick={openPicker}
          className={`flex min-h-[46vh] flex-1 flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 text-center transition-colors ${
            dragging ? "border-accent bg-accent/5" : "border-line bg-white/40 hover:border-ink/40"
          }`}
        >
          <span className="text-lg font-medium text-ink">
            {importing > 0 ? "Dateien werden gelesen …" : "Dateien hierher ziehen"}
          </span>
          <span className="mt-1 text-sm text-muted">oder klicken, um Dateien auszuwählen</span>
          <span className="mt-5 flex gap-2 font-mono text-[11px] uppercase tracking-wider text-muted">
            {["PNG", "JPG", "PDF", "DOCX"].map((type) => (
              <span key={type} className="rounded border border-line bg-white px-2 py-1">
                {type}
              </span>
            ))}
          </span>
        </button>
      ) : (
        <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={items} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {items.map((item, index) => (
                <PageCard
                  key={item.id}
                  item={item}
                  index={index}
                  source={sources[item.sourceId]}
                  thumb={thumbs[thumbKey(item.sourceId, item.page)]}
                  onRemove={removeItem}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {dragging && !empty && (
        <div className="pointer-events-none fixed inset-3 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-paper/85">
          <span className="text-lg font-medium text-ink">Loslassen, um die Dateien anzuhängen</span>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end gap-x-4 gap-y-3 px-5 py-4 sm:px-8">
          <label className="flex min-w-48 flex-1 flex-col gap-1">
            <span className="text-xs font-medium text-muted">Dateiname</span>
            <span className="flex items-center rounded-md bg-white ring-1 ring-line focus-within:ring-2 focus-within:ring-ink">
              <input
                type="text"
                value={fileName}
                onChange={(event) => setFileName(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && void generate()}
                placeholder="dokument"
                spellCheck={false}
                className="w-full min-w-0 bg-transparent px-3 py-2 text-sm text-ink outline-none placeholder:text-muted/60"
              />
              <span className="pr-3 font-mono text-sm text-muted">.pdf</span>
            </span>
          </label>

          {hasImages && (
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted">Bildseiten</span>
              <select
                value={imageMode}
                onChange={(event) => setImageMode(event.target.value as ImageMode)}
                className="rounded-md bg-white px-3 py-2 text-sm text-ink ring-1 ring-line outline-none focus:ring-2 focus:ring-ink"
              >
                <option value="a4">Auf A4 einpassen</option>
                <option value="original">Originalgröße</option>
              </select>
            </label>
          )}

          <div className="flex items-center gap-4">
            <span className="text-sm tabular-nums text-muted">
              {importing > 0
                ? "Dateien werden gelesen …"
                : `${items.length} ${items.length === 1 ? "Seite" : "Seiten"}`}
            </span>
            <button
              type="button"
              onClick={() => void generate()}
              disabled={empty || generating || importing > 0}
              className="rounded-md bg-accent px-5 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
            >
              {generating ? "Wird erstellt …" : "PDF generieren"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
