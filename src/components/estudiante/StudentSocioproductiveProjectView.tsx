"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  Coins,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  FileUp,
  FolderKanban,
  Loader2,
  MessageSquareText,
  PackagePlus,
  Palette,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  AppCard,
  AppCardTitle,
  AppMagneticButton,
  AppProgressGauge,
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
  createPestLogAction,
  createPestProjectAction,
  deletePestTaskAction,
  savePestBudgetAction,
  savePestTaskAction,
  updatePestProjectSheetAction,
} from "@/features/proyectos/projects-actions";
import type {
  PestBrandAssetDto,
  PestProjectDetailDto,
  PestProjectReportDto,
  PestProjectTaskDto,
  PestReferenceGuideDto,
  StudentPestWorkspaceData,
} from "@/features/proyectos/projects-data";
import { computePestBudgetSummary } from "@/features/proyectos/projects-metrics";
import { compressImageToWebpClient } from "@/lib/storage/media-optimizer";
import {
  getSuggestedProductiveLines,
  MAX_PEST_REPORT_BYTES,
  PEST_APPROVAL_LABELS,
  PEST_BUDGET_CATEGORIES,
  PEST_BUDGET_CATEGORY_LABELS,
  PEST_BUDGET_FUNDING_LABELS,
  PEST_BUDGET_FUNDING_SOURCES,
  PEST_FEEDBACK_VERDICT_LABELS,
  PEST_FERIA_LABELS,
  PEST_MEMBER_ROLE_LABELS,
  PEST_MEMBER_ROLES,
  PEST_PDF_TEMPLATES_CATALOG,
  PEST_PHASE_META,
  PEST_PHASES,
  PEST_REPORT_KIND_LABELS,
  PEST_REPORT_KINDS,
  PEST_REPORT_STATUS_LABELS,
  PEST_RUBRIC_DIMENSIONS,
  type PestBudgetCategory,
  type PestBudgetFundingSource,
  type PestBudgetItem,
  type PestFodaMatrix,
  type PestMaterialItem,
  type PestMemberRole,
  type PestPdfTemplateKey,
  type PestPhase,
  type PestReportKind,
  type PestReportStatus,
  type PestTaskPriority,
  type PestTaskStatus,
} from "@/lib/validators/proyectos";

type StudentPestTab = "ficha" | "plan" | "bitacora" | "informes" | "tutoria";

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

const PRIORITY_LABELS: Record<PestTaskPriority, string> = {
  low: "Baja",
  medium: "Media",
  high: "Alta",
};

const TASK_STATUS_LABELS: Record<PestTaskStatus, string> = {
  todo: "Por hacer",
  in_progress: "En progreso",
  done: "Completada",
};

const NEXT_TASK_STATUS: Record<PestTaskStatus, PestTaskStatus> = {
  todo: "in_progress",
  in_progress: "done",
  done: "todo",
};

const MATERIAL_SOURCE_LABELS: Record<PestMaterialItem["source"], string> = {
  equipo: "Aporte del equipo",
  institucion: "Plantel",
  comunidad: "Comunidad",
  reutilizado: "Material reutilizado",
};

const FODA_QUADRANTS: ReadonlyArray<{
  key: keyof PestFodaMatrix;
  label: string;
  hint: string;
}> = [
  {
    key: "fortalezas",
    label: "Fortalezas (Internas)",
    hint: "Capacidades del equipo y recursos técnicos disponibles",
  },
  {
    key: "oportunidades",
    label: "Oportunidades (Externas)",
    hint: "Apoyo comunitario, necesidades reales o alianzas",
  },
  {
    key: "debilidades",
    label: "Debilidades (Internas)",
    hint: "Limitaciones de tiempo, equipos o formación por reforzar",
  },
  {
    key: "amenazas",
    label: "Amenazas (Externas)",
    hint: "Factores externos que pueden retrasar el proyecto",
  },
];

function getTodayCaracasIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function StudentSocioproductiveProjectView({
  initialData,
}: {
  initialData: StudentPestWorkspaceData;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<StudentPestTab>("ficha");
  const [pdfBusy, setPdfBusy] = React.useState(false);

  const project = initialData.activeProject;
  const canEdit =
    project !== null &&
    (project.approvalStatus === "proposed" ||
      project.approvalStatus === "active" ||
      project.approvalStatus === "changes_requested");

  const handleDownloadPdf = React.useCallback(
    async (target: PestProjectDetailDto) => {
      if (pdfBusy) return;
      setPdfBusy(true);
      try {
        await downloadSocioproductiveProjectPdf(target);
        toast.success("Dossier socioproductivo descargado en PDF.");
      } catch {
        toast.error("No se pudo generar el PDF en este momento.");
      } finally {
        setPdfBusy(false);
      }
    },
    [pdfBusy]
  );

  const handleDownloadTemplate = React.useCallback(
    async (target: PestProjectDetailDto, templateKey: PestPdfTemplateKey) => {
      if (pdfBusy) return;
      setPdfBusy(true);
      try {
        await downloadPestTemplatePdf(target, templateKey);
        const tpl = PEST_PDF_TEMPLATES_CATALOG.find(
          (item) => item.key === templateKey
        );
        toast.success(
          `${tpl?.title ?? "Formato oficial"} descargado en PDF.`
        );
      } catch {
        toast.error("No se pudo generar la planilla PDF en este momento.");
      } finally {
        setPdfBusy(false);
      }
    },
    [pdfBusy]
  );

  // Vista sin proyecto activo (1.º a 5.º año): Guía metodológica + Propuesta de equipo
  if (!project) {
    return (
      <AppViewMotion className="flex flex-col gap-5 pb-10">
        <AppViewHead
          title="Proyecto Socioproductivo"
          sub={
            initialData.enrollment
              ? `${initialData.enrollment.mencionName} · ${initialData.enrollment.gradeYear}.º Año "${initialData.enrollment.sectionLetter}" · 8 h/semana`
              : "Área PEST · Formación socioproductiva y tecnológica"
          }
        />

        {/* Guía visual de las 4 fases MPPE */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {PEST_PHASES.map((phaseKey) => {
            const meta = PEST_PHASE_META[phaseKey];
            return (
              <AppCard key={phaseKey} className="flex flex-col justify-between">
                <div>
                  <span className="inline-flex rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fy-text)]">
                    Fase {meta.order}
                  </span>
                  <h3 className="mt-2.5 text-sm font-semibold text-foreground">
                    {meta.label.replace(/^Fase [IV]+ · /, "")}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {meta.description}
                  </p>
                </div>
                <p className="mt-3 border-t border-border pt-2.5 text-[11px] font-medium text-muted-foreground">
                  Entregable: {meta.deliverableHint}
                </p>
              </AppCard>
            );
          })}
        </section>

        {initialData.enrollment ? (
          <StudentProposalForm
            data={initialData}
            onCreated={() => router.refresh()}
          />
        ) : (
          <AppCard>
            <AppCardTitle>Matrícula no disponible</AppCardTitle>
            <p className="mt-1.5 text-sm text-muted-foreground">
              No se encontró una matrícula activa vigente para asociar un proyecto socioproductivo en este período.
            </p>
          </AppCard>
        )}

        <BrandAndGuidesKitCard
          brandAssets={initialData.brandAssets}
          referenceGuides={initialData.referenceGuides}
        />

        {initialData.historicalProjects.length > 0 ? (
          <HistoricalProjectsSection
            projects={initialData.historicalProjects}
            onDownloadPdf={handleDownloadPdf}
            pdfBusy={pdfBusy}
          />
        ) : null}
      </AppViewMotion>
    );
  }

  // Vista operativa con proyecto PEST activo
  const phaseMeta = PEST_PHASE_META[project.currentPhase];

  return (
    <AppViewMotion className="flex flex-col gap-5 pb-10">
      <AppViewHead
        title={project.title}
        sub={`${project.mencionName} · ${project.sectionLabel} · ${project.productiveLine}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            className={cn(
              "rounded-full border-0 px-3 py-1 text-xs font-semibold",
              APPROVAL_BADGE_TONE[project.approvalStatus]
            )}
          >
            {PEST_APPROVAL_LABELS[project.approvalStatus]}
          </Badge>
          <button
            type="button"
            onClick={() => handleDownloadPdf(project)}
            disabled={pdfBusy}
            className="siga-chip siga-focus inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-50"
          >
            {pdfBusy ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="size-3.5" aria-hidden="true" />
            )}
            <span>Ficha PDF</span>
          </button>
        </div>
      </AppViewHead>

      {/* Fila Bento de 4 KPIs */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <AppStatCard
          hero
          title="Fase metodológica"
          value={phaseMeta.order}
          suffix=" / 4"
          trendBadge={phaseMeta.shortLabel}
          trendPositive
          note={`${project.metrics.methodologicalCompletenessPct}% ficha completada`}
        />

        <AppStatCard
          title="Hitos completados"
          value={project.metrics.tasksDone}
          suffix={` / ${project.metrics.tasksTotal}`}
          trendBadge={
            project.metrics.tasksInProgress > 0
              ? `${project.metrics.tasksInProgress} en curso`
              : "Plan de acción"
          }
          trendPositive={project.metrics.tasksDone > 0}
          note="Actividades del equipo por fase"
          onOpen={() => setActiveTab("plan")}
          actionLabel="Abrir plan de acción"
        />

        <AppStatCard
          title="Bitácoras semanales"
          value={project.metrics.weeklyLogsCount}
          trendBadge={
            project.metrics.isStalled
              ? `Sin registro (${project.metrics.daysSinceLastActivity} d)`
              : "Seguimiento activo"
          }
          trendPositive={!project.metrics.isStalled}
          note={`${project.members.length} integrantes · Tutor: ${
            project.tutorName ?? "Por asignar"
          }`}
          onOpen={() => setActiveTab("bitacora")}
          actionLabel="Ir a bitácora"
        />

        <AppStatCard
          title="Evaluación y Feria"
          value={project.rubricTotal}
          fallbackText="—"
          suffix={project.rubricTotal !== null ? " / 20" : ""}
          trendBadge={PEST_FERIA_LABELS[project.feriaStatus]}
          trendPositive={project.feriaStatus !== "none"}
          note={
            project.feriaStandLabel
              ? `Stand asignado: ${project.feriaStandLabel}`
              : "Rúbrica formativa PEST"
          }
          onOpen={() => setActiveTab("tutoria")}
          actionLabel="Ver evaluación y Feria"
        />
      </section>

      {/* Navegación interna por pestañas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AppSegmented
          id="student-pest-tabs"
          label="Secciones del proyecto socioproductivo"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { id: "ficha", label: "Ficha y FODA" },
            { id: "plan", label: "Plan y Presupuesto" },
            { id: "bitacora", label: "Bitácora e Insumos" },
            {
              id: "informes",
              label: "Informes y Kit MPPE",
              count: project.reports.length > 0 ? project.reports.length : undefined,
            },
            { id: "tutoria", label: "Tutoría y Feria" },
          ]}
        />

        {project.approvalStatus === "proposed" ? (
          <p className="text-xs font-medium text-[var(--fy-amber)]">
            Propuesta pendiente de validación por tu docente tutor. Puedes seguir completando la ficha.
          </p>
        ) : null}
        {project.approvalStatus === "changes_requested" ? (
          <p className="text-xs font-medium text-[var(--fy-rose)]">
            Tu tutor solicitó ajustes. Revisa la pestaña Tutoría y Feria y actualiza tu ficha.
          </p>
        ) : null}
      </div>

      {activeTab === "ficha" ? (
        <ProjectSheetTab
          project={project}
          canEdit={canEdit}
          onSaved={() => router.refresh()}
        />
      ) : null}

      {activeTab === "plan" ? (
        <div className="space-y-4">
          <ProjectTasksTab
            project={project}
            canEdit={canEdit}
            onSaved={() => router.refresh()}
          />
          <ProjectBudgetSection
            key={`${project.id}-${project.updatedAt}`}
            project={project}
            canEdit={canEdit}
            onSaved={() => router.refresh()}
            onDownloadBudgetPdf={() =>
              handleDownloadTemplate(project, "planilla_presupuesto")
            }
            pdfBusy={pdfBusy}
          />
        </div>
      ) : null}

      {activeTab === "bitacora" ? (
        <ProjectLogsTab
          project={project}
          canEdit={canEdit}
          onSaved={() => router.refresh()}
        />
      ) : null}

      {activeTab === "informes" ? (
        <ProjectReportsAndKitTab
          project={project}
          canUpload={project.approvalStatus !== "archived"}
          brandAssets={initialData.brandAssets}
          referenceGuides={initialData.referenceGuides}
          onUploaded={() => router.refresh()}
          onDownloadTemplate={(tpl) => handleDownloadTemplate(project, tpl)}
          pdfBusy={pdfBusy}
        />
      ) : null}

      {activeTab === "tutoria" ? <ProjectTutorAndFeriaTab project={project} /> : null}

      {initialData.historicalProjects.length > 0 ? (
        <HistoricalProjectsSection
          projects={initialData.historicalProjects}
          onDownloadPdf={handleDownloadPdf}
          pdfBusy={pdfBusy}
        />
      ) : null}
    </AppViewMotion>
  );
}

function StudentProposalForm({
  data,
  onCreated,
}: {
  data: StudentPestWorkspaceData;
  onCreated: () => void;
}) {
  const enrollment = data.enrollment!;
  const suggestedLines = getSuggestedProductiveLines(enrollment.mencionCode);

  const [title, setTitle] = React.useState("");
  const [productiveLine, setProductiveLine] = React.useState<string>(
    suggestedLines[0] ?? ""
  );
  const [communityBeneficiary, setCommunityBeneficiary] = React.useState("");
  const [problemStatement, setProblemStatement] = React.useState("");
  const [generalObjective, setGeneralObjective] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([
    data.studentUserId,
  ]);
  const [leaderId, setLeaderId] = React.useState<string>(data.studentUserId);
  const [submitting, setSubmitting] = React.useState(false);
  const submitLockRef = React.useRef(false);

  const toggleMember = (uid: string) => {
    if (uid === data.studentUserId) return;
    setSelectedIds((prev) => {
      if (prev.includes(uid)) {
        const next = prev.filter((id) => id !== uid);
        if (leaderId === uid) setLeaderId(data.studentUserId);
        return next;
      }
      if (prev.length >= 6) {
        toast.info("Un equipo PEST admite hasta 6 integrantes.");
        return prev;
      }
      return [...prev, uid];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);

    try {
      const res = await createPestProjectAction({
        sectionId: enrollment.sectionId,
        title,
        productiveLine,
        communityBeneficiary,
        problemStatement,
        generalObjective,
        memberUserIds: selectedIds,
        leaderUserId: leaderId,
      });

      if (!res.ok) {
        toast.error(res.message);
        return;
      }

      toast.success(res.message);
      onCreated();
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const availableClassmates = data.classmates.filter(
    (c) => !c.hasActiveProject || c.userId === data.studentUserId
  );

  return (
    <AppCard>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <AppCardTitle>Proponer Proyecto Socioproductivo</AppCardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Conformarás el equipo con compañeros de {enrollment.gradeYear}.º Año &quot;
            {enrollment.sectionLetter}&quot;. Tu docente tutor PEST{" "}
            {data.assignedSectionTutor
              ? `(${data.assignedSectionTutor.fullName})`
              : "asignado"}{" "}
            validará la propuesta.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
          <Users className="size-3.5" aria-hidden="true" />
          {selectedIds.length} / 6 integrantes
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div>
            <label
              htmlFor="pest-title"
              className="mb-1.5 block text-xs font-semibold text-foreground"
            >
              Título tentativo del proyecto
            </label>
            <Input
              id="pest-title"
              required
              minLength={4}
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Sistema de inventario web para la cantina escolar"
              className="rounded-xl border-0 bg-muted"
            />
          </div>

          <div>
            <label
              htmlFor="pest-line"
              className="mb-1.5 block text-xs font-semibold text-foreground"
            >
              Línea productiva de la mención
            </label>
            <Input
              id="pest-line"
              required
              minLength={3}
              maxLength={120}
              value={productiveLine}
              onChange={(e) => setProductiveLine(e.target.value)}
              className="rounded-xl border-0 bg-muted"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {suggestedLines.map((line) => (
                <button
                  key={line}
                  type="button"
                  onClick={() => setProductiveLine(line)}
                  className={cn(
                    "siga-focus rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                    productiveLine === line
                      ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  )}
                >
                  {line}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="pest-community"
              className="mb-1.5 block text-xs font-semibold text-foreground"
            >
              Comunidad, espacio escolar o sector beneficiado (Punto y círculo)
            </label>
            <Input
              id="pest-community"
              maxLength={240}
              value={communityBeneficiary}
              onChange={(e) => setCommunityBeneficiary(e.target.value)}
              placeholder="Ej. Laboratorio de Informática y emprendedores de Unare II"
              className="rounded-xl border-0 bg-muted"
            />
          </div>

          <div>
            <label
              htmlFor="pest-problem"
              className="mb-1.5 block text-xs font-semibold text-foreground"
            >
              Situación o necesidad detectada (Diagnóstico inicial)
            </label>
            <Textarea
              id="pest-problem"
              rows={3}
              maxLength={1500}
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              placeholder="Describe brevemente qué problema observaron y por qué requiere solución técnica..."
              className="rounded-xl border-0 bg-muted"
            />
          </div>

          <div>
            <label
              htmlFor="pest-objective"
              className="mb-1.5 block text-xs font-semibold text-foreground"
            >
              Objetivo general inicial
            </label>
            <Textarea
              id="pest-objective"
              rows={2}
              maxLength={600}
              value={generalObjective}
              onChange={(e) => setGeneralObjective(e.target.value)}
              placeholder="Ej. Diseñar e implementar un prototipo funcional para..."
              className="rounded-xl border-0 bg-muted"
            />
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-[16px] bg-muted p-4 lg:col-span-5">
          <div>
            <h3 className="text-xs font-semibold text-foreground">
              Integrantes de tu sección ({enrollment.gradeYear}.º &quot;
              {enrollment.sectionLetter}&quot;)
            </h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Selecciona entre 1 y 6 compañeros disponibles y define quién coordina el equipo.
            </p>

            <div className="siga-scroll mt-3 max-h-[290px] space-y-1.5 overflow-y-auto pr-1">
              {availableClassmates.map((mate) => {
                const checked = selectedIds.includes(mate.userId);
                const isSelf = mate.userId === data.studentUserId;
                return (
                  <div
                    key={mate.userId}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition-colors",
                      checked ? "bg-card shadow-[var(--fy-shadow)]" : "bg-card/50"
                    )}
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isSelf}
                        onChange={() => toggleMember(mate.userId)}
                        className="accent-[var(--fy-700)]"
                      />
                      <span className="truncate font-medium text-foreground">
                        {mate.fullName}
                        {isSelf ? " (Tú)" : ""}
                      </span>
                    </label>
                    {checked ? (
                      <button
                        type="button"
                        onClick={() => setLeaderId(mate.userId)}
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                          leaderId === mate.userId
                            ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                            : "bg-muted text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {leaderId === mate.userId ? "Líder" : "Elegir líder"}
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-border">
            <AppMagneticButton
              type="submit"
              disabled={submitting || title.trim().length < 4}
              className="w-full justify-center"
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="size-4" aria-hidden="true" />
              )}
              <span>
                {submitting ? "Enviando propuesta..." : "Enviar propuesta al tutor"}
              </span>
            </AppMagneticButton>
          </div>
        </div>
      </form>
    </AppCard>
  );
}

function ProjectSheetTab({
  project,
  canEdit,
  onSaved,
}: {
  project: PestProjectDetailDto;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [title, setTitle] = React.useState(project.title);
  const [productiveLine, setProductiveLine] = React.useState(
    project.productiveLine
  );
  const [communityBeneficiary, setCommunityBeneficiary] = React.useState(
    project.communityBeneficiary
  );
  const [problemStatement, setProblemStatement] = React.useState(
    project.problemStatement
  );
  const [generalObjective, setGeneralObjective] = React.useState(
    project.generalObjective
  );
  const [specificObjectives, setSpecificObjectives] = React.useState<string[]>(
    project.specificObjectives
  );
  const [newObjective, setNewObjective] = React.useState("");
  const [foda, setFoda] = React.useState<PestFodaMatrix>(project.fodaMatrix);
  const [fodaDrafts, setFodaDrafts] = React.useState<
    Record<keyof PestFodaMatrix, string>
  >({
    fortalezas: "",
    oportunidades: "",
    debilidades: "",
    amenazas: "",
  });
  const [systematization, setSystematization] = React.useState(
    project.systematizationSummary
  );
  const [memberRoles, setMemberRoles] = React.useState<
    Record<string, PestMemberRole>
  >(() => {
    const init: Record<string, PestMemberRole> = {};
    for (const m of project.members) init[m.userId] = m.memberRole;
    return init;
  });
  const [saving, setSaving] = React.useState(false);
  const saveLockRef = React.useRef(false);

  const addObjective = () => {
    const clean = newObjective.trim();
    if (clean.length < 3 || specificObjectives.length >= 6) return;
    setSpecificObjectives((prev) => [...prev, clean]);
    setNewObjective("");
  };

  const addFodaItem = (quadrant: keyof PestFodaMatrix) => {
    const clean = fodaDrafts[quadrant].trim();
    if (clean.length < 2 || foda[quadrant].length >= 10) return;
    setFoda((prev) => ({
      ...prev,
      [quadrant]: [...prev[quadrant], clean],
    }));
    setFodaDrafts((prev) => ({ ...prev, [quadrant]: "" }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || saveLockRef.current) return;
    saveLockRef.current = true;
    setSaving(true);
    try {
      const res = await updatePestProjectSheetAction({
        projectId: project.id,
        title,
        productiveLine,
        communityBeneficiary,
        problemStatement,
        generalObjective,
        specificObjectives,
        fodaMatrix: foda,
        systematizationSummary: systematization,
        memberRoles: project.members.map((m) => ({
          userId: m.userId,
          memberRole: memberRoles[m.userId] ?? m.memberRole,
        })),
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      onSaved();
    } finally {
      saveLockRef.current = false;
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Columna principal (8 cols): Diagnóstico, Objetivos, FODA y Sistematización */}
      <div className="space-y-4 xl:col-span-8">
        <AppCard className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <AppCardTitle>Identidad y Propuesta (Fases I y II)</AppCardTitle>
            {canEdit ? (
              <AppMagneticButton type="submit" disabled={saving}>
                {saving ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                )}
                <span>{saving ? "Guardando..." : "Guardar ficha"}</span>
              </AppMagneticButton>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Título del proyecto
              </label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={!canEdit}
                maxLength={180}
                className="rounded-xl border-0 bg-muted"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Línea productiva
              </label>
              <Input
                value={productiveLine}
                onChange={(e) => setProductiveLine(e.target.value)}
                disabled={!canEdit}
                maxLength={120}
                className="rounded-xl border-0 bg-muted"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">
              Comunidad o espacio beneficiado (Punto y círculo)
            </label>
            <Input
              value={communityBeneficiary}
              onChange={(e) => setCommunityBeneficiary(e.target.value)}
              disabled={!canEdit}
              maxLength={240}
              placeholder="Ej. Estudiantes de 1.º a 3.º año y comunidad de Unare II"
              className="rounded-xl border-0 bg-muted"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">
              Delimitación del problema y diagnóstico
            </label>
            <Textarea
              rows={3}
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              disabled={!canEdit}
              maxLength={1500}
              placeholder="Explica la necesidad detectada y su impacto socioproductivo..."
              className="rounded-xl border-0 bg-muted"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">
              Objetivo general
            </label>
            <Textarea
              rows={2}
              value={generalObjective}
              onChange={(e) => setGeneralObjective(e.target.value)}
              disabled={!canEdit}
              maxLength={600}
              className="rounded-xl border-0 bg-muted"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">
              Objetivos específicos ({specificObjectives.length}/6)
            </label>
            {specificObjectives.length > 0 ? (
              <ul className="mb-2 space-y-1.5">
                {specificObjectives.map((obj, idx) => (
                  <li
                    key={`${obj}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2 text-xs"
                  >
                    <span>
                      {idx + 1}. {obj}
                    </span>
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() =>
                          setSpecificObjectives((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label="Quitar objetivo específico"
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {canEdit && specificObjectives.length < 6 ? (
              <div className="flex gap-2">
                <Input
                  value={newObjective}
                  onChange={(e) => setNewObjective(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addObjective();
                    }
                  }}
                  maxLength={240}
                  placeholder="Añadir objetivo específico..."
                  className="rounded-xl border-0 bg-muted text-xs"
                />
                <button
                  type="button"
                  onClick={addObjective}
                  className="siga-chip siga-focus inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium transition-colors"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>Agregar</span>
                </button>
              </div>
            ) : null}
          </div>
        </AppCard>

        {/* Matriz FODA interactiva */}
        <AppCard>
          <AppCardTitle>Matriz FODA (Diagnóstico Participativo)</AppCardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Resume los factores internos y externos identificados antes de pasar a ejecución.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {FODA_QUADRANTS.map((q) => (
              <div
                key={q.key}
                className="flex flex-col justify-between rounded-[14px] bg-muted p-3.5"
              >
                <div>
                  <p className="text-xs font-semibold text-foreground">
                    {q.label}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{q.hint}</p>
                  <ul className="mt-2.5 space-y-1.5">
                    {foda[q.key].length === 0 ? (
                      <li className="text-[11px] italic text-muted-foreground">
                        Sin elementos aún.
                      </li>
                    ) : (
                      foda[q.key].map((item, idx) => (
                        <li
                          key={`${q.key}-${idx}`}
                          className="flex items-start justify-between gap-2 rounded-lg bg-card px-2.5 py-1.5 text-xs shadow-[var(--fy-shadow)]"
                        >
                          <span>{item}</span>
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() =>
                                setFoda((prev) => ({
                                  ...prev,
                                  [q.key]: prev[q.key].filter(
                                    (_, i) => i !== idx
                                  ),
                                }))
                              }
                              aria-label={`Eliminar de ${q.label}`}
                              className="mt-0.5 shrink-0 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3" />
                            </button>
                          ) : null}
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                {canEdit && foda[q.key].length < 10 ? (
                  <div className="mt-3 flex gap-1.5">
                    <Input
                      value={fodaDrafts[q.key]}
                      onChange={(e) =>
                        setFodaDrafts((prev) => ({
                          ...prev,
                          [q.key]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addFodaItem(q.key);
                        }
                      }}
                      maxLength={160}
                      placeholder="Nuevo punto..."
                      className="h-8 rounded-lg border-0 bg-card text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => addFodaItem(q.key)}
                      aria-label={`Agregar a ${q.label}`}
                      className="siga-focus grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--fy-soft)] text-[var(--fy-text)]"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </AppCard>

        {/* Sistematización Fase IV */}
        <AppCard>
          <AppCardTitle>Sistematización y Aprendizajes (Fase IV)</AppCardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Conclusiones, logros alcanzados, impacto comunitario y recomendaciones de sostenibilidad.
          </p>
          <Textarea
            rows={4}
            value={systematization}
            onChange={(e) => setSystematization(e.target.value)}
            disabled={!canEdit}
            maxLength={2000}
            placeholder="Describe los resultados obtenidos, dificultades superadas y aprendizajes técnicos del equipo..."
            className="mt-3 rounded-xl border-0 bg-muted"
          />
        </AppCard>
      </div>

      {/* Columna lateral (4 cols): Gauge metodológico + Integrantes + Tutor */}
      <div className="space-y-4 xl:col-span-4">
        <AppCard className="flex flex-col">
          <AppCardTitle>Completitud metodológica</AppCardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Diagnóstico, FODA, objetivos, hitos y bitácora
          </p>
          <AppProgressGauge
            completed={project.metrics.methodologicalCompletenessPct}
            inProgress={0}
            pending={Math.max(0, 100 - project.metrics.methodologicalCompletenessPct)}
            centerLabel="Ficha PEST"
            legend={{
              completed: "Completado",
              inProgress: "En curso",
              pending: "Por completar",
            }}
          />
        </AppCard>

        <AppCard>
          <AppCardTitle>Equipo y Roles</AppCardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Docente tutor:{" "}
            <strong className="font-semibold text-foreground">
              {project.tutorName ?? "Pendiente por asignar"}
            </strong>
          </p>

          <ul className="mt-3 space-y-2">
            {project.members.map((member) => (
              <li
                key={member.id}
                className="flex flex-col gap-1.5 rounded-[14px] bg-muted p-3"
              >
                <span className="text-xs font-semibold text-foreground">
                  {member.fullName}
                </span>
                <select
                  aria-label={`Rol de ${member.fullName}`}
                  disabled={!canEdit}
                  value={memberRoles[member.userId] ?? member.memberRole}
                  onChange={(e) =>
                    setMemberRoles((prev) => ({
                      ...prev,
                      [member.userId]: e.target.value as PestMemberRole,
                    }))
                  }
                  className="siga-focus h-8 rounded-lg bg-card px-2.5 text-[11.5px] font-medium text-foreground outline-none"
                >
                  {PEST_MEMBER_ROLES.map((roleKey) => (
                    <option key={roleKey} value={roleKey}>
                      {PEST_MEMBER_ROLE_LABELS[roleKey]}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </AppCard>
      </div>
    </form>
  );
}

function ProjectTasksTab({
  project,
  canEdit,
  onSaved,
}: {
  project: PestProjectDetailDto;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [phase, setPhase] = React.useState<PestPhase>(project.currentPhase);
  const [title, setTitle] = React.useState("");
  const [assigneeId, setAssigneeId] = React.useState<string>("");
  const [dueDate, setDueDate] = React.useState<string>("");
  const [priority, setPriority] = React.useState<PestTaskPriority>("medium");
  const [verificationSource, setVerificationSource] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [busyTaskId, setBusyTaskId] = React.useState<string | null>(null);
  const lockRef = React.useRef(false);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || lockRef.current) return;
    lockRef.current = true;
    setSaving(true);
    try {
      const res = await savePestTaskAction({
        projectId: project.id,
        taskId: null,
        phase,
        title,
        description: "",
        assigneeUserId: assigneeId || null,
        dueDate: dueDate || null,
        priority,
        status: "todo",
        verificationSource,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setTitle("");
      setVerificationSource("");
      toast.success(res.message);
      onSaved();
    } finally {
      lockRef.current = false;
      setSaving(false);
    }
  };

  const handleCycleStatus = async (task: PestProjectTaskDto) => {
    if (!canEdit || busyTaskId) return;
    setBusyTaskId(task.id);
    try {
      const res = await savePestTaskAction({
        projectId: project.id,
        taskId: task.id,
        phase: task.phase,
        title: task.title,
        description: task.description,
        assigneeUserId: task.assigneeUserId,
        dueDate: task.dueDate,
        priority: task.priority,
        status: NEXT_TASK_STATUS[task.status],
        verificationSource: task.verificationSource,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      onSaved();
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleDelete = async (taskId: string) => {
    if (!canEdit || busyTaskId) return;
    setBusyTaskId(taskId);
    try {
      const res = await deletePestTaskAction({
        projectId: project.id,
        taskId,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      onSaved();
    } finally {
      setBusyTaskId(null);
    }
  };

  return (
    <div className="space-y-4">
      {canEdit ? (
        <AppCard>
          <AppCardTitle>Nueva actividad en el Plan de Acción</AppCardTitle>
          <form
            onSubmit={handleAddTask}
            className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6"
          >
            <div className="lg:col-span-2">
              <Input
                required
                minLength={2}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="¿Qué actividad van a realizar?"
                className="rounded-xl border-0 bg-muted text-xs"
              />
            </div>

            <select
              aria-label="Fase metodológica"
              value={phase}
              onChange={(e) => setPhase(e.target.value as PestPhase)}
              className="siga-focus h-9 rounded-xl bg-muted px-3 text-xs font-medium text-foreground outline-none"
            >
              {PEST_PHASES.map((p) => (
                <option key={p} value={p}>
                  {PEST_PHASE_META[p].shortLabel}
                </option>
              ))}
            </select>

            <select
              aria-label="Responsable"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="siga-focus h-9 rounded-xl bg-muted px-3 text-xs font-medium text-foreground outline-none"
            >
              <option value="">Todo el equipo</option>
              {project.members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.fullName}
                </option>
              ))}
            </select>

            <Input
              type="date"
              aria-label="Fecha límite"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-xl border-0 bg-muted text-xs"
            />

            <select
              aria-label="Prioridad"
              value={priority}
              onChange={(e) => setPriority(e.target.value as PestTaskPriority)}
              className="siga-focus h-9 rounded-xl bg-muted px-3 text-xs font-medium text-foreground outline-none"
            >
              <option value="high">Prioridad Alta</option>
              <option value="medium">Prioridad Media</option>
              <option value="low">Prioridad Baja</option>
            </select>

            <div className="sm:col-span-2 lg:col-span-5">
              <Input
                value={verificationSource}
                onChange={(e) => setVerificationSource(e.target.value)}
                maxLength={200}
                placeholder="Fuente de verificación (ej. encuesta aplicada, croquis, prototipo probado)"
                className="rounded-xl border-0 bg-muted text-xs"
              />
            </div>

            <AppMagneticButton
              type="submit"
              disabled={saving || title.trim().length < 2}
              className="h-9 justify-center"
            >
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="size-3.5" aria-hidden="true" />
              )}
              <span>Añadir hito</span>
            </AppMagneticButton>
          </form>
        </AppCard>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {PEST_PHASES.map((phaseKey) => {
          const meta = PEST_PHASE_META[phaseKey];
          const phaseTasks = project.tasks.filter((t) => t.phase === phaseKey);
          return (
            <AppCard key={phaseKey} className="flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <AppCardTitle>{meta.label}</AppCardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {meta.deliverableHint}
                  </p>
                </div>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold tabular-nums text-foreground">
                  {phaseTasks.filter((t) => t.status === "done").length}/
                  {phaseTasks.length}
                </span>
              </div>

              {phaseTasks.length === 0 ? (
                <div className="mt-4 rounded-[14px] bg-muted p-4 text-center text-xs text-muted-foreground">
                  No hay actividades registradas en esta fase todavía.
                </div>
              ) : (
                <ul className="mt-3.5 space-y-2">
                  {phaseTasks.map((task) => (
                    <li
                      key={task.id}
                      className="flex items-start justify-between gap-3 rounded-[14px] bg-muted p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "text-xs font-semibold text-foreground",
                            task.status === "done" &&
                              "line-through opacity-70"
                          )}
                        >
                          {task.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          <span>{task.assigneeName ?? "Equipo completo"}</span>
                          {task.dueDate ? (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Calendar className="size-3" aria-hidden="true" />
                              {task.dueDate}
                            </span>
                          ) : null}
                          <span>· {PRIORITY_LABELS[task.priority]}</span>
                        </div>
                        {task.verificationSource ? (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Verificación: {task.verificationSource}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!canEdit || busyTaskId === task.id}
                          onClick={() => handleCycleStatus(task)}
                          className={cn(
                            "siga-focus rounded-full px-2.5 py-1 text-[11px] font-semibold transition-opacity",
                            task.status === "done"
                              ? "bg-[var(--fy-emerald-bg)] text-[var(--fy-emerald)]"
                              : task.status === "in_progress"
                                ? "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]"
                                : "bg-card text-foreground shadow-[var(--fy-shadow)]"
                          )}
                        >
                          {TASK_STATUS_LABELS[task.status]}
                        </button>
                        {canEdit ? (
                          <button
                            type="button"
                            disabled={busyTaskId === task.id}
                            onClick={() => handleDelete(task.id)}
                            aria-label="Eliminar actividad"
                            className="p-1 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </AppCard>
          );
        })}
      </div>
    </div>
  );
}

function ProjectLogsTab({
  project,
  canEdit,
  onSaved,
}: {
  project: PestProjectDetailDto;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [phase, setPhase] = React.useState<PestPhase>(project.currentPhase);
  const [weekNumber, setWeekNumber] = React.useState<string>("1");
  const [activityDate, setActivityDate] = React.useState<string>(() =>
    getTodayCaracasIso()
  );
  const [title, setTitle] = React.useState("");
  const [summary, setSummary] = React.useState("");
  const [materials, setMaterials] = React.useState<PestMaterialItem[]>([]);
  const [matName, setMatName] = React.useState("");
  const [matQty, setMatQty] = React.useState("1");
  const [matSource, setMatSource] =
    React.useState<PestMaterialItem["source"]>("equipo");
  const [evidenceKey, setEvidenceKey] = React.useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const submitLockRef = React.useRef(false);

  const weeklyLogs = project.logs.filter((l) => l.entryKind === "weekly_log");

  const addMaterial = () => {
    const clean = matName.trim();
    if (clean.length < 2 || materials.length >= 16) return;
    setMaterials((prev) => [
      ...prev,
      {
        item: clean,
        quantity: matQty.trim() || "1",
        source: matSource,
      },
    ]);
    setMatName("");
    setMatQty("1");
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingPhoto(true);
    try {
      const optimized = await compressImageToWebpClient(file, {
        maxWidth: 1280,
        maxHeight: 1280,
        quality: 0.82,
        maxOutputBytes: 512 * 1024,
      });

      const formData = new FormData();
      formData.append("projectId", project.id);
      formData.append("file", optimized.file);

      const res = await fetch("/api/proyectos/evidencia", {
        method: "POST",
        body: formData,
      });
      const body = (await res.json()) as {
        ok?: boolean;
        storageKey?: string;
        message?: string;
      };
      if (!res.ok || !body.ok || !body.storageKey) {
        toast.error(body.message ?? "No se pudo subir la fotografía.");
        return;
      }

      setEvidenceKey(body.storageKey);
      toast.success("Evidencia optimizada (.webp) adjuntada correctamente.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo procesar la fotografía seleccionada."
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);

    try {
      const res = await createPestLogAction({
        projectId: project.id,
        phase,
        weekNumber: weekNumber ? Number(weekNumber) : null,
        activityDate,
        title,
        summary,
        materials,
        evidenceStorageKey: evidenceKey,
        clientMutationId: crypto.randomUUID(),
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setTitle("");
      setSummary("");
      setMaterials([]);
      setEvidenceKey(null);
      toast.success(res.message);
      onSaved();
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {canEdit ? (
        <AppCard className="xl:col-span-5">
          <AppCardTitle>Registrar avance semanal e insumos</AppCardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Documenta las actividades de campo, materiales empleados y fotografía de respaldo.
          </p>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div className="grid grid-cols-3 gap-2">
              <select
                aria-label="Fase"
                value={phase}
                onChange={(e) => setPhase(e.target.value as PestPhase)}
                className="siga-focus col-span-2 h-9 rounded-xl bg-muted px-2.5 text-xs font-medium outline-none"
              >
                {PEST_PHASES.map((p) => (
                  <option key={p} value={p}>
                    {PEST_PHASE_META[p].shortLabel}
                  </option>
                ))}
              </select>
              <Input
                type="number"
                min={1}
                max={40}
                aria-label="Número de semana"
                value={weekNumber}
                onChange={(e) => setWeekNumber(e.target.value)}
                placeholder="Sem."
                className="rounded-xl border-0 bg-muted text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Input
                type="date"
                aria-label="Fecha de la actividad"
                value={activityDate}
                onChange={(e) => setActivityDate(e.target.value)}
                className="rounded-xl border-0 bg-muted text-xs"
              />
              <Input
                required
                minLength={3}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título de la jornada..."
                className="rounded-xl border-0 bg-muted text-xs sm:col-span-2"
              />
            </div>

            <Textarea
              required
              minLength={5}
              maxLength={2000}
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Actividades realizadas, resultados técnicos y acuerdos..."
              className="rounded-xl border-0 bg-muted text-xs"
            />

            {/* Lista de insumos y aportes */}
            <div className="rounded-[14px] bg-muted p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <PackagePlus className="size-3.5 text-[var(--fy-mark)]" />
                Insumos o materiales utilizados ({materials.length})
              </p>
              {materials.length > 0 ? (
                <ul className="mt-2 space-y-1">
                  {materials.map((m, idx) => (
                    <li
                      key={`${m.item}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-card px-2.5 py-1.5 text-[11.5px]"
                    >
                      <span>
                        {m.item} · {m.quantity} ({MATERIAL_SOURCE_LABELS[m.source]})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setMaterials((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label="Quitar insumo"
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-4">
                <Input
                  value={matName}
                  onChange={(e) => setMatName(e.target.value)}
                  placeholder="Material..."
                  maxLength={100}
                  className="h-8 rounded-lg border-0 bg-card text-xs sm:col-span-2"
                />
                <Input
                  value={matQty}
                  onChange={(e) => setMatQty(e.target.value)}
                  placeholder="Cant."
                  maxLength={40}
                  className="h-8 rounded-lg border-0 bg-card text-xs"
                />
                <button
                  type="button"
                  onClick={addMaterial}
                  className="siga-focus h-8 rounded-lg bg-[var(--fy-soft)] px-2 text-xs font-semibold text-[var(--fy-text)]"
                >
                  Agregar
                </button>
              </div>
              <select
                aria-label="Origen del insumo"
                value={matSource}
                onChange={(e) =>
                  setMatSource(e.target.value as PestMaterialItem["source"])
                }
                className="mt-1.5 h-7 w-full rounded-lg bg-card px-2 text-[11px] text-muted-foreground outline-none"
              >
                {Object.entries(MATERIAL_SOURCE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    Origen: {lbl}
                  </option>
                ))}
              </select>
            </div>

            {/* Carga de fotografía .webp */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-muted p-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground">
                  Evidencia fotográfica
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {evidenceKey
                    ? "Fotografía comprimida y lista para adjuntar."
                    : "Opcional · Se optimiza automáticamente en el navegador."}
                </p>
              </div>
              <label className="siga-focus inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)]">
                {uploadingPhoto ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="size-3.5 text-[var(--fy-mark)]" aria-hidden="true" />
                )}
                <span>{uploadingPhoto ? "Subiendo..." : "Adjuntar foto"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingPhoto}
                  onChange={handlePhotoChange}
                  className="sr-only"
                />
              </label>
            </div>

            <AppMagneticButton
              type="submit"
              disabled={submitting || uploadingPhoto}
              className="w-full justify-center"
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="size-4" aria-hidden="true" />
              )}
              <span>{submitting ? "Guardando..." : "Registrar en bitácora"}</span>
            </AppMagneticButton>
          </form>
        </AppCard>
      ) : null}

      <AppCard className={canEdit ? "xl:col-span-7" : "xl:col-span-12"}>
        <div className="flex items-center justify-between gap-2">
          <AppCardTitle>Historial de Bitácora ({weeklyLogs.length})</AppCardTitle>
          <span className="text-xs text-muted-foreground">
            Registro cronológico del equipo
          </span>
        </div>

        {weeklyLogs.length === 0 ? (
          <div className="mt-4 rounded-[14px] bg-muted p-6 text-center text-xs text-muted-foreground">
            Aún no hay jornadas registradas en la bitácora semanal.
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {weeklyLogs.map((log) => (
              <li
                key={log.id}
                className="rounded-[16px] bg-muted p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--fy-text)]">
                        {PEST_PHASE_META[log.phase].shortLabel}
                      </span>
                      {log.weekNumber ? (
                        <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">
                          Semana {log.weekNumber}
                        </span>
                      ) : null}
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {log.activityDate}
                      </span>
                    </div>
                    <h4 className="mt-1.5 text-sm font-semibold text-foreground">
                      {log.title}
                    </h4>
                  </div>

                  {log.evidenceStorageKey ? (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewUrl(
                          `/api/proyectos/evidencia?projectId=${encodeURIComponent(
                            project.id
                          )}&key=${encodeURIComponent(log.evidenceStorageKey!)}`
                        )
                      }
                      className="siga-chip siga-focus inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium transition-colors"
                    >
                      <Camera className="size-3.5" aria-hidden="true" />
                      <span>Ver evidencia</span>
                    </button>
                  ) : null}
                </div>

                <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-foreground/90">
                  {log.summary}
                </p>

                {log.materials.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {log.materials.map((m, i) => (
                      <span
                        key={`${log.id}-mat-${i}`}
                        className="rounded-full bg-card px-2.5 py-0.5 text-[11px] font-medium text-foreground shadow-[var(--fy-shadow)]"
                      >
                        {m.item} · {m.quantity}
                      </span>
                    ))}
                  </div>
                ) : null}

                <p className="mt-2.5 text-[11px] text-muted-foreground">
                  Registrado por {log.authorName}
                </p>
              </li>
            ))}
          </ul>
        )}
      </AppCard>

      <Dialog
        open={previewUrl !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewUrl(null);
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Evidencia fotográfica del proyecto</DialogTitle>
          </DialogHeader>
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Evidencia del proyecto socioproductivo"
              className="max-h-[70vh] w-full rounded-xl object-contain bg-muted"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProjectTutorAndFeriaTab({
  project,
}: {
  project: PestProjectDetailDto;
}) {
  const feedbackEntries = project.logs.filter(
    (l) => l.entryKind !== "weekly_log"
  );

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Retroalimentación oficial del tutor y coordinación */}
      <AppCard className="xl:col-span-7">
        <div className="flex items-center justify-between gap-2">
          <AppCardTitle>Observaciones del Tutor y Coordinación</AppCardTitle>
          <MessageSquareText
            className="size-4 text-[var(--fy-mark)]"
            aria-hidden="true"
          />
        </div>

        {feedbackEntries.length === 0 ? (
          <div className="mt-4 rounded-[14px] bg-muted p-6 text-center text-xs text-muted-foreground">
            Tu docente tutor aún no ha emitido observaciones formales en este proyecto.
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {feedbackEntries.map((entry) => (
              <li key={entry.id} className="rounded-[16px] bg-muted p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-card px-2.5 py-0.5 text-[11px] font-semibold text-foreground shadow-[var(--fy-shadow)]">
                      {PEST_PHASE_META[entry.phase].shortLabel}
                    </span>
                    {entry.feedbackVerdict ? (
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          entry.feedbackVerdict === "approved"
                            ? "bg-[var(--fy-emerald-bg)] text-[var(--fy-emerald)]"
                            : entry.feedbackVerdict === "needs_revision"
                              ? "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                              : "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                        )}
                      >
                        {PEST_FEEDBACK_VERDICT_LABELS[entry.feedbackVerdict]}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {entry.activityDate}
                  </span>
                </div>
                <h4 className="mt-2 text-sm font-semibold text-foreground">
                  {entry.title}
                </h4>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-foreground/90">
                  {entry.summary}
                </p>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Emitido por {entry.authorName}
                </p>
              </li>
            ))}
          </ul>
        )}
      </AppCard>

      {/* Rúbrica MPPE + Feria Socioproductiva */}
      <div className="space-y-4 xl:col-span-5">
        <AppCard>
          <div className="flex items-center justify-between gap-2">
            <AppCardTitle>Rúbrica Integral PEST</AppCardTitle>
            <span className="rounded-full bg-[var(--fy-soft)] px-3 py-1 text-xs font-bold tabular-nums text-[var(--fy-text)]">
              {project.rubricTotal !== null
                ? `${project.rubricTotal} / 20 pts`
                : "Sin evaluar"}
            </span>
          </div>

          <ul className="mt-4 space-y-2.5">
            {PEST_RUBRIC_DIMENSIONS.map((dim) => {
              const val = project.rubricScores[dim.key];
              return (
                <li key={dim.key} className="rounded-[14px] bg-muted p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {dim.label}
                    </span>
                    <span className="text-xs font-bold tabular-nums text-[var(--fy-mark)]">
                      {typeof val === "number" ? `${val} / ${dim.maxScore}` : "—"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {dim.description}
                  </p>
                </li>
              );
            })}
          </ul>
        </AppCard>

        <AppCard>
          <div className="flex items-center justify-between gap-2">
            <AppCardTitle>Feria Socioproductiva</AppCardTitle>
            <Award className="size-4 text-[var(--fy-mark)]" aria-hidden="true" />
          </div>
          <div className="mt-3 rounded-[14px] bg-muted p-4 space-y-1.5">
            <p className="text-xs font-semibold text-foreground">
              Estatus: {PEST_FERIA_LABELS[project.feriaStatus]}
            </p>
            {project.feriaStandLabel ? (
              <p className="text-xs text-muted-foreground">
                Stand asignado:{" "}
                <strong className="text-foreground">
                  {project.feriaStandLabel}
                </strong>
              </p>
            ) : null}
            {project.feriaNotes ? (
              <p className="text-xs text-muted-foreground">
                Indicaciones: {project.feriaNotes}
              </p>
            ) : null}
          </div>
        </AppCard>
      </div>
    </div>
  );
}

function HistoricalProjectsSection({
  projects,
  onDownloadPdf,
  pdfBusy,
}: {
  projects: PestProjectDetailDto[];
  onDownloadPdf: (project: PestProjectDetailDto) => void;
  pdfBusy: boolean;
}) {
  return (
    <AppCard>
      <div className="flex items-center justify-between gap-2">
        <div>
          <AppCardTitle>Historial de Proyectos Socioproductivos</AppCardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Proyectos realizados en años escolares anteriores dentro del plantel
          </p>
        </div>
        <FolderKanban
          className="size-4 text-[var(--fy-mark)]"
          aria-hidden="true"
        />
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2">
        {projects.map((p) => (
          <div
            key={p.id}
            className="flex items-center justify-between gap-3 rounded-[14px] bg-muted p-3.5"
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-foreground">
                {p.title}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {p.schoolYearName} · {p.sectionLabel} ·{" "}
                {PEST_FERIA_LABELS[p.feriaStatus]}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onDownloadPdf(p)}
              disabled={pdfBusy}
              className="siga-chip siga-focus inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-50"
            >
              <Download className="size-3.5" aria-hidden="true" />
              <span>PDF</span>
            </button>
          </div>
        ))}
      </div>
    </AppCard>
  );
}

function formatBudgetAmount(amount: number, currency: "USD" | "VES"): string {
  return `${currency === "USD" ? "$" : "Bs. "}${amount.toFixed(2)}`;
}

function formatFileSizeKb(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function ProjectBudgetSection({
  project,
  canEdit,
  onSaved,
  onDownloadBudgetPdf,
  pdfBusy,
}: {
  project: PestProjectDetailDto;
  canEdit: boolean;
  onSaved: () => void;
  onDownloadBudgetPdf: () => void;
  pdfBusy: boolean;
}) {
  const [currency, setCurrency] = React.useState<"USD" | "VES">(
    project.budget.currency
  );
  const [items, setItems] = React.useState<PestBudgetItem[]>(
    project.budget.items
  );
  const [fundingStrategy, setFundingStrategy] = React.useState(
    project.budget.fundingStrategy
  );
  const [sustainabilityPlan, setSustainabilityPlan] = React.useState(
    project.budget.sustainabilityPlan
  );

  const [concept, setConcept] = React.useState("");
  const [category, setCategory] =
    React.useState<PestBudgetCategory>("materiales");
  const [unit, setUnit] = React.useState("Und.");
  const [quantity, setQuantity] = React.useState("1");
  const [unitCost, setUnitCost] = React.useState("0");
  const [fundingSource, setFundingSource] =
    React.useState<PestBudgetFundingSource>("autogestion");
  const [saving, setSaving] = React.useState(false);

  const liveSummary = React.useMemo(
    () =>
      computePestBudgetSummary({
        currency,
        fundingStrategy,
        sustainabilityPlan,
        items,
      }),
    [currency, fundingStrategy, sustainabilityPlan, items]
  );

  const handleAddItem = () => {
    const cleanConcept = concept.trim();
    const qty = Number(quantity);
    const cost = Number(unitCost);
    if (cleanConcept.length < 2) {
      toast.info("Escribe la descripción del insumo o servicio.");
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.info("La cantidad debe ser mayor a cero.");
      return;
    }
    if (!Number.isFinite(cost) || cost < 0) {
      toast.info("El costo unitario no puede ser negativo.");
      return;
    }
    if (items.length >= 40) {
      toast.info("Máximo 40 rubros en el presupuesto.");
      return;
    }

    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `item-${Date.now()}-${items.length}`;

    setItems((prev) => [
      ...prev,
      {
        id,
        concept: cleanConcept,
        category,
        unit: unit.trim() || "Und.",
        quantity: qty,
        unitCost: cost,
        fundingSource,
      },
    ]);
    setConcept("");
    setQuantity("1");
    setUnitCost("0");
  };

  const handleSave = async () => {
    if (!canEdit || saving) return;
    setSaving(true);
    try {
      const res = await savePestBudgetAction({
        projectId: project.id,
        budget: {
          currency,
          fundingStrategy,
          sustainabilityPlan,
          items,
        },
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
    <AppCard className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Coins className="size-4 text-[var(--fy-mark)]" aria-hidden="true" />
            <AppCardTitle>
              Presupuesto, Costos y Factibilidad Económica
            </AppCardTitle>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Detalla los recursos necesarios para el prototipo o servicio y cómo será financiado y sostenible.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Moneda del presupuesto"
            disabled={!canEdit}
            value={currency}
            onChange={(e) => setCurrency(e.target.value as "USD" | "VES")}
            className="siga-focus h-9 rounded-full bg-muted px-3 text-xs font-semibold text-foreground outline-none"
          >
            <option value="USD">Dólares referenciales (USD)</option>
            <option value="VES">Bolívares (Bs.)</option>
          </select>

          <button
            type="button"
            onClick={onDownloadBudgetPdf}
            disabled={pdfBusy}
            className="siga-chip siga-focus inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-50"
          >
            <Download className="size-3.5" aria-hidden="true" />
            <span>Planilla Presupuesto PDF</span>
          </button>

          {canEdit ? (
            <AppMagneticButton
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="h-9"
            >
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
              )}
              <span>{saving ? "Guardando..." : "Guardar presupuesto"}</span>
            </AppMagneticButton>
          ) : null}
        </div>
      </div>

      {/* Resumen por fuente */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="rounded-[14px] bg-[var(--fy-soft)] p-3">
          <p className="text-[11px] font-semibold text-[var(--fy-text)]">
            Inversión Total ({items.length} rubros)
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[var(--fy-text)]">
            {formatBudgetAmount(liveSummary.totalCost, currency)}
          </p>
        </div>
        {PEST_BUDGET_FUNDING_SOURCES.map((sourceKey) => (
          <div key={sourceKey} className="rounded-[14px] bg-muted p-3">
            <p className="truncate text-[11px] font-medium text-muted-foreground">
              {PEST_BUDGET_FUNDING_LABELS[sourceKey]}
            </p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
              {formatBudgetAmount(
                liveSummary.byFundingSource[sourceKey],
                currency
              )}
            </p>
          </div>
        ))}
      </div>

      {canEdit ? (
        <div className="grid grid-cols-1 gap-2.5 rounded-[16px] bg-muted p-3.5 sm:grid-cols-2 lg:grid-cols-7">
          <div className="lg:col-span-2">
            <Input
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              maxLength={120}
              placeholder="Rubro o material (ej. Cable UTP Cat6)"
              className="h-9 rounded-xl border-0 bg-card text-xs"
            />
          </div>
          <select
            aria-label="Categoría de gasto"
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as PestBudgetCategory)
            }
            className="siga-focus h-9 rounded-xl bg-card px-2.5 text-xs font-medium outline-none"
          >
            {PEST_BUDGET_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {PEST_BUDGET_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
          <div className="flex gap-1.5">
            <Input
              type="number"
              step="0.01"
              min="0.01"
              aria-label="Cantidad"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="Cant."
              className="h-9 w-20 rounded-xl border-0 bg-card text-xs tabular-nums"
            />
            <Input
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              maxLength={24}
              aria-label="Unidad"
              placeholder="Und."
              className="h-9 rounded-xl border-0 bg-card text-xs"
            />
          </div>
          <Input
            type="number"
            step="0.01"
            min="0"
            aria-label="Costo unitario"
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
            placeholder="Costo unit."
            className="h-9 rounded-xl border-0 bg-card text-xs tabular-nums"
          />
          <select
            aria-label="Fuente de financiamiento"
            value={fundingSource}
            onChange={(e) =>
              setFundingSource(e.target.value as PestBudgetFundingSource)
            }
            className="siga-focus h-9 rounded-xl bg-card px-2.5 text-xs font-medium outline-none"
          >
            {PEST_BUDGET_FUNDING_SOURCES.map((fs) => (
              <option key={fs} value={fs}>
                {PEST_BUDGET_FUNDING_LABELS[fs]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleAddItem}
            className="siga-chip siga-focus inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>Agregar rubro</span>
          </button>
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="rounded-[14px] bg-muted p-4 text-center text-xs text-muted-foreground">
          Aún no hay rubros en el presupuesto. Añade los materiales, herramientas o servicios estimados.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[14px] bg-muted/60">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-[11px] text-muted-foreground">
                <th className="px-3 py-2.5 font-semibold">Concepto</th>
                <th className="px-3 py-2.5 font-semibold">Categoría</th>
                <th className="px-3 py-2.5 font-semibold">Cantidad</th>
                <th className="px-3 py-2.5 font-semibold">Costo Unit.</th>
                <th className="px-3 py-2.5 font-semibold">Subtotal</th>
                <th className="px-3 py-2.5 font-semibold">Fuente</th>
                {canEdit ? <th className="px-2 py-2.5" /> : null}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const subtotal =
                  Math.round(item.quantity * item.unitCost * 100) / 100;
                return (
                  <tr
                    key={item.id}
                    className="border-b border-border/60 last:border-b-0"
                  >
                    <td className="px-3 py-2 font-medium text-foreground">
                      {item.concept}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {PEST_BUDGET_CATEGORY_LABELS[item.category]}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-foreground">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-muted-foreground">
                      {formatBudgetAmount(item.unitCost, currency)}
                    </td>
                    <td className="px-3 py-2 font-semibold tabular-nums text-foreground">
                      {formatBudgetAmount(subtotal, currency)}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {PEST_BUDGET_FUNDING_LABELS[item.fundingSource]}
                    </td>
                    {canEdit ? (
                      <td className="px-2 py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) =>
                              prev.filter((it) => it.id !== item.id)
                            )
                          }
                          aria-label={`Eliminar ${item.concept}`}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-foreground">
            Estrategia de financiamiento y obtención de recursos
          </label>
          <Textarea
            rows={2}
            disabled={!canEdit}
            maxLength={800}
            value={fundingStrategy}
            onChange={(e) => setFundingStrategy(e.target.value)}
            placeholder="Ej. Jornadas de autogestión, reciclaje de equipos del taller y apoyo de representantes..."
            className="rounded-xl border-0 bg-muted text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-foreground">
            Proyección de sostenibilidad o retorno socioproductivo
          </label>
          <Textarea
            rows={2}
            disabled={!canEdit}
            maxLength={800}
            value={sustainabilityPlan}
            onChange={(e) => setSustainabilityPlan(e.target.value)}
            placeholder="Ej. Mantenimiento continuo por estudiantes de años posteriores o ahorro operativo del plantel..."
            className="rounded-xl border-0 bg-muted text-xs"
          />
        </div>
      </div>
    </AppCard>
  );
}

function ProjectReportsAndKitTab({
  project,
  canUpload,
  brandAssets,
  referenceGuides,
  onUploaded,
  onDownloadTemplate,
  pdfBusy,
}: {
  project: PestProjectDetailDto;
  canUpload: boolean;
  brandAssets: PestBrandAssetDto[];
  referenceGuides: readonly PestReferenceGuideDto[];
  onUploaded: () => void;
  onDownloadTemplate: (templateKey: PestPdfTemplateKey) => void;
  pdfBusy: boolean;
}) {
  const [documentKind, setDocumentKind] =
    React.useState<PestReportKind>("anteproyecto");
  const [studentNotes, setStudentNotes] = React.useState("");
  const [submitForReview, setSubmitForReview] = React.useState(true);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);

  const anteproyectos = project.reports.filter(
    (r) => r.documentKind === "anteproyecto"
  );
  const informesFinales = project.reports.filter(
    (r) => r.documentKind === "informe_final"
  );

  const handleUploadReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpload || !selectedFile || uploading) return;

    if (selectedFile.size > MAX_PEST_REPORT_BYTES) {
      toast.error("El archivo PDF no debe superar los 20 MB.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("projectId", project.id);
      formData.append("documentKind", documentKind);
      formData.append("studentNotes", studentNotes.trim());
      formData.append("submitForReview", String(submitForReview));
      formData.append("file", selectedFile);

      const res = await fetch("/api/proyectos/informe", {
        method: "POST",
        body: formData,
      });
      const body = (await res.json()) as {
        ok?: boolean;
        message?: string;
        report?: { versionNumber: number };
      };

      if (!res.ok || !body.ok) {
        toast.error(body.message ?? "No se pudo subir el documento PDF.");
        return;
      }

      toast.success(
        `${PEST_REPORT_KIND_LABELS[documentKind]} v${body.report?.versionNumber ?? ""} cargado correctamente.`
      );
      setSelectedFile(null);
      setStudentNotes("");
      onUploaded();
    } catch {
      toast.error("Error de conexión al cargar el archivo PDF.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Carga e historial de informes PDF */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <AppCard className="xl:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <AppCardTitle>Subir Anteproyecto o Informe Final (PDF)</AppCardTitle>
            <FileUp className="size-4 text-[var(--fy-mark)]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Exporta tu trabajo escrito a PDF respetando las 14 Normas institucionales (máx. 20 MB). Cada subida conserva el historial de versiones y correcciones.
          </p>

          <form onSubmit={handleUploadReport} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Tipo de entrega
              </label>
              <select
                disabled={!canUpload || uploading}
                value={documentKind}
                onChange={(e) =>
                  setDocumentKind(e.target.value as PestReportKind)
                }
                className="siga-focus h-9 w-full rounded-xl bg-muted px-3 text-xs font-medium outline-none"
              >
                {PEST_REPORT_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {PEST_REPORT_KIND_LABELS[kind]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Archivo PDF del informe
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2.5 text-xs text-muted-foreground hover:text-foreground">
                <span className="truncate">
                  {selectedFile
                    ? `${selectedFile.name} (${formatFileSizeKb(selectedFile.size)})`
                    : "Seleccionar documento PDF (hasta 20 MB)..."}
                </span>
                <span className="shrink-0 rounded-full bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground shadow-[var(--fy-shadow)]">
                  Examinar
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={!canUpload || uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setSelectedFile(file);
                  }}
                  className="hidden"
                />
              </label>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Nota o cambios realizados en esta versión (opcional)
              </label>
              <Textarea
                rows={2}
                disabled={!canUpload || uploading}
                maxLength={600}
                value={studentNotes}
                onChange={(e) => setStudentNotes(e.target.value)}
                placeholder="Ej. Se incorporó portada con logos oficiales, cuadro presupuestario y correcciones de Fase II..."
                className="rounded-xl border-0 bg-muted text-xs"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-muted px-3 py-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={submitForReview}
                disabled={!canUpload || uploading}
                onChange={(e) => setSubmitForReview(e.target.checked)}
                className="accent-[var(--fy-700)]"
              />
              <span>Notificar al docente tutor para revisión inmediata</span>
            </label>

            <AppMagneticButton
              type="submit"
              disabled={!canUpload || !selectedFile || uploading}
              className="w-full justify-center"
            >
              {uploading ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <FileCheck2 className="size-4" aria-hidden="true" />
              )}
              <span>
                {uploading ? "Subiendo documento..." : "Registrar versión PDF"}
              </span>
            </AppMagneticButton>
          </form>
        </AppCard>

        <AppCard className="space-y-4 xl:col-span-7">
          <AppCardTitle>Historial de Entregas y Revisión del Tutor</AppCardTitle>
          {(
            [
              ["anteproyecto", "Anteproyecto (Fases I y II)", anteproyectos],
              [
                "informe_final",
                "Informe Final (Sistematización y Cierre)",
                informesFinales,
              ],
            ] as const
          ).map(([kindKey, heading, list]) => (
            <div key={kindKey} className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-foreground">
                  {heading}
                </h4>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
                  {list.length} {list.length === 1 ? "versión" : "versiones"}
                </span>
              </div>
              {list.length === 0 ? (
                <div className="rounded-[14px] bg-muted p-3.5 text-xs text-muted-foreground">
                  Sin versiones cargadas aún.
                </div>
              ) : (
                <ul className="space-y-2">
                  {list.map((rep) => (
                    <ReportVersionRow key={rep.id} report={rep} />
                  ))}
                </ul>
              )}
            </div>
          ))}
        </AppCard>
      </div>

      {/* 2. Pack de 6 planillas oficiales PDF */}
      <AppCard>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <AppCardTitle>
              Pack de Planillas Oficiales (PDF listo para imprimir)
            </AppCardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              Genera los formatos oficiales ya prellenados con los datos de tu equipo, ambos emblemas institucionales y bloques para firma presencial.
            </p>
          </div>
          <FileText className="size-4 text-[var(--fy-mark)]" aria-hidden="true" />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {PEST_PDF_TEMPLATES_CATALOG.map((tpl) => (
            <div
              key={tpl.key}
              className="flex flex-col justify-between rounded-[16px] bg-muted p-4"
            >
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--fy-mark)]">
                  {tpl.subtitle}
                </span>
                <h4 className="mt-1 text-sm font-semibold text-foreground">
                  {tpl.title}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {tpl.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDownloadTemplate(tpl.key)}
                disabled={pdfBusy}
                className="siga-chip siga-focus mt-3 inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50"
              >
                {pdfBusy ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="size-3.5" aria-hidden="true" />
                )}
                <span>Descargar PDF</span>
              </button>
            </div>
          ))}
        </div>
      </AppCard>

      {/* 3. Logos Oficiales, Brand Guidelines y Guías */}
      <BrandAndGuidesKitCard
        brandAssets={brandAssets}
        referenceGuides={referenceGuides}
      />
    </div>
  );
}

function ReportVersionRow({ report }: { report: PestProjectReportDto }) {
  const createdLabel = new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(report.createdAt));

  return (
    <li className="rounded-[14px] bg-muted p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-card px-2 py-0.5 text-[11px] font-bold tabular-nums text-foreground shadow-[var(--fy-shadow)]">
              v{report.versionNumber}
            </span>
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                REPORT_STATUS_TONE[report.reviewStatus]
              )}
            >
              {PEST_REPORT_STATUS_LABELS[report.reviewStatus]}
            </span>
            <span className="truncate text-xs font-semibold text-foreground">
              {report.fileName}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Subido por {report.uploadedByName} · {createdLabel} ·{" "}
            {formatFileSizeKb(report.fileSizeBytes)}
          </p>
        </div>

        <a
          href={`/api/proyectos/informe/${report.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="siga-chip siga-focus inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold"
        >
          <ExternalLink className="size-3.5" aria-hidden="true" />
          <span>Abrir PDF</span>
        </a>
      </div>

      {report.studentNotes ? (
        <p className="mt-2 text-xs text-foreground/90">
          Nota del equipo: {report.studentNotes}
        </p>
      ) : null}

      {report.tutorFeedback ? (
        <div className="mt-2 rounded-xl bg-card p-2.5 text-xs shadow-[var(--fy-shadow)]">
          <p className="font-semibold text-foreground">
            Observación de {report.reviewedByName ?? "Tutoría PEST"}:
          </p>
          <p className="mt-0.5 whitespace-pre-line text-muted-foreground">
            {report.tutorFeedback}
          </p>
        </div>
      ) : null}
    </li>
  );
}

function BrandAndGuidesKitCard({
  brandAssets,
  referenceGuides,
}: {
  brandAssets: PestBrandAssetDto[];
  referenceGuides: readonly PestReferenceGuideDto[];
}) {
  return (
    <AppCard className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Palette className="size-4 text-[var(--fy-mark)]" aria-hidden="true" />
            <AppCardTitle>
              Logos Oficiales, Lineamientos de Marca y Guías de Elaboración
            </AppCardTitle>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Descarga los escudos oficiales de la E.T.C. &quot;Andrés Bello&quot; y del Ministerio, revisa los colores y márgenes permitidos, y consulta las guías normativas antes de redactar tu informe.
          </p>
        </div>
        <ShieldCheck
          className="size-4 text-[var(--fy-mark)]"
          aria-hidden="true"
        />
      </div>

      {/* Guías normativas oficiales */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {referenceGuides.map((guide) => (
          <div
            key={guide.slug}
            className="flex flex-col justify-between rounded-[16px] bg-muted p-4"
          >
            <div>
              <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--fy-mark)]">
                <BookOpen className="size-3.5" aria-hidden="true" />
                <span>{guide.subtitle}</span>
              </div>
              <h4 className="mt-1 text-sm font-semibold text-foreground">
                {guide.title}
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {guide.summary}
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={guide.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="siga-chip siga-focus inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold"
              >
                <ExternalLink className="size-3.5" aria-hidden="true" />
                <span>Leer guía PDF</span>
              </a>
              <a
                href={guide.fileUrl}
                download
                className="siga-chip siga-focus inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium"
              >
                <Download className="size-3.5" aria-hidden="true" />
                <span>Descargar</span>
              </a>
            </div>
          </div>
        ))}
      </div>

      {/* Kit de Logos Oficiales y Brand Guidelines */}
      {brandAssets.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {brandAssets.map((asset) => (
            <div
              key={asset.id}
              className="flex flex-col justify-between gap-3 rounded-[16px] bg-muted p-4"
            >
              <div className="flex items-start gap-3.5">
                <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-white p-2 shadow-[var(--fy-shadow)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={asset.fileUrl}
                    alt={`${asset.entityName} — ${asset.variantLabel}`}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-[var(--fy-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--fy-text)]">
                      {asset.fileFormat}
                    </span>
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {asset.variantLabel}
                    </span>
                  </div>
                  <h4 className="mt-1 text-sm font-semibold text-foreground">
                    {asset.entityName}
                  </h4>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Ubicación sugerida: {asset.recommendedPlacement}
                  </p>
                </div>
              </div>

              {asset.palette.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {asset.palette.map((swatch) => (
                    <div
                      key={`${asset.id}-${swatch.hex}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-[11px] shadow-[var(--fy-shadow)]"
                      title={swatch.usage}
                    >
                      <span
                        className="size-3 rounded-full border border-border"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <span className="font-semibold text-foreground">
                        {swatch.name}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {swatch.hex}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              {asset.typographyNotes ? (
                <p className="text-[11px] text-muted-foreground">
                  <strong className="text-foreground">Tipografía:</strong>{" "}
                  {asset.typographyNotes}
                </p>
              ) : null}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px]">
                {asset.usageDos.length > 0 ? (
                  <div className="rounded-xl bg-card p-2.5">
                    <p className="font-semibold text-[var(--fy-emerald)]">
                      Sí hacer
                    </p>
                    <ul className="mt-1 space-y-0.5 text-muted-foreground">
                      {asset.usageDos.slice(0, 3).map((d, idx) => (
                        <li key={idx}>• {d}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {asset.usageDonts.length > 0 ? (
                  <div className="rounded-xl bg-card p-2.5">
                    <p className="font-semibold text-[var(--fy-rose)]">
                      Evitar
                    </p>
                    <ul className="mt-1 space-y-0.5 text-muted-foreground">
                      {asset.usageDonts.slice(0, 3).map((d, idx) => (
                        <li key={idx}>• {d}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              <a
                href={asset.fileUrl}
                download
                className="siga-chip siga-focus inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold"
              >
                <Download className="size-3.5" aria-hidden="true" />
                <span>Descargar logotipo ({asset.fileFormat})</span>
              </a>
            </div>
          ))}
        </div>
      ) : null}
    </AppCard>
  );
}
