"use client";

import * as React from "react";
import {
  AlertTriangle,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HeartHandshake,
  Layers,
  Loader2,
  Search,
  ShieldAlert,
  TrendingDown,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { CountUp } from "@/components/dashboard/AppPrimitives";
import { ROLE_LABELS } from "@/components/dashboard/DashboardSidebar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  exportCdceMatrixCsv,
  exportFilterSubjectsCsv,
} from "@/features/analitica/export-cdce";
import type {
  AnalyticsBiOverview,
  CdceMatrixRow,
  StudentRiskAlertItem,
  TeacherSlaItem,
} from "@/features/analitica/schemas";
import { referStudentToOrientationAction } from "@/features/orientacion/actions";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";

type AnaliticaTabKey = "sla" | "materias" | "riesgo" | "cdce";
type ChartMetricKey = "attendance" | "grade" | "students";
type RingModeKey = "sla" | "passing";

const PLAN_STATUS_LABELS: Record<string, string> = {
  published: "Publicado",
  locked: "Cerrado",
  draft: "Borrador",
  missing: "Sin plan",
};

const MOMENTO_STATUS_LABELS: Record<string, string> = {
  open: "Carga abierta",
  locked: "Bloqueado",
  closed: "Cerrado",
  scheduled: "Programado",
};

function formatHoursLabel(hours: number | null): string {
  if (hours === null || Number.isNaN(hours)) return "—";
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  if (hours < 48) return `${hours.toFixed(1)} h`;
  return `${(hours / 24).toFixed(1)} días`;
}

export interface AnaliticaDashboardViewProps {
  profile: DashboardUserProfile;
  initialData: AnalyticsBiOverview | null;
  initialError?: string | null;
  todayIso: string;
  greeting: string;
}

