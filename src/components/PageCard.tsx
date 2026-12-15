"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { PageItem, Source } from "@/lib/types";

const KIND_LABEL = { image: "Bild", pdf: "PDF", docx: "DOCX" } as const;

interface Props {
  item: PageItem;
  index: number;
  source: Source;
  thumb?: string;
  onRemove: (id: string) => void;
}

export function PageCard({ item, index, source, thumb, onRemove }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group relative cursor-grab touch-manipulation select-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent active:cursor-grabbing ${
        isDragging ? "z-10 opacity-90" : ""
      }`}
      aria-label={`Seite ${index + 1}: ${source.name}`}
      {...attributes}
      {...listeners}
    >
      <div
        className={`flex aspect-[3/4] items-center justify-center rounded-lg bg-sheet-well p-3 transition-shadow ${
          isDragging ? "shadow-xl ring-2 ring-accent" : "group-hover:ring-1 group-hover:ring-line"
        }`}
      >
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element -- lokale Blob-URL
          <img
            src={thumb}
            alt=""
            draggable={false}
            className="max-h-full max-w-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.18),0_6px_16px_rgba(0,0,0,.10)]"
          />
        ) : (
          <div className="h-full w-3/4 animate-pulse bg-white/70" />
        )}
      </div>

      <span className="absolute left-2 top-2 min-w-6 rounded bg-ink px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums text-paper">
        {index + 1}
      </span>
      <button
        type="button"
        onClick={() => onRemove(item.id)}
        aria-label={`Seite ${index + 1} entfernen`}
        className="absolute right-2 top-2 flex size-6 items-center justify-center rounded bg-white text-ink opacity-100 shadow ring-1 ring-line transition hover:bg-accent hover:text-white focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
      >
        <svg viewBox="0 0 12 12" className="size-3" aria-hidden="true">
          <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>

      <div className="mt-2 px-0.5">
        <p className="truncate text-xs font-medium text-ink" title={source.name}>
          {source.name}
        </p>
        <p className="text-[11px] text-muted">
          {KIND_LABEL[source.kind]}
          {source.pageCount > 1 ? ` · Seite ${item.page} von ${source.pageCount}` : ""}
        </p>
      </div>
    </div>
  );
}
