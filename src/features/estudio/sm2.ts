import type { StudyFlashcardItem } from "@/lib/validators/study-zone";

export type Sm2Rating = "again" | "hard" | "good" | "easy";

export interface Sm2ReviewOutcome {
  masteryLevel: number;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: string;
  intervalLabel: string;
}

const QUALITY_MAP: Record<Sm2Rating, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5,
};

/**
 * Implementación determinista del algoritmo SuperMemo-2 (SM-2)
 * para programación de repaso espaciado 100 % offline.
 */
export function computeSm2Review(
  card: Pick<
    StudyFlashcardItem,
    "masteryLevel" | "easeFactor" | "intervalDays" | "repetitions"
  >,
  rating: Sm2Rating,
  now: Date = new Date()
): Sm2ReviewOutcome {
  const q = QUALITY_MAP[rating];
  const prevEf = Math.max(1.3, Math.min(3.5, Number(card.easeFactor || 2.5)));
  const prevInterval = Math.max(0, Math.round(Number(card.intervalDays || 0)));
  const prevReps = Math.max(0, Math.round(Number(card.repetitions || 0)));

  let nextEf = prevEf + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  nextEf = Math.round(Math.max(1.3, Math.min(3.5, nextEf)) * 100) / 100;

  let nextReps = prevReps;
  let nextIntervalDays = prevInterval;
  let nextMastery = card.masteryLevel;
  let nextReviewMs = now.getTime();

  if (rating === "again") {
    nextReps = 0;
    nextIntervalDays = 0;
    nextMastery = Math.max(0, card.masteryLevel - 1);
    // Repaso en 10 minutos para consolidar la memoria a corto plazo
    nextReviewMs = now.getTime() + 10 * 60 * 1000;
  } else {
    nextReps = prevReps + 1;
    if (nextReps === 1) {
      nextIntervalDays = rating === "easy" ? 3 : rating === "hard" ? 1 : 1;
    } else if (nextReps === 2) {
      nextIntervalDays = rating === "easy" ? 8 : rating === "hard" ? 3 : 6;
    } else {
      const base = Math.max(1, prevInterval);
      const multiplier =
        rating === "hard" ? 1.2 : rating === "easy" ? nextEf * 1.3 : nextEf;
      nextIntervalDays = Math.min(365, Math.max(1, Math.round(base * multiplier)));
    }

    if (rating === "hard") {
      nextMastery = Math.min(5, Math.max(1, card.masteryLevel));
    } else if (rating === "good") {
      nextMastery = Math.min(5, card.masteryLevel + 1);
    } else {
      nextMastery = Math.min(5, card.masteryLevel + 2);
    }

    nextReviewMs = now.getTime() + nextIntervalDays * 86_400_000;
  }

  return {
    masteryLevel: nextMastery,
    easeFactor: nextEf,
    intervalDays: nextIntervalDays,
    repetitions: nextReps,
    nextReviewAt: new Date(nextReviewMs).toISOString(),
    intervalLabel: formatSm2IntervalLabel(nextIntervalDays, rating === "again"),
  };
}

export function formatSm2IntervalLabel(
  intervalDays: number,
  isShortRetry = false
): string {
  if (isShortRetry || intervalDays <= 0) return "En 10 min";
  if (intervalDays === 1) return "Mañana";
  if (intervalDays < 30) return `En ${intervalDays} días`;
  const months = Math.round(intervalDays / 30);
  return months === 1 ? "En 1 mes" : `En ${months} meses`;
}

export function isFlashcardDue(
  card: Pick<StudyFlashcardItem, "nextReviewAt">,
  now: Date = new Date()
): boolean {
  const ts = Date.parse(card.nextReviewAt);
  if (Number.isNaN(ts)) return true;
  return ts <= now.getTime();
}

export interface StudyQuizQuestion {
  cardId: string;
  prompt: string;
  hint: string;
  correctAnswer: string;
  options: string[];
}

function deterministicShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let state = (seed >>> 0) || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Construye un examen rápido de opción múltiple tomando distractores reales
 * de otras flashcards del mismo mazo (o del resto de mazos del alumno).
 * Requiere al menos 2 tarjetas en el mazo (ideal >= 4).
 */
export function buildQuizFromDeck(
  deckCards: StudyFlashcardItem[],
  fallbackPool: StudyFlashcardItem[] = [],
  maxQuestions = 10,
  seed: number = Date.now()
): StudyQuizQuestion[] {
  if (deckCards.length < 2) return [];

  const uniqueAnswerPool = Array.from(
    new Set(
      [...deckCards, ...fallbackPool]
        .map((c) => c.backText.trim())
        .filter((t) => t.length > 0)
    )
  );

  if (uniqueAnswerPool.length < 2) return [];

  const selected = deterministicShuffle(deckCards, seed).slice(0, maxQuestions);

  return selected.map((card, idx) => {
    const correct = card.backText.trim();
    const distractors = deterministicShuffle(
      uniqueAnswerPool.filter((ans) => ans !== correct),
      seed + idx * 97 + 13
    ).slice(0, 3);

    const options = deterministicShuffle(
      [correct, ...distractors],
      seed + idx * 53 + 7
    );

    return {
      cardId: card.id,
      prompt: card.frontText,
      hint: card.hintText,
      correctAnswer: correct,
      options,
    };
  });
}
