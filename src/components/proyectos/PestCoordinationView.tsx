"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Loader2,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  AppCard,
  AppCardTitle,
  AppMagneticButton,
  AppStatCard,
  AppViewHead,
  AppViewMotion,
} from "@/components/dashboard/AppPrimitives";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  downloadPestTemplatePdf,
  downloadSocioproductiveProjectPdf,
} from "@/components/pdf/SocioproductiveProjectPdf";
import { managePestCoordinationAction } from "@/features/proyectos/projects-actions";
import type {
  CoordinationPestWorkspaceData,
  PestProjectDetailDto,
} from "@/features/proyectos/projects-data";
import {
  PEST_APPROVAL_LABELS,
  PEST_FERIA_LABELS,
  PEST_FERIA_STATUSES,
  PEST_PHASE_META,
  PEST_PHASES,
  PEST_REPORT_KIND_LABELS,
  PEST_REPORT_STATUS_LABELS,
  type PestFeriaStatus,
  type PestReportStatus,
} from "@/lib/validators/proyectos";

const REPORT_STATUS_TONE: Record<PestReportStatus, string> = {
  draft: "bg-card text-muted-foreground",
  submitted: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
  changes_requested: "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
  approved: "bg-[var(--fy-emerald-bg)] text-[var(--fy-emerald)]",
};

const FERIA_BADGE_TONE: Record<PestFeriaStatus, string> = {
  none: "bg-muted text-muted-foreground",
  nominated: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
  selected: "bg-[var(--fy-soft)] text-[var(--fy-text)]",
  awarded: "bg-[var(--fy-emerald-bg)] text-[var(--fy-emerald)]",
};

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  return `"${raw.replace(/"/g, '""')}"`;
}

