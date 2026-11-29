"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  History,
  Layers,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { MultianualAverageChart } from "@/components/estudiante/MultianualAverageChart";
import { StudentFichaAcademicaDialog } from "@/components/estudiante/StudentFichaAcademicaDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  formatMppeGradeInWords,
  formatPromedioDisplay,
  getHistorySubjectStatusLabel,
  type AcademicHistoryMomentValue,
  type AcademicHistorySubjectStatus,
} from "@/features/estudiante/academic-history";
import type { StudentAcademicHistoryPageData } from "@/features/estudiante/academic-history-data";
import type { StudentOfficialDocumentItem } from "@/features/estudiante/tramites-data";
import { OFFICIAL_DOCUMENT_TYPE_LABELS } from "@/lib/validators/student-portal";

export type StudentHistorialTab = "pensum" | "historial" | "boletines";

export interface StudentAcademicHistoryViewProps {
  data: StudentAcademicHistoryPageData;
  initialTab?: StudentHistorialTab;
}

function formatMomentCell(m: AcademicHistoryMomentValue | null): string {
  if (!m) return "—";
  if (m.numeric !== null) return String(m.numeric);
  if (m.literal) return m.literal.toUpperCase();
  return "—";
}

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

function getStatusBadgeTone(statusCode: string): string {
  switch (statusCode) {
    case "active":
    case "promoted":
    case "graduated":
      return "border-primary/35 bg-primary/12 text-primary dark:border-sky-400/40 dark:bg-sky-400/15 dark:text-sky-200";
    case "repeating":
      return "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300";
    default:
      return "border-border/70 bg-muted/60 text-muted-foreground";
  }
}

function getSubjectStatusTone(status: AcademicHistorySubjectStatus): string {
  switch (status) {
    case "approved":
      return "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
    case "in_progress":
      return "border-primary/35 bg-primary/10 text-primary dark:border-sky-400/40 dark:bg-sky-400/15 dark:text-sky-200";
    case "needs_improvement":
      return "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300";
    case "pending_recovery":
      return "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300";
    default:
      return "border-border/70 bg-background/50 text-muted-foreground";
  }
}

