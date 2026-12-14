"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BookOpen,
  CheckCircle2,
  Download,
  FileDown,
  FolderPlus,
  HelpCircle,
  Layers,
  Loader2,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  AppCard,
  E_OUT,
} from "@/components/dashboard/AppPrimitives";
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
import {
  buildQuizFromDeck,
  computeSm2Review,
  isFlashcardDue,
  type Sm2Rating,
  type StudyQuizQuestion,
} from "@/features/estudio/sm2";
import {
  studyDeckExportSchema,
  type StudyFlashcardDeckItem,
  type StudyFlashcardItem,
  type StudySubjectOption,
} from "@/lib/validators/study-zone";

type DeckArenaMode = "cards" | "review" | "quiz";

export interface StudyFlashcardsTabProps {
  studentName: string;
  decks: StudyFlashcardDeckItem[];
  flashcards: StudyFlashcardItem[];
  subjects: StudySubjectOption[];
  selectedSubjectId: string | null;
  isOnline: boolean;
  aiQuotaRemaining: number;
  aiQuotaLimit: number;
  onCreateDeck: (input: {
    title: string;
    description: string;
    curriculumSubjectId: string | null;
  }) => string;
  onDeleteDeck: (deckId: string) => void;
  onCreateCard: (input: {
    deckId: string;
    frontText: string;
    backText: string;
    hintText: string;
  }) => void;
  onBatchAddCards: (
    deckId: string,
    cards: Array<{ frontText: string; backText: string; hintText: string }>
  ) => void;
  onReviewCard: (
    card: StudyFlashcardItem,
    rating: Sm2Rating
  ) => void;
  onDeleteCard: (cardId: string) => void;
  onConsumeAiQuota: (remaining: number) => void;
}

const SM2_BUTTONS: ReadonlyArray<{
  rating: Sm2Rating;
  keyHint: string;
  label: string;
  style: string;
}> = [
  {
    rating: "again",
    keyHint: "1",
    label: "Otra vez",
    style: "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
  },
  {
    rating: "hard",
    keyHint: "2",
    label: "Difícil",
    style: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
  },
  {
    rating: "good",
    keyHint: "3",
    label: "Bien",
    style: "bg-[var(--fy-soft)] text-[var(--fy-text)]",
  },
  {
    rating: "easy",
    keyHint: "4",
    label: "Fácil",
    style: "siga-primary text-white",
  },
];

