import { PDFDocument } from "fast-pdf";
import { prepareImage } from "./images";

const PX_TO_PT = 0.75;

type Segment =
  | { type: "markdown"; text: string }
  | { type: "image"; bytes: Uint8Array; width: number; height: number };

/** Zeichen maskieren, die fast-pdfs Markdown-Parser sonst als Syntax läse. */
const esc = (text: string) => text.replace(/([\\`*_[\]#|<>!~])/g, "\\$1");

/** Verhindert, dass ein Absatz zufällig als Liste, Zitat oder Linie gelesen wird. */
const escBlockStart = (text: string) =>
  text.replace(/^(\d{1,9})([.)])/, "$1\\$2").replace(/^([-+>=])/, "\\$1");

function wrap(inner: string, marker: string) {
  const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner);
  if (!match || match[2] === "") return inner;
  return `${match[1]}${marker}${match[2]}${marker}${match[3]}`;
}

function inline(node: Node, images: HTMLImageElement[]): string {
  let out = "";
  for (const child of node.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      out += esc((child.textContent ?? "").replace(/\s+/g, " "));
      continue;
    }
    if (!(child instanceof HTMLElement)) continue;
    const tag = child.tagName.toLowerCase();
    if (tag === "img") images.push(child as HTMLImageElement);
    else if (tag === "br") out += " ";
    else if (tag === "strong" || tag === "b") out += wrap(inline(child, images), "**");
    else if (tag === "em" || tag === "i") out += wrap(inline(child, images), "*");
    else if (tag === "a") {
      const text = inline(child, images);
      const href = child.getAttribute("href") ?? "";
      out += /^(https?:|mailto:)/i.test(href) && text.trim() ? `[${text}](${href})` : text;
    } else if (tag !== "ul" && tag !== "ol") out += inline(child, images);
  }
  return out;
}

function list(el: HTMLElement, indent: string, images: HTMLImageElement[]): string[] {
  const ordered = el.tagName.toLowerCase() === "ol";
  const lines: string[] = [];
  let n = 1;
  for (const li of el.children) {
    if (li.tagName.toLowerCase() !== "li") continue;
    const marker = ordered ? `${n++}. ` : "- ";
    lines.push(`${indent}${marker}${inline(li, images).trim()}`);
    for (const nested of li.children) {
      const tag = nested.tagName.toLowerCase();
      if (tag === "ul" || tag === "ol") {
        lines.push(...list(nested as HTMLElement, indent + " ".repeat(marker.length), images));
      }
    }
  }
  return lines;
}

function table(el: HTMLElement): string {
  const rows = [...el.querySelectorAll("tr")].map((tr) =>
    [...tr.children].map((cell) => esc((cell.textContent ?? "").replace(/\s+/g, " ").trim())),
  );
  const columns = Math.max(0, ...rows.map((r) => r.length));
  if (columns === 0) return "";
  const line = (cells: string[]) =>
    `| ${Array.from({ length: columns }, (_, i) => cells[i] ?? "").join(" | ")} |`;
  return [line(rows[0]), line(Array(columns).fill("---")), ...rows.slice(1).map(line)].join("\n");
}

async function imageSegment(img: HTMLImageElement): Promise<Segment | null> {
  try {
    const src = img.getAttribute("src") ?? "";
    if (!src.startsWith("data:")) return null;
    const raw = new Uint8Array(await (await fetch(src)).arrayBuffer());
    const { bytes, width, height, thumbUrl } = await prepareImage(raw);
    URL.revokeObjectURL(thumbUrl);
    return { type: "image", bytes, width, height };
  } catch {
    return null; // z. B. EMF/WMF – kann der Browser nicht dekodieren
  }
}

async function toSegments(root: HTMLElement): Promise<Segment[]> {
  const segments: Segment[] = [];
  const markdown = (text: string) => {
    if (text.trim() === "") return;
    const last = segments[segments.length - 1];
    if (last?.type === "markdown") last.text += `\n\n${text}`;
    else segments.push({ type: "markdown", text });
  };
  const flushImages = async (images: HTMLImageElement[]) => {
    for (const img of images) {
      const segment = await imageSegment(img);
      if (segment) segments.push(segment);
    }
  };

  const walk = async (parent: HTMLElement) => {
    for (const el of parent.children) {
      if (!(el instanceof HTMLElement)) continue;
      const tag = el.tagName.toLowerCase();
      const images: HTMLImageElement[] = [];
      const heading = /^h([1-6])$/.exec(tag);
      if (heading) markdown(`${"#".repeat(Number(heading[1]))} ${inline(el, images).trim()}`);
      else if (tag === "p") markdown(escBlockStart(inline(el, images).trim()));
      else if (tag === "ul" || tag === "ol") markdown(list(el, "", images).join("\n"));
      else if (tag === "table") markdown(table(el));
      else if (tag === "img") images.push(el as HTMLImageElement);
      else {
        await walk(el);
        continue;
      }
      await flushImages(images);
    }
  };
  await walk(root);
  return segments;
}

/**
 * DOCX → PDF. mammoth liest Struktur und Text aus der Word-Datei, gesetzt wird
 * das Ergebnis vollständig von fast-pdf (Überschriften, Absätze, Listen,
 * Tabellen, Bilder). Das exakte Word-Layout bleibt dabei nicht erhalten.
 */
export async function docxToPdf(data: ArrayBuffer, title: string): Promise<Uint8Array> {
  const mammoth = await import("mammoth");
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: data });
  const body = new DOMParser().parseFromString(html, "text/html").body;
  const segments = await toSegments(body);

  const pdf = new PDFDocument({
    format: "A4",
    margins: 64,
    fontSize: 11,
    lineHeight: 1.35,
    metadata: { title },
  });
  if (segments.length === 0) {
    pdf.text("(Dieses Dokument enthält keinen lesbaren Text.)", { color: "#777777" });
  }
  for (const segment of segments) {
    if (segment.type === "markdown") {
      pdf.markdown(segment.text);
      continue;
    }
    const maxHeight = pdf.pageSize.height - 2 * 64;
    const scale = Math.min(
      PX_TO_PT,
      pdf.width / segment.width,
      maxHeight / segment.height,
    );
    const width = segment.width * scale;
    const height = segment.height * scale;
    pdf.ensureSpace(height);
    pdf.image(segment.bytes, { width, height, spacingAfter: 10 });
  }
  return pdf.render();
}