export function PestCoordinationView({
  initialData,
}: {
  initialData: CoordinationPestWorkspaceData;
}) {
  const router = useRouter();
  const [gradeFilter, setGradeFilter] = React.useState<string>("ALL");
  const [phaseFilter, setPhaseFilter] = React.useState<string>("ALL");
  const [feriaFilter, setFeriaFilter] = React.useState<string>("ALL");
  const [query, setQuery] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(
    initialData.projects[0]?.id ?? null
  );
  const [pdfBusy, setPdfBusy] = React.useState(false);

  const filteredProjects = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialData.projects.filter((p) => {
      if (gradeFilter !== "ALL" && String(p.gradeYear) !== gradeFilter) {
        return false;
      }
      if (phaseFilter !== "ALL" && p.currentPhase !== phaseFilter) {
        return false;
      }
      if (feriaFilter !== "ALL" && p.feriaStatus !== feriaFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          p.title,
          p.productiveLine,
          p.sectionLabel,
          p.tutorName ?? "",
          ...p.members.map((m) => m.fullName),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [feriaFilter, gradeFilter, initialData.projects, phaseFilter, query]);

  const selectedProject = React.useMemo(
    () =>
      filteredProjects.find((p) => p.id === selectedId) ??
      filteredProjects[0] ??
      null,
    [filteredProjects, selectedId]
  );

  const handleMencionChange = (mencionId: string) => {
    if (mencionId === "ALL") {
      router.push("/proyectos/coordinacion");
      return;
    }
    router.push(`/proyectos/coordinacion?mencionId=${encodeURIComponent(mencionId)}`);
  };

  const handleExportCsv = () => {
    const headers = [
      "Mencion",
      "Seccion",
      "Titulo",
      "Linea Productiva",
      "Tutor PEST",
      "Fase Actual",
      "Estado",
      "Completitud %",
      "Rubrica /20",
      "Estatus Feria",
      "Stand",
      "Integrantes",
    ];
    const rows = filteredProjects.map((p) =>
      [
        p.mencionName,
        p.sectionLabel,
        p.title,
        p.productiveLine,
        p.tutorName ?? "Sin asignar",
        PEST_PHASE_META[p.currentPhase].label,
        PEST_APPROVAL_LABELS[p.approvalStatus],
        p.metrics.methodologicalCompletenessPct,
        p.rubricTotal ?? "",
        PEST_FERIA_LABELS[p.feriaStatus],
        p.feriaStandLabel ?? "",
        p.members.map((m) => m.fullName).join(" | "),
      ]
        .map(escapeCsvCell)
        .join(",")
    );

    const csv = `\uFEFF${headers.map(escapeCsvCell).join(",")}\n${rows.join("\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `SIGA_Proyectos_PEST_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast.success("Listado de proyectos exportado en CSV.");
  };

  const handleDownloadPdf = async (project: PestProjectDetailDto) => {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      await downloadSocioproductiveProjectPdf(project);
      toast.success("Ficha socioproductiva descargada en PDF.");
    } catch {
      toast.error("No se pudo generar el PDF.");
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <AppViewMotion className="flex flex-col gap-5 pb-10">
      <AppViewHead
        title="Proyectos PEST y Feria Socioproductiva"
        sub={
          initialData.currentSchoolYearName
            ? `Supervisión institucional, seguimiento por mención y Comité de Feria · ${initialData.currentSchoolYearName}`
            : "Supervisión institucional y Comité de Feria Socioproductiva"
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          {!initialData.isScopedToSingleMencion ? (
            <select
              aria-label="Filtrar por mención técnica"
              value={initialData.selectedMencionId}
              onChange={(e) => handleMencionChange(e.target.value)}
              className="siga-focus h-10 rounded-full bg-card px-4 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)] outline-none"
            >
              <option value="ALL">Todas las menciones</option>
              {initialData.allowedMenciones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          ) : null}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredProjects.length === 0}
            className="siga-chip siga-focus inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-50"
          >
            <FileSpreadsheet className="size-3.5" aria-hidden="true" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </AppViewHead>

      {/* 4 KPIs Bento */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <AppStatCard
          hero
          title="Proyectos activos"
          value={initialData.summary.totalProjects}
          trendBadge={
            initialData.isScopedToSingleMencion
              ? initialData.allowedMenciones[0]?.name ?? "Mención"
              : "Plantel completo"
          }
          trendPositive
          note="Equipos registrados de 1.º a 5.º año"
        />

        <AppStatCard
          title="Evaluación promedio"
          value={initialData.summary.avgRubric}
          fallbackText="—"
          decimals
          suffix={initialData.summary.avgRubric !== null ? " / 20" : ""}
          trendBadge={`${initialData.summary.evaluatedCount} evaluados`}
          trendPositive={initialData.summary.evaluatedCount > 0}
          note="Rúbrica integral MPPE"
        />

        <AppStatCard
          title="Feria Socioproductiva"
          value={initialData.summary.feriaSelectedCount}
          suffix=" sel."
          trendBadge={`${initialData.summary.feriaNominatedCount} postulados`}
          trendPositive={initialData.summary.feriaSelectedCount > 0}
          note="Proyectos con aval o stand asignado"
        />

        <AppStatCard
          title="Alertas de inactividad"
          value={initialData.summary.stalledCount}
          trendBadge={
            initialData.summary.stalledCount === 0
              ? "Sin retrasos"
              : "> 14 días sin avance"
          }
          trendPositive={initialData.summary.stalledCount === 0}
          note="Equipos que requieren seguimiento"
        />
      </section>

      {/* Distribución por fase MPPE */}
      <AppCard>
        <AppCardTitle>Distribución por Fase Metodológica</AppCardTitle>
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {PEST_PHASES.map((phaseKey) => {
            const count = initialData.summary.byPhase[phaseKey] ?? 0;
            const pct =
              initialData.summary.totalProjects > 0
                ? Math.round((count / initialData.summary.totalProjects) * 100)
                : 0;
            return (
              <div key={phaseKey} className="rounded-[14px] bg-muted p-3">
                <p className="text-[11px] font-semibold text-muted-foreground">
                  {PEST_PHASE_META[phaseKey].shortLabel}
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                  {count}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    ({pct}%)
                  </span>
                </p>
              </div>
            );
          })}
        </div>
      </AppCard>

      {/* Filtros de tabla */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar proyecto, estudiante o tutor..."
            className="h-9 rounded-full border-0 bg-card pl-8 text-xs shadow-[var(--fy-shadow)]"
          />
        </div>

        <select
          aria-label="Filtrar por año"
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="siga-focus h-9 rounded-full bg-card px-3.5 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)] outline-none"
        >
          <option value="ALL">1.º a 5.º Año</option>
          {[1, 2, 3, 4, 5].map((g) => (
            <option key={g} value={String(g)}>
              {g}.º Año
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por fase"
          value={phaseFilter}
          onChange={(e) => setPhaseFilter(e.target.value)}
          className="siga-focus h-9 rounded-full bg-card px-3.5 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)] outline-none"
        >
          <option value="ALL">Todas las fases</option>
          {PEST_PHASES.map((p) => (
            <option key={p} value={p}>
              {PEST_PHASE_META[p].shortLabel}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por Feria"
          value={feriaFilter}
          onChange={(e) => setFeriaFilter(e.target.value)}
          className="siga-focus h-9 rounded-full bg-card px-3.5 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)] outline-none"
        >
          <option value="ALL">Todos en Feria</option>
          {PEST_FERIA_STATUSES.map((fs) => (
            <option key={fs} value={fs}>
              {PEST_FERIA_LABELS[fs]}
            </option>
          ))}
        </select>
      </div>

      {/* Listado + Panel de Gestión */}
      {filteredProjects.length === 0 ? (
        <AppCard>
          <AppCardTitle>Sin resultados para estos filtros</AppCardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Ajusta los filtros de año, fase o mención para visualizar los equipos socioproductivos.
          </p>
        </AppCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="space-y-2.5 xl:col-span-7">
            {filteredProjects.map((p) => {
              const active = selectedProject?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={cn(
                    "siga-focus w-full rounded-[18px] bg-card p-4 text-left shadow-[var(--fy-shadow)] transition-all",
                    active ? "ring-2 ring-[var(--fy-700)]" : "hover:bg-muted/60"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      {p.mencionName} · {p.sectionLabel}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Badge
                        className={cn(
                          "rounded-full border-0 px-2.5 py-0.5 text-[10.5px] font-semibold",
                          FERIA_BADGE_TONE[p.feriaStatus]
                        )}
                      >
                        {PEST_FERIA_LABELS[p.feriaStatus]}
                      </Badge>
                      {p.rubricTotal !== null ? (
                        <span className="rounded-full bg-[var(--fy-soft)] px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-[var(--fy-text)]">
                          {p.rubricTotal}/20
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <h3 className="mt-1.5 text-sm font-semibold text-foreground">
                    {p.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Línea: {p.productiveLine} · Tutor:{" "}
                    {p.tutorName ?? "Por asignar"}
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
                    <span>
                      {PEST_PHASE_META[p.currentPhase].shortLabel} ·{" "}
                      {p.metrics.methodologicalCompletenessPct}% ficha ·{" "}
                      {p.metrics.weeklyLogsCount} bitácoras
                    </span>
                    {p.metrics.isStalled ? (
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--fy-rose)]">
                        <AlertTriangle className="size-3" aria-hidden="true" />
                        Inactivo ({p.metrics.daysSinceLastActivity} d)
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          {selectedProject ? (
            <div className="xl:col-span-5">
              <CoordinationProjectPanel
                key={selectedProject.id}
                project={selectedProject}
                canManage={initialData.canManage}
                eligibleTutors={initialData.eligibleTutors}
                pdfBusy={pdfBusy}
                onDownloadPdf={() => handleDownloadPdf(selectedProject)}
                onSaved={() => router.refresh()}
              />
            </div>
          ) : null}
        </div>
      )}
    </AppViewMotion>
  );
}

function CoordinationProjectPanel({
  project,
  canManage,
  eligibleTutors,
  pdfBusy,
  onDownloadPdf,
  onSaved,
}: {
  project: PestProjectDetailDto;
  canManage: boolean;
  eligibleTutors: CoordinationPestWorkspaceData["eligibleTutors"];
  pdfBusy: boolean;
  onDownloadPdf: () => void;
  onSaved: () => void;
}) {
  const [feriaStatus, setFeriaStatus] = React.useState<PestFeriaStatus>(
    project.feriaStatus
  );
  const [standLabel, setStandLabel] = React.useState(
    project.feriaStandLabel ?? ""
  );
  const [feriaNotes, setFeriaNotes] = React.useState(project.feriaNotes ?? "");
  const [tutorUserId, setTutorUserId] = React.useState(
    project.tutorUserId ?? ""
  );
  const [archive, setArchive] = React.useState(
    project.approvalStatus === "archived"
  );
  const [saving, setSaving] = React.useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || saving) return;
    setSaving(true);
    try {
      const res = await managePestCoordinationAction({
        projectId: project.id,
        feriaStatus,
        feriaStandLabel: standLabel,
        feriaNotes,
        newTutorUserId: tutorUserId || null,
        archive,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppCard className="sticky top-4 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="text-[11px] font-semibold text-[var(--fy-mark)]">
            {project.mencionName} · {project.sectionLabel}
          </span>
          <AppCardTitle className="mt-0.5">{project.title}</AppCardTitle>
        </div>
        <button
          type="button"
          onClick={onDownloadPdf}
          disabled={pdfBusy}
          className="siga-chip siga-focus inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-50"
        >
          {pdfBusy ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Download className="size-3.5" />
          )}
          <span>PDF</span>
        </button>
      </div>

      <div className="rounded-[14px] bg-muted p-3 text-xs space-y-1">
        <p className="font-semibold text-foreground">
          Integrantes ({project.members.length})
        </p>
        <p className="text-muted-foreground">
          {project.members.map((m) => m.fullName).join(", ")}
        </p>
        <p className="pt-1 text-foreground">
          <span className="font-semibold">Presupuesto:</span>{" "}
          {project.budgetSummary.itemCount} rubros ·{" "}
          {project.budget.currency === "USD" ? "$" : "Bs. "}
          {project.budgetSummary.totalCost.toFixed(2)}
        </p>
      </div>

      {/* Entregas PDF y Acta de Culminación */}
      <div className="rounded-[14px] bg-muted p-3 text-xs space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-foreground">
            Entregas PDF ({project.reports.length})
          </span>
          <button
            type="button"
            disabled={pdfBusy}
            onClick={async () => {
              try {
                await downloadPestTemplatePdf(project, "acta_culminacion");
              } catch {
                toast.error("No se pudo generar el Acta de Culminación.");
              }
            }}
            className="siga-focus inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground shadow-[var(--fy-shadow)]"
          >
            <FileText className="size-3" />
            <span>Acta PDF</span>
          </button>
        </div>
        {project.reports.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">
            Sin anteproyecto ni informe final cargado todavía.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {project.reports.slice(0, 4).map((rep) => (
              <li
                key={rep.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-card px-2.5 py-1.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">
                    {PEST_REPORT_KIND_LABELS[rep.documentKind]} v
                    {rep.versionNumber}
                  </p>
                  <span
                    className={cn(
                      "inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold",
                      REPORT_STATUS_TONE[rep.reviewStatus]
                    )}
                  >
                    {PEST_REPORT_STATUS_LABELS[rep.reviewStatus]}
                  </span>
                </div>
                <a
                  href={`/api/proyectos/informe/${rep.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="siga-focus inline-flex shrink-0 items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-foreground"
                >
                  <ExternalLink className="size-3" />
                  <span>Abrir</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      {canManage ? (
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold">
              <Award className="size-3.5 text-[var(--fy-mark)]" />
              Estatus en Feria Socioproductiva
            </label>
            <select
              value={feriaStatus}
              onChange={(e) =>
                setFeriaStatus(e.target.value as PestFeriaStatus)
              }
              className="siga-focus h-9 w-full rounded-xl bg-muted px-3 text-xs font-medium outline-none"
            >
              {PEST_FERIA_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {PEST_FERIA_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Etiqueta de Stand / Ubicación en Feria
            </label>
            <Input
              value={standLabel}
              onChange={(e) => setStandLabel(e.target.value)}
              maxLength={80}
              placeholder="Ej. Patio Central · Stand T-04"
              className="rounded-xl border-0 bg-muted text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Observaciones del Comité de Feria
            </label>
            <Textarea
              rows={2}
              value={feriaNotes}
              onChange={(e) => setFeriaNotes(e.target.value)}
              maxLength={600}
              placeholder="Indicaciones de montaje, requisitos de exposición o mención especial..."
              className="rounded-xl border-0 bg-muted text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Docente tutor asignado
            </label>
            <select
              value={tutorUserId}
              onChange={(e) => setTutorUserId(e.target.value)}
              className="siga-focus h-9 w-full rounded-xl bg-muted px-3 text-xs font-medium outline-none"
            >
              <option value="">Mantener actual ({project.tutorName ?? "Sin asignar"})</option>
              {eligibleTutors.map((t) => (
                <option key={t.userId} value={t.userId}>
                  {t.fullName}
                </option>
              ))}
            </select>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={archive}
              onChange={(e) => setArchive(e.target.checked)}
              className="accent-[var(--fy-700)]"
            />
            <span>Archivar proyecto (permite reasignar a los estudiantes)</span>
          </label>

          <AppMagneticButton
            type="submit"
            disabled={saving}
            className="w-full justify-center"
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="size-4" aria-hidden="true" />
            )}
            <span>{saving ? "Guardando..." : "Guardar decisiones"}</span>
          </AppMagneticButton>
        </form>
      ) : (
        <div className="rounded-[14px] bg-muted p-3.5 text-xs text-muted-foreground">
          <Sparkles className="mb-1 size-4 text-[var(--fy-mark)]" />
          Vista de consulta institucional. La selección de Feria y reasignación de tutores corresponde a Coordinación de Mención y Dirección.
        </div>
      )}
    </AppCard>
  );
}
