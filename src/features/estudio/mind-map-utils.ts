import type {
  StudyMindMapNode,
  StudyMindMapPayload,
  StudyNoteItem,
} from "@/lib/validators/study-zone";

function cleanLine(raw: string): string {
  return raw
    .replace(/^[-•*#>\d.)\s]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normaliza un árbol de Mapa Mental recibido desde IA o guardado en BD
 * garantizando IDs únicos y profundidad controlada.
 */
export function normalizeMindMapPayload(
  raw: unknown,
  fallbackTitle = "Mapa Mental"
): StudyMindMapPayload {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rootTitle =
    typeof obj.rootTitle === "string" && obj.rootTitle.trim().length > 0
      ? obj.rootTitle.trim().slice(0, 140)
      : fallbackTitle;
  const generatedBy = obj.generatedBy === "ai" ? "ai" : "offline";
  const rawBranches = Array.isArray(obj.branches) ? obj.branches : [];

  const branches: StudyMindMapNode[] = rawBranches
    .slice(0, 8)
    .map((b, bIdx): StudyMindMapNode | null => {
      if (!b || typeof b !== "object") return null;
      const bObj = b as Record<string, unknown>;
      const label =
        typeof bObj.label === "string" ? bObj.label.trim().slice(0, 120) : "";
      if (!label) return null;
      const summary =
        typeof bObj.summary === "string"
          ? bObj.summary.trim().slice(0, 320)
          : "";
      const rawChildren = Array.isArray(bObj.children) ? bObj.children : [];
      const children: StudyMindMapNode[] = rawChildren
        .slice(0, 8)
        .map((c, cIdx): StudyMindMapNode | null => {
          if (!c || typeof c !== "object") return null;
          const cObj = c as Record<string, unknown>;
          const cLabel =
            typeof cObj.label === "string"
              ? cObj.label.trim().slice(0, 120)
              : "";
          if (!cLabel) return null;
          return {
            id:
              typeof cObj.id === "string" && cObj.id.trim()
                ? cObj.id.trim().slice(0, 64)
                : `b${bIdx}-c${cIdx}`,
            label: cLabel,
            summary:
              typeof cObj.summary === "string"
                ? cObj.summary.trim().slice(0, 320)
                : "",
            children: [],
          };
        })
        .filter((x): x is StudyMindMapNode => x !== null);

      return {
        id:
          typeof bObj.id === "string" && bObj.id.trim()
            ? bObj.id.trim().slice(0, 64)
            : `b${bIdx}`,
        label,
        summary,
        children,
      };
    })
    .filter((x): x is StudyMindMapNode => x !== null);

  return {
    rootTitle,
    generatedBy,
    branches,
  };
}

/**
 * Constructor determinista 100 % offline: estructura un Mapa Mental real
 * a partir de los títulos, ideas clave Cornell y párrafos/viñetas de las fuentes
 * marcadas (sin fabricar datos ajenos a los apuntes del alumno).
 */
export function buildOfflineMindMapFromSources(
  rootTitle: string,
  sources: Array<Pick<StudyNoteItem, "id" | "title" | "cuesText" | "notesBody" | "summaryText">>
): StudyMindMapPayload {
  const branches: StudyMindMapNode[] = sources.slice(0, 6).map((src, sIdx) => {
    const cueLines = src.cuesText
      .split(/\r?\n/)
      .map(cleanLine)
      .filter((l) => l.length >= 3);

    const bodyLines = src.notesBody
      .split(/\r?\n/)
      .map(cleanLine)
      .filter((l) => l.length >= 6);

    const picked = (cueLines.length > 0 ? cueLines : bodyLines).slice(0, 5);

    const children: StudyMindMapNode[] = picked.map((line, lIdx) => {
      const colonIdx = line.indexOf(":");
      const label =
        colonIdx > 2 && colonIdx < 60
          ? line.slice(0, colonIdx).trim()
          : line.slice(0, 72);
      const summary =
        colonIdx > 2 && colonIdx < 60
          ? line.slice(colonIdx + 1).trim().slice(0, 220)
          : line.length > 72
            ? line.slice(0, 220)
            : "";

      return {
        id: `off-${sIdx}-${lIdx}`,
        label,
        summary,
        children: [],
      };
    });

    return {
      id: `off-branch-${sIdx}`,
      label: src.title.slice(0, 96),
      summary:
        src.summaryText.trim().slice(0, 220) ||
        src.notesBody.trim().slice(0, 180),
      children,
    };
  });

  return {
    rootTitle: rootTitle.trim() || "Mapa del Cuaderno",
    generatedBy: "offline",
    branches,
  };
}
