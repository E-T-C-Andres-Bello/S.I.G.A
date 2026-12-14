"use client";

export interface ExtractedPdfSource {
  title: string;
  fileName: string;
  text: string;
  pageCount: number;
  wordCount: number;
}

const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_PDF_PAGES = 12;
const MAX_EXTRACTED_CHARS = 15500;

/**
 * Extrae texto seleccionable de una guía PDF directamente en el navegador
 * usando `pdfjs-dist` en carga diferida (0 MB en servidor, 0 KB en bundle inicial).
 */
export async function extractPdfGuideSource(
  file: File
): Promise<ExtractedPdfSource> {
  if (file.size > MAX_PDF_BYTES) {
    throw new Error("El archivo PDF supera el límite de 5 MB.");
  }

  const buffer = await file.arrayBuffer();
  const header = new Uint8Array(buffer.slice(0, 5));
  const magic = String.fromCharCode(...header);
  if (magic !== "%PDF-") {
    throw new Error("El archivo seleccionado no es un documento PDF válido.");
  }

  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url
    ).toString();
  }

  const loadingTask = pdfjs.getDocument({ data: buffer });
  try {
    const pdfDoc = await loadingTask.promise;
    const totalPages = pdfDoc.numPages;
    const pagesToRead = Math.min(totalPages, MAX_PDF_PAGES);
    const pageTexts: string[] = [];

    for (let p = 1; p <= pagesToRead; p += 1) {
      const page = await pdfDoc.getPage(p);
      const content = await page.getTextContent();
      const strings = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .filter(Boolean);
      const joined = strings.join(" ").replace(/\s+/g, " ").trim();
      if (joined) {
        pageTexts.push(`[Página ${p}]\n${joined}`);
      }
    }

    const fullText = pageTexts.join("\n\n").slice(0, MAX_EXTRACTED_CHARS).trim();
    if (fullText.length < 20) {
      throw new Error(
        "No se detectó texto seleccionable en este PDF (puede ser una imagen escaneada)."
      );
    }

    const cleanTitle =
      file.name
        .replace(/\.pdf$/i, "")
        .replace(/[_-]+/g, " ")
        .trim()
        .slice(0, 120) || "Guía PDF de estudio";

    const wordCount = fullText.split(/\s+/).filter(Boolean).length;

    return {
      title: cleanTitle,
      fileName: file.name.slice(0, 160),
      text: fullText,
      pageCount: totalPages,
      wordCount,
    };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}
