# fast-pdf generator

Bilder, PDFs und Word-Dateien zu einem einzigen PDF zusammenfügen – direkt im Browser.
Gebaut mit [Next.js](https://nextjs.org) und [fast-pdf](https://www.npmjs.com/package/fast-pdf).

**Live:** https://kevinci.github.io/fast-pdf-generator/

## Was es kann

- **Dateien ablegen:** PNG, JPG, PDF und DOCX per Drag-and-drop ins Fenster ziehen oder über den Dateidialog auswählen.
- **Seiten sortieren:** Jede Seite erscheint als Vorschaubild und lässt sich per Drag-and-drop (oder Tastatur) verschieben und einzeln entfernen. Mehrseitige PDFs werden dafür in ihre Seiten zerlegt.
- **Datei benennen:** Dateinamen eingeben, auf „PDF generieren“ klicken, das PDF wird heruntergeladen.
- **Bildseiten:** Bilder werden wahlweise auf A4 eingepasst oder in Originalgröße übernommen.
- **Privat:** Alles läuft lokal im Browser. Es wird keine Datei hochgeladen, einen Server gibt es nicht.

## So wird fast-pdf verwendet

| Quelle | Umsetzung |
| ------ | --------- |
| PDF    | `pdfInfo()` liest Seitenzahl und Verschlüsselung, `append()` kopiert die gewählten Seiten 1:1 ins Ergebnis. |
| Bild   | Jedes Bild bekommt eine eigene Seite und wird mit `image()` eingebettet. |
| DOCX   | [mammoth](https://www.npmjs.com/package/mammoth) liest Struktur und Text, gesetzt wird mit `markdown()` und `image()`. |
| Download | `save()` löst den Download im Browser aus. |

Daneben kommen [pdf.js](https://mozilla.github.io/pdf.js/) für die Vorschaubilder der PDF-Seiten
und [dnd kit](https://dndkit.com) fürs Sortieren zum Einsatz.

## Einschränkungen

- **DOCX verliert das Word-Layout.** Überschriften, Absätze, fett/kursiv, Listen, Tabellen und Bilder werden übernommen; Schriftarten, Spalten, Kopf- und Fußzeilen nicht. Zeichen außerhalb von Latin-1 fehlen, weil die Standardschriften von fast-pdf sie nicht enthalten.
- **Passwortgeschützte PDFs** werden abgelehnt.
- **Formularfelder, Lesezeichen und Tags** einer Quell-PDF werden von `append()` nicht übernommen.
- **Leere Startseite:** Ein neues `PDFDocument` beginnt mit einer leeren Seite. Beginnt das Ergebnis mit einer PDF-Seite, wird diese Startseite über das interne `pages`-Array von fast-pdf entfernt (`src/lib/build-pdf.ts`) – das kann bei einem fast-pdf-Update angepasst werden müssen.

## Entwicklung

Voraussetzung: Node.js 20 oder neuer.

```sh
npm install
npm run dev     # http://localhost:3000
npm run lint
npm run build   # statischer Export nach out/
```

## Aufbau

```
src/app/                    Seite, Layout, Styles
src/components/
  PdfGenerator.tsx          Dropzone, Sortierung, Dateiname, Generieren
  PageCard.tsx              einzelne Seite in der Vorschau
src/lib/
  import-file.ts            Datei einlesen und Typ erkennen
  images.ts                 Bilder vorbereiten (Größe, Vorschau, EXIF-Drehung)
  docx.ts                   DOCX → PDF mit fast-pdf
  thumbnails.ts             PDF-Vorschaubilder mit pdf.js
  build-pdf.ts              Seiten mit fast-pdf zusammensetzen
```

## Deployment

Die App wird als statische Seite exportiert (`output: "export"`). Bei jedem Push auf `main`
baut der Workflow `.github/workflows/pages.yml` das Projekt und veröffentlicht es auf GitHub Pages.
Den Unterpfad des Repos übergibt der Workflow über `PAGES_BASE_PATH`.
