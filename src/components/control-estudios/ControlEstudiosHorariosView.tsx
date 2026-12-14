"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eraser,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  AppCard,
  AppCardTitle,
  AppChip,
  AppMagneticButton,
  AppSegmented,
  AppStatCard,
  AppViewHead,
  AppViewMotion,
} from "@/components/dashboard/AppPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  clearSectionScheduleAction,
  copySectionScheduleAction,
  deleteScheduleBlockAction,
  upsertScheduleBlockAction,
} from "@/features/control-estudios/horarios-actions";
import {
  ETC_ROOM_PRESETS,
  ETC_TIME_BLOCK_PRESETS,
  calculateAcademicHours,
  normalizeTimeHHMM,
  suggestRoomForSubject,
  timeHHMMToMinutes,
  type ControlEstudiosHorariosData,
  type ScheduleAssignmentOption,
  type ScheduleBlockAdminItem,
} from "@/features/control-estudios/horarios-schemas";
import type { StudentScheduleBlock } from "@/features/estudiante/dashboard-data";
import {
  SCHEDULE_WEEKDAYS,
  buildScheduleMatrix,
  formatCompact12hTime,
} from "@/features/estudiante/schedule-grid";

type HorariosMode = "section" | "teacher";
type PresetKindFilter = "double" | "single";

function timesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const sA = timeHHMMToMinutes(startA);
  const eA = timeHHMMToMinutes(endA);
  const sB = timeHHMMToMinutes(startB);
  const eB = timeHHMMToMinutes(endB);
  if (eA <= sA || eB <= sB) return false;
  return sA < eB && sB < eA;
}

function formatHourRange12h(startHHMM: string, endHHMM: string): string {
  return `${formatCompact12hTime(timeHHMMToMinutes(startHHMM))} – ${formatCompact12hTime(timeHHMMToMinutes(endHHMM))}`;
}

function toStudentScheduleBlocks(
  blocks: ScheduleBlockAdminItem[]
): StudentScheduleBlock[] {
  return blocks.map((b) => ({
    id: b.id,
    dayOfWeek: b.dayOfWeek,
    blockLabel: b.blockLabel,
    startTime: b.startTime,
    endTime: b.endTime,
    roomLabel: b.roomLabel,
    subjectCode: b.subjectCode,
    subjectName: b.subjectName,
    teacherName: b.teacherName,
  }));
}

