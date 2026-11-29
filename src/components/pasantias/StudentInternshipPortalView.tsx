"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Award,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Download,
  FileCheck2,
  FileText,
  FileUp,
  Loader2,
  Lock,
  Palette,
  PencilLine,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { InternshipCompanyProposalCard } from "@/components/pasantias/InternshipCompanyProposalCard";
import {
  InternshipBrandGuidelinesTab,
  InternshipCompaniesDirectoryTab,
  InternshipGuidesAndFormatsTab,
} from "@/components/pasantias/InternshipGuidesAndBrandTabs";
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
import { saveInternshipWeeklyLogAction } from "@/features/pasantias/student-internship-actions";
import type {
  InternshipReportItem,
  InternshipWeeklyLogItem,
  StudentInternshipPortalData,
} from "@/features/pasantias/student-internship-data";
import {
  INTERNSHIP_FINDING_CATEGORY_LABELS,
  INTERNSHIP_PLACEMENT_STATUS_LABELS,
  INTERNSHIP_REPORT_STATUS_LABELS,
  INTERNSHIP_SECTOR_LABELS,
  MAX_INTERNSHIP_EXTRACTED_CHARS,
  MAX_INTERNSHIP_PDF_BYTES,
  type InternshipNormativeReview,
} from "@/lib/validators/pasantias";

export type StudentInternshipTab =
  | "practica"
  | "informe"
  | "empresas"
  | "guias"
  | "marca";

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

function getSeverityBadgeClass(severity: "alta" | "media" | "sugerencia") {
  switch (severity) {
    case "alta":
      return "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300";
    case "media":
      return "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300";
    default:
      return "border-primary/35 bg-primary/10 text-primary dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-200";
  }
}

function getSeverityLabel(severity: "alta" | "media" | "sugerencia") {
  switch (severity) {
    case "alta":
      return "Prioridad alta";
    case "media":
      return "Ajuste recomendado";
    default:
      return "Sugerencia";
  }
}