export function AnaliticaDashboardView({
  profile,
  initialData,
  initialError = null,
}: AnaliticaDashboardViewProps) {
  const isOrientationOnly = profile.primaryRole === "orientacion";
  const isPasantiasRole = profile.primaryRole === "coordinador_pasantias";
  const lockedComponent =
    profile.primaryRole === "coordinador_formacion_general"
      ? "formacion_general"
      : profile.primaryRole === "coordinador_formacion_cientifica"
        ? "formacion_cientifica_tecnologica"
        : null;

  const [data, setData] = React.useState<AnalyticsBiOverview | null>(initialData);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(initialError);
  const [activeTab, setActiveTab] = React.useState<AnaliticaTabKey>(
    isOrientationOnly ? "riesgo" : "sla"
  );
  const [selectedSchoolYearId, setSelectedSchoolYearId] = React.useState<string>(
    initialData?.activeSchoolYear?.id ?? ""
  );
  const [selectedMomento, setSelectedMomento] = React.useState<string>(
    initialData?.activeMomento ? String(initialData.activeMomento.momentNumber) : "1"
  );
  const [mencionFilter, setMencionFilter] = React.useState<string>("all");
  const [componentFilter, setComponentFilter] = React.useState<string>(
    lockedComponent ?? "all"
  );
  const [gradeYearFilter, setGradeYearFilter] = React.useState<string>(
    isPasantiasRole ? "6" : "all"
  );
  const [slaStatusFilter, setSlaStatusFilter] = React.useState<
    "all" | TeacherSlaItem["slaStatus"]
  >("all");
  const [riskFilter, setRiskFilter] = React.useState<"all" | "high" | "medium">(
    "all"
  );
  const [searchQuery, setSearchQuery] = React.useState("");
  const [chartMetric, setChartMetric] =
    React.useState<ChartMetricKey>("attendance");
  const [ringMode, setRingMode] = React.useState<RingModeKey>("sla");
  const [hoveredBarIndex, setHoveredBarIndex] = React.useState<number | null>(
    null
  );
  const [loadingFilter, setLoadingFilter] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);

  // Derivación a Orientación desde Alerta Temprana
  const [referModalStudent, setReferModalStudent] =
    React.useState<StudentRiskAlertItem | null>(null);
  const [referReason, setReferReason] = React.useState("");
  const [referringBusy, setReferringBusy] = React.useState(false);
  const referLockRef = React.useRef(false);

  const openReferModal = React.useCallback((st: StudentRiskAlertItem) => {
    const parts: string[] = [];
    if (st.absenceRatePct >= 15) {
      parts.push(`inasistencia del ${st.absenceRatePct}%`);
    }
    if (st.failedSubjects > 0) {
      parts.push(`${st.failedSubjects} asignatura(s) reprobada(s)`);
    }
    if (st.pendingCount > 0) {
      parts.push(`${st.pendingCount} materia(s) pendiente(s)`);
    }
    if (st.avgGrade !== null) {
      parts.push(`promedio actual de ${st.avgGrade} pts`);
    }
    const detail =
      parts.length > 0 ? parts.join(", ") : "indicadores académicos prioritarios";
    setReferReason(
      `Alerta temprana en ${st.gradeYear}.º "${st.sectionLetter}" (${st.mencionName}): ${detail}. Se solicita evaluación y acompañamiento psicopedagógico.`
    );
    setReferModalStudent(st);
  }, []);

  const handleSubmitReferral = React.useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!referModalStudent || referLockRef.current) return;
      referLockRef.current = true;
      setReferringBusy(true);
      try {
        const res = await referStudentToOrientationAction({
          studentUserId: referModalStudent.studentUserId,
          riskLevel: referModalStudent.riskLevel,
          reason: referReason,
          source: "analitica_bi",
        });
        if (!res.ok) {
          toast.error(res.message);
          return;
        }
        toast.success(
          res.data?.alreadyPending
            ? "Este estudiante ya tiene una derivación pendiente en Orientación."
            : "Estudiante derivado al Departamento de Orientación."
        );
        setReferModalStudent(null);
      } finally {
        setReferringBusy(false);
        referLockRef.current = false;
      }
    },
    [referModalStudent, referReason]
  );

  const handleFilterChange = React.useCallback(
    async (
      nextSchoolYearId: string,
      nextMomento: string,
      nextComponent = componentFilter,
      nextGradeYear = gradeYearFilter
    ) => {
      setSelectedSchoolYearId(nextSchoolYearId);
      setSelectedMomento(nextMomento);
      setComponentFilter(nextComponent);
      setGradeYearFilter(nextGradeYear);
      setLoadingFilter(true);
      setErrorMsg(null);

      try {
        const params = new URLSearchParams();
        if (nextSchoolYearId) params.set("schoolYearId", nextSchoolYearId);
        if (nextMomento) params.set("momentoNumber", nextMomento);
        if (nextComponent && nextComponent !== "all") {
          params.set("curriculumComponent", nextComponent);
        }
        if (nextGradeYear && nextGradeYear !== "all") {
          params.set("gradeYear", nextGradeYear);
        }

        const res = await fetch(`/api/analitica/overview?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const body = await res.json();
        if (!res.ok) {
          setErrorMsg(
            body?.error ?? "No se pudieron actualizar los indicadores."
          );
          return;
        }
        setData(body as AnalyticsBiOverview);
      } catch {
        setErrorMsg("No fue posible actualizar los datos en este momento.");
      } finally {
        setLoadingFilter(false);
      }
    },
    [componentFilter, gradeYearFilter]
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredTeacherSla = React.useMemo(() => {
    if (!data) return [];
    return data.teacherSla.filter((item) => {
      if (mencionFilter !== "all" && item.mencionId !== mencionFilter) {
        return false;
      }
      if (slaStatusFilter !== "all" && item.slaStatus !== slaStatusFilter) {
        return false;
      }
      if (normalizedSearch) {
        const hay = `${item.teacherName} ${item.subjectName} ${item.mencionName} ${item.gradeYear} ${item.sectionLetter}`.toLowerCase();
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [data, mencionFilter, slaStatusFilter, normalizedSearch]);

  const filteredSaturation = React.useMemo(() => {
    if (!data) return [];
    return data.sectionSaturation.filter(
      (item) => mencionFilter === "all" || item.mencionId === mencionFilter
    );
  }, [data, mencionFilter]);

  const filteredSubjects = React.useMemo(() => {
    if (!data) return [];
    return data.filterSubjects.filter((item) => {
      if (mencionFilter !== "all" && item.mencionId !== mencionFilter) {
        return false;
      }
      if (normalizedSearch) {
        const hay = `${item.subjectName} ${item.subjectCode} ${item.mencionName}`.toLowerCase();
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [data, mencionFilter, normalizedSearch]);

  const filteredRiskAlerts = React.useMemo(() => {
    if (!data) return [];
    return data.riskAlerts.filter((item) => {
      if (mencionFilter !== "all" && item.mencionId !== mencionFilter) {
        return false;
      }
      if (riskFilter !== "all" && item.riskLevel !== riskFilter) {
        return false;
      }
      if (normalizedSearch) {
        const hay = `${item.fullName} ${item.mencionName} ${item.gradeYear} ${item.sectionLetter}`.toLowerCase();
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [data, mencionFilter, riskFilter, normalizedSearch]);

  const filteredCdce = React.useMemo(() => {
    if (!data) return [];
    return data.cdceMatrix.filter(
      (item) => mencionFilter === "all" || item.mencionId === mencionFilter
    );
  }, [data, mencionFilter]);

  // Métricas para el gráfico interactivo de anillo (SLA docente)
  const slaBreakdown = React.useMemo(() => {
    const base = (data?.teacherSla ?? []).filter(
      (item) => mencionFilter === "all" || item.mencionId === mencionFilter
    );
    const total = base.length;
    const onTrack = base.filter((i) => i.slaStatus === "on_track").length;
    const warning = base.filter((i) => i.slaStatus === "warning").length;
    const critical = base.filter((i) => i.slaStatus === "critical").length;
    return { total, onTrack, warning, critical };
  }, [data?.teacherSla, mencionFilter]);

  // Datos para el gráfico de barras interactivo por Año / Mención (incluye todas las menciones: ADU, TEL, TUR)
  const chartBars = React.useMemo(() => {
    const maxStudents = Math.max(
      1,
      ...filteredCdce.map((r) => r.activeStudents)
    );
    return filteredCdce.map((row: CdceMatrixRow) => {
      let value = 0;
      let display = "—";
      let max = 100;
      if (chartMetric === "attendance") {
        value = row.attendancePct ?? 0;
        display = row.attendancePct !== null ? `${row.attendancePct.toFixed(0)}%` : "—";
        max = 100;
      } else if (chartMetric === "grade") {
        value = row.avgGrade ?? 0;
        display = row.avgGrade !== null ? `${row.avgGrade.toFixed(1)}` : "—";
        max = 20;
      } else {
        value = row.activeStudents;
        display = `${row.activeStudents}`;
        max = maxStudents;
      }
      return {
        row,
        shortLabel: `${row.gradeYear}.º${row.mencionCode.slice(0, 2)}`,
        value,
        display,
        pct: Math.min(100, Math.max(value > 0 ? 8 : 0, (value / max) * 100)),
      };
    });
  }, [filteredCdce, chartMetric]);

  const cdceTotals = React.useMemo(() => {
    return filteredCdce.reduce(
      (acc, r) => ({
        sections: acc.sections + r.totalSections,
        active: acc.active + r.activeStudents,
        pre: acc.pre + r.preEnrolledStudents,
        withdrawn: acc.withdrawn + r.withdrawnStudents,
        promoted: acc.promoted + r.promotedStudents,
      }),
      { sections: 0, active: 0, pre: 0, withdrawn: 0, promoted: 0 }
    );
  }, [filteredCdce]);

  const handleExportPdf = React.useCallback(async () => {
    if (!data || exportingPdf) return;
    setExportingPdf(true);
    try {
      const { downloadCdceReportPdf } = await import(
        "@/components/pdf/CdceReportPdfDocument"
      );
      await downloadCdceReportPdf(data, filteredCdce);
      toast.success("Reporte estadístico CDCE descargado en PDF.");
    } catch {
      toast.error("No se pudo generar el reporte PDF en este momento.");
    } finally {
      setExportingPdf(false);
    }
  }, [data, exportingPdf, filteredCdce]);

  const handleExportCsv = React.useCallback(() => {
    if (!data) return;
    exportCdceMatrixCsv(
      filteredCdce,
      data.activeSchoolYear?.name ?? "Periodo_Vigente"
    );
    toast.success(
      "Matriz estadística CDCE exportada en formato compatible con Excel."
    );
  }, [data, filteredCdce]);

  if (errorMsg && !data) {
    return (
      <div className="mx-auto max-w-4xl py-10">
        <div className="siga-surface rounded-[20px] border p-8 text-center">
          <ShieldAlert className="mx-auto mb-3 size-10 text-amber-500" />
          <h1 className="text-xl font-semibold text-foreground">
            Centro de Analítica no disponible
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">{errorMsg}</p>
        </div>
      </div>
    );
  }

  const summary = data?.summary;
  const secSla = data?.secretariatSla;
  const activeBar =
    hoveredBarIndex !== null ? chartBars[hoveredBarIndex] ?? null : null;

  const passingPct = summary?.passingRatePct ?? 0;
  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const onTrackPct =
    slaBreakdown.total > 0
      ? Math.round((slaBreakdown.onTrack / slaBreakdown.total) * 100)
      : 0;
  const ringPct = ringMode === "passing" ? passingPct : onTrackPct;
  const ringOffset = ringCirc - (ringCirc * Math.min(100, ringPct)) / 100;

  return (
    <div className="font-hero flex flex-col gap-5 pb-10">
      {/* 1. Barra de Comando BI (sin saludo ni calendario de inicio) */}
      <header className="siga-surface flex flex-col gap-4 rounded-[26px] border p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/12 px-2.5 py-0.5 text-[11px] font-medium text-primary dark:text-[#7dd3fc]">
              <BarChart3 className="size-3.5" aria-hidden="true" />
              <span>{ROLE_LABELS[profile.primaryRole]}</span>
            </span>
            {data?.activeMomento && (
              <span className="siga-pill inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                {data.activeMomento.name} ·{" "}
                {MOMENTO_STATUS_LABELS[data.activeMomento.status] ??
                  data.activeMomento.status}
              </span>
            )}
          </div>
          <h1 className="text-xl font-medium tracking-tight text-foreground sm:text-2xl">
            Centro de Analítica Institucional
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data && data.schoolYears.length > 0 && (
            <select
              aria-label="Seleccionar año escolar"
              value={selectedSchoolYearId}
              onChange={(e) =>
                handleFilterChange(e.target.value, selectedMomento)
              }
              disabled={loadingFilter}
              className="siga-subsurface h-9 rounded-xl border px-3 text-xs font-medium text-foreground outline-none focus:border-primary"
            >
              {data.schoolYears.map((sy) => (
                <option key={sy.id} value={sy.id}>
                  {sy.name}
                  {sy.isCurrent ? " (Vigente)" : ""}
                </option>
              ))}
            </select>
          )}

          {/* Selector segmentado de Momento */}
          <div
            role="group"
            aria-label="Seleccionar momento pedagógico"
            className="siga-subsurface inline-flex h-9 items-center rounded-xl border p-0.5"
          >
            {(["1", "2", "3"] as const).map((mNum) => (
              <button
                key={mNum}
                type="button"
                disabled={loadingFilter}
                onClick={() => handleFilterChange(selectedSchoolYearId, mNum)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-medium transition",
                  selectedMomento === mNum
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {mNum}.º M
              </button>
            ))}
          </div>

          {data && data.menciones.length > 1 && (
            <select
              aria-label="Filtrar por mención técnica"
              value={mencionFilter}
              onChange={(e) => setMencionFilter(e.target.value)}
              className="siga-subsurface h-9 rounded-xl border px-3 text-xs font-medium text-foreground outline-none focus:border-primary"
            >
              <option value="all">Todas las menciones</option>
              {data.menciones.map((mItem) => (
                <option key={mItem.id} value={mItem.id}>
                  {mItem.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filtrar por componente curricular"
            value={componentFilter}
            disabled={loadingFilter || Boolean(lockedComponent) || isOrientationOnly}
            onChange={(e) =>
              handleFilterChange(
                selectedSchoolYearId,
                selectedMomento,
                e.target.value,
                gradeYearFilter
              )
            }
            className="siga-subsurface h-9 rounded-xl border px-3 text-xs font-medium text-foreground outline-none focus:border-primary disabled:opacity-60"
          >
            <option value="all">Todos los componentes</option>
            <option value="formacion_general">Formación General</option>
            <option value="formacion_cientifica_tecnologica">
              Formación Científica y Tecnológica
            </option>
            <option value="practica_vocacional_profesional">
              Práctica Vocacional y Profesional
            </option>
          </select>

          <select
            aria-label="Filtrar por año de estudio"
            value={gradeYearFilter}
            disabled={loadingFilter || isPasantiasRole}
            onChange={(e) =>
              handleFilterChange(
                selectedSchoolYearId,
                selectedMomento,
                componentFilter,
                e.target.value
              )
            }
            className="siga-subsurface h-9 rounded-xl border px-3 text-xs font-medium text-foreground outline-none focus:border-primary disabled:opacity-60"
          >
            <option value="all">Todos los años (1.º–6.º)</option>
            {[1, 2, 3, 4, 5, 6].map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}.º Año
              </option>
            ))}
          </select>

          {!isOrientationOnly && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={!data || filteredCdce.length === 0}
                className="siga-subsurface inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium text-foreground transition hover:bg-muted/50 disabled:opacity-50"
              >
                <FileSpreadsheet className="size-3.5 text-emerald-500" />
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                disabled={!data || exportingPdf}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-medium text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:opacity-50"
              >
                {exportingPdf ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Download className="size-3.5" />
                )}
                <span>PDF CDCE</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* 2. Tira Compacta de Indicadores */}
      <section
        aria-label="Indicadores clave"
        className="grid grid-cols-2 gap-3.5 lg:grid-cols-4"
      >
        <div className="siga-surface flex items-center justify-between rounded-2xl border px-4 py-3.5">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Matrícula activa
            </p>
            <p className="font-kpi-num mt-1 text-2xl font-light text-foreground">
              <CountUp value={summary?.activeStudents ?? 0} />
            </p>
            <p className="text-[11px] text-muted-foreground">
              {summary?.totalSections ?? 0} secciones
            </p>
          </div>
          <span className="siga-subsurface flex size-10 items-center justify-center rounded-xl border text-primary dark:text-[#7dd3fc]">
            <Users className="size-4" />
          </span>
        </div>

        <div className="siga-surface flex items-center justify-between rounded-2xl border px-4 py-3.5">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Asistencia en aula
            </p>
            <p className="font-kpi-num mt-1 text-2xl font-light text-foreground">
              {summary?.attendanceRatePct !== null &&
              summary?.attendanceRatePct !== undefined ? (
                <CountUp value={summary.attendanceRatePct} suffix="%" decimals />
              ) : (
                "—"
              )}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Promedio institucional
            </p>
          </div>
          <span className="siga-subsurface flex size-10 items-center justify-center rounded-xl border text-emerald-500">
            <CheckCircle2 className="size-4" />
          </span>
        </div>

        <div className="siga-surface flex items-center justify-between rounded-2xl border px-4 py-3.5">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Índice de aprobación
            </p>
            <p className="font-kpi-num mt-1 text-2xl font-light text-foreground">
              {summary?.passingRatePct !== null &&
              summary?.passingRatePct !== undefined ? (
                <CountUp value={summary.passingRatePct} suffix="%" decimals />
              ) : (
                "—"
              )}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {summary?.totalAssignments ?? 0} cátedras activas
            </p>
          </div>
          <span className="siga-subsurface flex size-10 items-center justify-center rounded-xl border text-sky-500">
            <GraduationCap className="size-4" />
          </span>
        </div>

        <div className="siga-surface flex items-center justify-between rounded-2xl border px-4 py-3.5">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Trámites pendientes
            </p>
            <p className="font-kpi-num mt-1 text-2xl font-light text-foreground">
              <CountUp value={summary?.pendingRequests ?? 0} />
            </p>
            <p className="text-[11px] text-muted-foreground">
              {secSla?.officialDocumentsIssued ?? 0} documentos QR emitidos
            </p>
          </div>
          <span className="siga-subsurface flex size-10 items-center justify-center rounded-xl border text-amber-500">
            <Clock className="size-4" />
          </span>
        </div>
      </section>

      {/* 3. Pulso Visual Interactivo (Gráfico de Barras + Anillo de Salud) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Gráfico Interactivo por Año / Mención */}
        <section
          aria-label="Comparativa interactiva por año y mención"
          className="siga-surface flex flex-col justify-between rounded-[26px] border p-5 sm:p-6 lg:col-span-7"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-medium text-foreground">
                Desempeño por Año y Mención
              </h2>
              <p className="text-xs text-muted-foreground">
                Pasa el cursor sobre cada columna o haz clic para filtrar la mención.
              </p>
            </div>

            <div className="siga-subsurface inline-flex rounded-xl border p-0.5">
              {(
                [
                  { id: "attendance", label: "Asistencia" },
                  { id: "grade", label: "Promedio" },
                  { id: "students", label: "Matrícula" },
                ] as const
              ).map((mOpt) => (
                <button
                  key={mOpt.id}
                  type="button"
                  onClick={() => setChartMetric(mOpt.id)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-[11px] font-medium transition",
                    chartMetric === mOpt.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {mOpt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tooltip vivo / detalle seleccionado */}
          <div className="siga-subsurface mt-4 flex min-h-[42px] items-center justify-between rounded-xl border px-3.5 py-2 text-xs">
            {activeBar ? (
              <>
                <span className="font-medium text-foreground">
                  {activeBar.row.gradeYear}.º Año · {activeBar.row.mencionName}
                </span>
                <div className="flex items-center gap-3 text-muted-foreground">
                  <span>
                    Activos:{" "}
                    <strong className="text-foreground">
                      {activeBar.row.activeStudents}
                    </strong>
                  </span>
                  <span>
                    Asist.:{" "}
                    <strong className="text-foreground">
                      {activeBar.row.attendancePct !== null
                        ? `${activeBar.row.attendancePct}%`
                        : "—"}
                    </strong>
                  </span>
                  <span>
                    Prom.:{" "}
                    <strong className="text-primary dark:text-[#7dd3fc]">
                      {activeBar.row.avgGrade !== null
                        ? `${activeBar.row.avgGrade} pts`
                        : "—"}
                    </strong>
                  </span>
                </div>
              </>
            ) : (
              <span className="text-muted-foreground">
                {chartBars.length > 0
                  ? `Mostrando ${chartBars.length} grupo(s) académico(s) · Haz clic en una barra para aislar su mención`
                  : "No hay datos académicos consolidados para graficar en este corte."}
              </span>
            )}
          </div>

          {/* Barras interactivas (todas las menciones: ADU, TEL, TUR) */}
          {chartBars.length > 0 && (
            <div
              className="mt-5 flex h-44 items-end gap-1.5 overflow-x-auto pb-1 sm:gap-2"
              onMouseLeave={() => setHoveredBarIndex(null)}
            >
              {chartBars.map((bar, idx) => {
                const isSelectedMencion =
                  mencionFilter === bar.row.mencionId;
                const isHovered = hoveredBarIndex === idx;
                return (
                  <button
                    key={`${bar.row.mencionId}-${bar.row.gradeYear}`}
                    type="button"
                    onMouseEnter={() => setHoveredBarIndex(idx)}
                    onFocus={() => setHoveredBarIndex(idx)}
                    onClick={() =>
                      setMencionFilter((prev) =>
                        prev === bar.row.mencionId ? "all" : bar.row.mencionId
                      )
                    }
                    className="group flex h-full min-w-[26px] flex-1 flex-col items-center justify-end gap-1.5 outline-none"
                  >
                    <span
                      className={cn(
                        "text-[10px] font-semibold tabular-nums transition-opacity",
                        isHovered || isSelectedMencion
                          ? "text-primary opacity-100 dark:text-[#7dd3fc]"
                          : "text-muted-foreground opacity-80"
                      )}
                    >
                      {bar.display}
                    </span>
                    <div className="relative flex h-32 w-full items-end justify-center overflow-hidden rounded-t-xl bg-muted/35">
                      <div
                        className={cn(
                          "w-full rounded-t-xl transition-all duration-300",
                          isSelectedMencion || isHovered
                            ? "bg-primary shadow-sm"
                            : "bg-primary/55 group-hover:bg-primary/85"
                        )}
                        style={{ height: `${bar.pct}%` }}
                      />
                    </div>
                    <span className="truncate text-[10px] font-medium text-muted-foreground group-hover:text-foreground">
                      {bar.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Anillo de Cumplimiento / Aprobación */}
        <section
          aria-label="Termómetro de cumplimiento"
          className="siga-surface flex flex-col justify-between gap-4 rounded-[26px] border p-5 sm:p-6 lg:col-span-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-medium text-foreground">
                Salud Operativa y Académica
              </h2>
              <p className="text-xs text-muted-foreground">
                Pulsa un estado para filtrar el detalle.
              </p>
            </div>

            <div className="siga-subsurface inline-flex shrink-0 rounded-xl border p-0.5">
              <button
                type="button"
                onClick={() => setRingMode("sla")}
                className={cn(
                  "whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium transition",
                  ringMode === "sla"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Carga SLA
              </button>
              <button
                type="button"
                onClick={() => setRingMode("passing")}
                className={cn(
                  "whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium transition",
                  ringMode === "passing"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Aprobación
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center gap-5 sm:flex-row">
            {/* SVG Donut Ring (Multi-segmento técnico) */}
            <div className="relative flex size-32 shrink-0 items-center justify-center">
              <svg viewBox="0 0 112 112" className="size-full -rotate-90">
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  className="text-slate-300/40 dark:text-white/10"
                />
                {ringMode === "passing" ? (
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    className="text-primary transition-all duration-500"
                  />
                ) : (
                  (() => {
                    const total = Math.max(1, slaBreakdown.total);
                    const okLen = (slaBreakdown.onTrack / total) * ringCirc;
                    const warnLen = (slaBreakdown.warning / total) * ringCirc;
                    const critLen = (slaBreakdown.critical / total) * ringCirc;
                    return (
                      <>
                        {slaBreakdown.critical > 0 && (
                          <circle
                            cx="56"
                            cy="56"
                            r={ringRadius}
                            fill="none"
                            stroke="#f43f5e"
                            strokeWidth="10"
                            strokeDasharray={`${critLen} ${ringCirc}`}
                            strokeDashoffset={-(okLen + warnLen)}
                            className="transition-all duration-500"
                          />
                        )}
                        {slaBreakdown.warning > 0 && (
                          <circle
                            cx="56"
                            cy="56"
                            r={ringRadius}
                            fill="none"
                            stroke="#f59e0b"
                            strokeWidth="10"
                            strokeDasharray={`${warnLen} ${ringCirc}`}
                            strokeDashoffset={-okLen}
                            className="transition-all duration-500"
                          />
                        )}
                        {slaBreakdown.onTrack > 0 && (
                          <circle
                            cx="56"
                            cy="56"
                            r={ringRadius}
                            fill="none"
                            stroke="#10b981"
                            strokeWidth="10"
                            strokeDasharray={`${okLen} ${ringCirc}`}
                            strokeDashoffset={0}
                            className="transition-all duration-500"
                          />
                        )}
                      </>
                    );
                  })()
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-kpi-num text-2xl font-light text-foreground">
                  {ringPct}%
                </span>
                <span className="text-[10px] font-medium text-muted-foreground">
                  {ringMode === "sla" ? "Al día" : "Aprobado"}
                </span>
              </div>
            </div>

            {/* Leyenda interactiva */}
            <div className="w-full space-y-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("sla");
                  setSlaStatusFilter("on_track");
                }}
                className="siga-subsurface flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs transition hover:border-emerald-500/40"
              >
                <span className="flex items-center gap-2 text-foreground">
                  <span className="size-2 rounded-full bg-emerald-500" />
                  Cátedras al día
                </span>
                <span className="font-semibold tabular-nums text-foreground">
                  {slaBreakdown.onTrack}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("sla");
                  setSlaStatusFilter("warning");
                }}
                className="siga-subsurface flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs transition hover:border-amber-500/40"
              >
                <span className="flex items-center gap-2 text-foreground">
                  <span className="size-2 rounded-full bg-amber-500" />
                  En progreso
                </span>
                <span className="font-semibold tabular-nums text-foreground">
                  {slaBreakdown.warning}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("sla");
                  setSlaStatusFilter("critical");
                }}
                className="siga-subsurface flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs transition hover:border-rose-500/40"
              >
                <span className="flex items-center gap-2 text-foreground">
                  <span className="size-2 rounded-full bg-rose-500" />
                  Con atraso
                </span>
                <span className="font-semibold tabular-nums text-foreground">
                  {slaBreakdown.critical}
                </span>
              </button>
            </div>
          </div>

          {/* Tira técnica inferior de cobertura */}
          <div className="siga-subsurface grid grid-cols-3 divide-x divide-border/50 rounded-2xl border py-2.5 text-center">
            <div className="px-2">
              <span className="block text-[10px] text-muted-foreground">
                Cátedras
              </span>
              <span className="text-xs font-semibold tabular-nums text-foreground">
                {slaBreakdown.total}
              </span>
            </div>
            <div className="px-2">
              <span className="block text-[10px] text-muted-foreground">
                Docs QR
              </span>
              <span className="text-xs font-semibold tabular-nums text-foreground">
                {secSla?.officialDocumentsIssued ?? 0}
              </span>
            </div>
            <div className="px-2">
              <span className="block text-[10px] text-muted-foreground">
                Resp. media
              </span>
              <span className="text-xs font-semibold tabular-nums text-foreground">
                {formatHoursLabel(secSla?.avgResolutionHours ?? null)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* 4. Barra de Pestañas + Buscador en Vivo */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(isOrientationOnly
            ? ([
                {
                  key: "riesgo",
                  label: `Alerta Temprana (${filteredRiskAlerts.length})`,
                  icon: AlertTriangle,
                },
              ] as const)
            : ([
                {
                  key: "sla",
                  label: "Radar SLA",
                  icon: Layers,
                },
                {
                  key: "materias",
                  label: `Materias Filtro (${filteredSubjects.length})`,
                  icon: TrendingDown,
                },
                {
                  key: "riesgo",
                  label: `Alerta Temprana (${filteredRiskAlerts.length})`,
                  icon: AlertTriangle,
                },
                {
                  key: "cdce",
                  label: "Matrices CDCE",
                  icon: FileText,
                },
              ] as const)
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition",
                  isActive
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "siga-pill text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          {loadingFilter && (
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
          )}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar docente, materia o alumno..."
            className="siga-subsurface h-9 w-full rounded-full border pr-3 pl-8 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
          />
        </div>
      </div>

      {/* TAB 1: RADAR SLA */}
      {activeTab === "sla" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="siga-surface rounded-[26px] border p-5 sm:p-6 lg:col-span-5">
              <h2 className="text-base font-medium text-foreground">
                Tiempos de Secretaría
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Flujo de atención de solicitudes y constancias oficiales.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="siga-subsurface rounded-2xl border p-3.5">
                  <span className="text-[11px] text-muted-foreground">
                    Pendientes / Revisión
                  </span>
                  <div className="font-kpi-num mt-1 text-2xl font-light text-amber-500">
                    {(secSla?.pendingCount ?? 0) + (secSla?.inReviewCount ?? 0)}
                  </div>
                </div>
                <div className="siga-subsurface rounded-2xl border p-3.5">
                  <span className="text-[11px] text-muted-foreground">
                    Emitidos / Entregados
                  </span>
                  <div className="font-kpi-num mt-1 text-2xl font-light text-emerald-500">
                    {(secSla?.approvedCount ?? 0) + (secSla?.deliveredCount ?? 0)}
                  </div>
                </div>
                <div className="siga-subsurface rounded-2xl border p-3.5">
                  <span className="text-[11px] text-muted-foreground">
                    Respuesta media
                  </span>
                  <div className="font-kpi-num mt-1 text-xl font-light text-foreground">
                    {formatHoursLabel(secSla?.avgResolutionHours ?? null)}
                  </div>
                </div>
                <div className="siga-subsurface rounded-2xl border p-3.5">
                  <span className="text-[11px] text-muted-foreground">
                    Espera más antigua
                  </span>
                  <div className="font-kpi-num mt-1 text-xl font-light text-foreground">
                    {formatHoursLabel(secSla?.oldestPendingHours ?? null)}
                  </div>
                </div>
              </div>
            </div>

            <div className="siga-surface rounded-[26px] border p-5 sm:p-6 lg:col-span-7">
              <h2 className="text-base font-medium text-foreground">
                Ocupación de Secciones
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Capacidad instalada vs matrícula inscrita y por validar.
              </p>

              {filteredSaturation.length === 0 ? (
                <div className="siga-subsurface mt-4 rounded-2xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                  No hay secciones registradas para el período seleccionado.
                </div>
              ) : (
                <div className="mt-4 max-h-56 space-y-2 overflow-y-auto pr-1">
                  {filteredSaturation.map((sec) => (
                    <div
                      key={sec.sectionId}
                      className="siga-subsurface flex flex-col gap-1.5 rounded-xl border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-xs font-medium text-foreground">
                          {sec.gradeYear}.º Año &quot;{sec.sectionLetter}&quot; ·{" "}
                          {sec.mencionName}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {sec.enrolledCount}/{sec.capacity} cupos
                          {sec.preEnrolledCount > 0
                            ? ` · ${sec.preEnrolledCount} por validar`
                            : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              sec.saturationStatus === "saturated"
                                ? "bg-rose-500"
                                : sec.saturationStatus === "high"
                                  ? "bg-amber-500"
                                  : "bg-emerald-500"
                            )}
                            style={{
                              width: `${Math.min(100, sec.occupancyPct)}%`,
                            }}
                          />
                        </div>
                        <span className="min-w-[42px] text-right text-xs font-semibold tabular-nums text-foreground">
                          {sec.occupancyPct}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Semáforo Docente */}
          <div className="siga-surface rounded-[26px] border p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-medium text-foreground">
                  Semáforo de Carga Docente
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Publicación de planes evaluativos y avance de calificaciones.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: "Todos" },
                    { id: "critical", label: "Atraso" },
                    { id: "warning", label: "En progreso" },
                    { id: "on_track", label: "Al día" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSlaStatusFilter(opt.id)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium transition",
                      slaStatusFilter === opt.id
                        ? "bg-primary text-primary-foreground"
                        : "siga-subsurface border text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTeacherSla.length === 0 ? (
              <div className="siga-subsurface mt-4 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                No hay cátedras que coincidan con el filtro aplicado.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border/60 text-muted-foreground">
                      <th className="py-2.5 pr-4 font-medium">Docente</th>
                      <th className="py-2.5 pr-4 font-medium">Asignatura</th>
                      <th className="py-2.5 pr-4 font-medium">Sección</th>
                      <th className="py-2.5 pr-4 font-medium">Plan</th>
                      <th className="py-2.5 pr-4 font-medium">Avance</th>
                      <th className="py-2.5 font-medium text-right">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {filteredTeacherSla.map((row) => (
                      <tr key={row.assignmentId} className="hover:bg-muted/20">
                        <td className="py-3 pr-4 font-medium text-foreground">
                          {row.teacherName}
                        </td>
                        <td className="py-3 pr-4 text-foreground">
                          {row.subjectName}
                        </td>
                        <td className="py-3 pr-4 text-muted-foreground">
                          {row.gradeYear}.º &quot;{row.sectionLetter}&quot; ·{" "}
                          {row.mencionName}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="siga-subsurface rounded-lg border px-2 py-0.5 text-[11px] font-medium text-foreground">
                            {PLAN_STATUS_LABELS[row.planStatus] ??
                              row.planStatus}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${row.completionPct}%` }}
                              />
                            </div>
                            <span className="tabular-nums text-foreground">
                              {row.gradedCount}/{row.enrolledCount}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 text-right">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                              row.slaStatus === "on_track"
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                                : row.slaStatus === "warning"
                                  ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                                  : "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                            )}
                          >
                            {row.slaStatus === "on_track"
                              ? "Al día"
                              : row.slaStatus === "warning"
                                ? "En progreso"
                                : "Atraso"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MATERIAS FILTRO */}
      {activeTab === "materias" && (
        <div className="siga-surface rounded-[26px] border p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-medium text-foreground">
                Auditoría de &quot;Materias Filtro&quot;
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Asignaturas ordenadas por mayor tasa de reprobación y materia
                pendiente.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                exportFilterSubjectsCsv(
                  filteredSubjects,
                  data?.activeSchoolYear?.name ?? "Periodo"
                )
              }
              disabled={filteredSubjects.length === 0}
              className="siga-subsurface inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium text-foreground transition hover:bg-muted/40 disabled:opacity-50"
            >
              <FileSpreadsheet className="size-3.5 text-emerald-500" />
              <span>Exportar listado</span>
            </button>
          </div>

          {filteredSubjects.length === 0 ? (
            <div className="siga-subsurface mt-5 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              Aún no existen calificaciones consolidadas para auditar en este
              corte.
            </div>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border/60 text-muted-foreground">
                    <th className="py-2.5 pr-4 font-medium">Asignatura</th>
                    <th className="py-2.5 pr-4 font-medium">Mención y Año</th>
                    <th className="py-2.5 pr-4 font-medium text-right">
                      Evaluados
                    </th>
                    <th className="py-2.5 pr-4 font-medium text-right">
                      Reprobados
                    </th>
                    <th className="py-2.5 pr-4 font-medium">
                      Tasa de Reprobación
                    </th>
                    <th className="py-2.5 pr-4 font-medium text-right">
                      Promedio
                    </th>
                    <th className="py-2.5 font-medium text-right">
                      Pendientes
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {filteredSubjects.map((sub) => (
                    <tr
                      key={sub.curriculumSubjectId}
                      className="hover:bg-muted/20"
                    >
                      <td className="py-3 pr-4 font-medium text-foreground">
                        {sub.subjectName}
                      </td>
                      <td className="py-3 pr-4 text-muted-foreground">
                        {sub.mencionName} · {sub.gradeYear}.º Año
                      </td>
                      <td className="py-3 pr-4 text-right text-foreground">
                        {sub.totalGraded}
                      </td>
                      <td className="py-3 pr-4 text-right font-medium text-rose-500">
                        {sub.failedCount}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-muted">
                            <div
                              className={cn(
                                "h-full rounded-full",
                                sub.failureRatePct >= 35
                                  ? "bg-rose-500"
                                  : sub.failureRatePct >= 15
                                    ? "bg-amber-500"
                                    : "bg-sky-500"
                              )}
                              style={{
                                width: `${Math.min(100, sub.failureRatePct)}%`,
                              }}
                            />
                          </div>
                          <span className="font-semibold text-foreground">
                            {sub.failureRatePct}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-right text-foreground">
                        {sub.avgNumeric !== null
                          ? `${sub.avgNumeric.toFixed(1)} pts`
                          : "—"}
                      </td>
                      <td className="py-3 text-right text-muted-foreground">
                        {sub.pendingStudents}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ALERTA TEMPRANA */}
      {activeTab === "riesgo" && (
        <div className="siga-surface rounded-[26px] border p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-medium text-foreground">
                Alerta Temprana de Deserción y Riesgo
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Estudiantes priorizados según inasistencias, asignaturas bajo el
                mínimo aprobatorio y materias pendientes.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "all", label: "Todos" },
                  { id: "high", label: "Riesgo alto" },
                  { id: "medium", label: "Riesgo medio" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRiskFilter(opt.id)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium transition",
                    riskFilter === opt.id
                      ? "bg-primary text-primary-foreground"
                      : "siga-subsurface border text-muted-foreground hover:text-foreground"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {filteredRiskAlerts.length === 0 ? (
            <div className="siga-subsurface mt-5 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              <BookOpenCheck className="mx-auto mb-2 size-7 text-emerald-500" />
              No se detectan estudiantes con indicadores de riesgo académico o
              inasistencia crítica.
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredRiskAlerts.map((st) => (
                <div
                  key={st.studentUserId}
                  className="siga-subsurface flex flex-col justify-between gap-3 rounded-2xl border p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-foreground">
                        {st.fullName}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {st.gradeYear}.º Año &quot;{st.sectionLetter}&quot; ·{" "}
                        {st.mencionName} · C.I. ***{st.cedulaLast4}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        st.riskLevel === "high"
                          ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                          : "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                      )}
                    >
                      Riesgo {st.riskLevel === "high" ? "Alto" : "Medio"} (
                      {st.riskScore})
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {st.absenceRatePct >= 15 && (
                      <span className="rounded-lg bg-rose-500/10 px-2 py-1 font-medium text-rose-600 dark:text-rose-300">
                        Inasistencia: {st.absenceRatePct}%
                      </span>
                    )}
                    {st.failedSubjects > 0 && (
                      <span className="rounded-lg bg-amber-500/10 px-2 py-1 font-medium text-amber-600 dark:text-amber-300">
                        {st.failedSubjects} asignatura(s) reprobada(s)
                      </span>
                    )}
                    {st.pendingCount > 0 && (
                      <span className="rounded-lg bg-sky-500/10 px-2 py-1 font-medium text-sky-600 dark:text-sky-300">
                        {st.pendingCount} materia(s) pendiente(s)
                      </span>
                    )}
                    {st.avgGrade !== null && (
                      <span className="rounded-lg bg-muted px-2 py-1 font-medium text-foreground">
                        Promedio: {st.avgGrade} pts
                      </span>
                    )}
                  </div>

                  <div className="flex justify-end border-t border-border/40 pt-2.5">
                    <button
                      type="button"
                      onClick={() => openReferModal(st)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground shadow-xs hover:bg-primary/90"
                    >
                      <HeartHandshake className="size-3.5" />
                      <span>Derivar a Orientación</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: MATRICES CDCE */}
      {activeTab === "cdce" && (
        <div className="siga-surface rounded-[26px] border p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-medium text-foreground">
                Matriz Estadística Oficial (CDCE / Zona Educativa)
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Consolidado de matrícula, prosecución y rendimiento por mención y
                año escolar.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredCdce.length === 0}
                className="siga-subsurface inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium text-foreground transition hover:bg-muted/40 disabled:opacity-50"
              >
                <FileSpreadsheet className="size-3.5 text-emerald-500" />
                <span>Descargar CSV</span>
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={exportingPdf}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
              >
                <Download className="size-3.5" />
                <span>Descargar PDF</span>
              </button>
            </div>
          </div>

          {filteredCdce.length === 0 ? (
            <div className="siga-subsurface mt-5 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              No hay secciones ni matrícula registrada para generar la matriz
              oficial en este período.
            </div>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border/60 text-muted-foreground">
                    <th className="py-2.5 pr-4 font-medium">Mención</th>
                    <th className="py-2.5 pr-4 font-medium">Año</th>
                    <th className="py-2.5 pr-4 font-medium text-right">
                      Secciones
                    </th>
                    <th className="py-2.5 pr-4 font-medium text-right">
                      Activos
                    </th>
                    <th className="py-2.5 pr-4 font-medium text-right">
                      Preinscritos
                    </th>
                    <th className="py-2.5 pr-4 font-medium text-right">
                      Retirados
                    </th>
                    <th className="py-2.5 pr-4 font-medium text-right">
                      Promovidos
                    </th>
                    <th className="py-2.5 pr-4 font-medium text-right">
                      Promedio
                    </th>
                    <th className="py-2.5 font-medium text-right">
                      Asistencia
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {filteredCdce.map((row) => (
                    <tr
                      key={`${row.mencionId}-${row.gradeYear}`}
                      className="hover:bg-muted/20"
                    >
                      <td className="py-3 pr-4 font-medium text-foreground">
                        {row.mencionName}
                      </td>
                      <td className="py-3 pr-4 text-foreground">
                        {row.gradeYear}.º Año
                      </td>
                      <td className="py-3 pr-4 text-right text-muted-foreground">
                        {row.totalSections}
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold text-foreground">
                        {row.activeStudents}
                      </td>
                      <td className="py-3 pr-4 text-right text-amber-500">
                        {row.preEnrolledStudents}
                      </td>
                      <td className="py-3 pr-4 text-right text-rose-500">
                        {row.withdrawnStudents}
                      </td>
                      <td className="py-3 pr-4 text-right text-emerald-500">
                        {row.promotedStudents}
                      </td>
                      <td className="py-3 pr-4 text-right text-foreground">
                        {row.avgGrade !== null
                          ? `${row.avgGrade.toFixed(1)} pts`
                          : "—"}
                      </td>
                      <td className="py-3 text-right text-foreground">
                        {row.attendancePct !== null
                          ? `${row.attendancePct.toFixed(1)}%`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-border/70 font-semibold text-foreground">
                    <td colSpan={2} className="py-3 pr-4">
                      Totales del plantel
                    </td>
                    <td className="py-3 pr-4 text-right">
                      {cdceTotals.sections}
                    </td>
                    <td className="py-3 pr-4 text-right">
                      {cdceTotals.active}
                    </td>
                    <td className="py-3 pr-4 text-right text-amber-500">
                      {cdceTotals.pre}
                    </td>
                    <td className="py-3 pr-4 text-right text-rose-500">
                      {cdceTotals.withdrawn}
                    </td>
                    <td className="py-3 pr-4 text-right text-emerald-500">
                      {cdceTotals.promoted}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}
      {/* MODAL DERIVACIÓN A ORIENTACIÓN */}
      <Dialog
        open={Boolean(referModalStudent)}
        onOpenChange={(open) => !open && setReferModalStudent(null)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Derivar a Orientación y Psicopedagogía</DialogTitle>
            <DialogDescription>
              {referModalStudent
                ? `${referModalStudent.fullName} · ${referModalStudent.gradeYear}.º "${referModalStudent.sectionLetter}" (${referModalStudent.mencionName})`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitReferral} className="space-y-3">
            <div>
              <label
                htmlFor="refer-reason-textarea"
                className="mb-1.5 block text-xs font-medium text-foreground"
              >
                Motivo e indicadores observados
              </label>
              <textarea
                id="refer-reason-textarea"
                required
                minLength={8}
                maxLength={600}
                rows={4}
                value={referReason}
                onChange={(e) => setReferReason(e.target.value)}
                className="w-full rounded-xl border border-border bg-muted/50 p-3 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>

            <DialogFooter>
              <button
                type="button"
                onClick={() => setReferModalStudent(null)}
                className="inline-flex h-9 items-center justify-center rounded-xl border border-border px-4 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={referringBusy}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-medium text-primary-foreground shadow-xs hover:bg-primary/90 disabled:opacity-50"
              >
                {referringBusy ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <HeartHandshake className="size-3.5" />
                )}
                <span>Enviar derivación</span>
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
