"use client";

import * as React from "react";
import { CheckCircle2, Loader2, ShieldAlert, Star } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";

const RUBRIC_CRITERIA = [
  { key: "punctuality", label: "Puntualidad y asistencia" },
  { key: "technicalExecution", label: "Desempeño técnico en el área" },
  { key: "responsibility", label: "Responsabilidad y ética laboral" },
  { key: "teamwork", label: "Trabajo en equipo y adaptación" },
  { key: "communication", label: "Comunicación y seguimiento de instrucciones" },
] as const;

export interface MagicLinkEvaluationViewProps {
  rawToken: string;
  validation: {
    valid: boolean;
    status: string;
    company_name?: string;
    student_display_name?: string;
    mencion_name?: string;
    expires_at?: string;
  };
}

export function MagicLinkEvaluationView({
  rawToken,
  validation,
}: MagicLinkEvaluationViewProps) {
  const [scores, setScores] = React.useState<Record<string, number>>({
    punctuality: 4,
    technicalExecution: 4,
    responsibility: 4,
    teamwork: 4,
    communication: 4,
  });
  const [observations, setObservations] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [submittedScore, setSubmittedScore] = React.useState<number | null>(
    null
  );

  const totalScore = Object.values(scores).reduce((a, b) => a + b, 0);

  if (!validation.valid) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg items-center justify-center p-6">
        <div className="siga-glass-surface w-full rounded-[28px] border p-8 text-center">
          <ShieldAlert className="mx-auto mb-3 size-10 text-amber-500" />
          <h1 className="text-xl font-semibold text-foreground">
            Enlace de evaluación no disponible
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {validation.status === "already_used"
              ? "Esta evaluación ya fue enviada anteriormente."
              : validation.status === "expired"
                ? "Este enlace de evaluación expiró. Solicita uno nuevo a Coordinación de Pasantías."
                : "El enlace de evaluación no es válido o no existe."}
          </p>
        </div>
      </div>
    );
  }

  if (submittedScore !== null) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg items-center justify-center p-6">
        <div className="siga-glass-surface w-full rounded-[28px] border p-8 text-center">
          <CheckCircle2 className="mx-auto mb-3 size-12 text-emerald-500" />
          <h1 className="text-xl font-semibold text-foreground">
            ¡Evaluación registrada con éxito!
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Calificación enviada: <strong>{submittedScore}/20 pts</strong>. La
            E.T.C. &quot;Andrés Bello&quot; agradece su valiosa colaboración en la
            formación técnica.
          </p>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/pasantias/evaluar-magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawToken,
          ...scores,
          observations,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        toast.error(body?.error ?? "No se pudo enviar la evaluación.");
        return;
      }
      setSubmittedScore(totalScore);
    } catch {
      toast.error("Error de conexión al enviar la evaluación.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-2xl px-4 py-10">
      <div className="siga-glass-surface rounded-[28px] border p-6 sm:p-8">
        <div className="border-b border-border/60 pb-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/12 px-3 py-1 text-xs font-medium text-primary dark:text-[#7dd3fc]">
            E.T.C. &quot;Andrés Bello&quot; · Evaluación de Pasantías
          </span>
          <h1 className="mt-2 text-xl font-semibold text-foreground sm:text-2xl">
            Rúbrica del Tutor Empresarial
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Empresa: <strong>{validation.company_name}</strong> · Pasante:{" "}
            <strong>{validation.student_display_name}</strong> (
            {validation.mencion_name})
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {RUBRIC_CRITERIA.map((c) => (
            <div
              key={c.key}
              className="siga-glass-inner flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
            >
              <span className="text-xs font-medium text-foreground">
                {c.label}
              </span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4].map((val) => {
                  const active = scores[c.key] === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        setScores((prev) => ({ ...prev, [c.key]: val }))
                      }
                      className={cn(
                        "inline-flex size-9 items-center justify-center rounded-xl border text-xs font-semibold transition",
                        active
                          ? "border-primary bg-primary text-primary-foreground shadow-xs"
                          : "border-border/70 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground">
              Observaciones del tutor empresarial (opcional)
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              placeholder="Fortalezas, recomendaciones o desempeño general..."
              className="siga-glass-inner w-full rounded-xl border p-3 text-xs outline-none"
            />
          </div>

          <div className="siga-glass-inner flex flex-col items-center justify-between gap-4 rounded-2xl border p-4 sm:flex-row">
            <div className="flex items-center gap-2">
              <Star className="size-5 text-amber-500" />
              <div>
                <p className="text-xs text-muted-foreground">
                  Calificación calculada
                </p>
                <p className="text-lg font-semibold text-foreground">
                  {totalScore} / 20 pts
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-6 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50"
            >
              {submitting && <Loader2 className="size-4 animate-spin" />}
              <span>Enviar evaluación</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

