"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Cpu,
  FlaskConical,
  FolderKanban,
  Layers,
  Loader2,
  Plus,
  Search,
  ShieldAlert,
  Ship,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { ROLE_LABELS } from "@/components/dashboard/DashboardSidebar";
import { AppSegmented, CountUp } from "@/components/dashboard/AppPrimitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  LAB_TOOL_TYPES,
  LAB_TOOL_TYPE_LABELS,
  type LabToolType,
  type MencionCoordinationData,
  type MencionLabScenarioItem,
  type MencionTeacherAbsenceItem,
  type SupervisionMode,
} from "@/features/menciones/coordinacion-schemas";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";

type MencionTabKey = "supervision" | "escenarios" | "incidencias";

const PLAN_STATUS_LABELS: Record<string, string> = {
  published: "Publicado",
  locked: "Cerrado",
  draft: "Borrador",
  missing: "Sin plan",
};

const ABSENCE_REASON_LABELS: Record<string, string> = {
  medical: "Reposo médico",
  personal: "Motivo personal",
  institutional: "Comisión institucional",
};

const ABSENCE_STATUS_LABELS: Record<string, string> = {
  reported: "Reportada",
  acknowledged: "Acusada",
  reorganized: "Reorganizada",
};

function getMencionIcon(code?: string) {
  const c = (code ?? "").toUpperCase();
  if (c.includes("ADUANA")) return Ship;
  if (c.includes("TURISMO")) return Compass;
  return Cpu;
}

function getToolsForMencion(code?: string): readonly LabToolType[] {
  const c = (code ?? "").toUpperCase();
  if (c.includes("ADUANA")) {
    return ["aduanas_tariff", "aduanas_cif_fob", "aduanas_documentary"];
  }
  if (c.includes("TURISMO")) {
    return ["turismo_routes", "turismo_events", "turismo_reception"];
  }
  if (c.includes("TELEM")) {
    return ["telematica_sql", "telematica_network", "telematica_support_log"];
  }
  return LAB_TOOL_TYPES;
}

export interface MencionCoordinationViewProps {
  profile: DashboardUserProfile;
  initialData: MencionCoordinationData | null;
  initialError?: string | null;
  todayIso: string;
  greeting: string;
}

