"use client";

import * as React from "react";
import {
  CalendarClock,
  Check,
  ClipboardPaste,
  FileText,
  FileUp,
  Loader2,
  PanelLeftClose,
  Pin,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { AppCard } from "@/components/dashboard/AppPrimitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { extractPdfGuideSource } from "@/features/estudio/pdf-source-extractor";
import {
  STUDY_SOURCE_KIND_LABELS,
  type StudyNoteItem,
  type StudyNoteSourceKind,
  type StudyNoteSourceMeta,
  type StudyUpcomingEvaluationOption,
} from "@/lib/validators/study-zone";

export interface NotebookSourcesPaneProps {
  notebookLabel: string;
  sources: StudyNoteItem[];
  evaluations: StudyUpcomingEvaluationOption[];
  selectedSourceIds: Set<string>;
  selectedEvalIds: Set<string>;
  activeSourceId: string | null;
  onToggleSourceSelection: (id: string) => void;
  onToggleAllSources: (selectAll: boolean) => void;
  onToggleEvalSelection: (id: string) => void;
  onOpenSource: (source: StudyNoteItem) => void;
  onAddSource: (input: {
    title: string;
    notesBody: string;
    sourceKind: StudyNoteSourceKind;
    sourceMeta?: StudyNoteSourceMeta;
  }) => StudyNoteItem;
  onDeleteSource: (id: string) => void;
  onCollapse?: () => void;
}

function formatShortDate(iso: string): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "short",
  }).format(dt);
}