export function ControlEstudiosHorariosView({
  data,
  embedded = false,
  readOnly = false,
}: {
  data: ControlEstudiosHorariosData;
  embedded?: boolean;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const submitLockRef = React.useRef(false);

  const [mode, setMode] = React.useState<HorariosMode>("section");
  const [selectedSectionIdState, setSelectedSectionId] = React.useState<string>(
    data.sections[0]?.id ?? ""
  );
  const [selectedTeacherIdState, setSelectedTeacherId] = React.useState<string>(
    data.teachers[0]?.id ?? ""
  );
  const [busy, setBusy] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);

  // Modal Crear / Editar Bloque
  const [blockModalOpen, setBlockModalOpen] = React.useState(false);
  const [editingBlockId, setEditingBlockId] = React.useState<string | null>(
    null
  );
  const [formAssignmentId, setFormAssignmentId] = React.useState<string>("");
  const [formDayOfWeek, setFormDayOfWeek] = React.useState<number>(1);
  const [formStartTime, setFormStartTime] = React.useState<string>("07:00");
  const [formEndTime, setFormEndTime] = React.useState<string>("08:30");
  const [formBlockLabel, setFormBlockLabel] =
    React.useState<string>("Bloque 1-2");
  const [formRoomLabel, setFormRoomLabel] =
    React.useState<string>("Aula asignada");
  const [presetKind, setPresetKind] =
    React.useState<PresetKindFilter>("double");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);

  // Modal Copiar Horario
  const [copyModalOpen, setCopyModalOpen] = React.useState(false);
  const [copySourceSectionId, setCopySourceSectionId] =
    React.useState<string>("");
  const [copyReplaceExisting, setCopyReplaceExisting] = React.useState(false);

  // Modal Limpiar Horario
  const [clearModalOpen, setClearModalOpen] = React.useState(false);

  const selectedSectionId = React.useMemo(
    () =>
      data.sections.some((s) => s.id === selectedSectionIdState)
        ? selectedSectionIdState
        : (data.sections[0]?.id ?? ""),
    [data.sections, selectedSectionIdState]
  );

  const selectedTeacherId = React.useMemo(
    () =>
      data.teachers.some((t) => t.id === selectedTeacherIdState)
        ? selectedTeacherIdState
        : (data.teachers[0]?.id ?? ""),
    [data.teachers, selectedTeacherIdState]
  );

  const activeSection = React.useMemo(
    () => data.sections.find((s) => s.id === selectedSectionId) ?? null,
    [data.sections, selectedSectionId]
  );

  const sectionAssignments = React.useMemo(
    () => data.assignments.filter((a) => a.sectionId === selectedSectionId),
    [data.assignments, selectedSectionId]
  );

  const sectionSchedules = React.useMemo(
    () => data.schedules.filter((b) => b.sectionId === selectedSectionId),
    [data.schedules, selectedSectionId]
  );

  const teacherSchedules = React.useMemo(
    () => data.schedules.filter((b) => b.teacherUserId === selectedTeacherId),
    [data.schedules, selectedTeacherId]
  );

  const scheduleBlockById = React.useMemo(() => {
    const map = new Map<string, ScheduleBlockAdminItem>();
    for (const item of data.schedules) {
      map.set(item.id, item);
    }
    return map;
  }, [data.schedules]);

  const sectionBlockCountById = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const b of data.schedules) {
      map.set(b.sectionId, (map.get(b.sectionId) ?? 0) + 1);
    }
    return map;
  }, [data.schedules]);

  const sectionsWithScheduleCount = React.useMemo(() => {
    let count = 0;
    for (const s of data.sections) {
      if ((sectionBlockCountById.get(s.id) ?? 0) > 0) count += 1;
    }
    return count;
  }, [data.sections, sectionBlockCountById]);

  const sectionHoursStats = React.useMemo(() => {
    let scheduledHours = 0;
    const byAssignment = new Map<string, number>();
    for (const b of sectionSchedules) {
      const hrs = calculateAcademicHours(b.startTime, b.endTime);
      scheduledHours += hrs;
      byAssignment.set(
        b.teacherAssignmentId,
        (byAssignment.get(b.teacherAssignmentId) ?? 0) + hrs
      );
    }
    const targetHours = sectionAssignments.reduce(
      (sum, a) => sum + (a.weeklyHours > 0 ? a.weeklyHours : 0),
      0
    );
    return {
      scheduledHours: Math.round(scheduledHours * 2) / 2,
      targetHours,
      byAssignment,
    };
  }, [sectionAssignments, sectionSchedules]);

  const teacherHoursStats = React.useMemo(() => {
    let totalHours = 0;
    const sectionSet = new Set<string>();
    for (const b of teacherSchedules) {
      totalHours += calculateAcademicHours(b.startTime, b.endTime);
      sectionSet.add(b.sectionId);
    }
    return {
      totalHours: Math.round(totalHours * 2) / 2,
      sectionsCount: sectionSet.size,
    };
  }, [teacherSchedules]);

  const sectionMatrix = React.useMemo(
    () => buildScheduleMatrix(toStudentScheduleBlocks(sectionSchedules)),
    [sectionSchedules]
  );

  const teacherMatrix = React.useMemo(
    () => buildScheduleMatrix(toStudentScheduleBlocks(teacherSchedules)),
    [teacherSchedules]
  );

  const copySourceCandidates = React.useMemo(
    () =>
      data.sections.filter(
        (s) =>
          s.id !== selectedSectionId &&
          (sectionBlockCountById.get(s.id) ?? 0) > 0
      ),
    [data.sections, sectionBlockCountById, selectedSectionId]
  );

  const selectedFormAssignment = React.useMemo(
    () => sectionAssignments.find((a) => a.id === formAssignmentId) ?? null,
    [formAssignmentId, sectionAssignments]
  );

  // Detección de conflictos en tiempo real para el bloque en edición/creación
  const liveConflicts = React.useMemo(() => {
    const startMin = timeHHMMToMinutes(formStartTime);
    const endMin = timeHHMMToMinutes(formEndTime);
    const validRange =
      endMin > startMin && startMin >= 6 * 60 + 30 && endMin <= 18 * 60;

    if (!validRange) {
      return {
        sectionConflict: null as ScheduleBlockAdminItem | null,
        teacherConflict: null as ScheduleBlockAdminItem | null,
        roomWarning: null as ScheduleBlockAdminItem | null,
      };
    }

    const sectionConflict =
      data.schedules.find(
        (b) =>
          b.id !== editingBlockId &&
          b.sectionId === selectedSectionId &&
          b.dayOfWeek === formDayOfWeek &&
          timesOverlap(formStartTime, formEndTime, b.startTime, b.endTime)
      ) ?? null;

    const teacherConflict = selectedFormAssignment
      ? data.schedules.find(
          (b) =>
            b.id !== editingBlockId &&
            b.teacherUserId === selectedFormAssignment.teacherUserId &&
            b.dayOfWeek === formDayOfWeek &&
            timesOverlap(formStartTime, formEndTime, b.startTime, b.endTime)
        ) ?? null
      : null;

    const cleanRoom = formRoomLabel.trim().toLowerCase();
    const roomWarning =
      cleanRoom && cleanRoom !== "aula asignada"
        ? data.schedules.find(
            (b) =>
              b.id !== editingBlockId &&
              b.sectionId !== selectedSectionId &&
              b.dayOfWeek === formDayOfWeek &&
              b.roomLabel.trim().toLowerCase() === cleanRoom &&
              timesOverlap(formStartTime, formEndTime, b.startTime, b.endTime)
          ) ?? null
        : null;

    return { sectionConflict, teacherConflict, roomWarning };
  }, [
    data.schedules,
    editingBlockId,
    formDayOfWeek,
    formEndTime,
    formRoomLabel,
    formStartTime,
    selectedFormAssignment,
    selectedSectionId,
  ]);

  const hasBlockingConflict =
    Boolean(liveConflicts.sectionConflict) ||
    Boolean(liveConflicts.teacherConflict);

  const openCreateModal = React.useCallback(
    (opts?: {
      assignment?: ScheduleAssignmentOption;
      dayOfWeek?: number;
      startTime?: string;
      endTime?: string;
      blockLabel?: string;
    }) => {
      if (!activeSection) {
        toast.error("Crea o selecciona una sección activa primero.");
        return;
      }
      if (sectionAssignments.length === 0) {
        toast.error(
          "Esta sección aún no tiene asignaturas con docente asignado. Configura la carga docente primero."
        );
        return;
      }

      const targetAssignment = opts?.assignment ?? sectionAssignments[0]!;
      const defaultStart = normalizeTimeHHMM(opts?.startTime ?? "07:00");
      const defaultEnd = normalizeTimeHHMM(opts?.endTime ?? "08:30");
      const matchedPreset = ETC_TIME_BLOCK_PRESETS.find(
        (p) => p.startTime === defaultStart && p.endTime === defaultEnd
      );

      setEditingBlockId(null);
      setConfirmDeleteOpen(false);
      setFormAssignmentId(targetAssignment.id);
      setFormDayOfWeek(opts?.dayOfWeek ?? 1);
      setFormStartTime(defaultStart);
      setFormEndTime(defaultEnd);
      setFormBlockLabel(
        opts?.blockLabel ?? matchedPreset?.blockLabel ?? "Bloque 1-2"
      );
      setFormRoomLabel(
        suggestRoomForSubject({
          isTechnicalCore: targetAssignment.isTechnicalCore,
          mencionName: activeSection.mencionName,
          gradeYear: activeSection.gradeYear,
          sectionLetter: activeSection.sectionLetter,
        })
      );
      setPresetKind(
        timeHHMMToMinutes(defaultEnd) - timeHHMMToMinutes(defaultStart) <= 50
          ? "single"
          : "double"
      );
      setBlockModalOpen(true);
    },
    [activeSection, sectionAssignments]
  );

  const openEditModal = React.useCallback(
    (blockId: string) => {
      const block = scheduleBlockById.get(blockId);
      if (!block) return;

      setEditingBlockId(block.id);
      setConfirmDeleteOpen(false);
      setFormAssignmentId(block.teacherAssignmentId);
      setFormDayOfWeek(block.dayOfWeek);
      setFormStartTime(normalizeTimeHHMM(block.startTime));
      setFormEndTime(normalizeTimeHHMM(block.endTime));
      setFormBlockLabel(block.blockLabel);
      setFormRoomLabel(block.roomLabel);
      setPresetKind(
        timeHHMMToMinutes(block.endTime) -
          timeHHMMToMinutes(block.startTime) <=
          50
          ? "single"
          : "double"
      );
      setBlockModalOpen(true);
    },
    [scheduleBlockById]
  );

  const handleAssignmentSelectChange = (assignmentId: string) => {
    setFormAssignmentId(assignmentId);
    if (!editingBlockId && activeSection) {
      const assignment = sectionAssignments.find((a) => a.id === assignmentId);
      if (assignment) {
        setFormRoomLabel(
          suggestRoomForSubject({
            isTechnicalCore: assignment.isTechnicalCore,
            mencionName: activeSection.mencionName,
            gradeYear: activeSection.gradeYear,
            sectionLetter: activeSection.sectionLetter,
          })
        );
      }
    }
  };

  const handleSaveBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      submitLockRef.current ||
      !data.activeSchoolYear ||
      !activeSection ||
      hasBlockingConflict
    ) {
      return;
    }

    submitLockRef.current = true;
    setBusy(true);
    try {
      const res = await upsertScheduleBlockAction({
        ...(editingBlockId ? { id: editingBlockId } : {}),
        schoolYearId: data.activeSchoolYear.id,
        sectionId: activeSection.id,
        teacherAssignmentId: formAssignmentId,
        dayOfWeek: formDayOfWeek,
        blockLabel: formBlockLabel,
        startTime: formStartTime,
        endTime: formEndTime,
        roomLabel: formRoomLabel,
      });

      if (!res.ok) {
        toast.error(res.message);
        return;
      }

      toast.success(
        editingBlockId
          ? "Bloque horario actualizado correctamente."
          : "Bloque horario agregado a la sección."
      );
      setBlockModalOpen(false);
      router.refresh();
    } finally {
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const handleDeleteBlock = async () => {
    if (!editingBlockId || submitLockRef.current) return;
    submitLockRef.current = true;
    setBusy(true);
    try {
      const res = await deleteScheduleBlockAction({ id: editingBlockId });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success("Bloque horario eliminado.");
      setConfirmDeleteOpen(false);
      setBlockModalOpen(false);
      router.refresh();
    } finally {
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const handleClearSection = async () => {
    if (!data.activeSchoolYear || !activeSection || submitLockRef.current) {
      return;
    }
    submitLockRef.current = true;
    setBusy(true);
    try {
      const res = await clearSectionScheduleAction({
        schoolYearId: data.activeSchoolYear.id,
        sectionId: activeSection.id,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      const deletedCount = res.data?.deletedCount ?? 0;
      toast.success(
        deletedCount > 0
          ? `Se eliminaron ${deletedCount} bloques de la sección.`
          : "La sección ya no tenía bloques asignados."
      );
      setClearModalOpen(false);
      router.refresh();
    } finally {
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const handleCopySchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !data.activeSchoolYear ||
      !activeSection ||
      !copySourceSectionId ||
      submitLockRef.current
    ) {
      return;
    }
    submitLockRef.current = true;
    setBusy(true);
    try {
      const res = await copySectionScheduleAction({
        schoolYearId: data.activeSchoolYear.id,
        sourceSectionId: copySourceSectionId,
        targetSectionId: activeSection.id,
        replaceExisting: copyReplaceExisting,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      const stats = res.data ?? {
        copiedCount: 0,
        skippedNoAssignment: 0,
        skippedConflicts: 0,
      };
      const notes: string[] = [];
      if (stats.skippedNoAssignment > 0) {
        notes.push(`${stats.skippedNoAssignment} sin docente asignado`);
      }
      if (stats.skippedConflicts > 0) {
        notes.push(`${stats.skippedConflicts} omitidos por choque horario`);
      }
      toast.success(
        `Copiados ${stats.copiedCount} bloques${notes.length > 0 ? ` (${notes.join(", ")})` : ""}.`
      );
      setCopyModalOpen(false);
      router.refresh();
    } finally {
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const handleExportPdf = async () => {
    if (!activeSection || sectionSchedules.length === 0 || exportingPdf) {
      return;
    }
    setExportingPdf(true);
    try {
      const { exportStudentSchedulePdf } = await import(
        "@/components/pdf/StudentSchedulePdf"
      );
      await exportStudentSchedulePdf(
        toStudentScheduleBlocks(sectionSchedules),
        {
          studentName: `Sección ${activeSection.gradeYear}.º "${activeSection.sectionLetter}"`,
          cedulaDisplay: activeSection.mencionName,
          sectionLabel: `${activeSection.gradeYear}.º Año "${activeSection.sectionLetter}" · ${activeSection.mencionName}`,
          schoolYearName: data.activeSchoolYear?.name ?? null,
          gradeYear: activeSection.gradeYear,
          mencionName: activeSection.mencionName,
          sectionLetter: activeSection.sectionLetter,
        },
        "download"
      );
      toast.success("Horario escolar exportado en PDF.");
    } catch {
      toast.error("No fue posible generar el PDF del horario en este momento.");
    } finally {
      setExportingPdf(false);
    }
  };

  const activeTeacher = React.useMemo(
    () => data.teachers.find((t) => t.id === selectedTeacherId) ?? null,
    [data.teachers, selectedTeacherId]
  );

  const visiblePresets = React.useMemo(
    () => ETC_TIME_BLOCK_PRESETS.filter((p) => p.kind === presetKind),
    [presetKind]
  );

  const defaultSectionRoom = activeSection
    ? `Aula ${activeSection.gradeYear}-${activeSection.sectionLetter}`
    : "Aula asignada";

  const roomQuickOptions = React.useMemo(
    () => [defaultSectionRoom, ...ETC_ROOM_PRESETS],
    [defaultSectionRoom]
  );

  if (!data.activeSchoolYear) {
    return (
      <AppCard className="p-8">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarClock aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>No hay año escolar activo</EmptyTitle>
            <EmptyDescription>
              Crea o activa un período escolar en Períodos y Secciones para
              comenzar a construir los horarios semanales.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <AppMagneticButton href="/control-estudios/gestion?tab=estructura">
              Ir a Períodos y Secciones
            </AppMagneticButton>
          </EmptyContent>
        </Empty>
      </AppCard>
    );
  }

  return (
    <div className="flex flex-col gap-5 pb-6">
      {!embedded ? (
        <AppViewHead
          id="siga-h-horarios"
          title="Creador de Horarios"
          sub="Organiza la carga semanal de lunes a viernes por sección, previene choques docentes y exporta el horario oficial."
          badge={
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs font-semibold text-[var(--fy-text)] shadow-[var(--fy-shadow)]">
                Control de Estudios
              </span>
              <span className="inline-flex items-center rounded-full bg-[var(--fy-soft)] px-3 py-1 text-xs font-semibold text-[var(--fy-text)]">
                Período {data.activeSchoolYear.name}
              </span>
            </div>
          }
        >
          {mode === "section" ? (
            <>
              {!readOnly && (
                <AppMagneticButton
                  variant="primary"
                  onClick={() => openCreateModal()}
                  disabled={!activeSection || sectionAssignments.length === 0}
                >
                  <Plus className="size-[18px]" aria-hidden="true" />
                  Nuevo bloque
                </AppMagneticButton>
              )}
              <AppMagneticButton
                variant="ghost"
                onClick={handleExportPdf}
                disabled={
                  !activeSection ||
                  sectionSchedules.length === 0 ||
                  exportingPdf
                }
              >
                {exportingPdf ? (
                  <Loader2
                    className="size-[18px] animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Download className="size-[18px]" aria-hidden="true" />
                )}
                Exportar PDF
              </AppMagneticButton>
            </>
          ) : null}
        </AppViewHead>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Creador de Horarios Escolares
            </h2>
            <p className="text-xs text-muted-foreground">
              Turno integral 7:00 a. m. – 3:30 p. m. con validación automática de
              secciones y docentes.
            </p>
          </div>
          {mode === "section" ? (
            <div className="flex flex-wrap items-center gap-2">
              {!readOnly && (
                <AppMagneticButton
                  variant="primary"
                  onClick={() => openCreateModal()}
                  disabled={!activeSection || sectionAssignments.length === 0}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Nuevo bloque
                </AppMagneticButton>
              )}
              <AppMagneticButton
                variant="ghost"
                onClick={handleExportPdf}
                disabled={
                  !activeSection ||
                  sectionSchedules.length === 0 ||
                  exportingPdf
                }
              >
                {exportingPdf ? (
                  <Loader2
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Download className="size-4" aria-hidden="true" />
                )}
                PDF
              </AppMagneticButton>
            </div>
          ) : null}
        </div>
      )}

      {/* Franja de 4 KPIs */}
      <AppViewMotion className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <AppStatCard
          hero
          title={
            mode === "section" ? "Bloques de la sección" : "Bloques del docente"
          }
          value={
            mode === "section"
              ? sectionSchedules.length
              : teacherSchedules.length
          }
          trendBadge={
            mode === "section"
              ? `${sectionHoursStats.scheduledHours} h acad.`
              : `${teacherHoursStats.totalHours} h acad.`
          }
          trendPositive
          note={
            mode === "section" && activeSection
              ? `${activeSection.gradeYear}.º "${activeSection.sectionLetter}" · ${activeSection.mencionName}`
              : activeTeacher
                ? `${teacherHoursStats.sectionsCount} secciones atendidas`
                : "Selecciona un registro"
          }
        />

        <AppStatCard
          title="Cobertura del pensum"
          value={sectionHoursStats.scheduledHours}
          decimals
          suffix=" h"
          trendBadge={
            sectionHoursStats.targetHours > 0
              ? `Meta ${sectionHoursStats.targetHours} h`
              : "6.º Práctica"
          }
          trendPositive={
            sectionHoursStats.targetHours > 0 &&
            sectionHoursStats.scheduledHours >= sectionHoursStats.targetHours
          }
          note="Horas académicas (45 min) en la sección"
        />

        <AppStatCard
          title="Materias con docente"
          value={sectionAssignments.length}
          trendBadge={
            sectionAssignments.length > 0 ? "Listas" : "Sin asignar"
          }
          trendPositive={sectionAssignments.length > 0}
          note="Asignaturas habilitadas para programar"
          href="/control-estudios/gestion?tab=estructura"
        />

        <AppStatCard
          title="Secciones con horario"
          value={sectionsWithScheduleCount}
          trendBadge={`de ${data.sections.length}`}
          trendPositive={
            data.sections.length > 0 &&
            sectionsWithScheduleCount === data.sections.length
          }
          note={`${data.schedules.length} bloques activos en el plantel`}
        />
      </AppViewMotion>

      {/* Barra de controles: Modo + Selector + Acciones masivas */}
      <AppCard label="Controles del creador de horarios">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <AppSegmented
              id="siga-horarios-mode"
              label="Modo de visualización de horarios"
              value={mode}
              onChange={(val) => setMode(val)}
              options={[
                { id: "section", label: "Por sección", icon: Users },
                { id: "teacher", label: "Por docente", icon: UserCheck },
              ]}
            />

            {mode === "section" ? (
              <div className="w-full sm:w-[300px]">
                <Select
                  value={selectedSectionId}
                  onValueChange={setSelectedSectionId}
                  disabled={data.sections.length === 0}
                >
                  <SelectTrigger
                    aria-label="Seleccionar sección"
                    className="h-11 rounded-full bg-muted px-4 text-sm font-medium"
                  >
                    <SelectValue placeholder="Selecciona una sección" />
                  </SelectTrigger>
                  <SelectContent>
                    {data.sections.map((sec) => {
                      const count = sectionBlockCountById.get(sec.id) ?? 0;
                      return (
                        <SelectItem key={sec.id} value={sec.id}>
                          {sec.gradeYear}.º &ldquo;{sec.sectionLetter}&rdquo; ·{" "}
                          {sec.mencionName} ({count} bloq.)
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="w-full sm:w-[320px]">
                <Select
                  value={selectedTeacherId}
                  onValueChange={setSelectedTeacherId}
                  disabled={data.teachers.length === 0}
                >
                  <SelectTrigger
                    aria-label="Seleccionar docente"
                    className="h-11 rounded-full bg-muted px-4 text-sm font-medium"
                  >
                    <SelectValue placeholder="Selecciona un docente" />
                  </SelectTrigger>
                  <SelectContent>
                    {data.teachers.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.fullName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {!readOnly && mode === "section" && activeSection ? (
            <div className="flex flex-wrap items-center gap-2">
              <AppChip
                icon={Copy}
                onClick={() => {
                  if (copySourceCandidates.length === 0) {
                    toast.info(
                      "Aún no hay otra sección con bloques cargados para copiar."
                    );
                    return;
                  }
                  setCopySourceSectionId(copySourceCandidates[0]!.id);
                  setCopyReplaceExisting(sectionSchedules.length === 0);
                  setCopyModalOpen(true);
                }}
              >
                Copiar de otra sección
              </AppChip>

              {sectionSchedules.length > 0 ? (
                <AppChip
                  icon={Eraser}
                  onClick={() => setClearModalOpen(true)}
                  className="text-[var(--fy-rose)]"
                >
                  Limpiar horario
                </AppChip>
              ) : null}
            </div>
          ) : null}
        </div>
      </AppCard>

      {/* Contenido principal según modo */}
      {mode === "section" ? (
        !activeSection ? (
          <AppCard className="p-8">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Users aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>No hay secciones creadas</EmptyTitle>
                <EmptyDescription>
                  Crea primero las secciones del período en Períodos y Secciones
                  para armar sus horarios semanales.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <AppMagneticButton href="/control-estudios/gestion?tab=estructura">
                  Ir a Períodos y Secciones
                </AppMagneticButton>
              </EmptyContent>
            </Empty>
          </AppCard>
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
            {/* Columna izquierda: Cobertura por asignatura */}
            <AppCard
              className="xl:col-span-4"
              label="Carga horaria por asignatura"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <AppCardTitle>Asignaturas de la sección</AppCardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Pulsa + para agregar bloques directos de cada materia.
                  </p>
                </div>
                <Badge variant="secondary">
                  {sectionAssignments.length} mat.
                </Badge>
              </div>

              <div className="mt-4">
                {sectionAssignments.length === 0 ? (
                  <Empty className="rounded-[16px] bg-muted py-8">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <BookOpen aria-hidden="true" />
                      </EmptyMedia>
                      <EmptyTitle className="text-base">
                        Sin carga docente asignada
                      </EmptyTitle>
                      <EmptyDescription>
                        Asigna al menos un profesor a las materias de esta
                        sección antes de programar su horario.
                      </EmptyDescription>
                    </EmptyHeader>
                    <EmptyContent>
                      <Button asChild size="sm" variant="outline">
                        <Link href="/control-estudios/gestion?tab=estructura">
                          Asignar docentes
                        </Link>
                      </Button>
                    </EmptyContent>
                  </Empty>
                ) : (
                  <div className="flex flex-col gap-2">
                    {sectionAssignments.map((a) => {
                      const assignedHours =
                        Math.round(
                          (sectionHoursStats.byAssignment.get(a.id) ?? 0) * 2
                        ) / 2;
                      const target = a.weeklyHours;
                      const met = target > 0 && assignedHours >= target;
                      const exceeded = target > 0 && assignedHours > target;

                      return (
                        <div
                          key={a.id}
                          className="flex items-center justify-between gap-3 rounded-[14px] bg-muted px-3.5 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-md bg-card px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--fy-text)]">
                                {a.subjectCode}
                              </span>
                              <span className="truncate text-[13.5px] font-semibold text-foreground">
                                {a.subjectName}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {a.teacherName}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums",
                                exceeded
                                  ? "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]"
                                  : met
                                    ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                                    : "bg-card text-muted-foreground"
                              )}
                            >
                              {met ? (
                                <CheckCircle2
                                  className="size-3"
                                  aria-hidden="true"
                                />
                              ) : null}
                              {target > 0
                                ? `${assignedHours}/${target} h`
                                : `${assignedHours} h`}
                            </span>

                            {!readOnly && (
                              <button
                                type="button"
                                onClick={() =>
                                  openCreateModal({ assignment: a })
                                }
                                aria-label={`Agregar bloque de ${a.subjectName}`}
                                title={`Programar ${a.subjectName}`}
                                className="siga-focus grid size-8 cursor-pointer place-items-center rounded-full bg-card text-[var(--fy-text)] shadow-[var(--fy-shadow)] transition-colors hover:bg-[var(--fy-700)] hover:text-white"
                              >
                                <Plus className="size-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </AppCard>

            {/* Columna derecha: Matriz interactiva semanal */}
            <AppCard
              className="xl:col-span-8"
              label="Cuadrícula semanal de la sección"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <AppCardTitle>
                    Horario Semanal · {activeSection.gradeYear}.º &ldquo;
                    {activeSection.sectionLetter}&rdquo; ({activeSection.mencionName})
                  </AppCardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Haz clic en cualquier bloque para editar o eliminar, o en una
                    celda libre para crear uno nuevo.
                  </p>
                </div>
                {sectionMatrix.primaryRoomLabel ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fy-soft)] px-3 py-1 text-xs font-semibold text-[var(--fy-text)]">
                    <MapPin className="size-3.5" aria-hidden="true" />
                    Aula principal: {sectionMatrix.primaryRoomLabel}
                  </span>
                ) : null}
              </div>

              <div className="mt-4">
                {sectionSchedules.length === 0 ? (
                  <Empty className="rounded-[16px] bg-muted py-12">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <CalendarClock aria-hidden="true" />
                      </EmptyMedia>
                      <EmptyTitle>
                        Esta sección aún no tiene bloques programados
                      </EmptyTitle>
                      <EmptyDescription>
                        Comienza agregando un bloque horario o copia la
                        distribución semanal de otra sección existente.
                      </EmptyDescription>
                    </EmptyHeader>
                    {!readOnly && (
                      <EmptyContent className="flex flex-wrap justify-center gap-2">
                        <AppMagneticButton
                          variant="primary"
                          onClick={() => openCreateModal()}
                          disabled={sectionAssignments.length === 0}
                        >
                          <Plus className="size-4" aria-hidden="true" />
                          Crear primer bloque
                        </AppMagneticButton>
                        {copySourceCandidates.length > 0 ? (
                          <AppMagneticButton
                            variant="ghost"
                            onClick={() => {
                              setCopySourceSectionId(copySourceCandidates[0]!.id);
                              setCopyReplaceExisting(true);
                              setCopyModalOpen(true);
                            }}
                          >
                            <Copy className="size-4" aria-hidden="true" />
                            Copiar horario
                          </AppMagneticButton>
                        ) : null}
                      </EmptyContent>
                    )}
                  </Empty>
                ) : (
                  <div className="overflow-x-auto rounded-[16px] border border-border bg-muted/40">
                    <table className="w-full min-w-[740px] border-collapse text-left">
                      <thead>
                        <tr className="bg-muted">
                          <th className="w-[104px] border-b border-r border-border px-3 py-2.5 text-center text-[11.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Bloque
                          </th>
                          {SCHEDULE_WEEKDAYS.map((dayObj) => (
                            <th
                              key={dayObj.day}
                              className="border-b border-r border-border px-2.5 py-2.5 last:border-r-0"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[12.5px] font-semibold text-foreground">
                                  {dayObj.label}
                                </span>
                                {!readOnly && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openCreateModal({ dayOfWeek: dayObj.day })
                                    }
                                    disabled={sectionAssignments.length === 0}
                                    title={`Agregar clase el ${dayObj.label}`}
                                    aria-label={`Agregar bloque el ${dayObj.label}`}
                                    className="siga-focus grid size-6 cursor-pointer place-items-center rounded-full bg-card text-muted-foreground transition-colors hover:bg-[var(--fy-700)] hover:text-white disabled:opacity-40"
                                  >
                                    <Plus
                                      className="size-3.5"
                                      aria-hidden="true"
                                    />
                                  </button>
                                )}
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sectionMatrix.bands.map((band) => {
                          if (band.kind === "recess") {
                            return (
                              <tr
                                key={band.key}
                                className="bg-[var(--fy-soft)]/70"
                              >
                                <td className="border-b border-r border-border px-2 py-2 text-center">
                                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--fy-text)]">
                                    {band.label}
                                  </div>
                                  <div className="text-[10.5px] tabular-nums text-muted-foreground">
                                    {band.startLabel}–{band.endLabel}
                                  </div>
                                </td>
                                <td
                                  colSpan={5}
                                  className="border-b border-border px-4 py-2 text-center text-[11px] font-semibold uppercase tracking-[0.25em] text-[var(--fy-text)]/80"
                                >
                                  Receso Institucional
                                </td>
                              </tr>
                            );
                          }

                          const dayCounters: Record<number, number> = {
                            1: 0,
                            2: 0,
                            3: 0,
                            4: 0,
                            5: 0,
                          };

                          return band.rows.map((rowMeta, rowIdx) => (
                            <tr key={`${band.key}-${rowMeta.index}`}>
                              <td className="border-b border-r border-border bg-muted/60 px-2 py-2.5 text-center align-middle">
                                <div className="text-[11.5px] font-bold text-foreground">
                                  B{rowMeta.blockCode}
                                </div>
                                <div className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                                  {rowMeta.startLabel}–{rowMeta.endLabel}
                                </div>
                              </td>

                              {SCHEDULE_WEEKDAYS.map((dayObj) => {
                                const cells = band.columnsByDay[dayObj.day] ?? [];
                                const coveredSoFar = dayCounters[dayObj.day] ?? 0;

                                if (coveredSoFar > rowIdx) {
                                  return null;
                                }

                                let accRows = 0;
                                let matchedCell = null;
                                for (const c of cells) {
                                  if (accRows === rowIdx) {
                                    matchedCell = c;
                                    break;
                                  }
                                  accRows += c.rowSpan;
                                }

                                if (!matchedCell) return null;
                                dayCounters[dayObj.day] =
                                  rowIdx + matchedCell.rowSpan;

                                const cellBlock = matchedCell.block;
                                if (!cellBlock) {
                                  const slotStartHHMM = `${String(Math.floor(rowMeta.startMinutes / 60)).padStart(2, "0")}:${String(rowMeta.startMinutes % 60).padStart(2, "0")}`;
                                  const slotEndHHMM = `${String(Math.floor(rowMeta.endMinutes / 60)).padStart(2, "0")}:${String(rowMeta.endMinutes % 60).padStart(2, "0")}`;
                                  return (
                                    <td
                                      key={matchedCell.key}
                                      rowSpan={matchedCell.rowSpan}
                                      className="border-b border-r border-border p-1.5 align-middle last:border-r-0"
                                    >
                                      {readOnly ? (
                                        <div className="flex h-full min-h-[54px] w-full items-center justify-center rounded-[12px] border border-dashed border-border/50 text-[11px] text-muted-foreground/60">
                                          Libre
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openCreateModal({
                                              dayOfWeek: dayObj.day,
                                              startTime: slotStartHHMM,
                                              endTime: slotEndHHMM,
                                              blockLabel: `Bloque ${rowMeta.blockCode}`,
                                            })
                                          }
                                          disabled={
                                            sectionAssignments.length === 0
                                          }
                                          className="siga-focus-in flex h-full min-h-[54px] w-full cursor-pointer items-center justify-center rounded-[12px] border border-dashed border-border/70 text-[11px] text-muted-foreground/70 transition-colors hover:border-[var(--fy-600)] hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)] disabled:cursor-not-allowed"
                                        >
                                          + Asignar
                                        </button>
                                      )}
                                    </td>
                                  );
                                }

                                return (
                                  <td
                                    key={matchedCell.key}
                                    rowSpan={matchedCell.rowSpan}
                                    className="border-b border-r border-border p-1.5 align-stretch last:border-r-0"
                                  >
                                    <button
                                      type="button"
                                      disabled={readOnly}
                                      onClick={() => {
                                        if (!readOnly) openEditModal(cellBlock.id);
                                      }}
                                      className={cn(
                                        "siga-focus-in group flex h-full min-h-[64px] w-full flex-col justify-between rounded-[12px] bg-card p-2.5 text-left shadow-[var(--fy-shadow)] transition-colors",
                                        readOnly
                                          ? "cursor-default"
                                          : "cursor-pointer hover:bg-[var(--fy-soft)]"
                                      )}
                                    >
                                      <div className="flex items-start justify-between gap-1.5">
                                        <span className="rounded-md bg-[var(--fy-soft)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--fy-text)]">
                                          {cellBlock.subjectCode}
                                        </span>
                                        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-muted-foreground group-hover:text-[var(--fy-text)]">
                                          <Pencil
                                            className="size-3 opacity-0 transition-opacity group-hover:opacity-100"
                                            aria-hidden="true"
                                          />
                                          {cellBlock.roomLabel}
                                        </span>
                                      </div>

                                      <p className="mt-1.5 line-clamp-2 text-[12.5px] font-semibold leading-snug text-foreground">
                                        {cellBlock.subjectName}
                                      </p>

                                      <p className="mt-1 truncate text-[11px] text-muted-foreground">
                                        {cellBlock.teacherName}
                                      </p>
                                    </button>
                                  </td>
                                );
                              })}
                            </tr>
                          ));
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </AppCard>
          </div>
        )
      ) : (
        /* Vista Por Docente (consulta de carga horaria semanal sin choques) */
        <AppCard label="Horario semanal consolidado por docente">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <AppCardTitle>
                Horario del Docente · {activeTeacher?.fullName ?? "—"}
              </AppCardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Vista consolidada de todas las secciones asignadas al profesor
                en el plantel. Haz clic en una clase para abrir esa sección.
              </p>
            </div>
            <Badge variant="secondary">
              {teacherHoursStats.totalHours} h académicas / semana
            </Badge>
          </div>

          <div className="mt-4">
            {teacherSchedules.length === 0 ? (
              <Empty className="rounded-[16px] bg-muted py-12">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <UserCheck aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>Sin bloques asignados todavía</EmptyTitle>
                  <EmptyDescription>
                    Este docente aún no tiene clases programadas en ninguna
                    sección del período actual.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="overflow-x-auto rounded-[16px] border border-border bg-muted/40">
                <table className="w-full min-w-[740px] border-collapse text-left">
                  <thead>
                    <tr className="bg-muted">
                      <th className="w-[104px] border-b border-r border-border px-3 py-2.5 text-center text-[11.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Bloque
                      </th>
                      {SCHEDULE_WEEKDAYS.map((dayObj) => (
                        <th
                          key={dayObj.day}
                          className="border-b border-r border-border px-3 py-2.5 text-[12.5px] font-semibold text-foreground last:border-r-0"
                        >
                          {dayObj.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {teacherMatrix.bands.map((band) => {
                      if (band.kind === "recess") {
                        return (
                          <tr
                            key={band.key}
                            className="bg-[var(--fy-soft)]/70"
                          >
                            <td className="border-b border-r border-border px-2 py-2 text-center">
                              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--fy-text)]">
                                {band.label}
                              </div>
                              <div className="text-[10.5px] tabular-nums text-muted-foreground">
                                {band.startLabel}–{band.endLabel}
                              </div>
                            </td>
                            <td
                              colSpan={5}
                              className="border-b border-border px-4 py-2 text-center text-[11px] font-semibold uppercase tracking-[0.25em] text-[var(--fy-text)]/80"
                            >
                              Receso Institucional
                            </td>
                          </tr>
                        );
                      }

                      const dayCounters: Record<number, number> = {
                        1: 0,
                        2: 0,
                        3: 0,
                        4: 0,
                        5: 0,
                      };

                      return band.rows.map((rowMeta, rowIdx) => (
                        <tr key={`${band.key}-${rowMeta.index}`}>
                          <td className="border-b border-r border-border bg-muted/60 px-2 py-2.5 text-center align-middle">
                            <div className="text-[11.5px] font-bold text-foreground">
                              B{rowMeta.blockCode}
                            </div>
                            <div className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                              {rowMeta.startLabel}–{rowMeta.endLabel}
                            </div>
                          </td>
                          {SCHEDULE_WEEKDAYS.map((dayObj) => {
                            const cells = band.columnsByDay[dayObj.day] ?? [];
                            const covered = dayCounters[dayObj.day] ?? 0;
                            if (covered > rowIdx) return null;

                            let accRows = 0;
                            let matchedCell = null;
                            for (const c of cells) {
                              if (accRows === rowIdx) {
                                matchedCell = c;
                                break;
                              }
                              accRows += c.rowSpan;
                            }
                            if (!matchedCell) return null;
                            dayCounters[dayObj.day] =
                              rowIdx + matchedCell.rowSpan;

                            const cellBlock = matchedCell.block;
                            if (!cellBlock) {
                              return (
                                <td
                                  key={matchedCell.key}
                                  rowSpan={matchedCell.rowSpan}
                                  className="border-b border-r border-border p-2 text-center text-[11px] text-muted-foreground/50 last:border-r-0"
                                >
                                  Libre
                                </td>
                              );
                            }

                            const fullMeta = scheduleBlockById.get(
                              cellBlock.id
                            );

                            return (
                              <td
                                key={matchedCell.key}
                                rowSpan={matchedCell.rowSpan}
                                className="border-b border-r border-border p-1.5 align-stretch last:border-r-0"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!fullMeta) return;
                                    setSelectedSectionId(fullMeta.sectionId);
                                    setMode("section");
                                  }}
                                  className="siga-focus-in flex h-full min-h-[60px] w-full cursor-pointer flex-col justify-between rounded-[12px] bg-card p-2.5 text-left shadow-[var(--fy-shadow)] transition-colors hover:bg-[var(--fy-soft)]"
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="rounded-md bg-[var(--fy-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--fy-text)]">
                                      {fullMeta?.gradeYear}.º &ldquo;
                                      {fullMeta?.sectionLetter}&rdquo; ·{" "}
                                      {fullMeta?.mencionName}
                                    </span>
                                  </div>
                                  <p className="mt-1.5 line-clamp-2 text-[12.5px] font-semibold text-foreground">
                                    {cellBlock.subjectName}
                                  </p>
                                  <p className="mt-1 truncate text-[11px] text-muted-foreground">
                                    {cellBlock.roomLabel}
                                  </p>
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ));
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </AppCard>
      )}

      {/* Modal Crear / Editar Bloque */}
      <Dialog
        open={blockModalOpen}
        onOpenChange={(open) => {
          if (!busy) {
            setBlockModalOpen(open);
            if (!open) setConfirmDeleteOpen(false);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[540px]">
          <DialogHeader>
            <DialogTitle>
              {editingBlockId ? "Editar bloque horario" : "Nuevo bloque horario"}
            </DialogTitle>
            <DialogDescription>
              {activeSection
                ? `${activeSection.gradeYear}.º Año "${activeSection.sectionLetter}" · ${activeSection.mencionName}`
                : "Configura el día, franja horaria y espacio de clase."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveBlock} className="space-y-4">
            {/* Asignatura y Docente */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Asignatura y docente asignado
              </label>
              <Select
                value={formAssignmentId}
                onValueChange={handleAssignmentSelectChange}
                disabled={busy}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecciona asignatura" />
                </SelectTrigger>
                <SelectContent>
                  {sectionAssignments.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.subjectCode} · {a.subjectName} — {a.teacherName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Día de la semana */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-foreground">
                Día de la semana
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {SCHEDULE_WEEKDAYS.map((d) => {
                  const active = formDayOfWeek === d.day;
                  return (
                    <button
                      key={d.day}
                      type="button"
                      disabled={busy}
                      onClick={() => setFormDayOfWeek(d.day)}
                      className={cn(
                        "siga-focus h-9 cursor-pointer rounded-xl text-xs font-semibold transition-colors",
                        active
                          ? "bg-[var(--fy-700)] text-white"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {d.short}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Franjas institucionales rápidas */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  Franjas institucionales rápidas
                </span>
                <div className="inline-flex rounded-full bg-muted p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPresetKind("double")}
                    className={cn(
                      "cursor-pointer rounded-full px-2.5 py-0.5 font-medium transition-colors",
                      presetKind === "double"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground"
                    )}
                  >
                    Bloques dobles (90 min)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPresetKind("single")}
                    className={cn(
                      "cursor-pointer rounded-full px-2.5 py-0.5 font-medium transition-colors",
                      presetKind === "single"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground"
                    )}
                  >
                    Sencillos (45 min)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {visiblePresets.map((preset) => {
                  const isCurrent =
                    formStartTime === preset.startTime &&
                    formEndTime === preset.endTime;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setFormStartTime(preset.startTime);
                        setFormEndTime(preset.endTime);
                        setFormBlockLabel(preset.blockLabel);
                      }}
                      className={cn(
                        "siga-focus cursor-pointer rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors",
                        isCurrent
                          ? "bg-[var(--fy-700)] text-white"
                          : "bg-muted text-foreground hover:bg-[var(--fy-soft)]"
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Horas y etiqueta */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label
                  htmlFor="siga-sched-start"
                  className="text-xs font-semibold text-foreground"
                >
                  Hora inicio
                </label>
                <Input
                  id="siga-sched-start"
                  type="time"
                  min="06:30"
                  max="18:00"
                  value={formStartTime}
                  onChange={(e) => setFormStartTime(e.target.value)}
                  disabled={busy}
                  required
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="siga-sched-end"
                  className="text-xs font-semibold text-foreground"
                >
                  Hora fin
                </label>
                <Input
                  id="siga-sched-end"
                  type="time"
                  min="06:30"
                  max="18:00"
                  value={formEndTime}
                  onChange={(e) => setFormEndTime(e.target.value)}
                  disabled={busy}
                  required
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="siga-sched-label"
                  className="text-xs font-semibold text-foreground"
                >
                  Etiqueta
                </label>
                <Input
                  id="siga-sched-label"
                  value={formBlockLabel}
                  onChange={(e) => setFormBlockLabel(e.target.value)}
                  placeholder="Bloque 1-2"
                  maxLength={40}
                  disabled={busy}
                  required
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5" aria-hidden="true" />
                Duración equivalente
              </span>
              <span className="font-semibold tabular-nums text-foreground">
                {calculateAcademicHours(formStartTime, formEndTime)} horas
                académicas
              </span>
            </div>

            {/* Aula o espacio */}
            <div className="space-y-2">
              <label
                htmlFor="siga-sched-room"
                className="text-xs font-semibold text-foreground"
              >
                Aula o espacio físico
              </label>
              <Input
                id="siga-sched-room"
                value={formRoomLabel}
                onChange={(e) => setFormRoomLabel(e.target.value)}
                placeholder="Ej. Aula 1-A o Lab. Informática"
                maxLength={80}
                disabled={busy}
                required
              />
              <div className="flex flex-wrap gap-1.5">
                {roomQuickOptions.map((room) => (
                  <button
                    key={room}
                    type="button"
                    disabled={busy}
                    onClick={() => setFormRoomLabel(room)}
                    className={cn(
                      "cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                      formRoomLabel.trim().toLowerCase() === room.toLowerCase()
                        ? "bg-[var(--fy-soft)] font-semibold text-[var(--fy-text)]"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {room}
                  </button>
                ))}
              </div>
            </div>

            {/* Alertas en tiempo real de conflicto */}
            {liveConflicts.sectionConflict ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl bg-[var(--fy-rose-bg)] p-3 text-xs text-[var(--fy-rose)]"
              >
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">
                    Choque horario en esta sección
                  </p>
                  <p className="mt-0.5">
                    Ya está programada{" "}
                    <strong>{liveConflicts.sectionConflict.subjectName}</strong>{" "}
                    ({formatHourRange12h(
                      liveConflicts.sectionConflict.startTime,
                      liveConflicts.sectionConflict.endTime
                    )}
                    ).
                  </p>
                </div>
              </div>
            ) : null}

            {liveConflicts.teacherConflict ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl bg-[var(--fy-rose-bg)] p-3 text-xs text-[var(--fy-rose)]"
              >
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">
                    Choque horario del docente en el plantel
                  </p>
                  <p className="mt-0.5">
                    {liveConflicts.teacherConflict.teacherName} ya dicta{" "}
                    <strong>{liveConflicts.teacherConflict.subjectName}</strong>{" "}
                    en {liveConflicts.teacherConflict.sectionLabel} (
                    {formatHourRange12h(
                      liveConflicts.teacherConflict.startTime,
                      liveConflicts.teacherConflict.endTime
                    )}
                    ).
                  </p>
                </div>
              </div>
            ) : null}

            {!hasBlockingConflict && liveConflicts.roomWarning ? (
              <div className="flex items-start gap-2.5 rounded-xl bg-[var(--fy-amber-bg)] p-3 text-xs text-[var(--fy-amber)]">
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">
                    Espacio ocupado en el mismo horario
                  </p>
                  <p className="mt-0.5">
                    El espacio <strong>{formRoomLabel}</strong> también figura
                    asignado a{" "}
                    <strong>{liveConflicts.roomWarning.sectionLabel}</strong> en
                    esta franja.
                  </p>
                </div>
              </div>
            ) : null}

            {/* Confirmación de borrado */}
            {editingBlockId && confirmDeleteOpen ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--fy-rose-bg)] p-3 text-xs text-[var(--fy-rose)]">
                <span className="font-medium">
                  ¿Confirmas eliminar este bloque horario?
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmDeleteOpen(false)}
                    disabled={busy}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={handleDeleteBlock}
                    disabled={busy}
                  >
                    {busy ? (
                      <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                    ) : null}
                    Sí, eliminar
                  </Button>
                </div>
              </div>
            ) : null}

            <DialogFooter className="flex-wrap gap-2 sm:justify-between">
              {editingBlockId && !confirmDeleteOpen ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-[var(--fy-rose)] hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]"
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={busy}
                >
                  <Trash2 className="mr-1.5 size-4" aria-hidden="true" />
                  Eliminar
                </Button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setBlockModalOpen(false)}
                  disabled={busy}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={busy || hasBlockingConflict || !formAssignmentId}
                >
                  {busy ? (
                    <Loader2 className="mr-1.5 size-4 animate-spin" />
                  ) : null}
                  {editingBlockId ? "Guardar cambios" : "Guardar bloque"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Copiar Horario */}
      <Dialog
        open={copyModalOpen}
        onOpenChange={(open) => {
          if (!busy) setCopyModalOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Copiar horario desde otra sección</DialogTitle>
            <DialogDescription>
              Clona los bloques horarios por coincidencia de asignaturas hacia{" "}
              {activeSection
                ? `${activeSection.gradeYear}.º "${activeSection.sectionLetter}" (${activeSection.mencionName})`
                : "esta sección"}
              . Se omitirán automáticamente materias sin docente o con choque
              horario.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCopySchedule} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Sección origen
              </label>
              <Select
                value={copySourceSectionId}
                onValueChange={setCopySourceSectionId}
                disabled={busy}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecciona sección origen" />
                </SelectTrigger>
                <SelectContent>
                  {copySourceCandidates.map((sec) => (
                    <SelectItem key={sec.id} value={sec.id}>
                      {sec.gradeYear}.º &ldquo;{sec.sectionLetter}&rdquo; ·{" "}
                      {sec.mencionName} ({sectionBlockCountById.get(sec.id) ?? 0}{" "}
                      bloques)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl bg-muted p-3">
              <div>
                <p className="text-xs font-semibold text-foreground">
                  Reemplazar bloques actuales
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Limpia los bloques previos de esta sección antes de copiar.
                </p>
              </div>
              <Switch
                checked={copyReplaceExisting}
                onCheckedChange={setCopyReplaceExisting}
                disabled={busy}
                aria-label="Reemplazar bloques actuales"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCopyModalOpen(false)}
                disabled={busy}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={busy || !copySourceSectionId}>
                {busy ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : null}
                Copiar horario
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Limpiar Horario */}
      <Dialog
        open={clearModalOpen}
        onOpenChange={(open) => {
          if (!busy) setClearModalOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-[430px]">
          <DialogHeader>
            <DialogTitle>Limpiar horario de la sección</DialogTitle>
            <DialogDescription>
              Esta acción eliminará los{" "}
              <strong>{sectionSchedules.length}</strong> bloques programados
              para{" "}
              {activeSection
                ? `${activeSection.gradeYear}.º "${activeSection.sectionLetter}" (${activeSection.mencionName})`
                : "esta sección"}
              . Podrás volver a armarlo desde cero o copiarlo después.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setClearModalOpen(false)}
              disabled={busy}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleClearSection}
              disabled={busy}
            >
              {busy ? (
                <Loader2 className="mr-1.5 size-4 animate-spin" />
              ) : null}
              Sí, limpiar horario
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
