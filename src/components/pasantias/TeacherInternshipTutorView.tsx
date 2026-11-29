"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Award,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Download,
  FileCheck2,
  FileText,
  GraduationCap,
  Loader2,
  Mail,
  RotateCcw,
  Search,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  reviewReportAsTutorAction,
  reviewWeeklyLogAsTutorAction,
  submitAcademicTutorEvaluationAction,
} from "@/features/pasantias/tutor-internship-actions";
import type {
  TeacherInternshipTutorData,
  TutorAssignedInternItem,
  TutorInternReport,
  TutorInternWeeklyLog,
} from "@/features/pasantias/tutor-internship-data";
import {
  ACADEMIC_TUTOR_RUBRIC_DIMENSIONS,
  computeTutorRubricAverage,
  INTERNSHIP_FINDING_CATEGORY_LABELS,
  INTERNSHIP_PLACEMENT_STATUS_LABELS,
  INTERNSHIP_REPORT_STATUS_LABELS,
  INTERNSHIP_SECTOR_LABELS,
  type AcademicTutorRubricKey,
} from "@/lib/validators/pasantias";

type InternFilter = "all" | "pending" | "unevaluated";

function formatDateVe(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(dt);
}

function getReportBadgeClass(status: string) {
  switch (status) {
    case "approved":
      return "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
    case "changes_requested":
      return "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300";
    case "ai_reviewed":
    case "submitted":
      return "border-primary/35 bg-primary/10 text-primary dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-200";
    default:
      return "border-border/70 bg-muted/60 text-muted-foreground";
  }
}

function buildInitialRubricScores(
  intern: TutorAssignedInternItem
): Record<AcademicTutorRubricKey, number> {
  const existing = intern.academicEvaluation?.rubricScores ?? {};
  return {
    responsabilidad_puntualidad: existing.responsabilidad_puntualidad ?? 18,
    dominio_tecnico: existing.dominio_tecnico ?? 18,
    iniciativa_equipo: existing.iniciativa_equipo ?? 18,
    informe_normas: existing.informe_normas ?? 18,
    defensa_exposicion: existing.defensa_exposicion ?? 18,
  };
}