export function MencionCoordinationView({
  profile,
  initialData,
  initialError = null,
}: MencionCoordinationViewProps) {
  const router = useRouter();
  const [data, setData] = React.useState<MencionCoordinationData | null>(
    initialData
  );
  const [activeTab, setActiveTab] =
    React.useState<MencionTabKey>("supervision");
  const [selectedYearFilter, setSelectedYearFilter] = React.useState<
    number | "all"
  >("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [showNewScenarioForm, setShowNewScenarioForm] = React.useState(false);

  // Formulario nuevo escenario
  const [gradeYear, setGradeYear] = React.useState<number>(1);
  const [toolType, setToolType] = React.useState<LabToolType>("telematica_sql");
  const [title, setTitle] = React.useState("");
  const [instructions, setInstructions] = React.useState("");
  const [isBaseCatalog, setIsBaseCatalog] = React.useState(true);
  const [submittingScenario, setSubmittingScenario] = React.useState(false);
  const submitLockRef = React.useRef(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setData(initialData);
  }, [initialData]);

  React.useEffect(() => {
    const code = data?.selectedMencion?.code?.toUpperCase() ?? "";
    if (code.includes("ADUANA")) {
      setToolType("aduanas_tariff");
    } else if (code.includes("TURISMO")) {
      setToolType("turismo_routes");
    } else {
      setToolType("telematica_sql");
    }
  }, [data?.selectedMencion?.code]);

  React.useEffect(() => {
    if (selectedYearFilter !== "all") {
      setGradeYear(selectedYearFilter);
    }
  }, [selectedYearFilter]);

  const handleMencionSwitch = React.useCallback(
    (mencionId: string) => {
      setSelectedYearFilter("all");
      router.push(
        `/analitica/mencion?mode=mencion&mencionId=${encodeURIComponent(mencionId)}`
      );
    },
    [router]
  );

  const handleModeSwitch = React.useCallback(
    (nextMode: SupervisionMode) => {
      setSelectedYearFilter("all");
      if (nextMode === "mencion" && data?.selectedMencion?.id) {
        router.push(
          `/analitica/mencion?mode=mencion&mencionId=${encodeURIComponent(data.selectedMencion.id)}`
        );
      } else {
        router.push(`/analitica/mencion?mode=${encodeURIComponent(nextMode)}`);
      }
    },
    [router, data?.selectedMencion?.id]
  );

  // Resumen interactivo por año (1.º a 6.º)
  const yearBreakdown = React.useMemo(() => {
    return [1, 2, 3, 4, 5, 6].map((yr) => {
      const secs = (data?.sections ?? []).filter((s) => s.gradeYear === yr);
      const enrolled = secs.reduce((acc, s) => acc + s.enrolledCount, 0);
      const scenariosCount = (data?.scenarios ?? []).filter(
        (sc) => sc.gradeYear === yr
      ).length;
      const assignmentsCount = (data?.assignments ?? []).filter(
        (a) => a.gradeYear === yr
      ).length;
      return {
        yr,
        sectionsCount: secs.length,
        enrolled,
        scenariosCount,
        assignmentsCount,
      };
    });
  }, [data?.sections, data?.scenarios, data?.assignments]);

  const q = searchQuery.trim().toLowerCase();

  const filteredSections = React.useMemo(() => {
    return (data?.sections ?? []).filter(
      (s) => selectedYearFilter === "all" || s.gradeYear === selectedYearFilter
    );
  }, [data?.sections, selectedYearFilter]);

  const filteredAssignments = React.useMemo(() => {
    return (data?.assignments ?? []).filter((a) => {
      if (selectedYearFilter !== "all" && a.gradeYear !== selectedYearFilter) {
        return false;
      }
      if (q) {
        const hay = `${a.teacherName} ${a.subjectName} ${a.gradeYear} ${a.sectionLetter}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.assignments, selectedYearFilter, q]);

  const filteredScenarios = React.useMemo(() => {
    return (data?.scenarios ?? []).filter((sc) => {
      if (selectedYearFilter !== "all" && sc.gradeYear !== selectedYearFilter) {
        return false;
      }
      if (q) {
        const hay = `${sc.title} ${sc.instructions} ${LAB_TOOL_TYPE_LABELS[sc.toolType] ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.scenarios, selectedYearFilter, q]);

  const handleCreateScenario = React.useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!data?.selectedMencion || submitLockRef.current) return;
      submitLockRef.current = true;
      setSubmittingScenario(true);

      try {
        const res = await fetch("/api/menciones/coordinacion/scenarios", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mencionId: data.selectedMencion.id,
            gradeYear,
            toolType,
            title,
            instructions,
            isBaseCatalog,
          }),
        });
        const body = await res.json();
        if (!res.ok) {
          toast.error(body?.error ?? "No se pudo crear el escenario.");
          return;
        }

        const created = body.scenario as MencionLabScenarioItem;
        setData((prev) =>
          prev
            ? {
                ...prev,
                scenarios: [created, ...prev.scenarios],
                summary: {
                  ...prev.summary,
                  baseScenariosCount:
                    prev.summary.baseScenariosCount +
                    (created.isBaseCatalog ? 1 : 0),
                },
              }
            : prev
        );
        setTitle("");
        setInstructions("");
        setShowNewScenarioForm(false);
        toast.success("Escenario práctico registrado en el catálogo.");
      } catch {
        toast.error("Error de conexión al registrar el escenario.");
      } finally {
        submitLockRef.current = false;
        setSubmittingScenario(false);
      }
    },
    [data?.selectedMencion, gradeYear, instructions, isBaseCatalog, title, toolType]
  );

  const handleToggleBaseCatalog = React.useCallback(
    async (scenario: MencionLabScenarioItem) => {
      if (busyId) return;
      setBusyId(scenario.id);
      const nextValue = !scenario.isBaseCatalog;
      try {
        const res = await fetch(
          `/api/menciones/coordinacion/scenarios/${scenario.id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isBaseCatalog: nextValue }),
          }
        );
        const body = await res.json();
        if (!res.ok) {
          toast.error(body?.error ?? "No se pudo actualizar el escenario.");
          return;
        }
        setData((prev) =>
          prev
            ? {
                ...prev,
                scenarios: prev.scenarios.map((s) =>
                  s.id === scenario.id ? { ...s, isBaseCatalog: nextValue } : s
                ),
                summary: {
                  ...prev.summary,
                  baseScenariosCount:
                    prev.summary.baseScenariosCount + (nextValue ? 1 : -1),
                },
              }
            : prev
        );
        toast.success(
          nextValue
            ? "Escenario aprobado como plantilla base."
            : "Escenario retirado del catálogo base."
        );
      } catch {
        toast.error("Error de conexión al actualizar.");
      } finally {
        setBusyId(null);
      }
    },
    [busyId]
  );

  const handleDeleteScenario = React.useCallback(
    async (scenario: MencionLabScenarioItem) => {
      if (busyId) return;
      setBusyId(scenario.id);
      try {
        const res = await fetch(
          `/api/menciones/coordinacion/scenarios/${scenario.id}`,
          { method: "DELETE" }
        );
        const body = await res.json();
        if (!res.ok) {
          toast.error(body?.error ?? "No se pudo eliminar el escenario.");
          return;
        }
        setData((prev) =>
          prev
            ? {
                ...prev,
                scenarios: prev.scenarios.filter((s) => s.id !== scenario.id),
                summary: {
                  ...prev.summary,
                  baseScenariosCount:
                    prev.summary.baseScenariosCount -
                    (scenario.isBaseCatalog ? 1 : 0),
                },
              }
            : prev
        );
        toast.success("Escenario eliminado del catálogo.");
      } catch {
        toast.error("Error de conexión al eliminar.");
      } finally {
        setBusyId(null);
      }
    },
    [busyId]
  );

  const handleAbsenceStatus = React.useCallback(
    async (
      absence: MencionTeacherAbsenceItem,
      nextStatus: "acknowledged" | "reorganized"
    ) => {
      if (busyId) return;
      setBusyId(absence.id);
      try {
        const res = await fetch(
          `/api/menciones/coordinacion/absences/${absence.id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: nextStatus }),
          }
        );
        const body = await res.json();
        if (!res.ok) {
          toast.error(body?.error ?? "No se pudo actualizar la inasistencia.");
          return;
        }
        setData((prev) => {
          if (!prev) return prev;
          const updated = prev.teacherAbsences.map((a) =>
            a.id === absence.id ? { ...a, status: nextStatus } : a
          );
          return {
            ...prev,
            teacherAbsences: updated,
            summary: {
              ...prev.summary,
              openAbsencesCount: updated.filter((a) => a.status === "reported")
                .length,
            },
          };
        });
        toast.success(
          nextStatus === "acknowledged"
            ? "Aviso de inasistencia acusado."
            : "Suplencia y actividades marcadas como reorganizadas."
        );
      } catch {
        toast.error("Error de conexión al actualizar el aviso.");
      } finally {
        setBusyId(null);
      }
    },
    [busyId]
  );

  if (initialError && !data) {
    return (
      <div className="mx-auto max-w-4xl py-10">
        <div className="siga-surface rounded-[20px] border p-8 text-center">
          <ShieldAlert className="mx-auto mb-3 size-10 text-amber-500" />
          <h1 className="text-xl font-semibold text-foreground">
            Coordinación de Mención no disponible
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">{initialError}</p>
        </div>
      </div>
    );
  }

  const summary = data?.summary;
  const currentMode: SupervisionMode = data?.supervisionMode ?? "mencion";
  const SelectedMencionIcon = getMencionIcon(data?.selectedMencion?.code);
  const canSwitchModes =
    profile.primaryRole === "direccion" ||
    profile.primaryRole === "subdirector_academico" ||
    profile.primaryRole === "subdirector_tecnico";
  const showScenariosTab = currentMode !== "formacion_general";

  const supervisionTitle =
    currentMode === "formacion_general"
      ? "Supervisión Pedagógica · Formación General"
      : currentMode === "formacion_cientifica_tecnologica"
        ? "Supervisión Pedagógica · Formación Científica y Tecnológica"
        : `Coordinación Técnica · ${data?.selectedMencion?.name ?? "Mención"}`;

  return (
    <div className="font-hero flex flex-col gap-5 pb-10">
      {/* 1. Barra de Especialidad y Selector de Mención / Áreas */}
      <header className="siga-surface flex flex-col gap-4 rounded-[26px] border p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5">
            <span className="siga-subsurface flex size-11 shrink-0 items-center justify-center rounded-2xl border text-primary dark:text-[#7dd3fc]">
              <SelectedMencionIcon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/12 px-2.5 py-0.5 text-[11px] font-medium text-primary dark:text-[#7dd3fc]">
                  <Layers className="size-3" />
                  {ROLE_LABELS[profile.primaryRole]}
                </span>
                {data?.activeMomentoName && (
                  <span className="siga-pill rounded-full border px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {data.activeSchoolYearName ?? "Período vigente"} ·{" "}
                    {data.activeMomentoName}
                  </span>
                )}
              </div>
              <h1 className="mt-1 text-xl font-medium tracking-tight text-foreground sm:text-2xl">
                {supervisionTitle}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/proyectos/coordinacion"
              className="siga-focus inline-flex items-center gap-1.5 rounded-full bg-card px-3.5 py-2 text-xs font-semibold text-foreground shadow-[var(--fy-shadow)] transition-opacity hover:opacity-85"
            >
              <FolderKanban className="size-3.5 text-[var(--fy-mark)]" aria-hidden="true" />
              <span>Proyectos PEST y Feria</span>
            </Link>

            {/* Selector interactivo de Especialidades (solo en modo Por mención) */}
            {currentMode === "mencion" &&
            !data?.isScopedToSingleMencion &&
            data &&
            data.allowedMenciones.length > 1 ? (
              <div
                role="group"
                aria-label="Cambiar mención técnica"
                className="siga-subsurface flex flex-wrap items-center gap-1 rounded-2xl border p-1"
              >
                {data.allowedMenciones.map((mItem) => {
                  const Icon = getMencionIcon(mItem.code);
                  const isSelected = data.selectedMencion?.id === mItem.id;
                  return (
                    <button
                      key={mItem.id}
                      type="button"
                      onClick={() => handleMencionSwitch(mItem.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition",
                        isSelected
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Icon className="size-3.5" />
                      <span>{mItem.name}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>

        {canSwitchModes && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3">
            <span className="text-xs font-medium text-muted-foreground">
              Enfoque de supervisión pedagógica:
            </span>
            <AppSegmented<SupervisionMode>
              id="supervision-pedagogica-mode"
              label="Modo de supervisión pedagógica"
              value={currentMode}
              onChange={handleModeSwitch}
              options={
                profile.primaryRole === "subdirector_tecnico"
                  ? [
                      { id: "mencion", label: "Por mención" },
                      {
                        id: "formacion_cientifica_tecnologica",
                        label: "Formación Científica y Tecnológica",
                      },
                    ]
                  : [
                      { id: "mencion", label: "Por mención" },
                      { id: "formacion_general", label: "Formación General" },
                      {
                        id: "formacion_cientifica_tecnologica",
                        label: "Formación Científica y Tecnológica",
                      },
                    ]
              }
            />
          </div>
        )}
      </header>

      {/* 2. Tira Compacta de Indicadores */}
      <section
        aria-label="Indicadores de la mención"
        className="grid grid-cols-2 gap-3.5 lg:grid-cols-4"
      >
        <div className="siga-surface flex items-center justify-between rounded-2xl border px-4 py-3.5">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Matrícula en mención
            </p>
            <p className="font-kpi-num mt-1 text-2xl font-light text-foreground">
              <CountUp value={summary?.enrolledStudents ?? 0} />
            </p>
            <p className="text-[11px] text-muted-foreground">
              {summary?.totalSections ?? 0} secciones activas
            </p>
          </div>
          <span className="siga-subsurface flex size-10 items-center justify-center rounded-xl border text-primary dark:text-[#7dd3fc]">
            <Users className="size-4" />
          </span>
        </div>

        <div className="siga-surface flex items-center justify-between rounded-2xl border px-4 py-3.5">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Cátedras asignadas
            </p>
            <p className="font-kpi-num mt-1 text-2xl font-light text-foreground">
              <CountUp value={summary?.activeAssignments ?? 0} />
            </p>
            <p className="text-[11px] text-muted-foreground">
              Docentes activos en aula
            </p>
          </div>
          <span className="siga-subsurface flex size-10 items-center justify-center rounded-xl border text-sky-500">
            <BookOpen className="size-4" />
          </span>
        </div>

        <div className="siga-surface flex items-center justify-between rounded-2xl border px-4 py-3.5">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Escenarios base
            </p>
            <p className="font-kpi-num mt-1 text-2xl font-light text-foreground">
              <CountUp value={summary?.baseScenariosCount ?? 0} />
            </p>
            <p className="text-[11px] text-muted-foreground">
              {data?.scenarios.length ?? 0} prácticas totales
            </p>
          </div>
          <span className="siga-subsurface flex size-10 items-center justify-center rounded-xl border text-emerald-500">
            <FlaskConical className="size-4" />
          </span>
        </div>

        <div className="siga-surface flex items-center justify-between rounded-2xl border px-4 py-3.5">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Inasistencias abiertas
            </p>
            <p className="font-kpi-num mt-1 text-2xl font-light text-foreground">
              <CountUp value={summary?.openAbsencesCount ?? 0} />
            </p>
            <p className="text-[11px] text-muted-foreground">
              {summary?.incidentsCount ?? 0} incidencias de diario
            </p>
          </div>
          <span className="siga-subsurface flex size-10 items-center justify-center rounded-xl border text-amber-500">
            <AlertCircle className="size-4" />
          </span>
        </div>
      </section>

      {/* 3. Selector Interactivo de Año (1.º a 6.º Año Técnico) */}
      <section
        aria-label="Filtro por año de estudio"
        className="siga-surface rounded-[26px] border p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-medium text-foreground">
              Mapa por Año de Estudio (1.º a 6.º)
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Pulsa un año para filtrar secciones, cátedras y escenarios prácticos.
            </p>
          </div>
          {selectedYearFilter !== "all" && (
            <button
              type="button"
              onClick={() => setSelectedYearFilter("all")}
              className="siga-pill rounded-full border px-3 py-1 text-[11px] font-medium text-primary hover:bg-muted/40 dark:text-[#7dd3fc]"
            >
              Ver todos los años
            </button>
          )}
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {yearBreakdown.map((item) => {
            const isSelected = selectedYearFilter === item.yr;
            return (
              <button
                key={item.yr}
                type="button"
                onClick={() =>
                  setSelectedYearFilter((prev) =>
                    prev === item.yr ? "all" : item.yr
                  )
                }
                className={cn(
                  "flex flex-col items-start rounded-2xl border p-3 text-left transition",
                  isSelected
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "siga-subsurface hover:border-primary/40"
                )}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-xs font-semibold">
                    {item.yr}.º Año
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-medium",
                      isSelected
                        ? "bg-white/20 text-white"
                        : "bg-primary/10 text-primary dark:text-[#7dd3fc]"
                    )}
                  >
                    {item.sectionsCount} sec.
                  </span>
                </div>
                <div
                  className={cn(
                    "mt-2 flex w-full items-center justify-between text-[11px]",
                    isSelected ? "text-sky-100" : "text-muted-foreground"
                  )}
                >
                  <span>{item.enrolled} alum.</span>
                  <span>{item.scenariosCount} práct.</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Pestañas + Buscador en Vivo */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              {
                key: "supervision",
                label: "Supervisión Académica",
                icon: ClipboardCheck,
              },
              ...(showScenariosTab
                ? ([
                    {
                      key: "escenarios",
                      label: `Escenarios Prácticos (${filteredScenarios.length})`,
                      icon: FlaskConical,
                    },
                  ] as const)
                : []),
              {
                key: "incidencias",
                label: `Inasistencias e Incidencias (${
                  (data?.teacherAbsences.length ?? 0) +
                  (data?.diaryIncidents.length ?? 0)
                })`,
                icon: AlertCircle,
              },
            ] as const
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
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar docente, materia o práctica..."
            className="siga-subsurface h-9 w-full rounded-full border pr-3 pl-8 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
          />
        </div>
      </div>

      {/* TAB 1: SUPERVISIÓN ACADÉMICA */}
      {activeTab === "supervision" && (
        <div className="space-y-5">
          <div className="siga-surface rounded-[26px] border p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-medium text-foreground">
                  Secciones de {data?.selectedMencion?.name ?? "la mención"}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Matrícula activa y capacidad instalada
                  {selectedYearFilter !== "all"
                    ? ` · Filtrado en ${selectedYearFilter}.º Año`
                    : ""}
                  .
                </p>
              </div>
            </div>

            {filteredSections.length === 0 ? (
              <div className="siga-subsurface mt-4 rounded-2xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                No hay secciones registradas para este filtro.
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredSections.map((sec) => {
                  const pct = Math.min(
                    100,
                    Math.round(
                      (sec.enrolledCount / Math.max(sec.capacity, 1)) * 100
                    )
                  );
                  return (
                    <div
                      key={sec.sectionId}
                      className="siga-subsurface flex flex-col gap-2 rounded-2xl border px-4 py-3"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-foreground">
                          {sec.gradeYear}.º Año &quot;{sec.sectionLetter}&quot;
                        </p>
                        <span className="text-xs font-semibold tabular-nums text-primary dark:text-[#7dd3fc]">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {sec.enrolledCount} de {sec.capacity} cupos ocupados
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="siga-surface rounded-[26px] border p-5 sm:p-6">
            <h2 className="text-base font-medium text-foreground">
              Avance Docente y Planes de Evaluación
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Seguimiento de carga académica de las cátedras de la mención.
            </p>

            {filteredAssignments.length === 0 ? (
              <div className="siga-subsurface mt-4 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                No hay cátedras asignadas que coincidan con el filtro actual.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border/60 text-muted-foreground">
                      <th className="py-2.5 pr-4 font-medium">Docente</th>
                      <th className="py-2.5 pr-4 font-medium">Asignatura</th>
                      <th className="py-2.5 pr-4 font-medium">Sección</th>
                      <th className="py-2.5 pr-4 font-medium">Plan Evaluativo</th>
                      <th className="py-2.5 font-medium text-right">
                        Notas Cargadas
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {filteredAssignments.map((row) => (
                      <tr key={row.assignmentId} className="hover:bg-muted/20">
                        <td className="py-3 pr-4 font-medium text-foreground">
                          {row.teacherName}
                        </td>
                        <td className="py-3 pr-4 text-foreground">
                          {row.subjectName}
                        </td>
                        <td className="py-3 pr-4 text-muted-foreground">
                          {row.gradeYear}.º &quot;{row.sectionLetter}&quot;
                        </td>
                        <td className="py-3 pr-4">
                          <span className="siga-subsurface rounded-lg border px-2 py-0.5 text-[11px] font-medium text-foreground">
                            {PLAN_STATUS_LABELS[row.planStatus] ??
                              row.planStatus}
                          </span>
                        </td>
                        <td className="py-3 text-right font-medium tabular-nums text-foreground">
                          {row.gradedCount}/{row.enrolledCount}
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

      {/* TAB 2: CATÁLOGO DE ESCENARIOS PRÁCTICOS */}
      {activeTab === "escenarios" && (
        <div className="siga-surface rounded-[26px] border p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-medium text-foreground">
                Taller de Escenarios Prácticos
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Estandariza los ejercicios base para los laboratorios de{" "}
                {data?.selectedMencion?.name ?? "la mención"}.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowNewScenarioForm(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground shadow-xs transition hover:bg-primary/90"
            >
              <Plus className="size-3.5" />
              <span>Nuevo escenario</span>
            </button>
          </div>

          <Dialog
            open={showNewScenarioForm}
            onOpenChange={setShowNewScenarioForm}
          >
            <DialogContent className="siga-surface max-w-xl rounded-[20px] border p-6 sm:p-7">
              <DialogHeader>
                <div className="mb-1 flex items-center gap-2">
                  <span className="siga-pill inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium text-primary dark:text-[#7dd3fc]">
                    <FlaskConical className="size-3" />
                    {data?.selectedMencion?.name ?? "Mención Técnica"}
                  </span>
                  {selectedYearFilter !== "all" && (
                    <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-[11px] font-medium text-primary dark:text-[#7dd3fc]">
                      {selectedYearFilter}.º Año
                    </span>
                  )}
                </div>
                <DialogTitle className="text-lg font-medium text-foreground">
                  Nuevo escenario práctico
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Configura la consigna y el entorno de laboratorio para los
                  estudiantes de {data?.selectedMencion?.name ?? "la mención"}.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleCreateScenario} className="mt-2 space-y-4">
                {/* Año de estudio dinámico */}
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-foreground">
                    Año de estudio
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(selectedYearFilter !== "all"
                      ? [selectedYearFilter]
                      : [1, 2, 3, 4, 5, 6]
                    ).map((yr) => {
                      const activeYr =
                        selectedYearFilter !== "all"
                          ? selectedYearFilter
                          : gradeYear;
                      const isSel = activeYr === yr;
                      return (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => setGradeYear(yr)}
                          className={cn(
                            "rounded-xl border px-3 py-1.5 text-xs font-medium transition",
                            isSel
                              ? "border-primary bg-primary text-primary-foreground shadow-xs"
                              : "siga-subsurface text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {yr}.º Año
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Entornos dinámicos según la mención */}
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-foreground">
                    Entorno de laboratorio
                  </span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {getToolsForMencion(data?.selectedMencion?.code).map(
                      (t) => {
                        const isSel = toolType === t;
                        const shortLabel = (
                          LAB_TOOL_TYPE_LABELS[t] ?? t
                        ).split("·")[1]?.trim() ?? t;
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setToolType(t)}
                            className={cn(
                              "flex items-center justify-center rounded-xl border px-3 py-2 text-center text-xs font-medium transition",
                              isSel
                                ? "border-primary bg-primary/15 text-primary ring-1 ring-primary/40 dark:text-[#7dd3fc]"
                                : "siga-subsurface text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {shortLabel}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-foreground">
                    Título del escenario práctico
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    maxLength={140}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ej. Circuito turístico del Parque La Llovizna"
                    className="siga-subsurface h-10 w-full rounded-xl border px-3 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium text-foreground">
                      Consigna e instrucciones
                    </label>
                    <span className="text-[10px] tabular-nums text-muted-foreground">
                      {instructions.length}/2000
                    </span>
                  </div>
                  <textarea
                    required
                    minLength={10}
                    maxLength={2000}
                    rows={4}
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="Describe los pasos, criterios de evaluación y entregables esperados..."
                    className="siga-subsurface w-full rounded-xl border p-3 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
                  />
                </div>

                <label className="siga-subsurface flex cursor-pointer items-center justify-between gap-3 rounded-2xl border px-4 py-3">
                  <div>
                    <span className="block text-xs font-medium text-foreground">
                      Aprobar como plantilla base
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      Disponible de inmediato para todos los docentes de la mención.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isBaseCatalog}
                    onChange={(e) => setIsBaseCatalog(e.target.checked)}
                    className="size-4 rounded border-border accent-primary"
                  />
                </label>

                <DialogFooter className="gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowNewScenarioForm(false)}
                    className="siga-subsurface rounded-full border px-4 py-2 text-xs font-medium text-muted-foreground transition hover:text-foreground"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submittingScenario}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-5 py-2 text-xs font-medium text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:opacity-50"
                  >
                    {submittingScenario && (
                      <Loader2 className="size-3.5 animate-spin" />
                    )}
                    <span>Guardar escenario</span>
                  </button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          {filteredScenarios.length === 0 ? (
            <div className="siga-subsurface mt-5 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              No hay escenarios prácticos que coincidan con el filtro actual.
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredScenarios.map((sc) => (
                <div
                  key={sc.id}
                  className="siga-subsurface flex flex-col justify-between gap-3 rounded-2xl border p-4 transition hover:border-primary/40"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="siga-pill rounded-full border px-2.5 py-0.5 text-[11px] font-medium text-primary dark:text-[#7dd3fc]">
                        {sc.gradeYear}.º Año ·{" "}
                        {LAB_TOOL_TYPE_LABELS[sc.toolType] ?? sc.toolType}
                      </span>
                      {sc.isBaseCatalog && (
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                          Base aprobado
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2.5 text-sm font-medium text-foreground">
                      {sc.title}
                    </h3>
                    <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                      {sc.instructions}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-border/40 pt-3">
                    <button
                      type="button"
                      disabled={busyId === sc.id}
                      onClick={() => handleToggleBaseCatalog(sc)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border/70 px-3 py-1 text-[11px] font-medium text-foreground transition hover:bg-muted/40 disabled:opacity-50"
                    >
                      <CheckCircle2 className="size-3.5 text-emerald-500" />
                      <span>
                        {sc.isBaseCatalog
                          ? "Quitar de base"
                          : "Aprobar como base"}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={busyId === sc.id}
                      onClick={() => handleDeleteScenario(sc)}
                      aria-label={`Eliminar ${sc.title}`}
                      className="inline-flex size-7 items-center justify-center rounded-full text-muted-foreground transition hover:bg-rose-500/15 hover:text-rose-500 disabled:opacity-50"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: INCIDENCIAS E INASISTENCIAS DOCENTES */}
      {activeTab === "incidencias" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="siga-surface rounded-[26px] border p-5 sm:p-6 lg:col-span-6">
            <h2 className="text-base font-medium text-foreground">
              Avisos de Inasistencia Docente
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Coordina suplencias o actividades de aula ante ausencias reportadas.
            </p>

            {!data || data.teacherAbsences.length === 0 ? (
              <div className="siga-subsurface mt-4 rounded-2xl border border-dashed p-8 text-center text-xs text-muted-foreground">
                No hay avisos de inasistencia registrados en esta mención.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {data.teacherAbsences.map((ab) => (
                  <div
                    key={ab.id}
                    className="siga-subsurface rounded-2xl border p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {ab.teacherName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {ab.absenceDate} ·{" "}
                          {ABSENCE_REASON_LABELS[ab.reasonCategory] ??
                            ab.reasonCategory}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                          ab.status === "reorganized"
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                            : ab.status === "acknowledged"
                              ? "bg-sky-500/15 text-sky-600 dark:text-sky-300"
                              : "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                        )}
                      >
                        {ABSENCE_STATUS_LABELS[ab.status] ?? ab.status}
                      </span>
                    </div>

                    {ab.observation && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        {ab.observation}
                      </p>
                    )}

                    {ab.status !== "reorganized" && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {ab.status === "reported" && (
                          <button
                            type="button"
                            disabled={busyId === ab.id}
                            onClick={() =>
                              handleAbsenceStatus(ab, "acknowledged")
                            }
                            className="rounded-full border border-border/70 px-3 py-1 text-[11px] font-medium text-foreground hover:bg-muted/40 disabled:opacity-50"
                          >
                            Acusar recibo
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === ab.id}
                          onClick={() => handleAbsenceStatus(ab, "reorganized")}
                          className="rounded-full bg-primary px-3 py-1 text-[11px] font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                        >
                          Marcar reorganizada
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="siga-surface rounded-[26px] border p-5 sm:p-6 lg:col-span-6">
            <h2 className="text-base font-medium text-foreground">
              Incidencias en Diario de Clases
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Novedades pedagógicas y derivaciones registradas por docentes en
              aula.
            </p>

            {!data || data.diaryIncidents.length === 0 ? (
              <div className="siga-subsurface mt-4 rounded-2xl border border-dashed p-8 text-center text-xs text-muted-foreground">
                No se han reportado incidencias recientes en el diario de clases.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {data.diaryIncidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="siga-subsurface rounded-2xl border p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {inc.subjectName} · {inc.gradeYear}.º &quot;
                          {inc.sectionLetter}&quot;
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {inc.entryDate} · {inc.teacherName}
                        </p>
                      </div>
                      {inc.deriveToOrientation && (
                        <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                          Derivado a Orientación
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs font-medium text-foreground">
                      Tema: {inc.topicCovered}
                    </p>
                    {inc.classroomIncidents && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {inc.classroomIncidents}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
