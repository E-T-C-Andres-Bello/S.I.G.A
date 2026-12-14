"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Download,
  ExternalLink,
  FileText,
  FolderPlus,
  Loader2,
  MessageSquarePlus,
  Send,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  AppCard,
  AppCardTitle,
  AppMagneticButton,
  AppSegmented,
  AppStatCard,
  AppViewHead,
  AppViewMotion,
} from "@/components/dashboard/AppPrimitives";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  downloadPestTemplatePdf,
  downloadSocioproductiveProjectPdf,
} from "@/components/pdf/SocioproductiveProjectPdf";
import {
  createPestProjectAction,
  evaluatePestRubricAction,
  managePestMembersAction,
  reviewPestReportAction,
  submitPestFeedbackAction,
} from "@/features/proyectos/projects-actions";
import type {
  PestProjectDetailDto,
  TeacherPestWorkspaceData,
} from "@/features/proyectos/projects-data";
import {
  getSuggestedProductiveLines,
  PEST_APPROVAL_LABELS,
  PEST_APPROVAL_STATUSES,
  PEST_BUDGET_FUNDING_LABELS,
  PEST_FEEDBACK_VERDICT_LABELS,
  PEST_FEEDBACK_VERDICTS,
  PEST_FERIA_LABELS,
  PEST_MEMBER_ROLE_LABELS,
  PEST_PHASE_META,
  PEST_PHASES,
  PEST_REPORT_KIND_LABELS,
  PEST_REPORT_STATUS_LABELS,
  PEST_RUBRIC_DIMENSIONS,
  type PestApprovalStatus,
  type PestFeedbackVerdict,
  type PestPdfTemplateKey,
  type PestPhase,
  type PestReportStatus,
  type PestRubricScores,
} from "@/lib/validators/proyectos";

type TeacherInspectorTab =
  | "resumen"
  | "bitacora"
  | "informes"
  | "retroalimentacion"
  | "rubrica"
  | "equipo";

const REPORT_STATUS_TONE: Record<PestReportStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
  changes_requested: "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
  approved: "bg-[var(--fy-emerald-bg)] text-[var(--fy-emerald)]",
};

const APPROVAL_BADGE_TONE: Record<string, string> = {
  proposed: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
  active: "bg-[var(--fy-emerald-bg)] text-[var(--fy-emerald)]",
  changes_requested: "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
  completed: "bg-[var(--fy-soft)] text-[var(--fy-text)]",
  archived: "bg-muted text-muted-foreground",
};