function WeeklyLogReviewRow({
  log,
  onUpdated,
}: {
  log: TutorInternWeeklyLog;
  onUpdated: () => void;
}) {
  const [comment, setComment] = React.useState(log.tutorComment ?? "");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    setComment(log.tutorComment ?? "");
  }, [log.id, log.tutorComment]);

  const handleDecision = async (approved: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await reviewWeeklyLogAsTutorAction({
        logId: log.id,
        approved,
        tutorComment: comment,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(
        approved
          ? `Semana #${log.weekNumber} validada (${log.hoursLogged} h).`
          : `Validación de Semana #${log.weekNumber} revertida con observaciones.`
      );
      onUpdated();
    } catch {
      toast.error("No se pudo guardar la revisión de esta semana.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="siga-glass-inner rounded-2xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold tabular-nums text-foreground">
            Semana #{log.weekNumber}
          </span>
          <Badge
            variant="outline"
            className="rounded-full px-2.5 py-0.5 text-[11px] tabular-nums"
          >
            {log.hoursLogged} h
          </Badge>
          <Badge
            variant="outline"
            className={cn(
              "rounded-full px-2.5 py-0.5 text-[11px]",
              log.tutorApproved
                ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                : "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300"
            )}
          >
            {log.tutorApproved ? "Validada" : "Pendiente por validar"}
          </Badge>
        </div>
        <span className="text-[11px] text-muted-foreground">
          Actualizada el {formatDateVe(log.updatedAt)}
        </span>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-foreground/90">
        {log.activitiesSummary}
      </p>

      <div className="mt-3 flex flex-col gap-2.5 border-t border-border/60 pt-3 sm:flex-row sm:items-center">
        <Input
          type="text"
          value={comment}
          disabled={busy}
          maxLength={1000}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Observación breve para el pasante (opcional)..."
          aria-label={`Observación para Semana ${log.weekNumber}`}
          className="h-9 flex-1 rounded-xl text-xs"
        />

        <div className="flex shrink-0 items-center gap-2">
          {log.tutorApproved ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              className="rounded-full text-xs"
              onClick={() => handleDecision(false)}
            >
              {busy ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcw className="size-3.5" aria-hidden="true" />
              )}
              <span>Revertir</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              className="rounded-full text-xs"
              onClick={() => handleDecision(true)}
            >
              {busy ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
              )}
              <span>Validar horas</span>
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

function ReportReviewCard({
  report,
  onUpdated,
}: {
  report: TutorInternReport;
  onUpdated: () => void;
}) {
  const [feedback, setFeedback] = React.useState(report.tutorFeedback ?? "");
  const [busyStatus, setBusyStatus] = React.useState<
    "approved" | "changes_requested" | null
  >(null);

  React.useEffect(() => {
    setFeedback(report.tutorFeedback ?? "");
  }, [report.id, report.tutorFeedback]);

  const handleReportDecision = async (
    academicStatus: "approved" | "changes_requested"
  ) => {
    if (busyStatus) return;
    if (
      academicStatus === "changes_requested" &&
      feedback.trim().length < 10
    ) {
      toast.error(
        "Escribe al menos 10 caracteres explicando qué debe corregir el pasante."
      );
      return;
    }

    setBusyStatus(academicStatus);
    try {
      const res = await reviewReportAsTutorAction({
        reportId: report.id,
        academicStatus,
        tutorFeedback: feedback,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(
        academicStatus === "approved"
          ? `Informe v${report.versionNumber} aprobado y notificado al pasante.`
          : `Correcciones enviadas al pasante para la versión v${report.versionNumber}.`
      );
      onUpdated();
    } catch {
      toast.error("No se pudo guardar el dictamen del informe.");
    } finally {
      setBusyStatus(null);
    }
  };

  return (
    <article className="siga-glass-inner rounded-2xl border p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-foreground">
              Informe Final · Versión v{report.versionNumber}
            </span>
            <Badge
              variant="outline"
              className={cn(
                "rounded-full px-2.5 py-0.5 text-[11px]",
                getReportBadgeClass(report.academicStatus)
              )}
            >
              {INTERNSHIP_REPORT_STATUS_LABELS[report.academicStatus] ??
                report.academicStatus}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Cargado el {formatDateVe(report.createdAt)}
            {report.reviewedAt
              ? ` · Revisado el ${formatDateVe(report.reviewedAt)}`
              : ""}
          </p>
        </div>

        <Button
          asChild
          size="sm"
          variant="outline"
          className="w-fit rounded-full"
        >
          <a
            href={`/api/pasantias/informe/${report.id}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Download className="size-3.5" aria-hidden="true" />
            <span>Ver PDF</span>
          </a>
        </Button>
      </div>

      {/* Hallazgos del Revisor Normativo IA (si el pasante lo ejecutó) */}
      {report.aiNormativeReview ? (
        <div className="mt-3.5 space-y-2.5 rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <Sparkles
                className="size-3.5 text-primary dark:text-sky-300"
                aria-hidden="true"
              />
              Pre-revisión Normativa IA (14 Normas)
            </span>
            <Badge
              variant="outline"
              className="rounded-full border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-primary dark:border-sky-400/35 dark:text-sky-200"
            >
              {Math.round(report.aiNormativeReview.overallScore)} / 100
            </Badge>
          </div>
          <p className="leading-relaxed text-muted-foreground">
            {report.aiNormativeReview.summary}
          </p>
          {report.aiNormativeReview.findings.length > 0 ? (
            <ul className="space-y-1.5 pt-1">
              {report.aiNormativeReview.findings.slice(0, 6).map((f, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-[11.5px] text-foreground/90"
                >
                  <AlertCircle
                    className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>
                      {INTERNSHIP_FINDING_CATEGORY_LABELS[f.category] ??
                        f.category}
                      :{" "}
                    </strong>
                    {f.title} — {f.recommendation}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Panel de dictamen del tutor */}
      <div className="mt-3.5 space-y-2.5 border-t border-border/60 pt-3.5">
        <Label
          htmlFor={`report-feedback-${report.id}`}
          className="text-xs font-medium text-foreground"
        >
          Observaciones académicas para el pasante
        </Label>
        <Textarea
          id={`report-feedback-${report.id}`}
          rows={2}
          maxLength={1500}
          disabled={busyStatus !== null}
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Indica correcciones de formato, redacción en tercera persona, anexos o felicitaciones..."
          className="rounded-xl text-xs"
        />
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busyStatus !== null}
            className="rounded-full text-xs"
            onClick={() => handleReportDecision("changes_requested")}
          >
            {busyStatus === "changes_requested" ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <AlertCircle className="size-3.5" aria-hidden="true" />
            )}
            <span>Solicitar correcciones</span>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busyStatus !== null}
            className="rounded-full text-xs"
            onClick={() => handleReportDecision("approved")}
          >
            {busyStatus === "approved" ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
            )}
            <span>Aprobar informe</span>
          </Button>
        </div>
      </div>
    </article>
  );
}

function AcademicEvaluationPanel({
  intern,
  onUpdated,
}: {
  intern: TutorAssignedInternItem;
  onUpdated: () => void;
}) {
  const [scores, setScores] = React.useState<
    Record<AcademicTutorRubricKey, number>
  >(() => buildInitialRubricScores(intern));
  const [observations, setObservations] = React.useState(
    intern.academicEvaluation?.observations ?? ""
  );
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    setScores(buildInitialRubricScores(intern));
    setObservations(intern.academicEvaluation?.observations ?? "");
  }, [intern]);

  const computedAverage = computeTutorRubricAverage(scores);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await submitAcademicTutorEvaluationAction({
        placementId: intern.placementId,
        rubricScores: scores,
        observations,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(
        `Evaluación académica guardada (${res.data.finalScore} / 20 pts) y notificada al pasante.`
      );
      onUpdated();
    } catch {
      toast.error("No se pudo registrar la evaluación académica.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Referencia de evaluación empresarial (si ya existe) */}
      <div className="siga-glass-inner rounded-2xl border p-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
            <Building2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
            Evaluación del Tutor Empresarial ({intern.companyTutorName})
          </span>
          {intern.companyEvaluation ? (
            <Badge
              variant="outline"
              className="rounded-full border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-300"
            >
              {intern.companyEvaluation.finalScore} / 20 pts
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="rounded-full border-border/70 bg-muted/60 px-2.5 py-0.5 text-[11px] text-muted-foreground"
            >
              Aún sin enviar por la empresa
            </Badge>
          )}
        </div>
        {intern.companyEvaluation?.observations ? (
          <p className="mt-2 text-muted-foreground">
            {intern.companyEvaluation.observations}
          </p>
        ) : null}
      </div>

      {/* Formulario de Rúbrica del Tutor Académico */}
      <form
        onSubmit={handleSubmit}
        className="siga-glass-inner space-y-4 rounded-2xl border p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Rúbrica de Evaluación Académica (Escala 1 – 20 pts)
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Evalúa cada dimensión oficial. El sistema calcula el promedio
              definitivo automáticamente.
            </p>
          </div>
          <Badge
            variant="outline"
            className="rounded-full border-primary/35 bg-primary/12 px-3 py-1 text-sm font-bold tabular-nums text-primary dark:border-sky-400/40 dark:text-sky-200"
          >
            Definitiva: {computedAverage.toFixed(2)} / 20
          </Badge>
        </div>

        <div className="space-y-3">
          {ACADEMIC_TUTOR_RUBRIC_DIMENSIONS.map((dim) => (
            <div
              key={dim.key}
              className="flex flex-col gap-2 rounded-xl border border-border/60 bg-background/50 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <Label
                  htmlFor={`rubric-${intern.placementId}-${dim.key}`}
                  className="text-xs font-semibold text-foreground"
                >
                  {dim.label}
                </Label>
                <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                  {dim.description}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Input
                  id={`rubric-${intern.placementId}-${dim.key}`}
                  type="number"
                  min={1}
                  max={20}
                  step="0.5"
                  required
                  disabled={saving}
                  value={scores[dim.key]}
                  onChange={(e) => {
                    const num = Math.max(
                      1,
                      Math.min(20, Number(e.target.value) || 1)
                    );
                    setScores((prev) => ({ ...prev, [dim.key]: num }));
                  }}
                  className="h-9 w-24 rounded-xl text-center text-sm font-semibold tabular-nums"
                />
                <span className="text-xs text-muted-foreground">/ 20</span>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor={`eval-obs-${intern.placementId}`}
            className="text-xs font-medium"
          >
            Observaciones finales de la tutoría (opcional)
          </Label>
          <Textarea
            id={`eval-obs-${intern.placementId}`}
            rows={3}
            maxLength={1500}
            disabled={saving}
            value={observations}
            onChange={(e) => setObservations(e.target.value)}
            placeholder="Apreciación cualitativa sobre el desempeño técnico, informe y defensa del pasante..."
            className="rounded-xl text-xs"
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          {intern.academicEvaluation ? (
            <span className="text-[11px] text-muted-foreground">
              Última calificación guardada el{" "}
              {formatDateVe(intern.academicEvaluation.submittedAt)}
            </span>
          ) : (
            <span className="text-[11px] text-muted-foreground">
              El pasante recibirá una notificación al guardar.
            </span>
          )}

          <Button
            type="submit"
            disabled={saving}
            className="rounded-full px-5"
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Award className="size-4" aria-hidden="true" />
            )}
            <span>
              {intern.academicEvaluation
                ? "Actualizar evaluación"
                : "Guardar evaluación"}
            </span>
          </Button>
        </div>
      </form>
    </div>
  );
}

export function TeacherInternshipTutorView({
  data,
}: {
  data: TeacherInternshipTutorData;
}) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState<InternFilter>("all");
  const [selectedPlacementId, setSelectedPlacementId] = React.useState<
    string | null
  >(data.interns[0]?.placementId ?? null);

  const filteredInterns = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.interns.filter((intern) => {
      if (
        filter === "pending" &&
        intern.pendingLogsCount === 0 &&
        intern.reportsAwaitingReviewCount === 0
      ) {
        return false;
      }
      if (filter === "unevaluated" && intern.academicEvaluation !== null) {
        return false;
      }
      if (!q) return true;
      return (
        intern.student.fullName.toLowerCase().includes(q) ||
        intern.student.cedulaDisplay.toLowerCase().includes(q) ||
        intern.company.businessName.toLowerCase().includes(q) ||
        (intern.student.mencionName ?? "").toLowerCase().includes(q)
      );
    });
  }, [data.interns, filter, search]);

  React.useEffect(() => {
    if (
      filteredInterns.length > 0 &&
      !filteredInterns.some((i) => i.placementId === selectedPlacementId)
    ) {
      setSelectedPlacementId(filteredInterns[0].placementId);
    } else if (filteredInterns.length === 0) {
      setSelectedPlacementId(null);
    }
  }, [filteredInterns, selectedPlacementId]);

  const selectedIntern =
    filteredInterns.find((i) => i.placementId === selectedPlacementId) ?? null;

  const handleRefresh = React.useCallback(() => {
    router.refresh();
  }, [router]);

  return (
    <div className="space-y-6 pb-8">
      {/* Cabecera compacta del Tutor Académico */}
      <section className="siga-glass-surface rounded-[24px] border p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <Badge
              variant="outline"
              className="rounded-full border-primary/30 bg-primary/10 px-3 py-0.5 text-[11px] font-semibold text-primary dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-200"
            >
              Tutoría Académica · 6.º Año (1440 h)
            </Badge>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
              Mis Pasantes Asignados
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Valida semana a semana las horas de tus pasantes, revisa sus
              borradores de informe junto con el análisis normativo IA y
              registra su evaluación académica final.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge
              variant="outline"
              className="rounded-full px-3 py-1 tabular-nums"
            >
              <Users className="mr-1.5 size-3.5" aria-hidden="true" />
              {data.summary.totalInterns}{" "}
              {data.summary.totalInterns === 1 ? "pasante" : "pasantes"}
            </Badge>
            <Badge
              variant="outline"
              className={cn(
                "rounded-full px-3 py-1 tabular-nums",
                data.summary.pendingLogsTotal > 0
                  ? "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                  : "text-muted-foreground"
              )}
            >
              <Clock3 className="mr-1.5 size-3.5" aria-hidden="true" />
              {data.summary.pendingLogsTotal} bitácoras pendientes
            </Badge>
            <Badge
              variant="outline"
              className="rounded-full px-3 py-1 tabular-nums text-muted-foreground"
            >
              <FileCheck2 className="mr-1.5 size-3.5" aria-hidden="true" />
              {data.summary.reportsAwaitingReviewTotal} informes por revisar
            </Badge>
            <Badge
              variant="outline"
              className="rounded-full border-emerald-500/35 bg-emerald-500/10 px-3 py-1 tabular-nums text-emerald-700 dark:text-emerald-300"
            >
              <UserCheck className="mr-1.5 size-3.5" aria-hidden="true" />
              {data.summary.evaluatedCount} / {data.summary.totalInterns}{" "}
              evaluados
            </Badge>
          </div>
        </div>
      </section>

      {data.interns.length === 0 ? (
        <div className="siga-glass-surface rounded-[24px] border p-8">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <GraduationCap className="size-5" aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>
                Aún no tienes pasantes de 6.º año asignados
              </EmptyTitle>
              <EmptyDescription>
                Cuando la Coordinación de Pasantías te vincule como tutor
                académico de uno o varios estudiantes, aparecerán aquí para el
                seguimiento de sus 1440 horas, informes y evaluación final.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[330px_minmax(0,1fr)]">
          {/* ==================== COLUMNA IZQUIERDA: LISTA DE PASANTES ==================== */}
          <aside className="space-y-3">
            <div className="siga-glass-surface space-y-3 rounded-[22px] border p-4">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar alumno, cédula o empresa..."
                  aria-label="Buscar pasante asignado"
                  className="h-9 rounded-full pl-9 text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["all", `Todos (${data.interns.length})`],
                    ["pending", "Con pendientes"],
                    ["unevaluated", "Sin evaluar"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={cn(
                      "cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                      filter === key
                        ? "border-primary/40 bg-primary text-primary-foreground"
                        : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredInterns.length === 0 ? (
                <div className="siga-glass-surface rounded-[20px] border p-5 text-center text-xs text-muted-foreground">
                  Ningún pasante coincide con el filtro actual.
                </div>
              ) : (
                filteredInterns.map((intern) => {
                  const isSelected =
                    intern.placementId === selectedIntern?.placementId;
                  return (
                    <button
                      key={intern.placementId}
                      type="button"
                      onClick={() => setSelectedPlacementId(intern.placementId)}
                      className={cn(
                        "siga-glass-surface w-full cursor-pointer rounded-[20px] border p-4 text-left transition-all",
                        isSelected
                          ? "border-primary/55 ring-2 ring-primary/20 dark:border-sky-400/55 dark:ring-sky-400/20"
                          : "hover:border-primary/30"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {intern.student.fullName}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                            {intern.student.cedulaDisplay}
                            {intern.student.mencionName
                              ? ` · ${intern.student.mencionName}`
                              : ""}
                          </p>
                        </div>
                        {intern.academicEvaluation ? (
                          <Badge
                            variant="outline"
                            className="shrink-0 rounded-full border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-emerald-700 dark:text-emerald-300"
                          >
                            {intern.academicEvaluation.finalScore}/20
                          </Badge>
                        ) : null}
                      </div>

                      <p className="mt-2 truncate text-xs font-medium text-foreground/85">
                        {intern.company.businessName}
                      </p>

                      <div className="mt-2.5">
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                          <span>
                            {intern.hours.approvedHours} /{" "}
                            {intern.hours.targetHours} h
                          </span>
                          <span>{intern.hours.approvedPercent}%</span>
                        </div>
                        <Progress
                          value={intern.hours.approvedPercent}
                          className="mt-1 h-1.5"
                        />
                      </div>

                      {intern.pendingLogsCount > 0 ||
                      intern.reportsAwaitingReviewCount > 0 ? (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {intern.pendingLogsCount > 0 ? (
                            <Badge
                              variant="outline"
                              className="rounded-full border-amber-500/40 bg-amber-500/12 px-2 py-0 text-[10px] text-amber-700 dark:text-amber-300"
                            >
                              {intern.pendingLogsCount} sem. por validar
                            </Badge>
                          ) : null}
                          {intern.reportsAwaitingReviewCount > 0 ? (
                            <Badge
                              variant="outline"
                              className="rounded-full border-primary/35 bg-primary/10 px-2 py-0 text-[10px] text-primary dark:border-sky-400/35 dark:text-sky-200"
                            >
                              Informe por revisar
                            </Badge>
                          ) : null}
                        </div>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* ==================== COLUMNA DERECHA: EXPEDIENTE DEL PASANTE ==================== */}
          <section className="min-w-0 space-y-5">
            {selectedIntern ? (
              <>
                <div className="siga-glass-surface rounded-[24px] border p-5 sm:p-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className="rounded-full border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] text-primary dark:border-sky-400/35 dark:text-sky-200"
                        >
                          {INTERNSHIP_PLACEMENT_STATUS_LABELS[
                            selectedIntern.status
                          ] ?? selectedIntern.status}
                        </Badge>
                        {selectedIntern.student.mencionName ? (
                          <span className="text-xs text-muted-foreground">
                            {selectedIntern.student.mencionName}
                            {selectedIntern.student.sectionLetter
                              ? ` · 6.º "${selectedIntern.student.sectionLetter}"`
                              : ""}
                          </span>
                        ) : null}
                      </div>

                      <h2 className="mt-2 text-xl font-bold tracking-tight text-foreground">
                        {selectedIntern.student.fullName}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                          C.I. {selectedIntern.student.cedulaDisplay}
                        </span>
                        {selectedIntern.student.institutionalEmail ? (
                          <a
                            href={`mailto:${selectedIntern.student.institutionalEmail}`}
                            className="inline-flex items-center gap-1 hover:text-primary dark:hover:text-sky-300"
                          >
                            <Mail className="size-3.5" aria-hidden="true" />
                            {selectedIntern.student.institutionalEmail}
                          </a>
                        ) : null}
                      </div>
                    </div>

                    <div className="siga-glass-inner rounded-2xl border px-3.5 py-2.5 text-xs sm:max-w-xs">
                      <p className="font-semibold text-foreground">
                        {selectedIntern.company.businessName}
                      </p>
                      <p className="mt-0.5 text-muted-foreground">
                        {INTERNSHIP_SECTOR_LABELS[selectedIntern.company.sector]}{" "}
                        · {selectedIntern.company.parishZone}
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        Tutor emp.:{" "}
                        <span className="font-medium text-foreground">
                          {selectedIntern.companyTutorName}
                        </span>
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-muted-foreground tabular-nums">
                        <CalendarDays className="size-3" aria-hidden="true" />
                        {formatDateVe(selectedIntern.startDate)} –{" "}
                        {formatDateVe(selectedIntern.endDate)}
                      </p>
                    </div>
                  </div>

                  {/* Barra de progreso 1440 h */}
                  <div className="mt-5 border-t border-border/60 pt-4">
                    <div className="flex flex-wrap items-end justify-between gap-2 text-xs">
                      <div>
                        <span className="text-muted-foreground">
                          Avance validado:{" "}
                        </span>
                        <span className="text-base font-bold tabular-nums text-foreground">
                          {selectedIntern.hours.approvedHours} h
                        </span>
                        <span className="text-muted-foreground">
                          {" "}
                          / {selectedIntern.hours.targetHours} h
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-muted-foreground tabular-nums">
                        {selectedIntern.hours.pendingHours > 0 ? (
                          <span className="font-medium text-amber-700 dark:text-amber-300">
                            {selectedIntern.hours.pendingHours} h pendientes por
                            validar
                          </span>
                        ) : null}
                        <span className="font-semibold text-primary dark:text-sky-300">
                          {selectedIntern.hours.approvedPercent}%
                        </span>
                      </div>
                    </div>
                    <Progress
                      value={selectedIntern.hours.approvedPercent}
                      className="mt-2 h-2.5"
                    />
                  </div>
                </div>

                {/* Pestañas del pasante seleccionado */}
                <Tabs
                  key={selectedIntern.placementId}
                  defaultValue="bitacoras"
                  className="space-y-4"
                >
                  <TabsList className="siga-glass-surface flex h-auto w-full flex-wrap justify-start gap-1.5 rounded-2xl border p-1.5">
                    <TabsTrigger
                      value="bitacoras"
                      className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
                    >
                      <ClipboardCheck className="size-3.5" aria-hidden="true" />
                      <span>
                        Bitácoras ({selectedIntern.weeklyLogs.length})
                      </span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="informes"
                      className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
                    >
                      <FileText className="size-3.5" aria-hidden="true" />
                      <span>
                        Informes e IA ({selectedIntern.reports.length})
                      </span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="evaluacion"
                      className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
                    >
                      <Award className="size-3.5" aria-hidden="true" />
                      <span>Evaluación Final</span>
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="bitacoras">
                    <div className="siga-glass-surface rounded-[24px] border p-5">
                      {selectedIntern.weeklyLogs.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          Este pasante aún no ha registrado semanas en su
                          bitácora.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {selectedIntern.weeklyLogs.map((log) => (
                            <WeeklyLogReviewRow
                              key={log.id}
                              log={log}
                              onUpdated={handleRefresh}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="informes">
                    <div className="siga-glass-surface rounded-[24px] border p-5">
                      {selectedIntern.reports.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          Este pasante aún no ha cargado ningún borrador PDF de
                          su informe final.
                        </p>
                      ) : (
                        <div className="space-y-4">
                          {selectedIntern.reports.map((report) => (
                            <ReportReviewCard
                              key={report.id}
                              report={report}
                              onUpdated={handleRefresh}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="evaluacion">
                    <div className="siga-glass-surface rounded-[24px] border p-5">
                      <AcademicEvaluationPanel
                        intern={selectedIntern}
                        onUpdated={handleRefresh}
                      />
                    </div>
                  </TabsContent>
                </Tabs>
              </>
            ) : (
              <div className="siga-glass-surface rounded-[24px] border p-8 text-center text-sm text-muted-foreground">
                Selecciona un pasante de la lista para revisar sus bitácoras,
                informes y evaluación.
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
