"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ClipboardCheck, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ExamQuestionType } from "@/features/aula-virtual/teacher-course-types";
import { cn } from "@/lib/utils";

export interface ActiveExamState {
  examId: string;
  examTitle: string;
  durationMinutes: number;
  questions: Array<{
    id: string;
    questionType: ExamQuestionType;
    prompt: string;
    options: string[];
    points: number;
    sortOrder: number;
  }>;
  answers: Record<string, number | number[]>;
}

interface CourseExamRunnerProps {
  activeExam: ActiveExamState;
  submitting: boolean;
  onChangeAnswers: (next: Record<string, number | number[]>) => void;
  onSubmit: (autoSubmitted?: boolean) => Promise<void>;
  onCancel: () => void;
}

function formatCountdown(secondsLeft: number): string {
  const safe = Math.max(0, Math.floor(secondsLeft));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function CourseExamRunner({
  activeExam,
  submitting,
  onChangeAnswers,
  onSubmit,
  onCancel,
}: CourseExamRunnerProps) {
  const [secondsLeft, setSecondsLeft] = useState(
    () => Math.max(60, activeExam.durationMinutes * 60)
  );
  const [confirmCancel, setConfirmCancel] = useState(false);
  const autoSubmittedRef = useRef(false);
  const onSubmitRef = useRef(onSubmit);

  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  useEffect(() => {
    const deadlineMs = Date.now() + Math.max(60, activeExam.durationMinutes * 60) * 1000;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        window.clearInterval(timer);
        void onSubmitRef.current(true);
      }
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [activeExam.examId, activeExam.durationMinutes]);

  const answeredCount = activeExam.questions.filter((q) => {
    const ans = activeExam.answers[q.id];
    if (Array.isArray(ans)) return ans.length > 0;
    return typeof ans === "number";
  }).length;

  const isWarning = secondsLeft <= 300 && secondsLeft > 60;
  const isUrgent = secondsLeft <= 60;

  return (
    <div className="space-y-4 rounded-[20px] border-2 border-[var(--fy-text)] bg-muted/45 p-5">
      {/* Cabecera sticky con cronómetro regresivo */}
      <div className="sticky top-16 z-30 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-border bg-card px-4 py-3 shadow-[var(--fy-shadow)]">
        <div>
          <h3 className="text-sm font-semibold text-foreground sm:text-base">
            {activeExam.examTitle}
          </h3>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            Respondidas: {answeredCount} de {activeExam.questions.length} preguntas
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            className={cn(
              "rounded-full px-3 py-1 font-mono text-xs font-bold tabular-nums",
              isUrgent
                ? "animate-pulse bg-destructive text-white"
                : isWarning
                  ? "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]"
                  : "bg-[var(--fy-soft)] text-[var(--fy-text)]"
            )}
          >
            <Clock className="mr-1.5 size-3.5" aria-hidden="true" />
            {formatCountdown(secondsLeft)}
          </Badge>

          {confirmCancel ? (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={onCancel}
                className="h-8 rounded-full text-xs"
              >
                Confirmar salida
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirmCancel(false)}
                className="h-8 rounded-full text-xs"
              >
                Seguir
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setConfirmCancel(true)}
              className="h-8 rounded-full text-xs"
            >
              Cancelar
            </Button>
          )}
        </div>
      </div>

      {isUrgent ? (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-medium text-destructive">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>
            Queda menos de 1 minuto. Tus respuestas se enviarán automáticamente
            al llegar a 00:00.
          </span>
        </div>
      ) : null}

      {activeExam.questions.map((q, idx) => (
        <div
          key={q.id}
          className="space-y-2 rounded-[16px] border border-border bg-card p-4"
        >
          <p className="text-xs font-semibold text-foreground sm:text-sm">
            {idx + 1}. {q.prompt}{" "}
            <span className="text-[11px] font-normal text-muted-foreground tabular-nums">
              ({q.points} pts)
            </span>
          </p>
          <div className="space-y-1.5">
            {q.options.map((opt, optIdx) => {
              const current = activeExam.answers[q.id];
              const isChecked = Array.isArray(current)
                ? current.includes(optIdx)
                : current === optIdx;
              return (
                <label
                  key={optIdx}
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition-colors",
                    isChecked
                      ? "border-[var(--fy-text)] bg-[var(--fy-soft)]/50 font-medium text-foreground"
                      : "border-border hover:bg-muted/60"
                  )}
                >
                  <input
                    type={
                      q.questionType === "multiple_choice"
                        ? "checkbox"
                        : "radio"
                    }
                    name={`exam-q-${q.id}`}
                    checked={isChecked}
                    onChange={() => {
                      if (q.questionType === "multiple_choice") {
                        const arr = Array.isArray(activeExam.answers[q.id])
                          ? [...(activeExam.answers[q.id] as number[])]
                          : [];
                        const nextArr = arr.includes(optIdx)
                          ? arr.filter((x) => x !== optIdx)
                          : [...arr, optIdx].sort((a, b) => a - b);
                        onChangeAnswers({
                          ...activeExam.answers,
                          [q.id]: nextArr,
                        });
                      } else {
                        onChangeAnswers({
                          ...activeExam.answers,
                          [q.id]: optIdx,
                        });
                      }
                    }}
                  />
                  <span>{opt}</span>
                </label>
              );
            })}
          </div>
        </div>
      ))}

      <div className="flex justify-end">
        <Button
          type="button"
          disabled={submitting}
          onClick={() => void onSubmit(false)}
          className="siga-primary h-10 rounded-full border-0 px-6 text-xs font-semibold"
        >
          <ClipboardCheck className="mr-1.5 size-4" aria-hidden="true" />
          {submitting ? "Calificando intento..." : "Finalizar y Enviar Respuestas"}
        </Button>
      </div>
    </div>
  );
}