export function DocentePestProjectsView({
  initialData,
}: {
  initialData: TeacherPestWorkspaceData;
}) {
  const router = useRouter();
  const [sectionFilter, setSectionFilter] = React.useState<string>("ALL");
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");
  const [selectedId, setSelectedId] = React.useState<string | null>(
    initialData.projects[0]?.id ?? null
  );
  const [inspectorTab, setInspectorTab] =
    React.useState<TeacherInspectorTab>("resumen");
  const [createDialogOpen, setCreateDialogOpen] = React.useState(false);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = React.useState(false);

  const filteredProjects = React.useMemo(() => {
    return initialData.projects.filter((p) => {
      if (sectionFilter !== "ALL" && p.sectionId !== sectionFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && p.approvalStatus !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [initialData.projects, sectionFilter, statusFilter]);

  const selectedProject = React.useMemo(
    () =>
      filteredProjects.find((p) => p.id === selectedId) ??
      filteredProjects[0] ??
      null,
    [filteredProjects, selectedId]
  );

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
        title="Tutoría de Proyectos PEST"
        sub="Acompañamiento metodológico, bitácoras semanales y evaluación MPPE (1.º a 5.º año)"
      >
        {initialData.assignedSections.length > 0 ? (
          <AppMagneticButton onClick={() => setCreateDialogOpen(true)}>
            <FolderPlus className="size-4" aria-hidden="true" />
            <span>Crear equipo PEST</span>
          </AppMagneticButton>
        ) : null}
      </AppViewHead>

      {/* KPIs Bento */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <AppStatCard
          hero
          title="Equipos tutorados"
          value={initialData.summary.totalProjects}
          trendBadge={`${initialData.assignedSections.length} secciones PEST`}
          trendPositive
          note={`${initialData.summary.activeCount} en ejecución activa`}
        />
        <AppStatCard
          title="Propuestas por revisar"
          value={initialData.summary.proposedCount}
          trendBadge={
            initialData.summary.proposedCount > 0 ? "Pendientes" : "Al día"
          }
          trendPositive={initialData.summary.proposedCount === 0}
          note="Equipos propuestos por estudiantes"
        />
        <AppStatCard
          title="Estudiantes sin equipo"
          value={initialData.summary.unassignedStudentsCount}
          trendBadge={
            initialData.summary.unassignedStudentsCount === 0
              ? "100% asignados"
              : "Por asignar"
          }
          trendPositive={initialData.summary.unassignedStudentsCount === 0}
          note="En tus secciones PEST vigentes"
        />
        <AppStatCard
          title="Evaluados con rúbrica"
          value={initialData.summary.evaluatedCount}
          suffix={` / ${initialData.summary.totalProjects}`}
          trendBadge={
            initialData.summary.stalledCount > 0
              ? `${initialData.summary.stalledCount} sin avance (>14 d)`
              : "Seguimiento al día"
          }
          trendPositive={initialData.summary.stalledCount === 0}
          note="Rúbrica integral MPPE (20 pts)"
        />
      </section>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2.5">
        <select
          aria-label="Filtrar por sección"
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="siga-focus h-9 rounded-full bg-card px-3.5 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)] outline-none"
        >
          <option value="ALL">Todas las secciones</option>
          {initialData.assignedSections.map((sec) => (
            <option key={sec.sectionId} value={sec.sectionId}>
              {sec.gradeYear}.º Año &quot;{sec.sectionLetter}&quot; ·{" "}
              {sec.mencionName}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por estado"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="siga-focus h-9 rounded-full bg-card px-3.5 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)] outline-none"
        >
          <option value="ALL">Todos los estados</option>
          {PEST_APPROVAL_STATUSES.filter((s) => s !== "archived").map((st) => (
            <option key={st} value={st}>
              {PEST_APPROVAL_LABELS[st]}
            </option>
          ))}
        </select>
      </div>

      {/* Maestro-Detalle */}
      {filteredProjects.length === 0 ? (
        <AppCard>
          <AppCardTitle>No hay proyectos en esta vista</AppCardTitle>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {initialData.assignedSections.length > 0
              ? "Puedes crear un equipo nuevo seleccionando a los estudiantes disponibles de tus secciones PEST o esperar a que los equipos envíen su propuesta."
              : "No tienes secciones del área PEST asignadas actualmente en este año escolar."}
          </p>
        </AppCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Lista izquierda (4 cols) */}
          <div className="space-y-2.5 xl:col-span-4">
            {filteredProjects.map((p) => {
              const active = selectedProject?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={cn(
                    "siga-focus w-full rounded-[18px] bg-card p-4 text-left shadow-[var(--fy-shadow)] transition-all",
                    active
                      ? "ring-2 ring-[var(--fy-700)]"
                      : "hover:bg-muted/70"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      {p.sectionLabel} · {p.mencionName}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        APPROVAL_BADGE_TONE[p.approvalStatus]
                      )}
                    >
                      {PEST_APPROVAL_LABELS[p.approvalStatus]}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-sm font-semibold text-foreground">
                    {p.title}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
                    <span>{PEST_PHASE_META[p.currentPhase].shortLabel}</span>
                    <span>
                      {p.members.length} int. ·{" "}
                      {p.metrics.methodologicalCompletenessPct}% ficha
                    </span>
                  </div>
                  {p.metrics.isStalled ? (
                    <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--fy-rose)]">
                      <AlertTriangle className="size-3" aria-hidden="true" />
                      Sin actividad hace {p.metrics.daysSinceLastActivity} días
                    </p>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Inspector derecho (8 cols) */}
          {selectedProject ? (
            <div className="space-y-4 xl:col-span-8">
              <AppCard>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        className={cn(
                          "rounded-full border-0 px-2.5 py-0.5 text-[11px] font-semibold",
                          APPROVAL_BADGE_TONE[selectedProject.approvalStatus]
                        )}
                      >
                        {PEST_APPROVAL_LABELS[selectedProject.approvalStatus]}
                      </Badge>
                      <span className="rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fy-text)]">
                        {PEST_PHASE_META[selectedProject.currentPhase].label}
                      </span>
                      {selectedProject.feriaStatus !== "none" ? (
                        <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                          {PEST_FERIA_LABELS[selectedProject.feriaStatus]}
                        </span>
                      ) : null}
                    </div>
                    <h2 className="mt-2 text-lg font-semibold text-foreground">
                      {selectedProject.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {selectedProject.sectionLabel} ·{" "}
                      {selectedProject.productiveLine}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(selectedProject)}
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

                <div className="mt-4">
                  <AppSegmented
                    id="teacher-pest-inspector"
                    label="Secciones de revisión del proyecto"
                    value={inspectorTab}
                    onChange={setInspectorTab}
                    options={[
                      { id: "resumen", label: "Ficha y Presupuesto" },
                      {
                        id: "bitacora",
                        label: "Bitácora",
                        count: selectedProject.metrics.weeklyLogsCount,
                      },
                      {
                        id: "informes",
                        label: "Informes PDF",
                        count: selectedProject.reports.filter(
                          (r) => r.reviewStatus === "submitted"
                        ).length,
                      },
                      { id: "retroalimentacion", label: "Retroalimentación" },
                      { id: "rubrica", label: "Rúbrica MPPE" },
                      { id: "equipo", label: "Equipo" },
                    ]}
                  />
                </div>
              </AppCard>

              {inspectorTab === "resumen" ? (
                <TeacherSummaryPanel
                  project={selectedProject}
                  pdfBusy={pdfBusy}
                  onDownloadTemplate={async (tpl: PestPdfTemplateKey) => {
                    if (pdfBusy) return;
                    setPdfBusy(true);
                    try {
                      await downloadPestTemplatePdf(selectedProject, tpl);
                      toast.success("Formato PDF generado.");
                    } catch {
                      toast.error("No se pudo generar el PDF.");
                    } finally {
                      setPdfBusy(false);
                    }
                  }}
                />
              ) : null}

              {inspectorTab === "bitacora" ? (
                <TeacherLogsPanel
                  project={selectedProject}
                  onPreviewPhoto={setPreviewUrl}
                />
              ) : null}

              {inspectorTab === "informes" ? (
                <TeacherReportsPanel
                  key={selectedProject.id}
                  project={selectedProject}
                  onSaved={() => router.refresh()}
                />
              ) : null}

              {inspectorTab === "retroalimentacion" ? (
                <TeacherFeedbackPanel
                  key={selectedProject.id}
                  project={selectedProject}
                  onSaved={() => router.refresh()}
                />
              ) : null}

              {inspectorTab === "rubrica" ? (
                <TeacherRubricPanel
                  key={selectedProject.id}
                  project={selectedProject}
                  onSaved={() => router.refresh()}
                />
              ) : null}

              {inspectorTab === "equipo" ? (
                <TeacherMembersPanel
                  key={selectedProject.id}
                  project={selectedProject}
                  sectionOption={
                    initialData.assignedSections.find(
                      (s) => s.sectionId === selectedProject.sectionId
                    ) ?? null
                  }
                  onSaved={() => router.refresh()}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      {/* Diálogo para crear equipo nuevo */}
      <CreateTeamDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        sections={initialData.assignedSections}
        onCreated={() => {
          setCreateDialogOpen(false);
          router.refresh();
        }}
      />

      {/* Visor de evidencia .webp */}
      <Dialog
        open={previewUrl !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewUrl(null);
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Evidencia fotográfica</DialogTitle>
          </DialogHeader>
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Evidencia fotográfica del equipo"
              className="max-h-[70vh] w-full rounded-xl object-contain bg-muted"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </AppViewMotion>
  );
}

function TeacherSummaryPanel({
  project,
  pdfBusy,
  onDownloadTemplate,
}: {
  project: PestProjectDetailDto;
  pdfBusy: boolean;
  onDownloadTemplate: (tpl: PestPdfTemplateKey) => void;
}) {
  const curPrefix = project.budget.currency === "USD" ? "$" : "Bs. ";
  return (
    <div className="space-y-4">
      <AppCard className="space-y-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Comunidad o espacio beneficiado
          </p>
          <p className="mt-1 text-xs text-foreground">
            {project.communityBeneficiary.trim() || "Sin especificar aún."}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Problema detectado
          </p>
          <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-foreground">
            {project.problemStatement.trim() || "Sin descripción aún."}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Objetivo general
          </p>
          <p className="mt-1 text-xs text-foreground">
            {project.generalObjective.trim() || "Sin objetivo definido."}
          </p>
        </div>
        {project.specificObjectives.length > 0 ? (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Objetivos específicos
            </p>
            <ul className="mt-1 space-y-1 text-xs text-foreground">
              {project.specificObjectives.map((obj, idx) => (
                <li key={idx}>
                  {idx + 1}. {obj}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {project.systematizationSummary.trim() ? (
          <div className="rounded-[14px] bg-muted p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Sistematización (Fase IV)
            </p>
            <p className="mt-1 whitespace-pre-line text-xs text-foreground">
              {project.systematizationSummary}
            </p>
          </div>
        ) : null}
      </AppCard>

      <AppCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Coins className="size-4 text-[var(--fy-mark)]" aria-hidden="true" />
            <AppCardTitle>
              Presupuesto Declarado ({project.budgetSummary.itemCount} rubros ·{" "}
              {curPrefix}
              {project.budgetSummary.totalCost.toFixed(2)})
            </AppCardTitle>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => onDownloadTemplate("planilla_presupuesto")}
              className="siga-chip siga-focus inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px] font-medium"
            >
              <Download className="size-3" />
              <span>Presupuesto PDF</span>
            </button>
            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => onDownloadTemplate("planilla_asesorias")}
              className="siga-chip siga-focus inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px] font-medium"
            >
              <FileText className="size-3" />
              <span>Control Asesorías</span>
            </button>
            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => onDownloadTemplate("acta_culminacion")}
              className="siga-chip siga-focus inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px] font-medium"
            >
              <Award className="size-3" />
              <span>Acta de Culminación</span>
            </button>
          </div>
        </div>

        {project.budget.items.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            El equipo aún no ha registrado partidas de presupuesto en el sistema.
          </p>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {project.budget.items.slice(0, 6).map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2"
              >
                <span className="truncate font-medium text-foreground">
                  {item.concept} ({item.quantity} {item.unit}) ·{" "}
                  <span className="text-muted-foreground">
                    {PEST_BUDGET_FUNDING_LABELS[item.fundingSource]}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {curPrefix}
                  {(item.quantity * item.unitCost).toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </AppCard>

      <AppCard>
        <AppCardTitle>Matriz FODA y Hitos</AppCardTitle>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(
            [
              ["fortalezas", "Fortalezas"],
              ["oportunidades", "Oportunidades"],
              ["debilidades", "Debilidades"],
              ["amenazas", "Amenazas"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="rounded-[14px] bg-muted p-3">
              <p className="text-xs font-semibold text-foreground">{label}</p>
              <ul className="mt-1.5 space-y-1 text-[11.5px] text-muted-foreground">
                {project.fodaMatrix[key].length === 0 ? (
                  <li className="italic">Sin registros</li>
                ) : (
                  project.fodaMatrix[key].map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))
                )}
              </ul>
            </div>
          ))}
        </div>
      </AppCard>
    </div>
  );
}

function TeacherLogsPanel({
  project,
  onPreviewPhoto,
}: {
  project: PestProjectDetailDto;
  onPreviewPhoto: (url: string) => void;
}) {
  const weeklyLogs = project.logs.filter((l) => l.entryKind === "weekly_log");
  return (
    <AppCard>
      <AppCardTitle>Bitácora semanal e insumos ({weeklyLogs.length})</AppCardTitle>
      {weeklyLogs.length === 0 ? (
        <div className="mt-4 rounded-[14px] bg-muted p-6 text-center text-xs text-muted-foreground">
          El equipo aún no registra entradas en su bitácora semanal.
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {weeklyLogs.map((log) => (
            <li key={log.id} className="rounded-[14px] bg-muted p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-[var(--fy-mark)]">
                    {PEST_PHASE_META[log.phase].shortLabel}
                    {log.weekNumber ? ` · Sem. ${log.weekNumber}` : ""} ·{" "}
                    {log.activityDate}
                  </span>
                  <h4 className="mt-0.5 text-sm font-semibold text-foreground">
                    {log.title}
                  </h4>
                </div>
                {log.evidenceStorageKey ? (
                  <button
                    type="button"
                    onClick={() =>
                      onPreviewPhoto(
                        `/api/proyectos/evidencia?projectId=${encodeURIComponent(
                          project.id
                        )}&key=${encodeURIComponent(log.evidenceStorageKey!)}`
                      )
                    }
                    className="siga-chip siga-focus inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium transition-colors"
                  >
                    <Camera className="size-3.5" aria-hidden="true" />
                    <span>Foto</span>
                  </button>
                ) : null}
              </div>
              <p className="mt-1.5 whitespace-pre-line text-xs text-foreground/90">
                {log.summary}
              </p>
              {log.materials.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {log.materials.map((m, idx) => (
                    <span
                      key={idx}
                      className="rounded-full bg-card px-2.5 py-0.5 text-[11px] font-medium"
                    >
                      {m.item} ({m.quantity})
                    </span>
                  ))}
                </div>
              ) : null}
              <p className="mt-2 text-[11px] text-muted-foreground">
                Autor: {log.authorName}
              </p>
            </li>
          ))}
        </ul>
      )}
    </AppCard>
  );
}

function TeacherFeedbackPanel({
  project,
  onSaved,
}: {
  project: PestProjectDetailDto;
  onSaved: () => void;
}) {
  const [phase, setPhase] = React.useState<PestPhase>(project.currentPhase);
  const [verdict, setVerdict] = React.useState<PestFeedbackVerdict>("approved");
  const [nextPhase, setNextPhase] = React.useState<PestPhase>(
    project.currentPhase
  );
  const [nextApproval, setNextApproval] = React.useState<PestApprovalStatus>(
    project.approvalStatus === "proposed" ? "active" : project.approvalStatus
  );
  const [title, setTitle] = React.useState("");
  const [summary, setSummary] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const lockRef = React.useRef(false);

  const feedbackHistory = project.logs.filter(
    (l) => l.entryKind !== "weekly_log"
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockRef.current) return;
    lockRef.current = true;
    setSaving(true);
    try {
      const res = await submitPestFeedbackAction({
        projectId: project.id,
        phase,
        title,
        summary,
        verdict,
        nextPhase,
        nextApprovalStatus: nextApproval,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setTitle("");
      setSummary("");
      toast.success(res.message);
      onSaved();
    } finally {
      lockRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <AppCard>
        <div className="flex items-center gap-2">
          <MessageSquarePlus
            className="size-4 text-[var(--fy-mark)]"
            aria-hidden="true"
          />
          <AppCardTitle>Emitir retroalimentación oficial</AppCardTitle>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Fase revisada
              </label>
              <select
                value={phase}
                onChange={(e) => setPhase(e.target.value as PestPhase)}
                className="siga-focus h-9 w-full rounded-xl bg-muted px-3 text-xs font-medium outline-none"
              >
                {PEST_PHASES.map((p) => (
                  <option key={p} value={p}>
                    {PEST_PHASE_META[p].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Dictamen de revisión
              </label>
              <select
                value={verdict}
                onChange={(e) => {
                  const v = e.target.value as PestFeedbackVerdict;
                  setVerdict(v);
                  if (v === "needs_revision") {
                    setNextApproval("changes_requested");
                  } else if (v === "approved" && project.approvalStatus !== "completed") {
                    setNextApproval("active");
                  }
                }}
                className="siga-focus h-9 w-full rounded-xl bg-muted px-3 text-xs font-medium outline-none"
              >
                {PEST_FEEDBACK_VERDICTS.map((v) => (
                  <option key={v} value={v}>
                    {PEST_FEEDBACK_VERDICT_LABELS[v]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Fase resultante del proyecto
              </label>
              <select
                value={nextPhase}
                onChange={(e) => setNextPhase(e.target.value as PestPhase)}
                className="siga-focus h-9 w-full rounded-xl bg-muted px-3 text-xs font-medium outline-none"
              >
                {PEST_PHASES.map((p) => (
                  <option key={p} value={p}>
                    {PEST_PHASE_META[p].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Estado resultante
              </label>
              <select
                value={nextApproval}
                onChange={(e) =>
                  setNextApproval(e.target.value as PestApprovalStatus)
                }
                className="siga-focus h-9 w-full rounded-xl bg-muted px-3 text-xs font-medium outline-none"
              >
                {PEST_APPROVAL_STATUSES.filter((s) => s !== "archived").map(
                  (st) => (
                    <option key={st} value={st}>
                      {PEST_APPROVAL_LABELS[st]}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          <Input
            required
            minLength={3}
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Asunto (ej. Aprobación de Diagnóstico FODA / Pasar a Ejecución)"
            className="rounded-xl border-0 bg-muted text-xs"
          />

          <Textarea
            required
            minLength={5}
            maxLength={2000}
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Indicaciones metodológicas, técnicos o ajustes recomendados al equipo..."
            className="rounded-xl border-0 bg-muted text-xs"
          />

          <AppMagneticButton type="submit" disabled={saving}>
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="size-4" aria-hidden="true" />
            )}
            <span>
              {saving ? "Publicando..." : "Publicar y notificar al equipo"}
            </span>
          </AppMagneticButton>
        </form>
      </AppCard>

      {feedbackHistory.length > 0 ? (
        <AppCard>
          <AppCardTitle>Historial de revisiones</AppCardTitle>
          <ul className="mt-3 space-y-2.5">
            {feedbackHistory.map((item) => (
              <li key={item.id} className="rounded-[14px] bg-muted p-3">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{PEST_PHASE_META[item.phase].shortLabel}</span>
                  <span>{item.activityDate}</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-foreground">
                  {item.title}
                </p>
                <p className="mt-1 text-xs text-foreground/90">{item.summary}</p>
              </li>
            ))}
          </ul>
        </AppCard>
      ) : null}
    </div>
  );
}

function TeacherRubricPanel({
  project,
  onSaved,
}: {
  project: PestProjectDetailDto;
  onSaved: () => void;
}) {
  const [scores, setScores] = React.useState<PestRubricScores>({
    diagnostico_pertinencia: project.rubricScores.diagnostico_pertinencia ?? 4,
    viabilidad_tecnica: project.rubricScores.viabilidad_tecnica ?? 4,
    proceso_sistematizacion: project.rubricScores.proceso_sistematizacion ?? 4,
    socializacion_feria: project.rubricScores.socializacion_feria ?? 4,
  });
  const [nominateFeria, setNominateFeria] = React.useState(
    project.feriaStatus !== "none"
  );
  const [observations, setObservations] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const lockRef = React.useRef(false);

  const liveTotal =
    Math.round(
      (scores.diagnostico_pertinencia +
        scores.viabilidad_tecnica +
        scores.proceso_sistematizacion +
        scores.socializacion_feria) *
        100
    ) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockRef.current) return;
    lockRef.current = true;
    setSaving(true);
    try {
      const res = await evaluatePestRubricAction({
        projectId: project.id,
        rubricScores: scores,
        nominateFeria,
        observations,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setObservations("");
      toast.success(res.message);
      onSaved();
    } finally {
      lockRef.current = false;
      setSaving(false);
    }
  };

  return (
    <AppCard>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClipboardCheck
            className="size-4 text-[var(--fy-mark)]"
            aria-hidden="true"
          />
          <AppCardTitle>Rúbrica MPPE y Postulación a Feria</AppCardTitle>
        </div>
        <span className="rounded-full bg-[var(--fy-soft)] px-3 py-1 text-xs font-bold tabular-nums text-[var(--fy-text)]">
          Total: {liveTotal} / 20 pts
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
        {PEST_RUBRIC_DIMENSIONS.map((dim) => (
          <div key={dim.key} className="rounded-[14px] bg-muted p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-foreground">
                  {dim.label}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {dim.description}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={0.5}
                  aria-label={dim.label}
                  value={scores[dim.key]}
                  onChange={(e) =>
                    setScores((prev) => ({
                      ...prev,
                      [dim.key]: Number(e.target.value),
                    }))
                  }
                  className="w-24 accent-[var(--fy-700)]"
                />
                <span className="w-12 text-right text-xs font-bold tabular-nums text-foreground">
                  {scores[dim.key]} / 5
                </span>
              </div>
            </div>
          </div>
        ))}

        <label className="flex cursor-pointer items-center gap-2.5 rounded-[14px] bg-muted p-3.5 text-xs font-medium text-foreground">
          <input
            type="checkbox"
            checked={nominateFeria}
            onChange={(e) => setNominateFeria(e.target.checked)}
            className="accent-[var(--fy-700)]"
          />
          <Award className="size-4 text-[var(--fy-mark)]" aria-hidden="true" />
          <span>
            Postular este proyecto ante Coordinación de Mención para la Feria Socioproductiva
          </span>
        </label>

        <Textarea
          rows={2}
          maxLength={1200}
          value={observations}
          onChange={(e) => setObservations(e.target.value)}
          placeholder="Observación final de la evaluación (opcional)..."
          className="rounded-xl border-0 bg-muted text-xs"
        />

        <AppMagneticButton type="submit" disabled={saving}>
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="size-4" aria-hidden="true" />
          )}
          <span>{saving ? "Guardando..." : "Guardar evaluación de rúbrica"}</span>
        </AppMagneticButton>
      </form>
    </AppCard>
  );
}

function TeacherMembersPanel({
  project,
  sectionOption,
  onSaved,
}: {
  project: PestProjectDetailDto;
  sectionOption: TeacherPestWorkspaceData["assignedSections"][number] | null;
  onSaved: () => void;
}) {
  const [selectedIds, setSelectedIds] = React.useState<string[]>(
    project.members.map((m) => m.userId)
  );
  const [leaderId, setLeaderId] = React.useState<string>(
    project.members.find((m) => m.memberRole === "lider")?.userId ??
      project.members[0]?.userId ??
      ""
  );
  const [saving, setSaving] = React.useState(false);

  const currentMemberSet = React.useMemo(
    () => new Set(project.members.map((m) => m.userId)),
    [project.members]
  );

  const candidates = React.useMemo(() => {
    if (!sectionOption) {
      return project.members.map((m) => ({
        userId: m.userId,
        enrollmentId: m.enrollmentId,
        fullName: m.fullName,
        hasActiveProject: true,
      }));
    }
    return sectionOption.students.filter(
      (s) => !s.hasActiveProject || currentMemberSet.has(s.userId)
    );
  }, [currentMemberSet, project.members, sectionOption]);

  const toggle = (uid: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(uid)) {
        if (prev.length <= 1) return prev;
        const next = prev.filter((id) => id !== uid);
        if (leaderId === uid) setLeaderId(next[0] ?? "");
        return next;
      }
      if (prev.length >= 6) {
        toast.info("Máximo 6 integrantes por equipo.");
        return prev;
      }
      return [...prev, uid];
    });
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await managePestMembersAction({
        projectId: project.id,
        memberUserIds: selectedIds,
        leaderUserId: leaderId || selectedIds[0] || null,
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
    <AppCard>
      <div className="flex items-center justify-between gap-2">
        <AppCardTitle>Gestión de integrantes ({selectedIds.length}/6)</AppCardTitle>
        <Users className="size-4 text-[var(--fy-mark)]" aria-hidden="true" />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Estudiantes elegibles de {project.sectionLabel} sin otro proyecto activo.
      </p>

      <div className="mt-3 max-h-[280px] space-y-1.5 overflow-y-auto pr-1">
        {candidates.map((st) => {
          const checked = selectedIds.includes(st.userId);
          const role = project.members.find(
            (m) => m.userId === st.userId
          )?.memberRole;
          return (
            <div
              key={st.userId}
              className="flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2 text-xs"
            >
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(st.userId)}
                  className="accent-[var(--fy-700)]"
                />
                <span className="truncate font-medium">{st.fullName}</span>
                {role ? (
                  <span className="text-[10.5px] text-muted-foreground">
                    ({PEST_MEMBER_ROLE_LABELS[role]})
                  </span>
                ) : null}
              </label>
              {checked ? (
                <button
                  type="button"
                  onClick={() => setLeaderId(st.userId)}
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold",
                    leaderId === st.userId
                      ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                      : "bg-card text-muted-foreground"
                  )}
                >
                  {leaderId === st.userId ? "Líder" : "Hacer líder"}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="mt-4">
        <AppMagneticButton onClick={handleSave} disabled={saving}>
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="size-4" aria-hidden="true" />
          )}
          <span>Guardar integrantes</span>
        </AppMagneticButton>
      </div>
    </AppCard>
  );
}

function CreateTeamDialog({
  open,
  onOpenChange,
  sections,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: TeacherPestWorkspaceData["assignedSections"];
  onCreated: () => void;
}) {
  const [sectionId, setSectionId] = React.useState(
    sections[0]?.sectionId ?? ""
  );
  const currentSection = sections.find((s) => s.sectionId === sectionId) ?? sections[0];
  const suggestedLines = getSuggestedProductiveLines(currentSection?.mencionCode);

  const [title, setTitle] = React.useState("");
  const [productiveLine, setProductiveLine] = React.useState(
    suggestedLines[0] ?? ""
  );
  const [community, setCommunity] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);

  const handleSectionChange = (nextSectionId: string) => {
    setSectionId(nextSectionId);
    setSelectedIds([]);
    const nextSec = sections.find((s) => s.sectionId === nextSectionId);
    const lines = getSuggestedProductiveLines(nextSec?.mencionCode);
    setProductiveLine(lines[0] ?? "");
  };

  const availableStudents =
    currentSection?.students.filter((s) => !s.hasActiveProject) ?? [];

  const toggleStudent = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid)
        ? prev.filter((id) => id !== uid)
        : prev.length < 6
          ? [...prev, uid]
          : prev
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSection || saving) return;
    setSaving(true);
    try {
      const res = await createPestProjectAction({
        sectionId: currentSection.sectionId,
        title,
        productiveLine,
        communityBeneficiary: community,
        problemStatement: "",
        generalObjective: "",
        memberUserIds: selectedIds,
        leaderUserId: selectedIds[0] ?? null,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setTitle("");
      setCommunity("");
      setSelectedIds([]);
      toast.success(res.message);
      onCreated();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Conformar nuevo equipo PEST</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Sección</label>
            <select
              value={sectionId}
              onChange={(e) => handleSectionChange(e.target.value)}
              className="h-9 w-full rounded-xl bg-muted px-3 text-xs font-medium outline-none"
            >
              {sections.map((s) => (
                <option key={s.sectionId} value={s.sectionId}>
                  {s.gradeYear}.º Año &quot;{s.sectionLetter}&quot; ·{" "}
                  {s.mencionName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Título del proyecto
            </label>
            <Input
              required
              minLength={4}
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Automatización de inventario escolar"
              className="rounded-xl border-0 bg-muted text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Línea productiva
            </label>
            <Input
              required
              minLength={3}
              maxLength={120}
              value={productiveLine}
              onChange={(e) => setProductiveLine(e.target.value)}
              className="rounded-xl border-0 bg-muted text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Comunidad / Beneficiario
            </label>
            <Input
              maxLength={240}
              value={community}
              onChange={(e) => setCommunity(e.target.value)}
              placeholder="Espacio escolar o comunidad..."
              className="rounded-xl border-0 bg-muted text-xs"
            />
          </div>

          <div>
            <p className="mb-1 text-xs font-semibold">
              Estudiantes disponibles ({selectedIds.length}/6)
            </p>
            {availableStudents.length === 0 ? (
              <p className="rounded-xl bg-muted p-3 text-xs text-muted-foreground">
                Todos los estudiantes de esta sección ya están asignados a un proyecto PEST.
              </p>
            ) : (
              <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl bg-muted p-2">
                {availableStudents.map((st) => (
                  <label
                    key={st.userId}
                    className="flex cursor-pointer items-center gap-2 rounded-lg bg-card px-2.5 py-1.5 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(st.userId)}
                      onChange={() => toggleStudent(st.userId)}
                      className="accent-[var(--fy-700)]"
                    />
                    <span>{st.fullName}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <AppMagneticButton
            type="submit"
            disabled={saving || selectedIds.length === 0 || title.trim().length < 4}
            className="w-full justify-center"
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <FolderPlus className="size-4" aria-hidden="true" />
            )}
            <span>Crear equipo activo</span>
          </AppMagneticButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TeacherReportsPanel({
  project,
  onSaved,
}: {
  project: PestProjectDetailDto;
  onSaved: () => void;
}) {
  const [feedbackDrafts, setFeedbackDrafts] = React.useState<
    Record<string, string>
  >({});
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const handleReview = async (
    reportId: string,
    reviewStatus: "approved" | "changes_requested"
  ) => {
    if (busyId) return;
    const feedback = (feedbackDrafts[reportId] ?? "").trim();
    if (reviewStatus === "changes_requested" && feedback.length < 4) {
      toast.info("Indica qué ajustes debe realizar el equipo antes de reenviar.");
      return;
    }

    setBusyId(reportId);
    try {
      const res = await reviewPestReportAction({
        reportId,
        reviewStatus,
        tutorFeedback: feedback,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      onSaved();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppCard className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <AppCardTitle>
          Entregas PDF de Anteproyecto e Informe Final ({project.reports.length})
        </AppCardTitle>
        <FileText className="size-4 text-[var(--fy-mark)]" aria-hidden="true" />
      </div>

      {project.reports.length === 0 ? (
        <div className="rounded-[14px] bg-muted p-6 text-center text-xs text-muted-foreground">
          Este equipo aún no ha subido versiones PDF del Anteproyecto o Informe Final.
        </div>
      ) : (
        <ul className="space-y-3">
          {project.reports.map((rep) => (
            <li
              key={rep.id}
              className="space-y-2.5 rounded-[16px] bg-muted p-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fy-text)]">
                    {PEST_REPORT_KIND_LABELS[rep.documentKind]} v
                    {rep.versionNumber}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                      REPORT_STATUS_TONE[rep.reviewStatus]
                    )}
                  >
                    {PEST_REPORT_STATUS_LABELS[rep.reviewStatus]}
                  </span>
                  <span className="font-semibold text-foreground">
                    {rep.fileName}
                  </span>
                </div>

                <a
                  href={`/api/proyectos/informe/${rep.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="siga-chip siga-focus inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold"
                >
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  <span>Abrir PDF</span>
                </a>
              </div>

              <p className="text-[11px] text-muted-foreground">
                Subido por {rep.uploadedByName} ·{" "}
                {Math.max(1, Math.round(rep.fileSizeBytes / 1024))} KB
              </p>

              {rep.studentNotes ? (
                <p className="rounded-xl bg-card p-2.5 text-xs text-foreground">
                  Nota del equipo: {rep.studentNotes}
                </p>
              ) : null}

              {rep.tutorFeedback ? (
                <p className="rounded-xl bg-card p-2.5 text-xs text-muted-foreground">
                  <strong className="text-foreground">Última revisión:</strong>{" "}
                  {rep.tutorFeedback}
                </p>
              ) : null}

              <div className="space-y-2 pt-1">
                <Textarea
                  rows={2}
                  maxLength={1500}
                  value={feedbackDrafts[rep.id] ?? rep.tutorFeedback ?? ""}
                  onChange={(e) =>
                    setFeedbackDrafts((prev) => ({
                      ...prev,
                      [rep.id]: e.target.value,
                    }))
                  }
                  placeholder="Observaciones metodológicas, formato de normas o aval de entrega..."
                  className="rounded-xl border-0 bg-card text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <AppMagneticButton
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => handleReview(rep.id, "approved")}
                    className="h-8 text-xs"
                  >
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    <span>Aprobar versión</span>
                  </AppMagneticButton>
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => handleReview(rep.id, "changes_requested")}
                    className="siga-chip siga-focus inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold"
                  >
                    <span>Solicitar ajustes</span>
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </AppCard>
  );
}
