"use client";

import * as React from "react";
import {
  ArrowLeft,
  BookmarkPlus,
  BookOpen,
  CloudOff,
  FileDown,
  FileText,
  LayoutPanelLeft,
  Loader2,
  MessageSquare,
  Pin,
  PinOff,
  Save,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { AppCard } from "@/components/dashboard/AppPrimitives";
import { Textarea } from "@/components/ui/textarea";
import {
  STUDY_SOURCE_KIND_LABELS,
  type StudyNoteItem,
  type StudyNotebookChatMessage,
} from "@/lib/validators/study-zone";

export interface ActiveNotebookContextSource {
  index: number;
  id: string;
  title: string;
  kind: string;
  excerpt: string;
  noteRef?: StudyNoteItem;
}

export interface NotebookCenterPaneProps {
  notebookLabel: string;
  studentName: string;
  mode: "chat" | "source";
  onChangeMode: (mode: "chat" | "source") => void;
  activeSources: ActiveNotebookContextSource[];
  openedSource: StudyNoteItem | null;
  chatMessages: StudyNotebookChatMessage[];
  chatBusy: boolean;
  isOnline: boolean;
  aiQuotaRemaining: number;
  aiQuotaLimit: number;
  onSendChatPrompt: (question: string) => void;
  onClearChat: () => void;
  onSaveAnswerAsNote: (title: string, content: string) => void;
  onJumpToSourceIndex: (sourceIndex: number) => void;
  onSaveSource: (note: StudyNoteItem) => void;
  onSummarizeSourceAi: (note: StudyNoteItem) => Promise<void>;
  summarizingAi: boolean;
}

const STARTER_PROMPTS = [
  "Explícame los conceptos más importantes de estas fuentes en lenguaje sencillo",
  "¿Qué 5 preguntas clave podrían salir en el examen sobre este material?",
  "Dame ejemplos prácticos aplicados a mi mención técnica",
  "Resúmeme las diferencias o fórmulas que no debo olvidar",
];

export function NotebookCenterPane({
  notebookLabel,
  studentName,
  mode,
  onChangeMode,
  activeSources,
  openedSource,
  chatMessages,
  chatBusy,
  isOnline,
  aiQuotaRemaining,
  aiQuotaLimit,
  onSendChatPrompt,
  onClearChat,
  onSaveAnswerAsNote,
  onJumpToSourceIndex,
  onSaveSource,
  onSummarizeSourceAi,
  summarizingAi,
}: NotebookCenterPaneProps) {
  const [questionInput, setQuestionInput] = React.useState("");
  const [cornellView, setCornellView] = React.useState(true);
  const [exportingPdf, setExportingPdf] = React.useState(false);

  // Estado local del editor de fuente sincronizado vía key de componente interno
  const [draftTitle, setDraftTitle] = React.useState(openedSource?.title ?? "");
  const [draftCues, setDraftCues] = React.useState(
    openedSource?.cuesText ?? ""
  );
  const [draftBody, setDraftBody] = React.useState(
    openedSource?.notesBody ?? ""
  );
  const [draftSummary, setDraftSummary] = React.useState(
    openedSource?.summaryText ?? ""
  );
  const [draftPinned, setDraftPinned] = React.useState(
    openedSource?.isPinned ?? false
  );
  const [dirty, setDirty] = React.useState(false);

  const currentSyncKey = openedSource
    ? `${openedSource.id}:${openedSource.updatedAt}`
    : null;
  const [syncedKey, setSyncedKey] = React.useState<string | null>(
    currentSyncKey
  );

  // Sincronización segura solo cuando cambia la fuente abierta o recibe actualización externa (IA)
  if (openedSource && currentSyncKey !== syncedKey) {
    const isDifferentSource =
      !syncedKey || !syncedKey.startsWith(`${openedSource.id}:`);
    if (isDifferentSource || !dirty) {
      setSyncedKey(currentSyncKey);
      setDraftTitle(openedSource.title);
      setDraftCues(openedSource.cuesText);
      setDraftBody(openedSource.notesBody);
      setDraftSummary(openedSource.summaryText);
      setDraftPinned(openedSource.isPinned);
      setDirty(false);
    }
  } else if (!openedSource && syncedKey !== null) {
    setSyncedKey(null);
  }

  const chatEndRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    if (mode === "chat") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages.length, chatBusy, mode]);

  const commitSourceSave = React.useCallback(
    (overrides?: Partial<StudyNoteItem>) => {
      if (!openedSource) return;
      const next: StudyNoteItem = {
        ...openedSource,
        title: (overrides?.title ?? draftTitle).trim() || "Fuente sin título",
        cuesText: overrides?.cuesText ?? draftCues,
        notesBody: overrides?.notesBody ?? draftBody,
        summaryText: overrides?.summaryText ?? draftSummary,
        isPinned: overrides?.isPinned ?? draftPinned,
        sourceKind: overrides?.sourceKind ?? openedSource.sourceKind,
        updatedAt: new Date().toISOString(),
      };
      onSaveSource(next);
      setDirty(false);
    },
    [
      openedSource,
      draftTitle,
      draftCues,
      draftBody,
      draftSummary,
      draftPinned,
      onSaveSource,
    ]
  );

  React.useEffect(() => {
    if (!dirty || !openedSource) return;
    const id = window.setTimeout(() => commitSourceSave(), 1200);
    return () => window.clearTimeout(id);
  }, [dirty, openedSource, commitSourceSave]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = questionInput.trim();
    if (!clean || chatBusy) return;
    setQuestionInput("");
    onSendChatPrompt(clean);
  };

  const handleExportSourcePdf = async () => {
    if (!openedSource || exportingPdf) return;
    setExportingPdf(true);
    try {
      const { downloadCornellNotePdf } = await import(
        "@/components/pdf/StudySheetPdf"
      );
      await downloadCornellNotePdf({
        note: {
          ...openedSource,
          title: draftTitle.trim() || openedSource.title,
          cuesText: draftCues,
          notesBody: draftBody,
          summaryText: draftSummary,
        },
        subjectName: notebookLabel,
        studentName,
      });
      toast.success("Hoja de estudio descargada en PDF.");
    } catch {
      toast.error("No se pudo generar el PDF en este momento.");
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <AppCard className="flex h-full min-h-[540px] flex-col p-4 sm:p-5">
      {/* Cabecera central: Alternador Chat <-> Editor/Lector */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-3">
        <div className="inline-flex rounded-full bg-muted p-1">
          <button
            type="button"
            onClick={() => onChangeMode("chat")}
            className={cn(
              "siga-focus inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
              mode === "chat"
                ? "bg-card text-foreground shadow-[var(--fy-shadow)]"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <MessageSquare className="size-3.5" aria-hidden="true" />
            <span>Chat del cuaderno</span>
          </button>
          <button
            type="button"
            disabled={!openedSource}
            onClick={() => onChangeMode("source")}
            className={cn(
              "siga-focus inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-45",
              mode === "source"
                ? "bg-card text-foreground shadow-[var(--fy-shadow)]"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <BookOpen className="size-3.5" aria-hidden="true" />
            <span className="max-w-[150px] truncate">
              {openedSource ? openedSource.title : "Editor / Lector"}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          {mode === "chat" && chatMessages.length > 0 ? (
            <button
              type="button"
              onClick={onClearChat}
              className="siga-focus inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 font-medium hover:text-foreground"
            >
              <Trash2 className="size-3" />
              <span>Limpiar</span>
            </button>
          ) : null}
          <span className="rounded-full bg-muted px-2.5 py-1 font-semibold tabular-nums">
            IA hoy: {aiQuotaRemaining}/{aiQuotaLimit}
          </span>
        </div>
      </div>

      {/* MODO 1: CHAT DEL CUADERNO ESTILO GOOGLE NOTEBOOKLM */}
      {mode === "chat" ? (
        <div className="flex flex-1 flex-col justify-between gap-3 pt-4">
          <div className="siga-scroll flex-1 space-y-4 overflow-y-auto pr-1">
            {/* Portada del cuaderno cuando aún no hay mensajes */}
            {chatMessages.length === 0 ? (
              <div className="mx-auto flex max-w-xl flex-col items-center py-6 text-center">
                <span className="grid size-12 place-items-center rounded-2xl bg-[var(--fy-soft)] text-[var(--fy-mark)]">
                  <Sparkles className="size-6" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-xl font-semibold tracking-[-0.02em] text-foreground">
                  {notebookLabel}
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
                  {activeSources.length > 0
                    ? `Tienes ${activeSources.length} ${activeSources.length === 1 ? "fuente activa" : "fuentes activas"} seleccionadas. Pregunta cualquier duda y te responderé citando únicamente tu material.`
                    : "Marca o agrega al menos una fuente en el panel izquierdo (un apunte Cornell, una guía PDF o una evaluación) para comenzar a estudiar con el cuaderno."}
                </p>

                {activeSources.length > 0 ? (
                  <div className="mt-6 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        disabled={!isOnline || chatBusy}
                        onClick={() => onSendChatPrompt(prompt)}
                        className="siga-focus rounded-[16px] bg-muted p-3 text-left text-xs font-medium text-foreground transition-colors hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)] disabled:opacity-50"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col gap-1.5",
                    msg.role === "user" ? "items-end" : "items-start"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[92%] rounded-[18px] px-4 py-3 text-xs leading-relaxed sm:text-[13.5px]",
                      msg.role === "user"
                        ? "siga-primary text-white"
                        : "bg-muted text-foreground"
                    )}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>

                    {/* Citas clicables estilo NotebookLM */}
                    {msg.role === "assistant" &&
                    msg.citations &&
                    msg.citations.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border/50 pt-2.5">
                        {msg.citations.map((cite, idx) => (
                          <button
                            key={`${msg.id}-c-${idx}`}
                            type="button"
                            onClick={() =>
                              onJumpToSourceIndex(cite.sourceIndex)
                            }
                            title={cite.quote || "Ver fuente citada"}
                            className="siga-focus inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fy-text)] shadow-[var(--fy-shadow)] hover:opacity-85"
                          >
                            <span>[{cite.sourceIndex}]</span>
                            <span className="max-w-[140px] truncate">
                              {cite.sourceTitle || `Fuente ${cite.sourceIndex}`}
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  {/* Acciones bajo respuesta del asistente */}
                  {msg.role === "assistant" ? (
                    <div className="flex flex-wrap items-center gap-1.5 px-1">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveAnswerAsNote(
                            `Nota del chat · ${notebookLabel}`.slice(0, 120),
                            msg.content
                          )
                        }
                        className="siga-focus inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
                      >
                        <BookmarkPlus className="size-3" />
                        <span>Guardar como apunte</span>
                      </button>

                      {msg.followUpQuestions?.slice(0, 2).map((fq) => (
                        <button
                          key={fq}
                          type="button"
                          disabled={!isOnline || chatBusy}
                          onClick={() => onSendChatPrompt(fq)}
                          className="siga-focus rounded-full bg-[var(--fy-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--fy-text)] hover:opacity-85 disabled:opacity-50"
                        >
                          {fq}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))
            )}

            {chatBusy ? (
              <div className="inline-flex items-center gap-2 rounded-full bg-muted px-4 py-2 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin text-[var(--fy-mark)]" />
                <span>Analizando tus fuentes marcadas...</span>
              </div>
            ) : null}
            <div ref={chatEndRef} />
          </div>

          {/* Aviso offline si no hay internet */}
          {!isOnline ? (
            <div className="flex items-center gap-2 rounded-2xl bg-[var(--fy-amber-bg)] px-3.5 py-2 text-xs font-medium text-[var(--fy-amber)]">
              <CloudOff className="size-4 shrink-0" aria-hidden="true" />
              <span>
                Sin conexión: puedes leer el historial, editar tus apuntes
                Cornell, repasar flashcards, usar el Quiz y escuchar el resumen.
              </span>
            </div>
          ) : null}

          {/* Caja de envío estilo NotebookLM */}
          <form
            onSubmit={handleChatSubmit}
            className="flex items-end gap-2 rounded-[20px] bg-muted p-2"
          >
            <textarea
              rows={2}
              value={questionInput}
              disabled={!isOnline || chatBusy || activeSources.length === 0}
              onChange={(e) => setQuestionInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleChatSubmit(e);
                }
              }}
              placeholder={
                activeSources.length === 0
                  ? "Marca al menos una fuente a la izquierda para preguntar..."
                  : `Pregunta sobre tus ${activeSources.length} fuentes marcadas...`
              }
              className="max-h-28 flex-1 resize-none bg-transparent px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-none sm:text-sm"
            />
            <button
              type="submit"
              disabled={
                !isOnline ||
                chatBusy ||
                activeSources.length === 0 ||
                questionInput.trim().length < 3
              }
              aria-label="Enviar consulta al cuaderno"
              className="siga-primary siga-focus grid size-10 shrink-0 place-items-center rounded-full text-white disabled:opacity-45"
            >
              {chatBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
            </button>
          </form>
        </div>
      ) : openedSource ? (
        /* MODO 2: EDITOR CORNELL O LECTOR DE FUENTE PDF/TEXTO */
        <div className="flex flex-1 flex-col gap-3 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeMode("chat")}
                className="siga-focus inline-flex h-8 items-center gap-1 rounded-full bg-muted px-3 text-xs font-semibold text-foreground hover:bg-muted/80"
              >
                <ArrowLeft className="size-3.5" />
                <span>Chat</span>
              </button>

              <span className="rounded-full bg-[var(--fy-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--fy-text)]">
                {STUDY_SOURCE_KIND_LABELS[openedSource.sourceKind]}
              </span>

              {openedSource.sourceKind === "cornell_note" ? (
                <button
                  type="button"
                  onClick={() => setCornellView((v) => !v)}
                  className="siga-focus inline-flex h-8 items-center gap-1 rounded-full bg-muted px-3 text-xs font-semibold text-muted-foreground hover:text-foreground"
                >
                  <LayoutPanelLeft className="size-3.5" />
                  <span>{cornellView ? "Cornell" : "Libre"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    commitSourceSave({ sourceKind: "cornell_note" });
                    setCornellView(true);
                    toast.success("Fuente convertida a Apunte Cornell editable.");
                  }}
                  className="siga-focus inline-flex h-8 items-center gap-1 rounded-full bg-muted px-3 text-xs font-semibold text-foreground hover:bg-[var(--fy-soft)]"
                >
                  <FileText className="size-3.5 text-[var(--fy-mark)]" />
                  <span>Convertir a Cornell</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const nextPin = !draftPinned;
                  setDraftPinned(nextPin);
                  commitSourceSave({ isPinned: nextPin });
                }}
                aria-label={draftPinned ? "Desfijar fuente" : "Fijar fuente"}
                className="siga-focus grid size-8 place-items-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
              >
                {draftPinned ? (
                  <PinOff className="size-3.5 text-[var(--fy-mark)]" />
                ) : (
                  <Pin className="size-3.5" />
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={
                  !isOnline || summarizingAi || aiQuotaRemaining <= 0
                }
                onClick={() =>
                  void onSummarizeSourceAi({
                    ...openedSource,
                    title: draftTitle,
                    notesBody: draftBody,
                    cuesText: draftCues,
                    summaryText: draftSummary,
                  })
                }
                className="siga-chip siga-focus inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold disabled:opacity-50"
              >
                {summarizingAi ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Sparkles className="size-3.5 text-[var(--fy-mark)]" />
                )}
                <span>Sintetizar</span>
              </button>

              <button
                type="button"
                onClick={handleExportSourcePdf}
                disabled={exportingPdf}
                className="siga-chip siga-focus inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold disabled:opacity-50"
              >
                {exportingPdf ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <FileDown className="size-3.5" />
                )}
                <span>PDF</span>
              </button>

              <button
                type="button"
                onClick={() => commitSourceSave()}
                className="siga-primary siga-focus inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold text-white"
              >
                <Save className="size-3" />
                <span>{dirty ? "Guardar" : "Guardado"}</span>
              </button>
            </div>
          </div>

          <input
            type="text"
            value={draftTitle}
            maxLength={140}
            onChange={(e) => {
              setDraftTitle(e.target.value);
              setDirty(true);
            }}
            placeholder="Título de la fuente..."
            className="w-full bg-transparent text-lg font-semibold tracking-[-0.02em] text-foreground outline-none"
          />

          {openedSource.sourceKind === "cornell_note" && cornellView ? (
            <div className="flex flex-1 flex-col gap-3">
              <div className="grid flex-1 grid-cols-1 gap-3 md:grid-cols-12">
                <div className="flex flex-col gap-1.5 rounded-[16px] bg-muted p-3 md:col-span-4">
                  <label
                    htmlFor="nb-cornell-cues"
                    className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--fy-text)]"
                  >
                    Ideas clave
                  </label>
                  <Textarea
                    id="nb-cornell-cues"
                    rows={10}
                    maxLength={3000}
                    value={draftCues}
                    onChange={(e) => {
                      setDraftCues(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="• Conceptos&#10;• Fórmulas&#10;• Preguntas"
                    className="flex-1 resize-none border-0 bg-card text-xs leading-relaxed"
                  />
                </div>
                <div className="flex flex-col gap-1.5 rounded-[16px] bg-muted p-3 md:col-span-8">
                  <label
                    htmlFor="nb-cornell-body"
                    className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    Apuntes principales
                  </label>
                  <Textarea
                    id="nb-cornell-body"
                    rows={10}
                    maxLength={16000}
                    value={draftBody}
                    onChange={(e) => {
                      setDraftBody(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Desarrolla tus apuntes de clase aquí..."
                    className="flex-1 resize-none border-0 bg-card text-sm leading-relaxed"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5 rounded-[16px] bg-muted p-3">
                <label
                  htmlFor="nb-cornell-summary"
                  className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--fy-text)]"
                >
                  Resumen de cierre
                </label>
                <Textarea
                  id="nb-cornell-summary"
                  rows={3}
                  maxLength={2000}
                  value={draftSummary}
                  onChange={(e) => {
                    setDraftSummary(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Conclusión breve en tus propias palabras..."
                  className="resize-none border-0 bg-card text-xs leading-relaxed"
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-2">
              {openedSource.sourceMeta?.fileName ? (
                <p className="text-[11px] text-muted-foreground">
                  Archivo: {openedSource.sourceMeta.fileName}
                  {openedSource.sourceMeta.pageCount
                    ? ` · ${openedSource.sourceMeta.pageCount} páginas`
                    : ""}
                  {openedSource.sourceMeta.wordCount
                    ? ` · ${openedSource.sourceMeta.wordCount} palabras`
                    : ""}
                </p>
              ) : null}
              <Textarea
                rows={16}
                maxLength={16000}
                value={draftBody}
                onChange={(e) => {
                  setDraftBody(e.target.value);
                  setDirty(true);
                }}
                className="flex-1 rounded-[16px] border-0 bg-muted p-4 text-xs leading-relaxed sm:text-sm"
              />
            </div>
          )}
        </div>
      ) : null}
    </AppCard>
  );
}