export function NotebookSourcesPane({
  notebookLabel,
  sources,
  evaluations,
  selectedSourceIds,
  selectedEvalIds,
  activeSourceId,
  onToggleSourceSelection,
  onToggleAllSources,
  onToggleEvalSelection,
  onOpenSource,
  onAddSource,
  onDeleteSource,
  onCollapse,
}: NotebookSourcesPaneProps) {
  const [search, setSearch] = React.useState("");
  const [addOpen, setAddOpen] = React.useState(false);
  const [addTab, setAddTab] = React.useState<"cornell" | "pdf" | "paste">(
    "cornell"
  );

  // Campos del modal
  const [newTitle, setNewTitle] = React.useState("");
  const [pastedBody, setPastedBody] = React.useState("");
  const [pdfExtracting, setPdfExtracting] = React.useState(false);
  const pdfInputRef = React.useRef<HTMLInputElement | null>(null);

  const q = search.trim().toLowerCase();
  const filteredSources = React.useMemo(() => {
    if (!q) return sources;
    return sources.filter((s) =>
      `${s.title} ${s.notesBody} ${s.cuesText}`.toLowerCase().includes(q)
    );
  }, [sources, q]);

  const allSelected =
    sources.length > 0 && sources.every((s) => selectedSourceIds.has(s.id));
  const activeCount =
    sources.filter((s) => selectedSourceIds.has(s.id)).length +
    evaluations.filter((e) => selectedEvalIds.has(e.id)).length;

  const handleCreateCornell = (e: React.FormEvent) => {
    e.preventDefault();
    const created = onAddSource({
      title: newTitle.trim() || "Nuevo apunte de clase",
      notesBody: "",
      sourceKind: "cornell_note",
    });
    setNewTitle("");
    setAddOpen(false);
    onOpenSource(created);
  };

  const handleCreatePasted = (e: React.FormEvent) => {
    e.preventDefault();
    if (pastedBody.trim().length < 15) {
      toast.info("Pega al menos 15 caracteres de contenido de estudio.");
      return;
    }
    const wordCount = pastedBody.trim().split(/\s+/).filter(Boolean).length;
    const created = onAddSource({
      title: newTitle.trim() || "Material de lectura pegado",
      notesBody: pastedBody.trim().slice(0, 16000),
      sourceKind: "pasted_text",
      sourceMeta: { wordCount },
    });
    setNewTitle("");
    setPastedBody("");
    setAddOpen(false);
    onOpenSource(created);
    toast.success("Fuente de texto agregada al cuaderno.");
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || pdfExtracting) return;
    setPdfExtracting(true);
    try {
      const extracted = await extractPdfGuideSource(file);
      const created = onAddSource({
        title: newTitle.trim() || extracted.title,
        notesBody: extracted.text,
        sourceKind: "pdf_guide",
        sourceMeta: {
          fileName: extracted.fileName,
          pageCount: extracted.pageCount,
          wordCount: extracted.wordCount,
        },
      });
      setNewTitle("");
      setAddOpen(false);
      onOpenSource(created);
      toast.success(
        `Guía PDF agregada (${extracted.pageCount} págs. · ${extracted.wordCount} palabras).`
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo leer el archivo PDF seleccionado."
      );
    } finally {
      setPdfExtracting(false);
    }
  };

  return (
    <AppCard className="flex h-full min-h-[540px] flex-col gap-3 p-4">
      {/* Cabecera del panel Fuentes */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">Fuentes</h2>
          <p className="truncate text-[11px] text-muted-foreground tabular-nums">
            {activeCount} activas en {notebookLabel}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setAddTab("cornell");
              setAddOpen(true);
            }}
            className="siga-primary siga-focus inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold text-white"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>Agregar</span>
          </button>
          {onCollapse ? (
            <button
              type="button"
              onClick={onCollapse}
              title="Contraer panel de fuentes"
              aria-label="Contraer panel de fuentes"
              className="siga-focus hidden size-8 place-items-center rounded-full bg-muted text-muted-foreground hover:text-foreground lg:grid"
            >
              <PanelLeftClose className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Buscador compacto */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrar fuentes..."
          className="h-8 rounded-xl border-0 bg-muted pl-8 text-xs"
        />
      </div>

      {/* Checkbox maestro */}
      {sources.length > 0 ? (
        <button
          type="button"
          onClick={() => onToggleAllSources(!allSelected)}
          className="siga-focus flex items-center justify-between rounded-xl bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted/80"
        >
          <span>Seleccionar todas las fuentes</span>
          <span
            className={cn(
              "grid size-4 place-items-center rounded border transition-colors",
              allSelected
                ? "border-[var(--fy-700)] bg-[var(--fy-700)] text-white"
                : "border-border bg-card"
            )}
          >
            {allSelected ? <Check className="size-2.5" /> : null}
          </span>
        </button>
      ) : null}

      {/* Lista de fuentes del cuaderno */}
      <div className="siga-scroll flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {filteredSources.length === 0 ? (
          <div className="rounded-[16px] bg-muted/70 p-5 text-center">
            <FileUp
              className="mx-auto mb-2 size-6 text-[var(--fy-mark)]"
              aria-hidden="true"
            />
            <p className="text-xs font-semibold text-foreground">
              Agrega tu primera fuente
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Sube una guía PDF de clase, pega apuntes o crea una hoja Cornell
              para activar el Chat y el Studio.
            </p>
          </div>
        ) : (
          filteredSources.map((src) => {
            const checked = selectedSourceIds.has(src.id);
            const isOpen = activeSourceId === src.id;
            const Icon =
              src.sourceKind === "pdf_guide"
                ? FileUp
                : src.sourceKind === "pasted_text"
                  ? ClipboardPaste
                  : FileText;

            return (
              <div
                key={src.id}
                className={cn(
                  "group flex items-start gap-2 rounded-[14px] p-2.5 transition-colors",
                  isOpen
                    ? "bg-[var(--fy-soft)]"
                    : "bg-muted/70 hover:bg-muted"
                )}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  aria-label={`Usar fuente ${src.title}`}
                  onClick={() => onToggleSourceSelection(src.id)}
                  className={cn(
                    "siga-focus mt-0.5 grid size-4 shrink-0 place-items-center rounded border transition-colors",
                    checked
                      ? "border-[var(--fy-700)] bg-[var(--fy-700)] text-white"
                      : "border-border bg-card"
                  )}
                >
                  {checked ? <Check className="size-2.5" /> : null}
                </button>

                <button
                  type="button"
                  onClick={() => onOpenSource(src)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <Icon
                      className="size-3.5 shrink-0 text-[var(--fy-mark)]"
                      aria-hidden="true"
                    />
                    <p className="truncate text-xs font-semibold text-foreground">
                      {src.title}
                    </p>
                    {src.isPinned ? (
                      <Pin
                        className="size-3 shrink-0 text-[var(--fy-mark)]"
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-[10.5px] text-muted-foreground">
                    {STUDY_SOURCE_KIND_LABELS[src.sourceKind]}
                    {src.sourceMeta?.pageCount
                      ? ` · ${src.sourceMeta.pageCount} págs.`
                      : src.sourceMeta?.wordCount
                        ? ` · ${src.sourceMeta.wordCount} pal.`
                        : ""}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteSource(src.id)}
                  aria-label={`Eliminar ${src.title}`}
                  className="siga-focus shrink-0 rounded-md p-1 text-muted-foreground opacity-60 transition-opacity hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)] group-hover:opacity-100"
                >
                  <Trash2 className="size-3" aria-hidden="true" />
                </button>
              </div>
            );
          })
        )}

        {/* Evaluaciones próximas de la asignatura como fuente contextual */}
        {evaluations.length > 0 ? (
          <div className="pt-3">
            <p className="mb-1.5 px-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
              Evaluaciones próximas ({evaluations.length})
            </p>
            <div className="space-y-1.5">
              {evaluations.slice(0, 5).map((ev) => {
                const checked = selectedEvalIds.has(ev.id);
                return (
                  <button
                    key={ev.id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => onToggleEvalSelection(ev.id)}
                    className={cn(
                      "siga-focus flex w-full items-start gap-2 rounded-[14px] p-2.5 text-left transition-colors",
                      checked ? "bg-[var(--fy-soft)]" : "bg-muted/60 hover:bg-muted"
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 grid size-4 shrink-0 place-items-center rounded border transition-colors",
                        checked
                          ? "border-[var(--fy-700)] bg-[var(--fy-700)] text-white"
                          : "border-border bg-card"
                      )}
                    >
                      {checked ? <Check className="size-2.5" /> : null}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1 truncate text-xs font-semibold text-foreground">
                        <CalendarClock className="size-3 shrink-0 text-[var(--fy-mark)]" />
                        <span className="truncate">{ev.title}</span>
                      </p>
                      <p className="mt-0.5 truncate text-[10.5px] text-muted-foreground tabular-nums">
                        {formatShortDate(ev.scheduledDate)} · {ev.typeLabel}
                        {ev.weightPercent > 0 ? ` · ${ev.weightPercent}%` : ""}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* MODAL AGREGAR FUENTE (3 pestañas: Apunte Cornell / Guía PDF / Pegar Texto) */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-lg rounded-[24px] p-6">
          <DialogHeader>
            <DialogTitle>Agregar fuente al cuaderno</DialogTitle>
            <DialogDescription className="text-xs">
              Las fuentes se guardan en tu dispositivo sin conexión y alimentan
              el Chat, Flashcards, Quiz, Agenda y Mapa Mental.
            </DialogDescription>
          </DialogHeader>

          <div className="inline-flex w-full rounded-full bg-muted p-1">
            {(
              [
                { id: "cornell", label: "Apunte Cornell", icon: FileText },
                { id: "pdf", label: "Guía PDF", icon: FileUp },
                { id: "paste", label: "Pegar texto", icon: ClipboardPaste },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAddTab(t.id)}
                  className={cn(
                    "siga-focus flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold transition-colors",
                    addTab === t.id
                      ? "bg-card text-foreground shadow-[var(--fy-shadow)]"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="size-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {addTab === "cornell" ? (
            <form onSubmit={handleCreateCornell} className="space-y-3 pt-1">
              <Input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                maxLength={140}
                placeholder="Ej. Unidad II — Subredes IPv4 y Máscaras"
                className="h-10 rounded-xl"
              />
              <DialogFooter>
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="siga-ghost h-9 rounded-full px-4 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="siga-primary h-9 rounded-full px-5 text-xs font-semibold text-white"
                >
                  Crear y abrir editor
                </button>
              </DialogFooter>
            </form>
          ) : null}

          {addTab === "pdf" ? (
            <div className="space-y-3 pt-1">
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                maxLength={140}
                placeholder="Título opcional (si lo dejas vacío usamos el nombre del PDF)"
                className="h-10 rounded-xl text-xs"
              />
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf"
                onChange={handlePdfUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={pdfExtracting}
                onClick={() => pdfInputRef.current?.click()}
                className="siga-focus flex w-full flex-col items-center justify-center gap-2 rounded-[18px] border-2 border-dashed border-border bg-muted/60 p-8 text-center transition-colors hover:bg-muted disabled:opacity-60"
              >
                {pdfExtracting ? (
                  <>
                    <Loader2 className="size-7 animate-spin text-[var(--fy-mark)]" />
                    <span className="text-xs font-semibold text-foreground">
                      Extrayendo texto de tu guía en el navegador...
                    </span>
                  </>
                ) : (
                  <>
                    <FileUp className="size-7 text-[var(--fy-mark)]" />
                    <span className="text-sm font-semibold text-foreground">
                      Seleccionar guía PDF (hasta 5 MB · 12 págs.)
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      El texto se lee localmente en tu dispositivo sin consumir
                      almacenamiento del servidor.
                    </span>
                  </>
                )}
              </button>
            </div>
          ) : null}

          {addTab === "paste" ? (
            <form onSubmit={handleCreatePasted} className="space-y-3 pt-1">
              <Input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                maxLength={140}
                placeholder="Título del material (ej. Resumen de Incoterms 2020)"
                className="h-10 rounded-xl text-xs"
              />
              <Textarea
                required
                rows={7}
                maxLength={16000}
                value={pastedBody}
                onChange={(e) => setPastedBody(e.target.value)}
                placeholder="Pega aquí el contenido de tu guía, presentación o apuntes..."
                className="rounded-xl text-xs"
              />
              <DialogFooter>
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="siga-ghost h-9 rounded-full px-4 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="siga-primary h-9 rounded-full px-5 text-xs font-semibold text-white"
                >
                  Guardar fuente
                </button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </AppCard>
  );
}