export function StudentAcademicHistoryView({
  data,
  initialTab = "pensum",
}: StudentAcademicHistoryViewProps) {
  const {
    general,
    academicHistory,
    remainingCurriculum,
    trendSeries,
    officialBulletins,
  } = data;

  const [activeTab, setActiveTab] =
    React.useState<StudentHistorialTab>(initialTab);
  const [fichaOpen, setFichaOpen] = React.useState(false);
  const [gradeFilter, setGradeFilter] = React.useState<number | "all">("all");
  const [selectedEnrollmentId, setSelectedEnrollmentId] = React.useState<
    string | null
  >(academicHistory.periods[0]?.enrollmentId ?? null);
  const [downloadingDocId, setDownloadingDocId] = React.useState<string | null>(
    null
  );

  const currentPeriod = React.useMemo(
    () =>
      academicHistory.periods.find((p) => p.isCurrent) ??
      academicHistory.periods[0] ??
      null,
    [academicHistory.periods]
  );

  const selectedPeriod = React.useMemo(
    () =>
      academicHistory.periods.find(
        (p) => p.enrollmentId === selectedEnrollmentId
      ) ??
      academicHistory.periods[0] ??
      null,
    [academicHistory.periods, selectedEnrollmentId]
  );

  const remainingGradeYears = React.useMemo(() => {
    const years = new Set(remainingCurriculum.map((r) => r.gradeYear));
    return [...years].sort((a, b) => a - b);
  }, [remainingCurriculum]);

  const filteredRemaining = React.useMemo(() => {
    if (gradeFilter === "all") return remainingCurriculum;
    return remainingCurriculum.filter((r) => r.gradeYear === gradeFilter);
  }, [gradeFilter, remainingCurriculum]);

  const handleTabChange = (value: string) => {
    const next: StudentHistorialTab =
      value === "historial" || value === "boletines" ? value : "pensum";
    setActiveTab(next);
    try {
      const url = new URL(window.location.href);
      if (next === "pensum") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", next);
      }
      window.history.replaceState(null, "", url.toString());
    } catch {
      // Ignorar si history API está restringida.
    }
  };

  const handleDownloadOfficialBulletin = async (
    doc: StudentOfficialDocumentItem
  ) => {
    if (downloadingDocId) return;
    setDownloadingDocId(doc.id);
    try {
      const { downloadOfficialDocumentPdf } = await import(
        "@/components/pdf/OfficialDocumentPdf"
      );
      await downloadOfficialDocumentPdf(doc, {
        fullName: general.fullName,
        cedulaDisplay: general.cedulaDisplay,
        institutionalEmail: general.institutionalEmail,
        mencionName: general.mencionName,
        gradeYear: general.gradeYear,
        sectionLetter: general.sectionLetter,
        schoolYearName: general.schoolYearName,
      });
      toast.success("Documento oficial descargado en PDF con código QR.");
    } catch {
      toast.error(
        "No se pudo generar el documento oficial en PDF. Intenta nuevamente."
      );
    } finally {
      setDownloadingDocId(null);
    }
  };

  return (
    <Tabs
      value={activeTab}
      onValueChange={handleTabChange}
      className="font-hero flex flex-col gap-5 pb-10"
    >
      {/* Cabecera limpia y liviana */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[1.7rem] leading-tight font-normal tracking-[-0.03em] text-foreground sm:text-[2rem]">
            Resumen Académico
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-[13px]">
            Expediente estudiantil y resumen de asignaturas
            {general.schoolYearName ? ` · Período ${general.schoolYearName}` : ""}
          </p>
        </div>

        <TabsList className="siga-glass-surface h-auto w-full flex-wrap justify-start gap-1 rounded-2xl border p-1 group-data-[orientation=horizontal]/tabs:h-auto sm:w-fit">
          <TabsTrigger
            value="pensum"
            className="flex-none cursor-pointer rounded-xl px-3.5 py-2 text-xs font-medium"
          >
            <Layers data-icon="inline-start" aria-hidden="true" />
            Resumen Pensum
          </TabsTrigger>
          <TabsTrigger
            value="historial"
            className="flex-none cursor-pointer rounded-xl px-3.5 py-2 text-xs font-medium"
          >
            <History data-icon="inline-start" aria-hidden="true" />
            Historial
          </TabsTrigger>
          <TabsTrigger
            value="boletines"
            className="flex-none cursor-pointer rounded-xl px-3.5 py-2 text-xs font-medium"
          >
            <FileCheck2 data-icon="inline-start" aria-hidden="true" />
            Boletines ({officialBulletins.length})
          </TabsTrigger>
        </TabsList>
      </header>

      {/* Bloque fijo: Información General (distribución limpia en 2 columnas adaptada a S.I.G.A.) */}
      <section
        aria-label="Información general del estudiante"
        className="siga-glass-surface rounded-[24px] border p-5 sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
          <h2 className="text-xs font-semibold tracking-[0.06em] text-muted-foreground uppercase">
            Información General
          </h2>
          <Badge
            variant="outline"
            className={cn(
              "rounded-full px-3 py-0.5 text-[11px] font-semibold",
              getStatusBadgeTone(general.statusCode)
            )}
          >
            {general.statusLabel}
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-x-10 gap-y-2 text-xs sm:text-[13px] md:grid-cols-2">
          {/* Columna izquierda */}
          <dl className="space-y-2">
            <div className="grid grid-cols-[132px_1fr] items-baseline gap-2 border-b border-border/40 pb-1.5">
              <dt className="text-muted-foreground">Cédula</dt>
              <dd className="font-medium text-foreground tabular-nums">
                {general.cedulaDisplay}
              </dd>
            </div>
            <div className="grid grid-cols-[132px_1fr] items-baseline gap-2 border-b border-border/40 pb-1.5">
              <dt className="text-muted-foreground">Apellidos</dt>
              <dd className="font-medium text-foreground uppercase">
                {general.lastName || "—"}
              </dd>
            </div>
            <div className="grid grid-cols-[132px_1fr] items-baseline gap-2 border-b border-border/40 pb-1.5">
              <dt className="text-muted-foreground">Nombres</dt>
              <dd className="font-medium text-foreground uppercase">
                {general.firstName || "—"}
              </dd>
            </div>
            <div className="grid grid-cols-[132px_1fr] items-baseline gap-2 border-b border-border/40 pb-1.5">
              <dt className="text-muted-foreground">Áreas cursadas</dt>
              <dd className="font-medium text-foreground tabular-nums">
                {general.totalTakenSubjects}
              </dd>
            </div>
            <div className="grid grid-cols-[132px_1fr] items-baseline gap-2 border-b border-border/40 pb-1.5">
              <dt className="text-muted-foreground">Áreas aprobadas</dt>
              <dd className="font-medium text-emerald-700 tabular-nums dark:text-emerald-300">
                {general.totalApprovedSubjects}
                {general.totalCurriculumSubjects > 0 ? (
                  <span className="ml-1.5 text-[11.5px] font-normal text-muted-foreground">
                    de {general.totalCurriculumSubjects} del pensum
                  </span>
                ) : null}
              </dd>
            </div>
            <div className="grid grid-cols-[132px_1fr] items-baseline gap-2">
              <dt className="text-muted-foreground">Expediente</dt>
              <dd className="font-mono text-xs font-medium text-foreground">
                {general.expedienteCode}
              </dd>
            </div>
          </dl>

          {/* Columna derecha */}
          <dl className="space-y-2">
            <div className="grid grid-cols-[140px_1fr] items-baseline gap-2 border-b border-border/40 pb-1.5">
              <dt className="text-muted-foreground">Plantel</dt>
              <dd className="font-medium text-foreground">
                Unare II, Puerto Ordaz · DEA {general.deaCode}
              </dd>
            </div>
            <div className="grid grid-cols-[140px_1fr] items-baseline gap-2 border-b border-border/40 pb-1.5">
              <dt className="text-muted-foreground">Mención</dt>
              <dd className="font-medium text-foreground">
                {general.mencionName
                  ? `${general.mencionName}${general.mencionSpecialty ? ` · ${general.mencionSpecialty}` : ""}`
                  : "Sin mención asignada"}
              </dd>
            </div>
            <div className="grid grid-cols-[140px_1fr] items-baseline gap-2 border-b border-border/40 pb-1.5">
              <dt className="text-muted-foreground">Promedio acum.</dt>
              <dd className="font-semibold text-primary tabular-nums dark:text-sky-300">
                {general.overallAverage !== null
                  ? `${formatPromedioDisplay(general.overallAverage)} / 20`
                  : "—"}
                {general.efficiencyIndex !== null ? (
                  <span className="ml-2 text-[11.5px] font-normal text-muted-foreground">
                    · Eficiencia {general.efficiencyIndex.toFixed(2)}
                  </span>
                ) : null}
              </dd>
            </div>
            <div className="grid grid-cols-[140px_1fr] items-baseline gap-2 border-b border-border/40 pb-1.5">
              <dt className="text-muted-foreground">Nivel</dt>
              <dd className="font-medium text-foreground">
                {general.gradeYear
                  ? `${general.gradeYear}.º Año${general.sectionLetter ? ` · Sección ${general.sectionLetter}` : ""}`
                  : "—"}
              </dd>
            </div>
            <div className="grid grid-cols-[140px_1fr] items-baseline gap-2 border-b border-border/40 pb-1.5">
              <dt className="text-muted-foreground">Correo institucional</dt>
              <dd className="truncate font-medium text-primary dark:text-sky-300">
                {general.institutionalEmail ?? "Pendiente de vinculación"}
              </dd>
            </div>
            <div className="grid grid-cols-[140px_1fr] items-baseline gap-2">
              <dt className="text-muted-foreground">Arrastres</dt>
              <dd className="font-medium text-foreground tabular-nums">
                {academicHistory.pendingRecoveryCount === 0 ? (
                  <span className="text-emerald-700 dark:text-emerald-300">
                    Al día (0)
                  </span>
                ) : (
                  <span className="text-amber-700 dark:text-amber-300">
                    {academicHistory.pendingRecoveryCount} pendiente(s)
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </div>

        {/* Enlace limpio debajo de Información General (equivalente a "Ver Ficha Académica") */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setFichaOpen(true)}
              className="h-8 rounded-xl px-3.5 text-xs font-medium"
            >
              <FileText data-icon="inline-start" aria-hidden="true" />
              Ver Ficha Académica
            </Button>
            <Button
              asChild
              size="sm"
              variant="ghost"
              className="h-8 rounded-xl px-3 text-xs text-muted-foreground hover:text-foreground"
            >
              <Link href="/estudiante/tramites">
                Solicitar certificación oficial
                <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* ==================== PESTAÑA 1 (PRINCIPAL): RESUMEN PENSUM ==================== */}
      <TabsContent value="pensum" className="mt-0 space-y-5">
        {/* Bloque 1: Materias / Áreas Inscritas */}
        <section
          aria-label="Áreas inscritas en el período vigente"
          className="siga-glass-surface space-y-3.5 rounded-[24px] border p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Áreas Inscritas
                {currentPeriod ? ` · ${currentPeriod.gradeYear}.º Año` : ""}
              </h2>
              <p className="text-xs text-muted-foreground">
                Haz clic en cualquier asignatura para abrir sus evaluaciones,
                horario y simulador.
              </p>
            </div>
            {currentPeriod ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                {currentPeriod.passedCount}/{currentPeriod.totalSubjects}{" "}
                aprobadas
                {currentPeriod.periodAverage !== null
                  ? ` · Promedio ${formatPromedioDisplay(currentPeriod.periodAverage)}`
                  : ""}
              </span>
            ) : null}
          </div>

          {!currentPeriod || currentPeriod.subjects.length === 0 ? (
            <p className="py-5 text-center text-xs text-muted-foreground">
              No se encontraron áreas inscritas en el período vigente.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[580px] border-collapse text-xs sm:text-[13px]">
                <thead>
                  <tr className="border-b border-border/70 text-[11px] font-medium text-muted-foreground">
                    <th className="py-2 pr-3 text-left">Asignatura</th>
                    <th className="px-2 py-2 text-center">Horas</th>
                    <th className="px-2 py-2 text-center">I Mom.</th>
                    <th className="px-2 py-2 text-center">II Mom.</th>
                    <th className="px-2 py-2 text-center">III Mom.</th>
                    <th className="px-2 py-2 text-center">Definitiva</th>
                    <th className="py-2 pl-3 text-right">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {currentPeriod.subjects.map((sub) => {
                    const defLabel =
                      sub.definitiveNumeric !== null
                        ? `${sub.definitiveNumeric} pts`
                        : sub.definitiveLiteral
                          ? `Lit. ${sub.definitiveLiteral}`
                          : "—";
                    return (
                      <tr
                        key={sub.curriculumSubjectId}
                        className="border-b border-border/45 transition-colors last:border-0 hover:bg-muted/25"
                      >
                        <td className="py-2.5 pr-3 text-left">
                          <Link
                            href={`/estudiante/asignaturas/${encodeURIComponent(sub.subjectCode)}`}
                            className="group inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary dark:hover:text-sky-300"
                          >
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {sub.subjectCode}
                            </span>
                            <span>— {sub.subjectName}</span>
                            <ArrowUpRight
                              className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-75"
                              aria-hidden="true"
                            />
                          </Link>
                        </td>
                        <td className="px-2 py-2.5 text-center text-muted-foreground tabular-nums">
                          {sub.annualHours && sub.weeklyHours <= 0
                            ? `${sub.annualHours} h/año`
                            : `${sub.weeklyHours} h`}
                        </td>
                        <td className="px-2 py-2.5 text-center text-muted-foreground tabular-nums">
                          {formatMomentCell(sub.moment1)}
                        </td>
                        <td className="px-2 py-2.5 text-center text-muted-foreground tabular-nums">
                          {formatMomentCell(sub.moment2)}
                        </td>
                        <td className="px-2 py-2.5 text-center text-muted-foreground tabular-nums">
                          {formatMomentCell(sub.moment3)}
                        </td>
                        <td className="px-2 py-2.5 text-center font-semibold text-foreground tabular-nums">
                          {defLabel}
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium",
                              getSubjectStatusTone(sub.status)
                            )}
                          >
                            {sub.status === "approved" ? (
                              <CheckCircle2
                                className="size-2.5"
                                aria-hidden="true"
                              />
                            ) : null}
                            {getHistorySubjectStatusLabel(sub.status)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Bloque condicional: Materias Pendientes por Recuperación (arrastres) */}
        {academicHistory.pendingAttempts.length > 0 ? (
          <section
            aria-label="Materias pendientes por recuperación"
            className="siga-glass-surface space-y-3 rounded-[24px] border border-amber-500/35 p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className="size-4 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-semibold text-foreground">
                  Materias Pendientes por Recuperación
                </h2>
              </div>
              <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                {academicHistory.pendingRecoveryCount} activa(s)
              </span>
            </div>

            <ul className="divide-y divide-border/50 text-xs">
              {academicHistory.pendingAttempts.map((att) => (
                <li
                  key={att.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {att.subjectCode}
                    </span>{" "}
                    <span className="font-medium text-foreground">
                      {att.subjectName}
                    </span>
                    <span className="ml-2 text-[11px] text-muted-foreground tabular-nums">
                      Intento #{att.attemptNumber} · {formatDateVe(att.examDate)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="font-semibold text-foreground">
                      {att.finalNumeric} / 20
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10.5px] font-medium",
                        att.passed
                          ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                          : "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                      )}
                    >
                      {att.passed ? "Aprobada" : "Pendiente"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Bloque 2: Materias Pendientes del Pensum (tabla limpia estilo referencia adaptada) */}
        <section
          aria-label="Áreas pendientes del pensum oficial"
          className="siga-glass-surface space-y-3.5 rounded-[24px] border p-5 sm:p-6"
        >
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Áreas Pendientes del Pensum
              </h2>
              <p className="text-xs text-muted-foreground">
                Asignaturas restantes de tu mención hasta 6.º año y requisitos
                de prosecución.
              </p>
            </div>

            {remainingGradeYears.length > 1 ? (
              <div
                role="group"
                aria-label="Filtrar áreas pendientes por año"
                className="flex flex-wrap items-center gap-1.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => setGradeFilter("all")}
                  className={cn(
                    "cursor-pointer rounded-xl border px-2.5 py-1 font-medium transition-colors",
                    gradeFilter === "all"
                      ? "border-primary/40 bg-primary text-primary-foreground shadow-xs"
                      : "siga-glass-inner text-muted-foreground hover:text-foreground"
                  )}
                >
                  Todos ({remainingCurriculum.length})
                </button>
                {remainingGradeYears.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setGradeFilter(yr)}
                    className={cn(
                      "cursor-pointer rounded-xl border px-2.5 py-1 font-medium tabular-nums transition-colors",
                      gradeFilter === yr
                        ? "border-primary/40 bg-primary text-primary-foreground shadow-xs"
                        : "siga-glass-inner text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {yr}.º Año
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {filteredRemaining.length === 0 ? (
            <p className="py-5 text-center text-xs text-muted-foreground">
              {general.hasEnrollment
                ? "No quedan áreas pendientes por cursar en el pensum de tu mención."
                : "Cuando Control de Estudios active tu matrícula, verás aquí las áreas del pensum."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-xs sm:text-[13px]">
                <thead>
                  <tr className="border-b border-border/70 text-[11px] font-medium text-muted-foreground">
                    <th className="py-2 pr-3 text-left">Asignatura</th>
                    <th className="px-2 py-2 text-center">Año</th>
                    <th className="px-2 py-2 text-center">Horas</th>
                    <th className="py-2 pl-3 text-right">Observaciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRemaining.map((row) => (
                    <tr
                      key={row.curriculumSubjectId}
                      className="border-b border-border/45 transition-colors last:border-0 hover:bg-muted/25"
                    >
                      <td className="py-2 pr-3 text-left font-medium text-foreground">
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {row.subjectCode}
                        </span>{" "}
                        — {row.subjectName}
                      </td>
                      <td className="px-2 py-2 text-center text-muted-foreground tabular-nums">
                        {row.gradeYear}.º
                      </td>
                      <td className="px-2 py-2 text-center font-medium text-foreground tabular-nums">
                        {row.workloadLabel}
                      </td>
                      <td
                        className={cn(
                          "py-2 pl-3 text-right text-xs",
                          row.observationTone === "recovery"
                            ? "font-medium text-amber-700 dark:text-amber-300"
                            : row.observationTone === "ready"
                              ? "font-medium text-emerald-700 dark:text-emerald-300"
                              : "text-muted-foreground"
                        )}
                      >
                        {row.observation}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </TabsContent>

      {/* ==================== PESTAÑA 2: HISTORIAL MULTIANUAL ==================== */}
      <TabsContent value="historial" className="mt-0 space-y-5">
        <MultianualAverageChart series={trendSeries} />

        <section
          aria-label="Historial de calificaciones por año escolar"
          className="siga-glass-surface space-y-4 rounded-[24px] border p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Calificaciones por Período Escolar
              </h2>
              <p className="text-xs text-muted-foreground">
                Consulta tus notas definitivas por momento de cada año cursado.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setFichaOpen(true)}
              className="h-8 rounded-xl text-xs"
            >
              <FileText data-icon="inline-start" aria-hidden="true" />
              Ver Ficha Académica
            </Button>
          </div>

          {academicHistory.periods.length === 0 ? (
            <Empty className="siga-glass-inner rounded-2xl border border-dashed py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <History aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle className="text-base">
                  Aún no hay períodos registrados
                </EmptyTitle>
                <EmptyDescription>
                  Cuando Control de Estudios registre tus matrículas y
                  calificaciones, aparecerán organizadas por año escolar aquí.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              <div
                role="tablist"
                aria-label="Seleccionar período escolar"
                className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3.5"
              >
                {academicHistory.periods.map((period) => {
                  const isActive =
                    selectedPeriod?.enrollmentId === period.enrollmentId;
                  return (
                    <button
                      key={period.enrollmentId}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() =>
                        setSelectedEnrollmentId(period.enrollmentId)
                      }
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
                        isActive
                          ? "border-primary/40 bg-primary text-primary-foreground shadow-xs"
                          : "siga-glass-inner text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <span className="tabular-nums">
                        {period.schoolYearName} · {period.gradeYear}.º Año
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        {period.enrollmentStatusLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedPeriod ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] border-collapse text-xs sm:text-[13px]">
                    <thead>
                      <tr className="border-b border-border/70 text-[11px] font-medium text-muted-foreground">
                        <th className="py-2 pr-3 text-left">Asignatura</th>
                        <th className="px-2 py-2 text-center">I Mom.</th>
                        <th className="px-2 py-2 text-center">II Mom.</th>
                        <th className="px-2 py-2 text-center">III Mom.</th>
                        <th className="px-2 py-2 text-left">Letras</th>
                        <th className="px-2 py-2 text-center">Definitiva</th>
                        <th className="py-2 pl-3 text-right">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedPeriod.subjects.map((sub) => {
                        const numLabel =
                          sub.definitiveNumeric !== null
                            ? `${sub.definitiveNumeric} pts`
                            : sub.definitiveLiteral
                              ? `Lit. ${sub.definitiveLiteral}`
                              : "—";
                        const wordsLabel = formatMppeGradeInWords(
                          sub.definitiveNumeric,
                          sub.definitiveLiteral,
                          sub.status
                        );
                        return (
                          <tr
                            key={sub.curriculumSubjectId}
                            className="border-b border-border/45 transition-colors last:border-0 hover:bg-muted/25"
                          >
                            <td className="py-2.5 pr-3 text-left">
                              <Link
                                href={`/estudiante/asignaturas/${encodeURIComponent(sub.subjectCode)}`}
                                className="group inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary dark:hover:text-sky-300"
                              >
                                <span>{sub.subjectName}</span>
                                <ArrowUpRight
                                  className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-75"
                                  aria-hidden="true"
                                />
                              </Link>
                            </td>
                            <td className="px-2 py-2.5 text-center text-muted-foreground tabular-nums">
                              {formatMomentCell(sub.moment1)}
                            </td>
                            <td className="px-2 py-2.5 text-center text-muted-foreground tabular-nums">
                              {formatMomentCell(sub.moment2)}
                            </td>
                            <td className="px-2 py-2.5 text-center text-muted-foreground tabular-nums">
                              {formatMomentCell(sub.moment3)}
                            </td>
                            <td className="px-2 py-2.5 text-left text-[11px] text-muted-foreground">
                              {wordsLabel}
                              {sub.recoveredViaPending ? (
                                <span className="ml-1.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-medium text-emerald-700 dark:text-emerald-300">
                                  Recup.
                                </span>
                              ) : null}
                            </td>
                            <td className="px-2 py-2.5 text-center font-semibold text-foreground tabular-nums">
                              {numLabel}
                            </td>
                            <td className="py-2.5 pl-3 text-right">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium",
                                  getSubjectStatusTone(sub.status)
                                )}
                              >
                                {getHistorySubjectStatusLabel(sub.status)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </>
          )}
        </section>
      </TabsContent>

      {/* ==================== PESTAÑA 3: BOLETINES OFICIALES (QR) ==================== */}
      <TabsContent value="boletines" className="mt-0">
        <section
          aria-label="Boletines y certificaciones oficiales con código QR"
          className="siga-glass-surface space-y-4 rounded-[24px] border p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Boletines y Certificaciones Oficiales (QR)
              </h2>
              <p className="text-xs text-muted-foreground">
                Documentos oficiales emitidos por Control de Estudios listos
                para descargar y verificar.
              </p>
            </div>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="h-8 rounded-xl text-xs"
            >
              <Link href="/estudiante/tramites">
                Ir a Trámites
                <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </div>

          {officialBulletins.length === 0 ? (
            <Empty className="siga-glass-inner rounded-2xl border border-dashed py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FileCheck2 aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle className="text-base">
                  Aún no tienes boletines oficiales emitidos
                </EmptyTitle>
                <EmptyDescription className="max-w-md text-xs">
                  Cuando Control de Estudios emita un boletín de cierre de
                  momento o una certificación de calificaciones, aparecerá aquí
                  para descarga con código QR.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="space-y-2.5">
              {officialBulletins.map((doc) => {
                const title =
                  OFFICIAL_DOCUMENT_TYPE_LABELS[doc.documentType] ??
                  "Boletín / Certificación Oficial";
                const snapshotPeriod =
                  typeof doc.payloadSnapshot.periodo_escolar === "string"
                    ? doc.payloadSnapshot.periodo_escolar
                    : typeof doc.payloadSnapshot.momento === "string"
                      ? doc.payloadSnapshot.momento
                      : null;
                const isValid = doc.status === "valid";
                const isDownloading = downloadingDocId === doc.id;

                return (
                  <div
                    key={doc.id}
                    className="siga-glass-inner flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-foreground">
                          {title}
                        </p>
                        <Badge
                          variant="outline"
                          className={cn(
                            "rounded-full text-[10.5px] font-medium",
                            isValid
                              ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                              : "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                          )}
                        >
                          {isValid ? (
                            <ShieldCheck
                              className="mr-1 size-3"
                              aria-hidden="true"
                            />
                          ) : (
                            <ShieldAlert
                              className="mr-1 size-3"
                              aria-hidden="true"
                            />
                          )}
                          {isValid ? "Vigente" : "Revocado"}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Código{" "}
                        <span className="font-mono font-medium text-foreground">
                          {doc.verificationCode}
                        </span>
                        {" · "}Emitido el {formatDateVe(doc.issuedAt)}
                        {snapshotPeriod ? ` · ${snapshotPeriod}` : ""}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isDownloading}
                        onClick={() =>
                          void handleDownloadOfficialBulletin(doc)
                        }
                        className="rounded-xl text-xs"
                      >
                        {isDownloading ? (
                          <Loader2
                            className="size-3.5 animate-spin"
                            data-icon="inline-start"
                          />
                        ) : (
                          <Download
                            className="size-3.5"
                            data-icon="inline-start"
                          />
                        )}
                        Descargar PDF
                      </Button>
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="rounded-xl text-xs"
                      >
                        <Link
                          href={`/verificar?code=${encodeURIComponent(doc.verificationCode)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Verificar
                          <ExternalLink
                            className="size-3.5"
                            data-icon="inline-end"
                          />
                        </Link>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </TabsContent>

      {/* Visor modal de Ficha Académica */}
      <StudentFichaAcademicaDialog
        open={fichaOpen}
        onOpenChange={setFichaOpen}
        data={data}
      />
    </Tabs>
  );
}