function getReportStatusBadgeClass(status: string) {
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

async function extractPdfTextFromReportEndpoint(reportId: string): Promise<{
  extractedText: string;
  pageCount: number;
}> {
  const response = await fetch(`/api/pasantias/informe/${reportId}`, {
    method: "GET",
    credentials: "same-origin",
  });
  if (!response.ok) {
    throw new Error("No se pudo abrir el archivo PDF del borrador.");
  }

  const buffer = await response.arrayBuffer();
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;

  try {
    const pageCount = pdfDoc.numPages;
    const maxPagesToRead = Math.min(pageCount, 60);
    const chunks: string[] = [];
    let totalLen = 0;

    for (let pageNum = 1; pageNum <= maxPagesToRead; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (pageText) {
        chunks.push(pageText);
        totalLen += pageText.length + 1;
        if (totalLen >= MAX_INTERNSHIP_EXTRACTED_CHARS) break;
      }
    }

    const extractedText = chunks
      .join("\n\n")
      .slice(0, MAX_INTERNSHIP_EXTRACTED_CHARS)
      .trim();

    return { extractedText, pageCount };
  } finally {
    await loadingTask.destroy();
  }
}

function NormativeReviewPanel({
  review,
}: {
  review: InternshipNormativeReview;
}) {
  return (
    <div className="mt-4 space-y-4 rounded-2xl border border-primary/25 bg-primary/5 p-4 dark:border-sky-400/25 dark:bg-sky-950/20">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles
            className="size-4 text-primary dark:text-sky-300"
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-foreground">
            Resultado del Revisor Normativo IA
          </p>
        </div>
        <Badge
          variant="outline"
          className="rounded-full border-primary/35 bg-primary/12 px-3 py-0.5 text-xs font-semibold tabular-nums text-primary dark:border-sky-400/40 dark:text-sky-200"
        >
          Cumplimiento estimado: {Math.round(review.overallScore)} / 100
        </Badge>
      </div>

      <p className="text-xs leading-relaxed text-foreground/90">
        {review.summary}
      </p>

      {review.strengths.length > 0 ? (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-300">
            Fortalezas detectadas
          </p>
          <ul className="mt-1.5 space-y-1 text-xs text-foreground/90">
            {review.strengths.map((item, idx) => (
              <li key={idx} className="flex items-start gap-1.5">
                <CheckCircle2
                  className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {review.chaptersChecklist.length > 0 ? (
        <div>
          <p className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
            Verificación de estructura oficial
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {review.chaptersChecklist.map((ch, idx) => (
              <div
                key={idx}
                className="siga-glass-inner flex items-start gap-2 rounded-xl border px-3 py-2 text-xs"
              >
                {ch.detected ? (
                  <CheckCircle2
                    className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertCircle
                    className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{ch.section}</p>
                  {ch.note ? (
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {ch.note}
                    </p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {review.findings.length > 0 ? (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
            Observaciones puntuales ({review.findings.length})
          </p>
          {review.findings.map((finding, idx) => (
            <div
              key={idx}
              className="siga-glass-inner rounded-xl border p-3 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10.5px]",
                    getSeverityBadgeClass(finding.severity)
                  )}
                >
                  {getSeverityLabel(finding.severity)}
                </Badge>
                <span className="text-[11px] font-medium text-muted-foreground">
                  {INTERNSHIP_FINDING_CATEGORY_LABELS[finding.category] ??
                    finding.category}
                </span>
              </div>
              <p className="mt-1.5 font-semibold text-foreground">
                {finding.title}
              </p>
              {finding.excerpt ? (
                <p className="mt-1 rounded-lg bg-muted/60 px-2.5 py-1.5 text-[11.5px] italic text-muted-foreground">
                  &ldquo;{finding.excerpt}&rdquo;
                </p>
              ) : null}
              <p className="mt-1.5 text-muted-foreground">
                <span className="font-medium text-foreground">
                  Recomendación:{" "}
                </span>
                {finding.recommendation}
              </p>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function StudentInternshipPortalView({
  data,
}: {
  data: StudentInternshipPortalData;
}) {
  const router = useRouter();
  const isOperativo = data.accessMode === "operativo";
  const [activeTab, setActiveTab] = React.useState<StudentInternshipTab>(
    isOperativo ? "practica" : "empresas"
  );

  // Estado de Bitácora Semanal
  const suggestedNextWeek = React.useMemo(() => {
    if (data.weeklyLogs.length === 0) return 1;
    const maxWeek = data.weeklyLogs.reduce(
      (max, item) => Math.max(max, item.weekNumber),
      0
    );
    return Math.min(45, maxWeek + 1);
  }, [data.weeklyLogs]);

  const [weekNumber, setWeekNumber] = React.useState<number>(suggestedNextWeek);
  const [hoursLogged, setHoursLogged] = React.useState<number>(40);
  const [activitiesSummary, setActivitiesSummary] = React.useState<string>("");
  const [editingWeekNumber, setEditingWeekNumber] = React.useState<
    number | null
  >(null);
  const [savingLog, setSavingLog] = React.useState(false);
  const savingLogRef = React.useRef(false);

  React.useEffect(() => {
    if (editingWeekNumber === null) {
      setWeekNumber(suggestedNextWeek);
    }
  }, [suggestedNextWeek, editingWeekNumber]);

  // Estado de Carga de Borrador PDF + Revisor IA
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [submitForReview, setSubmitForReview] = React.useState(false);
  const [uploadingPdf, setUploadingPdf] = React.useState(false);
  const uploadingPdfRef = React.useRef(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [reviewingReportId, setReviewingReportId] = React.useState<
    string | null
  >(null);
  const [aiQuotaRemaining, setAiQuotaRemaining] = React.useState<number>(
    data.aiQuotaRemaining
  );
  const [localReviews, setLocalReviews] = React.useState<
    Record<string, InternshipNormativeReview>
  >({});

  React.useEffect(() => {
    setAiQuotaRemaining(data.aiQuotaRemaining);
  }, [data.aiQuotaRemaining]);

  const handleEditWeeklyLog = React.useCallback(
    (log: InternshipWeeklyLogItem) => {
      if (log.tutorApproved) return;
      setEditingWeekNumber(log.weekNumber);
      setWeekNumber(log.weekNumber);
      setHoursLogged(log.hoursLogged);
      setActivitiesSummary(log.activitiesSummary);
    },
    []
  );

  const handleCancelEditLog = React.useCallback(() => {
    setEditingWeekNumber(null);
    setWeekNumber(suggestedNextWeek);
    setHoursLogged(40);
    setActivitiesSummary("");
  }, [suggestedNextWeek]);

  const handleSaveWeeklyLog = React.useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!data.placement || savingLogRef.current) return;
      savingLogRef.current = true;
      setSavingLog(true);
      try {
        const res = await saveInternshipWeeklyLogAction({
          placementId: data.placement.id,
          weekNumber,
          hoursLogged,
          activitiesSummary,
        });
        if (!res.ok) {
          toast.error(res.message);
          return;
        }
        toast.success(
          `Semana #${res.data.weekNumber} guardada (${res.data.hoursLogged} h).`
        );
        setEditingWeekNumber(null);
        setActivitiesSummary("");
        router.refresh();
      } catch {
        toast.error("No se pudo guardar la bitácora semanal. Intenta nuevamente.");
      } finally {
        savingLogRef.current = false;
        setSavingLog(false);
      }
    },
    [activitiesSummary, data.placement, hoursLogged, router, weekNumber]
  );

  const handleUploadReport = React.useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!data.placement || !selectedFile || uploadingPdfRef.current) return;

      if (selectedFile.size > MAX_INTERNSHIP_PDF_BYTES) {
        toast.error("El archivo PDF supera el límite permitido de 25 MB.");
        return;
      }

      uploadingPdfRef.current = true;
      setUploadingPdf(true);
      try {
        const formData = new FormData();
        formData.append("file", selectedFile);
        formData.append("placementId", data.placement.id);
        formData.append("submitForReview", String(submitForReview));

        const res = await fetch("/api/pasantias/informe", {
          method: "POST",
          body: formData,
        });
        const body = (await res.json().catch(() => null)) as {
          ok?: boolean;
          message?: string;
          report?: { versionNumber?: number };
        } | null;

        if (!res.ok || !body?.ok) {
          toast.error(
            body?.message || "No se pudo cargar el borrador del informe."
          );
          return;
        }

        toast.success(
          `Versión v${body.report?.versionNumber ?? ""} del informe cargada correctamente.`
        );
        setSelectedFile(null);
        setSubmitForReview(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
        router.refresh();
      } catch {
        toast.error("Ocurrió un error al cargar el PDF. Intenta nuevamente.");
      } finally {
        uploadingPdfRef.current = false;
        setUploadingPdf(false);
      }
    },
    [data.placement, router, selectedFile, submitForReview]
  );

  const handleRunNormativeAi = React.useCallback(
    async (report: InternshipReportItem) => {
      if (reviewingReportId) return;
      if (aiQuotaRemaining <= 0) {
        toast.error(
          "Alcanzaste el límite diario de análisis con el Revisor Normativo IA."
        );
        return;
      }

      setReviewingReportId(report.id);
      try {
        const { extractedText, pageCount } =
          await extractPdfTextFromReportEndpoint(report.id);

        if (extractedText.length < 150) {
          toast.error(
            "El PDF no contiene texto seleccionable suficiente (evita subir solo imágenes escaneadas)."
          );
          return;
        }

        const res = await fetch("/api/pasantias/informe/revisor-ia", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reportId: report.id,
            extractedText,
            pageCount,
            mencionName: data.student.mencionName ?? "Técnica",
          }),
        });

        const body = (await res.json().catch(() => null)) as {
          ok?: boolean;
          message?: string;
          review?: InternshipNormativeReview;
          remainingToday?: number;
        } | null;

        if (!res.ok || !body?.ok || !body.review) {
          toast.error(
            body?.message ||
              "No se pudo completar el análisis normativo en este momento."
          );
          return;
        }

        setLocalReviews((prev) => ({ ...prev, [report.id]: body.review! }));
        if (typeof body.remainingToday === "number") {
          setAiQuotaRemaining(body.remainingToday);
        }
        toast.success(
          `Revisión normativa completada para la versión v${report.versionNumber}.`
        );
        router.refresh();
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "No se pudo leer el PDF para el análisis normativo."
        );
      } finally {
        setReviewingReportId(null);
      }
    },
    [
      aiQuotaRemaining,
      data.student.mencionName,
      reviewingReportId,
      router,
    ]
  );

  const { student, placement, hours, weeklyLogs, reports, evaluations } = data;

  return (
    <div className="space-y-6 pb-8">
      {/* ==================== CABECERA Y ESTADO DEL PASANTE ==================== */}
      <section className="siga-glass-surface rounded-[24px] border p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={cn(
                  "rounded-full px-3 py-0.5 text-[11px] font-semibold",
                  isOperativo
                    ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                    : "border-primary/35 bg-primary/10 text-primary dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-200"
                )}
              >
                {isOperativo
                  ? "6.º Año · Práctica Profesional (1440 h)"
                  : "5.º Año · Modo Preparación"}
              </Badge>
              {student.mencionName ? (
                <Badge
                  variant="outline"
                  className="rounded-full border-border/70 bg-background/60 px-3 py-0.5 text-[11px] text-muted-foreground"
                >
                  Mención {student.mencionName}
                </Badge>
              ) : null}
              {student.schoolYearName ? (
                <span className="text-xs text-muted-foreground">
                  Período {student.schoolYearName}
                </span>
              ) : null}
            </div>

            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
              Portal del Pasante
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {isOperativo
                ? "Gestiona tus horas reglamentarias de Práctica Profesional, entrega tu informe final bajo las 14 Normas Institucionales y consulta los recursos oficiales."
                : "Prepárate con anticipación para tu 6.º año: explora las empresas conveniadas de Ciudad Guayana, descarga los manuales oficiales y conoce las 14 Normas del informe."}
            </p>
          </div>

          {isOperativo && placement ? (
            <div className="siga-glass-inner min-w-0 rounded-2xl border px-4 py-3 text-xs lg:max-w-sm">
              <p className="text-[10.5px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                Empresa asignada
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-foreground">
                {placement.company.businessName}
              </p>
              <p className="mt-0.5 text-muted-foreground">
                {INTERNSHIP_SECTOR_LABELS[placement.company.sector]} ·{" "}
                {placement.company.parishZone}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="rounded-full border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[10.5px] text-primary dark:border-sky-400/35 dark:text-sky-200"
                >
                  {INTERNSHIP_PLACEMENT_STATUS_LABELS[placement.status] ??
                    placement.status}
                </Badge>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {formatDateVe(placement.startDate)} –{" "}
                  {formatDateVe(placement.endDate)}
                </span>
              </div>
            </div>
          ) : null}
        </div>

        {/* Progreso 1440 h en 6.º año o Aviso limpio de Modo Preparación en 5.º año */}
        {isOperativo ? (
          <div className="mt-5 border-t border-border/60 pt-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Avance de horas reglamentarias
                </p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-foreground">
                  {hours.approvedHours} h{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    validadas de {hours.targetHours} h
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                {hours.pendingHours > 0 ? (
                  <span>{hours.pendingHours} h por validar</span>
                ) : null}
                <span>
                  {hours.remainingHours > 0
                    ? `Restan ${hours.remainingHours} h (~${hours.estimatedWeeksRemaining} sem.)`
                    : "Meta de 1440 h completada"}
                </span>
                <span className="font-semibold text-primary dark:text-sky-300">
                  {hours.approvedPercent}%
                </span>
              </div>
            </div>
            <Progress value={hours.approvedPercent} className="mt-2.5 h-2.5" />
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-primary/25 bg-primary/6 px-4 py-3.5 text-xs text-foreground/90 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Lock
                className="mt-0.5 size-4 shrink-0 text-primary dark:text-sky-300"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                El registro de bitácoras semanales (1440 h) y la carga de
                borradores del informe final se activan automáticamente al
                inscribirte en <strong>6.º Año</strong>. Mientras tanto, tienes
                acceso completo al directorio de empresas, formatos, guías y
                logotipos oficiales.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* ==================== PESTAÑAS DEL PORTAL ==================== */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as StudentInternshipTab)}
        className="space-y-5"
      >
        <TabsList className="siga-glass-surface flex h-auto w-full flex-wrap justify-start gap-1.5 rounded-2xl border p-1.5">
          <TabsTrigger
            value="practica"
            className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
          >
            <Clock3 className="size-3.5" aria-hidden="true" />
            <span>Mi Práctica</span>
            {!isOperativo ? (
              <Lock className="size-3 opacity-60" aria-hidden="true" />
            ) : null}
          </TabsTrigger>
          <TabsTrigger
            value="informe"
            className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
          >
            <FileCheck2 className="size-3.5" aria-hidden="true" />
            <span>Informe e IA</span>
            {!isOperativo ? (
              <Lock className="size-3 opacity-60" aria-hidden="true" />
            ) : null}
          </TabsTrigger>
          <TabsTrigger
            value="empresas"
            className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
          >
            <Building2 className="size-3.5" aria-hidden="true" />
            <span>Empresas ({data.companies.length})</span>
          </TabsTrigger>
          <TabsTrigger
            value="guias"
            className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
          >
            <BookOpen className="size-3.5" aria-hidden="true" />
            <span>Guías y Formatos</span>
          </TabsTrigger>
          <TabsTrigger
            value="marca"
            className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
          >
            <Palette className="size-3.5" aria-hidden="true" />
            <span>Logos y Marca</span>
          </TabsTrigger>
        </TabsList>

        {/* ==================== TAB 1: MI PRÁCTICA (BITÁCORA + EVALUACIONES) ==================== */}
        <TabsContent value="practica" className="space-y-5">
          {!isOperativo ? (
            <div className="siga-glass-surface rounded-[24px] border p-8">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Lock className="size-5" aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>Disponible a partir de 6.º Año</EmptyTitle>
                  <EmptyDescription>
                    En 5.º año puedes ir conociendo las empresas conveniadas y
                    descargando los formatos oficiales. Tu bitácora semanal de
                    1440 horas se habilitará al iniciar tu Práctica Profesional.
                  </EmptyDescription>
                </EmptyHeader>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-full"
                    onClick={() => setActiveTab("empresas")}
                  >
                    Explorar empresas
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setActiveTab("guias")}
                  >
                    Ver guías y formatos
                  </Button>
                </div>
              </Empty>
            </div>
          ) : !placement ? (
            <InternshipCompanyProposalCard
              companies={data.companies}
              proposals={data.companyProposals}
              studentMencionCode={student.mencionCode}
              onOpenDirectory={() => setActiveTab("empresas")}
              onOpenGuides={() => setActiveTab("guias")}
            />
          ) : (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="space-y-5">
                {/* Formulario de Bitácora Semanal */}
                <section className="siga-glass-surface rounded-[24px] border p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-foreground">
                        {editingWeekNumber !== null
                          ? `Editando bitácora · Semana #${editingWeekNumber}`
                          : "Registrar bitácora semanal"}
                      </h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Reporta las horas trabajadas y un resumen técnico de las
                        actividades ejecutadas para validación de tu tutor.
                      </p>
                    </div>
                    {editingWeekNumber !== null ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="rounded-full text-xs"
                        onClick={handleCancelEditLog}
                      >
                        Cancelar edición
                      </Button>
                    ) : null}
                  </div>

                  <form
                    onSubmit={handleSaveWeeklyLog}
                    className="mt-4 space-y-4"
                  >
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="week-number" className="text-xs">
                          Número de semana (1 a 45)
                        </Label>
                        <Input
                          id="week-number"
                          type="number"
                          min={1}
                          max={45}
                          required
                          value={weekNumber}
                          disabled={editingWeekNumber !== null || savingLog}
                          onChange={(e) =>
                            setWeekNumber(Number(e.target.value) || 1)
                          }
                          className="h-10 rounded-xl tabular-nums"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="hours-logged" className="text-xs">
                          Horas cumplidas esta semana (máx. 45 h)
                        </Label>
                        <Input
                          id="hours-logged"
                          type="number"
                          step="0.5"
                          min={1}
                          max={45}
                          required
                          value={hoursLogged}
                          disabled={savingLog}
                          onChange={(e) =>
                            setHoursLogged(Number(e.target.value) || 0)
                          }
                          className="h-10 rounded-xl tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="activities-summary" className="text-xs">
                        Resumen de actividades técnicas ejecutadas
                      </Label>
                      <Textarea
                        id="activities-summary"
                        rows={4}
                        required
                        minLength={20}
                        maxLength={2000}
                        disabled={savingLog}
                        value={activitiesSummary}
                        onChange={(e) => setActivitiesSummary(e.target.value)}
                        placeholder="Describe en tercera persona las tareas realizadas, herramientas empleadas y resultados logrados durante esta semana..."
                        className="rounded-xl text-sm"
                      />
                      <p className="text-right text-[11px] text-muted-foreground tabular-nums">
                        {activitiesSummary.trim().length} / 2000 caracteres
                      </p>
                    </div>

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        disabled={savingLog}
                        className="rounded-full px-5"
                      >
                        {savingLog ? (
                          <Loader2
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <ClipboardCheck
                            className="size-4"
                            aria-hidden="true"
                          />
                        )}
                        <span>
                          {editingWeekNumber !== null
                            ? "Actualizar semana"
                            : "Guardar bitácora semanal"}
                        </span>
                      </Button>
                    </div>
                  </form>
                </section>

                {/* Historial cronológico de semanas */}
                <section className="siga-glass-surface rounded-[24px] border p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-foreground">
                      Historial de semanas registradas ({weeklyLogs.length})
                    </h2>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      Total registrado: {hours.totalLoggedHours} h
                    </span>
                  </div>

                  {weeklyLogs.length === 0 ? (
                    <p className="mt-4 text-sm text-muted-foreground">
                      Aún no has registrado ninguna semana. Completa el
                      formulario superior para iniciar tu bitácora de pasantía.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {weeklyLogs.map((log) => (
                        <article
                          key={log.id}
                          className="siga-glass-inner rounded-2xl border p-4"
                        >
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
                                {log.tutorApproved
                                  ? "Validada por tutor"
                                  : "Pendiente de validación"}
                              </Badge>
                            </div>

                            {!log.tutorApproved ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 rounded-full px-2.5 text-xs"
                                onClick={() => handleEditWeeklyLog(log)}
                              >
                                <PencilLine
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                <span>Editar</span>
                              </Button>
                            ) : null}
                          </div>

                          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                            {log.activitiesSummary}
                          </p>

                          {log.tutorComment ? (
                            <p className="mt-2.5 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-foreground/90">
                              <span className="font-semibold">
                                Observación del tutor:{" "}
                              </span>
                              {log.tutorComment}
                            </p>
                          ) : null}
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Columna lateral: Tutores y Evaluaciones */}
              <aside className="space-y-5">
                <section className="siga-glass-surface rounded-[24px] border p-5">
                  <h2 className="text-sm font-semibold text-foreground">
                    Tutores y datos de asignación
                  </h2>
                  <div className="mt-3.5 space-y-3 text-xs">
                    <div className="siga-glass-inner rounded-xl border p-3">
                      <p className="text-[10.5px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                        Tutor Empresarial
                      </p>
                      <p className="mt-1 font-semibold text-foreground">
                        {placement.companyTutorName}
                      </p>
                      {placement.companyTutorEmail ? (
                        <p className="mt-0.5 truncate text-muted-foreground">
                          {placement.companyTutorEmail}
                        </p>
                      ) : null}
                    </div>

                    <div className="siga-glass-inner rounded-xl border p-3">
                      <p className="text-[10.5px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                        Tutor Académico (E.T.C.)
                      </p>
                      <p className="mt-1 font-semibold text-foreground">
                        {placement.academicTutorName}
                      </p>
                      {placement.academicTutorEmail ? (
                        <p className="mt-0.5 truncate text-muted-foreground">
                          {placement.academicTutorEmail}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2 text-muted-foreground">
                      <CalendarDays
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        Del {formatDateVe(placement.startDate)} al{" "}
                        {formatDateVe(placement.endDate)}
                      </span>
                    </div>
                  </div>
                </section>

                <section className="siga-glass-surface rounded-[24px] border p-5">
                  <div className="flex items-center gap-2">
                    <Award
                      className="size-4 text-primary dark:text-sky-300"
                      aria-hidden="true"
                    />
                    <h2 className="text-sm font-semibold text-foreground">
                      Evaluaciones registradas
                    </h2>
                  </div>

                  {evaluations.length === 0 ? (
                    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                      Aún no se han cargado calificaciones finales de tu tutor
                      empresarial ni de tu tutor académico.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {evaluations.map((ev) => (
                        <div
                          key={ev.id}
                          className="siga-glass-inner rounded-xl border p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                              <UserCheck
                                className="size-3.5 text-emerald-600 dark:text-emerald-400"
                                aria-hidden="true"
                              />
                              {ev.evaluatorType === "company_tutor"
                                ? "Tutor Empresarial"
                                : "Tutor Académico"}
                            </span>
                            <Badge
                              variant="outline"
                              className="rounded-full border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-300"
                            >
                              {ev.finalScore} / 20
                            </Badge>
                          </div>
                          {ev.observations ? (
                            <p className="mt-2 text-muted-foreground">
                              {ev.observations}
                            </p>
                          ) : null}
                          <p className="mt-1.5 text-[11px] text-muted-foreground">
                            Registrada el {formatDateVe(ev.submittedAt)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </aside>
            </div>
          )}
        </TabsContent>

        {/* ==================== TAB 2: INFORME FINAL Y REVISOR NORMATIVO IA ==================== */}
        <TabsContent value="informe" className="space-y-5">
          {!isOperativo ? (
            <div className="siga-glass-surface rounded-[24px] border p-8">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Lock className="size-5" aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>
                    Carga de informe y Revisor IA exclusivos de 6.º Año
                  </EmptyTitle>
                  <EmptyDescription>
                    Ya puedes ir estudiando las 14 Normas Oficiales y
                    descargando la Carátula y Portada Oficial en la pestaña de
                    Guías y Formatos.
                  </EmptyDescription>
                </EmptyHeader>
                <div className="mt-4 flex justify-center">
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-full"
                    onClick={() => setActiveTab("guias")}
                  >
                    Ir a Guías y Formatos
                  </Button>
                </div>
              </Empty>
            </div>
          ) : !placement ? (
            <div className="siga-glass-surface rounded-[24px] border p-8">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <FileText className="size-5" aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>Requiere asignación de pasantía activa</EmptyTitle>
                  <EmptyDescription>
                    Cuando la Coordinación de Pasantías active tu empresa
                    receptora podrás subir las versiones de tu informe final y
                    analizarlas con el Revisor Normativo IA.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Formulario de carga de borrador PDF */}
              <section className="siga-glass-surface rounded-[24px] border p-5 sm:p-6">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-foreground">
                      Cargar nueva versión del Informe Final (PDF)
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Sube tu borrador en formato PDF (máximo 25 MB). Cada carga
                      crea una versión segura visible solo para ti y tu tutor
                      académico.
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className="w-fit rounded-full border-primary/30 bg-primary/10 px-3 py-1 text-[11px] text-primary dark:border-sky-400/35 dark:text-sky-200"
                  >
                    Revisor IA hoy: {aiQuotaRemaining} / 10 disponibles
                  </Badge>
                </div>

                <form onSubmit={handleUploadReport} className="mt-4 space-y-4">
                  <div className="siga-glass-inner flex flex-col gap-3 rounded-2xl border border-dashed p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <Label
                        htmlFor="internship-report-pdf"
                        className="text-xs font-semibold text-foreground"
                      >
                        Archivo PDF del borrador
                      </Label>
                      <Input
                        ref={fileInputRef}
                        id="internship-report-pdf"
                        type="file"
                        accept="application/pdf,.pdf"
                        disabled={uploadingPdf}
                        onChange={(e) =>
                          setSelectedFile(e.target.files?.[0] ?? null)
                        }
                        className="mt-2 h-auto cursor-pointer border-0 bg-transparent p-0 text-xs file:mr-3 file:rounded-full file:border-0 file:bg-primary/12 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary"
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={!selectedFile || uploadingPdf}
                      className="shrink-0 rounded-full px-5"
                    >
                      {uploadingPdf ? (
                        <Loader2
                          className="size-4 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <FileUp className="size-4" aria-hidden="true" />
                      )}
                      <span>
                        {uploadingPdf ? "Subiendo PDF..." : "Subir versión"}
                      </span>
                    </Button>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={submitForReview}
                      disabled={uploadingPdf}
                      onChange={(e) => setSubmitForReview(e.target.checked)}
                      className="size-4 rounded border-border accent-primary"
                    />
                    <span>
                      Marcar esta versión como enviada formalmente al tutor
                      académico
                    </span>
                  </label>
                </form>
              </section>

              {/* Versiones cargadas + Botón Revisor Normativo IA */}
              <section className="siga-glass-surface rounded-[24px] border p-5 sm:p-6">
                <h2 className="text-base font-semibold text-foreground">
                  Historial de versiones del informe ({reports.length})
                </h2>

                {reports.length === 0 ? (
                  <p className="mt-3 text-sm text-muted-foreground">
                    Aún no has cargado ninguna versión del informe final. Cuando
                    subas tu primer borrador PDF podrás evaluarlo aquí contra
                    las 14 Normas Institucionales.
                  </p>
                ) : (
                  <div className="mt-4 space-y-4">
                    {reports.map((report) => {
                      const activeReview =
                        localReviews[report.id] ?? report.aiNormativeReview;
                      const isReviewing = reviewingReportId === report.id;

                      return (
                        <article
                          key={report.id}
                          className="siga-glass-inner rounded-2xl border p-4"
                        >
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
                                    getReportStatusBadgeClass(
                                      report.academicStatus
                                    )
                                  )}
                                >
                                  {INTERNSHIP_REPORT_STATUS_LABELS[
                                    report.academicStatus
                                  ] ?? report.academicStatus}
                                </Badge>
                              </div>
                              <p className="mt-1 text-xs text-muted-foreground">
                                Cargado el {formatDateVe(report.createdAt)}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                asChild
                                size="sm"
                                variant="outline"
                                className="rounded-full"
                              >
                                <a
                                  href={`/api/pasantias/informe/${report.id}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <Download
                                    className="size-3.5"
                                    aria-hidden="true"
                                  />
                                  <span>Ver PDF</span>
                                </a>
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                className="rounded-full"
                                disabled={
                                  reviewingReportId !== null ||
                                  aiQuotaRemaining <= 0
                                }
                                onClick={() => handleRunNormativeAi(report)}
                              >
                                {isReviewing ? (
                                  <Loader2
                                    className="size-3.5 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Sparkles
                                    className="size-3.5"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>
                                  {isReviewing
                                    ? "Analizando normas..."
                                    : activeReview
                                      ? "Re-analizar con IA"
                                      : "Analizar con Revisor IA"}
                                </span>
                              </Button>
                            </div>
                          </div>

                          {report.tutorFeedback ? (
                            <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/8 px-3.5 py-2.5 text-xs text-foreground">
                              <p className="font-semibold text-amber-800 dark:text-amber-300">
                                Dictamen de tu tutor académico
                              </p>
                              <p className="mt-1 leading-relaxed">
                                {report.tutorFeedback}
                              </p>
                            </div>
                          ) : null}

                          {activeReview ? (
                            <NormativeReviewPanel review={activeReview} />
                          ) : null}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </TabsContent>

        {/* ==================== TAB 3: DIRECTORIO DE EMPRESAS ==================== */}
        <TabsContent value="empresas">
          <InternshipCompaniesDirectoryTab
            companies={data.companies}
            studentMencionCode={student.mencionCode}
          />
        </TabsContent>

        {/* ==================== TAB 4: GUÍAS, MANUALES Y FORMATOS ==================== */}
        <TabsContent value="guias">
          <InternshipGuidesAndFormatsTab data={data} />
        </TabsContent>

        {/* ==================== TAB 5: LOGOS Y LINEAMIENTOS DE MARCA ==================== */}
        <TabsContent value="marca">
          <InternshipBrandGuidelinesTab brandAssets={data.brandAssets} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