export function StudyFlashcardsTab({
  studentName,
  decks,
  flashcards,
  subjects,
  selectedSubjectId,
  isOnline,
  aiQuotaRemaining,
  aiQuotaLimit,
  onCreateDeck,
  onDeleteDeck,
  onCreateCard,
  onBatchAddCards,
  onReviewCard,
  onDeleteCard,
  onConsumeAiQuota,
}: StudyFlashcardsTabProps) {
  const [activeDeckId, setActiveDeckId] = React.useState<string | null>(
    decks[0]?.id ?? null
  );
  const [arenaMode, setArenaMode] = React.useState<DeckArenaMode>("cards");

  // Modal Nuevo Mazo
  const [newDeckOpen, setNewDeckOpen] = React.useState(false);
  const [deckTitle, setDeckTitle] = React.useState("");
  const [deckDesc, setDeckDesc] = React.useState("");
  const [deckSubjectId, setDeckSubjectId] = React.useState(
    selectedSubjectId ?? ""
  );

  // Alta rápida de tarjeta
  const [frontText, setFrontText] = React.useState("");
  const [backText, setBackText] = React.useState("");
  const [hintText, setHintText] = React.useState("");

  // Sesión de repaso SM-2
  const [isFlipped, setIsFlipped] = React.useState(false);
  const [showHint, setShowHint] = React.useState(false);
  const [reviewCompletedCount, setReviewCompletedCount] = React.useState(0);

  // Modo Quiz
  const [quizQuestions, setQuizQuestions] = React.useState<StudyQuizQuestion[]>(
    []
  );
  const [quizIndex, setQuizIndex] = React.useState(0);
  const [quizSelectedOption, setQuizSelectedOption] = React.useState<
    string | null
  >(null);
  const [quizCorrectCount, setQuizCorrectCount] = React.useState(0);

  // Modal Generador IA (vía Neon Function -> n8n)
  const [aiDialogOpen, setAiDialogOpen] = React.useState(false);
  const [aiSourceText, setAiSourceText] = React.useState("");
  const [aiCardCount, setAiCardCount] = React.useState(6);
  const [aiLoading, setAiLoading] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);
  const importInputRef = React.useRef<HTMLInputElement | null>(null);

  const subjectMap = React.useMemo(
    () => new Map(subjects.map((s) => [s.curriculumSubjectId, s])),
    [subjects]
  );

  const visibleDecks = React.useMemo(() => {
    if (!selectedSubjectId) return decks;
    return decks.filter((d) => d.curriculumSubjectId === selectedSubjectId);
  }, [decks, selectedSubjectId]);

  const effectiveActiveDeckId = React.useMemo(() => {
    if (visibleDecks.length === 0) return null;
    if (activeDeckId && visibleDecks.some((d) => d.id === activeDeckId)) {
      return activeDeckId;
    }
    return visibleDecks[0].id;
  }, [visibleDecks, activeDeckId]);

  const activeDeck = React.useMemo(
    () => visibleDecks.find((d) => d.id === effectiveActiveDeckId) ?? null,
    [visibleDecks, effectiveActiveDeckId]
  );

  const activeDeckCards = React.useMemo(
    () =>
      effectiveActiveDeckId
        ? flashcards.filter((c) => c.deckId === effectiveActiveDeckId)
        : [],
    [flashcards, effectiveActiveDeckId]
  );

  const dueCards = React.useMemo(
    () => activeDeckCards.filter((c) => isFlashcardDue(c)),
    [activeDeckCards]
  );

  const currentReviewCard = dueCards[0] ?? null;

  const handleRateCurrentCard = React.useCallback(
    (rating: Sm2Rating) => {
      if (!currentReviewCard) return;
      onReviewCard(currentReviewCard, rating);
      setIsFlipped(false);
      setShowHint(false);
      setReviewCompletedCount((c) => c + 1);
    },
    [currentReviewCard, onReviewCard]
  );

  // Atajos de teclado en modo repaso SM-2 (Espacio = voltear, 1-4 = calificar)
  React.useEffect(() => {
    if (arenaMode !== "review" || !currentReviewCard) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (isFlipped) {
        if (e.key === "1") handleRateCurrentCard("again");
        if (e.key === "2") handleRateCurrentCard("hard");
        if (e.key === "3") handleRateCurrentCard("good");
        if (e.key === "4") handleRateCurrentCard("easy");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [arenaMode, currentReviewCard, isFlipped, handleRateCurrentCard]);

  const handleCreateDeckSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deckTitle.trim()) return;
    const createdId = onCreateDeck({
      title: deckTitle.trim(),
      description: deckDesc.trim(),
      curriculumSubjectId: deckSubjectId || null,
    });
    setActiveDeckId(createdId);
    setDeckTitle("");
    setDeckDesc("");
    setNewDeckOpen(false);
    setArenaMode("cards");
  };

  const handleCreateCardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveActiveDeckId || !frontText.trim() || !backText.trim()) return;
    onCreateCard({
      deckId: effectiveActiveDeckId,
      frontText: frontText.trim(),
      backText: backText.trim(),
      hintText: hintText.trim(),
    });
    setFrontText("");
    setBackText("");
    setHintText("");
  };

  const handleStartQuiz = () => {
    if (activeDeckCards.length < 2) {
      toast.info("Agrega al menos 2 tarjetas al mazo para iniciar el Modo Quiz.");
      return;
    }
    const questions = buildQuizFromDeck(activeDeckCards, flashcards, 10);
    setQuizQuestions(questions);
    setQuizIndex(0);
    setQuizSelectedOption(null);
    setQuizCorrectCount(0);
    setArenaMode("quiz");
  };

  const handleSelectQuizOption = (option: string) => {
    if (quizSelectedOption !== null) return;
    const q = quizQuestions[quizIndex];
    if (!q) return;
    setQuizSelectedOption(option);
    if (option === q.correctAnswer) {
      setQuizCorrectCount((c) => c + 1);
    }
  };

  const handleExportDeckJson = () => {
    if (!activeDeck || activeDeckCards.length === 0) {
      toast.info("Este mazo aún no tiene tarjetas para exportar.");
      return;
    }
    const payload = {
      version: 1 as const,
      exportedAt: new Date().toISOString(),
      deckTitle: activeDeck.title,
      deckDescription: activeDeck.description,
      cards: activeDeckCards.map((c) => ({
        frontText: c.frontText,
        backText: c.backText,
        hintText: c.hintText,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `SIGA_Mazo_${activeDeck.title.replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 32)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("Respaldo JSON del mazo descargado.");
  };

  const handleImportDeckJson = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = studyDeckExportSchema.safeParse(JSON.parse(text));
      if (!parsed.success) {
        toast.error(
          parsed.error.issues[0]?.message ??
            "El archivo no corresponde a un respaldo válido de tarjetas."
        );
        return;
      }
      const newDeckId = onCreateDeck({
        title: parsed.data.deckTitle,
        description: parsed.data.deckDescription,
        curriculumSubjectId: selectedSubjectId ?? null,
      });
      onBatchAddCards(newDeckId, parsed.data.cards);
      setActiveDeckId(newDeckId);
      setArenaMode("cards");
      toast.success(
        `Mazo importado con ${parsed.data.cards.length} tarjetas listas para repasar.`
      );
    } catch {
      toast.error("No se pudo leer el archivo JSON seleccionado.");
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeDeck || activeDeckCards.length === 0 || exportingPdf) return;
    setExportingPdf(true);
    try {
      const { downloadFlashcardsDeckPdf } = await import(
        "@/components/pdf/StudySheetPdf"
      );
      const subjectName = activeDeck.curriculumSubjectId
        ? subjectMap.get(activeDeck.curriculumSubjectId)?.subjectName ??
          "Estudio general"
        : "Estudio general";
      await downloadFlashcardsDeckPdf({
        deck: activeDeck,
        cards: activeDeckCards,
        subjectName,
        studentName,
      });
      toast.success("Hoja de repaso PDF descargada.");
    } catch {
      toast.error("No se pudo generar el PDF en este momento.");
    } finally {
      setExportingPdf(false);
    }
  };

  const handleGenerateWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDeck || aiLoading) return;
    if (!isOnline) {
      toast.error(
        "El asistente inteligente requiere conexión. Puedes crear tus tarjetas manualmente sin internet."
      );
      return;
    }
    setAiLoading(true);
    try {
      const subjectName = activeDeck.curriculumSubjectId
        ? subjectMap.get(activeDeck.curriculumSubjectId)?.subjectName ??
          "Estudio general"
        : "Estudio general";
      const res = await fetch("/api/estudiante/estudio/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "generate_flashcards",
          subjectName,
          topicTitle: activeDeck.title,
          sourceText: aiSourceText,
          cardCount: aiCardCount,
        }),
      });
      const body = await res.json();
      if (!res.ok || !body?.ok) {
        toast.error(
          body?.message ?? "No se pudieron generar las tarjetas en este momento."
        );
        return;
      }
      const generated = Array.isArray(body.cards) ? body.cards : [];
      if (generated.length > 0) {
        onBatchAddCards(activeDeck.id, generated);
        if (typeof body.remainingQuota === "number") {
          onConsumeAiQuota(body.remainingQuota);
        }
        setAiSourceText("");
        setAiDialogOpen(false);
        toast.success(`${generated.length} flashcards agregadas a tu mazo.`);
      }
    } catch {
      toast.error("No hubo respuesta del asistente en este momento.");
    } finally {
      setAiLoading(false);
    }
  };

  const quizDone =
    quizQuestions.length > 0 && quizIndex >= quizQuestions.length;
  const currentQuiz = !quizDone ? quizQuestions[quizIndex] ?? null : null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Columna izquierda estilo Notion: Mazos */}
      <AppCard className="flex flex-col gap-3 lg:col-span-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Tus mazos
            </h2>
            <p className="text-xs text-muted-foreground">
              {visibleDecks.length}{" "}
              {visibleDecks.length === 1 ? "mazo activo" : "mazos activos"}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              ref={importInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportDeckJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              title="Importar mazo JSON"
              aria-label="Importar mazo JSON"
              className="siga-focus grid size-8 place-items-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
            >
              <Upload className="size-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setDeckSubjectId(selectedSubjectId ?? "");
                setNewDeckOpen(true);
              }}
              className="siga-primary siga-focus inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold text-white"
            >
              <FolderPlus className="size-3.5" aria-hidden="true" />
              <span>Nuevo</span>
            </button>
          </div>
        </div>

        {visibleDecks.length === 0 ? (
          <div className="rounded-[16px] bg-muted p-6 text-center text-xs text-muted-foreground">
            Crea tu primer mazo por asignatura para empezar a memorizar con
            repetición espaciada.
          </div>
        ) : (
          <div className="space-y-2">
            {visibleDecks.map((deck) => {
              const cards = flashcards.filter((c) => c.deckId === deck.id);
              const due = cards.filter((c) => isFlashcardDue(c)).length;
              const mastered = cards.filter((c) => c.masteryLevel >= 4).length;
              const pct =
                cards.length > 0
                  ? Math.round((mastered / cards.length) * 100)
                  : 0;
              const active = deck.id === effectiveActiveDeckId;
              const subName = deck.curriculumSubjectId
                ? subjectMap.get(deck.curriculumSubjectId)?.subjectName
                : null;

              return (
                <button
                  key={deck.id}
                  type="button"
                  onClick={() => {
                    setActiveDeckId(deck.id);
                    setArenaMode("cards");
                    setIsFlipped(false);
                    setShowHint(false);
                  }}
                  className={cn(
                    "siga-focus w-full rounded-[16px] p-3.5 text-left transition-colors",
                    active
                      ? "bg-[var(--fy-soft)] text-foreground"
                      : "bg-muted text-foreground hover:bg-muted/80"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {deck.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {subName ?? "Estudio general"} · {cards.length}{" "}
                        {cards.length === 1 ? "tarjeta" : "tarjetas"}
                      </p>
                    </div>
                    {due > 0 ? (
                      <span className="shrink-0 rounded-full bg-[var(--fy-700)] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-white">
                        {due} hoy
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-card px-2 py-0.5 text-[10.5px] font-semibold text-muted-foreground">
                        Al día
                      </span>
                    )}
                  </div>

                  {/* Barra de dominio */}
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-card">
                    <div
                      className="h-full rounded-full bg-[var(--fy-700)] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </AppCard>

      {/* Panel derecho estilo Notion: Arena de Tarjetas / SM-2 / Quiz */}
      <AppCard className="flex flex-col gap-4 lg:col-span-8">
        {!activeDeck ? (
          <div className="flex min-h-[360px] flex-col items-center justify-center rounded-[16px] bg-muted p-8 text-center">
            <Layers
              className="mb-3 size-9 text-[var(--fy-mark)]"
              aria-hidden="true"
            />
            <h3 className="text-base font-semibold text-foreground">
              Selecciona o crea un mazo
            </h3>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Organiza definiciones, fórmulas y preguntas de examen por materia.
              Todo funciona 100 % sin conexión.
            </p>
            <button
              type="button"
              onClick={() => setNewDeckOpen(true)}
              className="siga-primary siga-focus mt-4 inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-xs font-semibold text-white"
            >
              <Plus className="size-4" aria-hidden="true" />
              <span>Crear mi primer mazo</span>
            </button>
          </div>
        ) : (
          <>
            {/* Cabecera del mazo */}
            <div className="flex flex-col justify-between gap-3 border-b border-border/50 pb-4 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold text-foreground">
                  {activeDeck.title}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {activeDeck.description || "Mazo de repaso espaciado SM-2"} ·{" "}
                  {dueCards.length} pendientes hoy de {activeDeckCards.length}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAiDialogOpen(true)}
                  disabled={!isOnline}
                  className="siga-chip siga-focus inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold disabled:opacity-50"
                >
                  <Sparkles className="size-3.5 text-[var(--fy-mark)]" />
                  <span>Generar IA</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={activeDeckCards.length === 0 || exportingPdf}
                  className="siga-chip siga-focus inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold disabled:opacity-50"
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
                  onClick={handleExportDeckJson}
                  disabled={activeDeckCards.length === 0}
                  className="siga-chip siga-focus inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold disabled:opacity-50"
                >
                  <Download className="size-3.5" />
                  <span>JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteDeck(activeDeck.id)}
                  aria-label="Eliminar mazo"
                  className="siga-focus grid size-9 place-items-center rounded-full bg-muted text-muted-foreground hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Selector de modo dentro del mazo */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-full bg-muted p-1">
                <button
                  type="button"
                  onClick={() => setArenaMode("cards")}
                  className={cn(
                    "siga-focus rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    arenaMode === "cards"
                      ? "bg-card text-foreground shadow-[var(--fy-shadow)]"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Tarjetas ({activeDeckCards.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setArenaMode("review");
                    setIsFlipped(false);
                    setShowHint(false);
                  }}
                  className={cn(
                    "siga-focus rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    arenaMode === "review"
                      ? "bg-card text-foreground shadow-[var(--fy-shadow)]"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Repasar SM-2 ({dueCards.length})
                </button>
                <button
                  type="button"
                  onClick={handleStartQuiz}
                  className={cn(
                    "siga-focus rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    arenaMode === "quiz"
                      ? "bg-card text-foreground shadow-[var(--fy-shadow)]"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Modo Quiz
                </button>
              </div>
            </div>

            {/* MODO 1: EXPLORAR Y CREAR TARJETAS */}
            {arenaMode === "cards" ? (
              <div className="space-y-4">
                <form
                  onSubmit={handleCreateCardSubmit}
                  className="grid grid-cols-1 gap-2.5 rounded-[16px] bg-muted p-3.5 sm:grid-cols-2"
                >
                  <Input
                    required
                    value={frontText}
                    onChange={(e) => setFrontText(e.target.value)}
                    maxLength={600}
                    placeholder="Pregunta o concepto (Frente)"
                    className="h-9 rounded-xl border-0 bg-card text-xs"
                  />
                  <Input
                    required
                    value={backText}
                    onChange={(e) => setBackText(e.target.value)}
                    maxLength={1200}
                    placeholder="Respuesta o explicación (Reverso)"
                    className="h-9 rounded-xl border-0 bg-card text-xs"
                  />
                  <Input
                    value={hintText}
                    onChange={(e) => setHintText(e.target.value)}
                    maxLength={240}
                    placeholder="Pista opcional (ej. Fórmula o palabra clave)"
                    className="h-9 rounded-xl border-0 bg-card text-xs"
                  />
                  <button
                    type="submit"
                    className="siga-primary siga-focus inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    <span>Agregar tarjeta</span>
                  </button>
                </form>

                {activeDeckCards.length === 0 ? (
                  <div className="rounded-[16px] bg-muted/60 p-8 text-center text-xs text-muted-foreground">
                    Aún no hay tarjetas en este mazo. Agrega una arriba o usa{" "}
                    <strong>Generar IA</strong> desde tus apuntes.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {activeDeckCards.map((card) => (
                      <div
                        key={card.id}
                        className="flex flex-col justify-between gap-2 rounded-[16px] bg-muted p-3.5"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-foreground">
                              {card.frontText}
                            </p>
                            <button
                              type="button"
                              onClick={() => onDeleteCard(card.id)}
                              aria-label="Eliminar tarjeta"
                              className="shrink-0 rounded-md p-1 text-muted-foreground hover:text-[var(--fy-rose)]"
                            >
                              <Trash2 className="size-3" />
                            </button>
                          </div>
                          <p className="mt-1.5 text-xs text-muted-foreground">
                            {card.backText}
                          </p>
                          {card.hintText ? (
                            <p className="mt-1 text-[11px] text-[var(--fy-text)]">
                              Pista: {card.hintText}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex items-center justify-between border-t border-border/50 pt-2 text-[10.5px] text-muted-foreground tabular-nums">
                          <span>Dominio {card.masteryLevel}/5</span>
                          <span>
                            {isFlashcardDue(card)
                              ? "Pendiente hoy"
                              : `Próximo: ${card.intervalDays} d`}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {/* MODO 2: PRÁCTICA SM-2 CON FLIP TÁCTIL */}
            {arenaMode === "review" ? (
              !currentReviewCard ? (
                <div className="flex min-h-[300px] flex-col items-center justify-center rounded-[18px] bg-muted p-8 text-center">
                  <CheckCircle2
                    className="mb-3 size-10 text-[var(--fy-mark)]"
                    aria-hidden="true"
                  />
                  <h3 className="text-base font-semibold text-foreground">
                    ¡Mazo al día!
                  </h3>
                  <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                    No quedan tarjetas vencidas en este mazo
                    {reviewCompletedCount > 0
                      ? ` (repasaste ${reviewCompletedCount} en esta sesión)`
                      : ""}
                    . Puedes probar el <strong>Modo Quiz</strong> para
                    evaluarte ahora.
                  </p>
                  {activeDeckCards.length >= 2 ? (
                    <button
                      type="button"
                      onClick={handleStartQuiz}
                      className="siga-primary siga-focus mt-4 inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-xs font-semibold text-white"
                    >
                      <Trophy className="size-3.5" />
                      <span>Iniciar Modo Quiz</span>
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4 py-2">
                  <div className="flex w-full items-center justify-between text-xs text-muted-foreground">
                    <span>Quedan {dueCards.length} por repasar</span>
                    <span>Espacio: voltear · Teclas 1–4: calificar</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsFlipped((f) => !f)}
                    className="siga-focus w-full text-left"
                  >
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={`${currentReviewCard.id}-${isFlipped ? "back" : "front"}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2, ease: E_OUT }}
                        className={cn(
                          "flex min-h-[230px] flex-col justify-between rounded-[20px] p-6 sm:p-8",
                          isFlipped
                            ? "bg-[var(--fy-soft)] text-foreground"
                            : "bg-muted text-foreground"
                        )}
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          <span>
                            {isFlipped ? "Respuesta" : "Pregunta / Concepto"}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <RotateCw className="size-3" />
                            Toca para girar
                          </span>
                        </div>

                        <p className="my-6 text-center text-lg font-semibold leading-relaxed sm:text-xl">
                          {isFlipped
                            ? currentReviewCard.backText
                            : currentReviewCard.frontText}
                        </p>

                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>
                            Nivel actual: {currentReviewCard.masteryLevel}/5
                          </span>
                          {!isFlipped && currentReviewCard.hintText ? (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowHint((h) => !h);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.stopPropagation();
                                  setShowHint((h) => !h);
                                }
                              }}
                              className="inline-flex items-center gap-1 font-semibold text-[var(--fy-text)] underline-offset-2 hover:underline"
                            >
                              <HelpCircle className="size-3.5" />
                              {showHint
                                ? currentReviewCard.hintText
                                : "Ver pista"}
                            </span>
                          ) : null}
                        </div>
                      </motion.div>
                    </AnimatePresence>
                  </button>

                  {isFlipped ? (
                    <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
                      {SM2_BUTTONS.map((btn) => {
                        const preview = computeSm2Review(
                          currentReviewCard,
                          btn.rating
                        );
                        return (
                          <button
                            key={btn.rating}
                            type="button"
                            onClick={() => handleRateCurrentCard(btn.rating)}
                            className={cn(
                              "siga-focus flex flex-col items-center rounded-[14px] px-3 py-2.5 text-center transition-transform active:scale-[0.98]",
                              btn.style
                            )}
                          >
                            <span className="text-xs font-semibold">
                              {btn.label} ({btn.keyHint})
                            </span>
                            <span className="mt-0.5 text-[10.5px] opacity-80">
                              {preview.intervalLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsFlipped(true)}
                      className="siga-primary siga-focus inline-flex h-10 items-center gap-2 rounded-full px-7 text-xs font-semibold text-white"
                    >
                      <BookOpen className="size-4" />
                      <span>Mostrar respuesta</span>
                    </button>
                  )}
                </div>
              )
            ) : null}

            {/* MODO 3: EXAMEN RÁPIDO (QUIZ DE OPCIÓN MÚLTIPLE) */}
            {arenaMode === "quiz" ? (
              quizDone ? (
                <div className="flex min-h-[300px] flex-col items-center justify-center rounded-[18px] bg-muted p-8 text-center">
                  <Trophy className="mb-3 size-10 text-[var(--fy-mark)]" />
                  <h3 className="text-xl font-semibold text-foreground tabular-nums">
                    {quizCorrectCount} de {quizQuestions.length} aciertos
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Precisión:{" "}
                    {Math.round(
                      (quizCorrectCount / Math.max(1, quizQuestions.length)) *
                        100
                    )}
                    % · Excelente práctica activa.
                  </p>
                  <button
                    type="button"
                    onClick={handleStartQuiz}
                    className="siga-primary siga-focus mt-5 inline-flex h-10 items-center gap-2 rounded-full px-6 text-xs font-semibold text-white"
                  >
                    <RotateCw className="size-3.5" />
                    <span>Repetir Quiz</span>
                  </button>
                </div>
              ) : currentQuiz ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                    <span>
                      Pregunta {quizIndex + 1} de {quizQuestions.length}
                    </span>
                    <span>Aciertos: {quizCorrectCount}</span>
                  </div>

                  <div className="rounded-[18px] bg-muted p-5">
                    <p className="text-base font-semibold text-foreground">
                      {currentQuiz.prompt}
                    </p>
                    {currentQuiz.hint ? (
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        Pista: {currentQuiz.hint}
                      </p>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {currentQuiz.options.map((opt) => {
                      const picked = quizSelectedOption === opt;
                      const isCorrect = opt === currentQuiz.correctAnswer;
                      const revealed = quizSelectedOption !== null;
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={revealed}
                          onClick={() => handleSelectQuizOption(opt)}
                          className={cn(
                            "siga-focus flex items-center justify-between gap-2 rounded-[14px] p-3.5 text-left text-xs font-medium transition-colors",
                            !revealed &&
                              "bg-muted text-foreground hover:bg-[var(--fy-soft)]",
                            revealed &&
                              isCorrect &&
                              "bg-[var(--fy-soft)] font-semibold text-[var(--fy-text)]",
                            revealed &&
                              picked &&
                              !isCorrect &&
                              "bg-[var(--fy-rose-bg)] font-semibold text-[var(--fy-rose)]",
                            revealed &&
                              !picked &&
                              !isCorrect &&
                              "bg-muted/50 text-muted-foreground opacity-65"
                          )}
                        >
                          <span>{opt}</span>
                          {revealed && isCorrect ? (
                            <CheckCircle2 className="size-4 shrink-0" />
                          ) : null}
                          {revealed && picked && !isCorrect ? (
                            <XCircle className="size-4 shrink-0" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  {quizSelectedOption !== null ? (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setQuizIndex((i) => i + 1);
                          setQuizSelectedOption(null);
                        }}
                        className="siga-primary siga-focus inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-xs font-semibold text-white"
                      >
                        <span>
                          {quizIndex + 1 === quizQuestions.length
                            ? "Ver resultados"
                            : "Siguiente pregunta"}
                        </span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null
            ) : null}
          </>
        )}
      </AppCard>

      {/* MODAL NUEVO MAZO */}
      <Dialog open={newDeckOpen} onOpenChange={setNewDeckOpen}>
        <DialogContent className="max-w-md rounded-[24px] p-6">
          <DialogHeader>
            <DialogTitle>Nuevo mazo de flashcards</DialogTitle>
            <DialogDescription className="text-xs">
              Agrupa tus tarjetas por tema o examen; podrás repasarlas sin
              conexión.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateDeckSubmit} className="space-y-3">
            <Input
              required
              value={deckTitle}
              onChange={(e) => setDeckTitle(e.target.value)}
              maxLength={120}
              placeholder="Ej. Direccionamiento IPv4 y Subredes"
              className="h-10 rounded-xl"
            />
            <select
              value={deckSubjectId}
              onChange={(e) => setDeckSubjectId(e.target.value)}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs outline-none"
            >
              <option value="">Estudio general</option>
              {subjects.map((s) => (
                <option
                  key={s.curriculumSubjectId}
                  value={s.curriculumSubjectId}
                >
                  {s.subjectName}
                </option>
              ))}
            </select>
            <Input
              value={deckDesc}
              onChange={(e) => setDeckDesc(e.target.value)}
              maxLength={400}
              placeholder="Descripción breve (opcional)"
              className="h-10 rounded-xl text-xs"
            />
            <DialogFooter>
              <button
                type="button"
                onClick={() => setNewDeckOpen(false)}
                className="siga-ghost h-9 rounded-full px-4 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="siga-primary h-9 rounded-full px-5 text-xs font-semibold text-white"
              >
                Crear mazo
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL GENERADOR IA DE FLASHCARDS (n8n) */}
      <Dialog open={aiDialogOpen} onOpenChange={setAiDialogOpen}>
        <DialogContent className="max-w-lg rounded-[24px] p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-[var(--fy-mark)]" />
              Generar Flashcards con IA
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pega un fragmento de tus apuntes o guía de estudio y crearemos
              tarjetas listas para repaso SM-2. Te quedan{" "}
              <strong>
                {aiQuotaRemaining} de {aiQuotaLimit}
              </strong>{" "}
              usos hoy.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleGenerateWithAi} className="space-y-3">
            <Textarea
              required
              rows={6}
              minLength={30}
              maxLength={10000}
              value={aiSourceText}
              onChange={(e) => setAiSourceText(e.target.value)}
              placeholder="Pega aquí tus apuntes de clase, resumen o conceptos clave (mínimo 30 caracteres)..."
              className="rounded-xl text-xs"
            />
            <div className="flex items-center justify-between gap-2 text-xs">
              <label htmlFor="ai-card-count" className="text-muted-foreground">
                Cantidad de tarjetas:
              </label>
              <select
                id="ai-card-count"
                value={aiCardCount}
                onChange={(e) => setAiCardCount(Number(e.target.value))}
                className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs"
              >
                {[4, 6, 8, 10, 12].map((n) => (
                  <option key={n} value={n}>
                    {n} tarjetas
                  </option>
                ))}
              </select>
            </div>
            <DialogFooter>
              <button
                type="button"
                onClick={() => setAiDialogOpen(false)}
                className="siga-ghost h-9 rounded-full px-4 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={aiLoading || aiQuotaRemaining <= 0}
                className="siga-primary inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {aiLoading ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Sparkles className="size-3.5" />
                )}
                <span>Generar tarjetas</span>
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
