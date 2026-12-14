"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarRange,
  CheckCircle2,
  Layers,
  Loader2,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  assignTeacherAction,
  createSchoolYearAction,
  createSectionAction,
  manageMomentoStatusAction,
  manageSchoolYearAction,
  manageTeacherAssignmentAction,
  updateSectionAction,
} from "@/features/control-estudios/core-actions";
import type {
  ControlEstudiosEstructuraData,
  SectionItem,
  TeacherAssignmentItem,
} from "@/features/control-estudios/core-schemas";

const MOMENTO_STATUS_LABELS: Record<string, string> = {
  scheduled: "Programado",
  open: "Abierto",
  locked: "Bloqueado",
  closed: "Cerrado",
};

export function ControlEstudiosEstructuraView({
  data,
  embedded = false,
  readOnly = false,
}: {
  data: ControlEstudiosEstructuraData;
  embedded?: boolean;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<"periodos" | "secciones" | "carga">(
    "periodos"
  );
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const submitLockRef = React.useRef(false);

  // Nuevo año escolar
  const [syCode, setSyCode] = React.useState("");
  const [syName, setSyName] = React.useState("");
  const [syStart, setSyStart] = React.useState("");
  const [syEnd, setSyEnd] = React.useState("");

  // Nueva sección
  const [secMencionId, setSecMencionId] = React.useState(
    data.menciones[0]?.id ?? ""
  );
  const [secYear, setSecYear] = React.useState(1);
  const [secLetter, setSecLetter] = React.useState("A");
  const [secCapacity, setSecCapacity] = React.useState(38);

  // Asignación docente
  const [assignSectionId, setAssignSectionId] = React.useState(
    data.sections[0]?.id ?? ""
  );
  const [assignSubjectId, setAssignSubjectId] = React.useState("");
  const [assignTeacherId, setAssignTeacherId] = React.useState(
    data.teachers[0]?.id ?? ""
  );

  // Editar / desactivar sección
  const [editSectionTarget, setEditSectionTarget] =
    React.useState<SectionItem | null>(null);
  const [editSecLetter, setEditSecLetter] = React.useState("A");
  const [editSecCapacity, setEditSecCapacity] = React.useState(38);
  const [confirmDeactivateSec, setConfirmDeactivateSec] = React.useState(false);

  // Reasignar / retirar docente
  const [reassignTarget, setReassignTarget] =
    React.useState<TeacherAssignmentItem | null>(null);
  const [reassignTeacherId, setReassignTeacherId] = React.useState(
    data.teachers[0]?.id ?? ""
  );
  const [confirmRemoveAssignment, setConfirmRemoveAssignment] =
    React.useState(false);

  const selectedAssignSection = React.useMemo(
    () => data.sections.find((s) => s.id === assignSectionId) ?? null,
    [data.sections, assignSectionId]
  );

  const availableSubjects = React.useMemo(() => {
    if (!selectedAssignSection) return [];
    return data.curriculumSubjects.filter(
      (cs) =>
        cs.mencionId === selectedAssignSection.mencionId &&
        cs.gradeYear === selectedAssignSection.gradeYear
    );
  }, [data.curriculumSubjects, selectedAssignSection]);

  React.useEffect(() => {
    if (availableSubjects.length > 0) {
      setAssignSubjectId(availableSubjects[0].id);
    } else {
      setAssignSubjectId("");
    }
  }, [availableSubjects]);

  const handleCreateSchoolYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setBusyId("create-sy");
    try {
      const res = await createSchoolYearAction({
        code: syCode,
        name: syName,
        startDate: syStart,
        endDate: syEnd,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setSyCode("");
      setSyName("");
      setSyStart("");
      setSyEnd("");
      toast.success("Año escolar y 3 momentos pedagógicos creados.");
      router.refresh();
    } finally {
      submitLockRef.current = false;
      setBusyId(null);
    }
  };

  const handleSchoolYearAction = async (
    schoolYearId: string,
    action: "activate" | "close"
  ) => {
    if (busyId) return;
    setBusyId(schoolYearId);
    try {
      const res = await manageSchoolYearAction({ schoolYearId, action });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(
        action === "activate"
          ? "Año escolar activado como vigente."
          : "Año escolar cerrado correctamente."
      );
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleMomentoStatus = async (
    momentoId: string,
    newStatus: "scheduled" | "open" | "locked" | "closed"
  ) => {
    if (busyId) return;
    setBusyId(momentoId);
    try {
      const res = await manageMomentoStatusAction({
        momentoId,
        newStatus,
        reason: `Cambio a ${MOMENTO_STATUS_LABELS[newStatus]} desde Control de Estudios`,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(
        `Momento actualizado a ${MOMENTO_STATUS_LABELS[newStatus]}.`
      );
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data.activeSchoolYear || submitLockRef.current) return;
    submitLockRef.current = true;
    setBusyId("create-sec");
    try {
      const res = await createSectionAction({
        schoolYearId: data.activeSchoolYear.id,
        mencionId: secMencionId,
        gradeYear: secYear,
        sectionLetter: secLetter,
        capacity: secCapacity,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success("Sección registrada.");
      router.refresh();
    } finally {
      submitLockRef.current = false;
      setBusyId(null);
    }
  };

  const handleAssignTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data.activeSchoolYear || submitLockRef.current) return;
    submitLockRef.current = true;
    setBusyId("assign-teacher");
    try {
      const res = await assignTeacherAction({
        schoolYearId: data.activeSchoolYear.id,
        sectionId: assignSectionId,
        curriculumSubjectId: assignSubjectId,
        teacherUserId: assignTeacherId,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success("Cátedra asignada al docente.");
      router.refresh();
    } finally {
      submitLockRef.current = false;
      setBusyId(null);
    }
  };

  return (
    <div className="font-hero flex flex-col gap-5 pb-10">
      {!embedded && (
        <header className="siga-surface flex flex-col gap-3 rounded-[26px] border p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/12 px-2.5 py-0.5 text-[11px] font-medium text-primary dark:text-[#7dd3fc]">
              <CalendarRange className="size-3.5" />
              Control de Estudios · Estructura Académica
            </span>
            <h1 className="mt-1 text-xl font-medium tracking-tight text-foreground sm:text-2xl">
              Períodos, Momentos, Secciones y Carga Docente
            </h1>
          </div>
          {data.activeSchoolYear && (
            <span className="siga-pill rounded-full border px-3.5 py-1.5 text-xs font-medium text-foreground">
              Vigente: {data.activeSchoolYear.name}
            </span>
          )}
        </header>
      )}

      {readOnly && (
        <div className="siga-subsurface rounded-2xl border px-4 py-2.5 text-xs text-muted-foreground">
          Vista de supervisión en solo lectura. Los cambios de estructura, períodos, secciones y carga docente son exclusivos de Control de Estudios y Dirección.
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "periodos", label: "Años Escolares y Momentos", icon: CalendarRange },
            { key: "secciones", label: `Secciones (${data.sections.length})`, icon: Layers },
            { key: "carga", label: `Carga Docente (${data.assignments.length})`, icon: BookOpen },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition",
                tab === t.key
                  ? "border-primary bg-primary text-primary-foreground shadow-sm"
                  : "siga-pill text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PERIODOS Y MOMENTOS */}
      {tab === "periodos" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="siga-surface rounded-[26px] border p-5 sm:p-6 lg:col-span-7">
            <h2 className="text-base font-medium text-foreground">
              Momentos Pedagógicos ({data.activeSchoolYear?.name ?? "Sin período"})
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Controla las ventanas de carga de calificaciones para docentes.
            </p>

            {data.momentos.length === 0 ? (
              <div className="siga-subsurface mt-4 rounded-2xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                No hay momentos configurados para el período actual.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {data.momentos.map((m) => (
                  <div
                    key={m.id}
                    className="siga-subsurface flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-foreground">
                          {m.name}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-[10px] font-semibold",
                            m.status === "open"
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                              : m.status === "locked" || m.status === "closed"
                                ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                                : "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                          )}
                        >
                          {MOMENTO_STATUS_LABELS[m.status] ?? m.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {m.startDate} al {m.endDate}
                      </p>
                    </div>

                    {!readOnly && (
                      <div className="flex flex-wrap gap-1.5">
                        {m.status !== "open" && (
                          <button
                            type="button"
                            disabled={busyId === m.id}
                            onClick={() => handleMomentoStatus(m.id, "open")}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <LockOpen className="size-3" />
                            <span>Abrir</span>
                          </button>
                        )}
                        {m.status === "open" && (
                          <button
                            type="button"
                            disabled={busyId === m.id}
                            onClick={() => handleMomentoStatus(m.id, "locked")}
                            className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-3 py-1 text-[11px] font-medium text-white hover:bg-amber-700 disabled:opacity-50"
                          >
                            <Lock className="size-3" />
                            <span>Bloquear</span>
                          </button>
                        )}
                        {m.status !== "closed" && (
                          <button
                            type="button"
                            disabled={busyId === m.id}
                            onClick={() => handleMomentoStatus(m.id, "closed")}
                            className="rounded-full border border-border/70 px-3 py-1 text-[11px] font-medium text-foreground hover:bg-muted/40 disabled:opacity-50"
                          >
                            Cerrar
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-5 lg:col-span-5">
            <div className="siga-surface rounded-[26px] border p-5 sm:p-6">
              <h2 className="text-base font-medium text-foreground">
                Años Escolares
              </h2>
              <div className="mt-3 space-y-2">
                {data.schoolYears.map((sy) => (
                  <div
                    key={sy.id}
                    className="siga-subsurface flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-foreground">{sy.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {sy.code} · {sy.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!readOnly && !sy.isCurrent && sy.status !== "closed" && (
                        <button
                          type="button"
                          disabled={busyId === sy.id}
                          onClick={() => handleSchoolYearAction(sy.id, "activate")}
                          className="rounded-full bg-primary px-3 py-1 text-[11px] font-medium text-primary-foreground"
                        >
                          Activar
                        </button>
                      )}
                      {sy.isCurrent && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                          <CheckCircle2 className="size-3" />
                          Vigente
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {!readOnly && (
                <form
                  onSubmit={handleCreateSchoolYear}
                  className="mt-5 space-y-3 border-t border-border/50 pt-4"
                >
                <p className="text-xs font-medium text-foreground">
                  Registrar nuevo año escolar
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="Código (ej. 2027-2028)"
                    value={syCode}
                    onChange={(e) => setSyCode(e.target.value)}
                    className="siga-subsurface h-9 rounded-xl border px-3 text-xs outline-none focus:border-primary"
                  />
                  <input
                    required
                    placeholder="Nombre (Año Escolar...)"
                    value={syName}
                    onChange={(e) => setSyName(e.target.value)}
                    className="siga-subsurface h-9 rounded-xl border px-3 text-xs outline-none focus:border-primary"
                  />
                  <input
                    required
                    type="date"
                    value={syStart}
                    onChange={(e) => setSyStart(e.target.value)}
                    className="siga-subsurface h-9 rounded-xl border px-3 text-xs outline-none focus:border-primary"
                  />
                  <input
                    required
                    type="date"
                    value={syEnd}
                    onChange={(e) => setSyEnd(e.target.value)}
                    className="siga-subsurface h-9 rounded-xl border px-3 text-xs outline-none focus:border-primary"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyId === "create-sy"}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-primary text-xs font-medium text-primary-foreground disabled:opacity-50"
                >
                  {busyId === "create-sy" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Plus className="size-3.5" />
                  )}
                  <span>Crear período y 3 momentos</span>
                </button>
              </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SECCIONES */}
      {tab === "secciones" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {!readOnly && (
            <div className="siga-surface rounded-[26px] border p-5 sm:p-6 lg:col-span-4">
            <h2 className="text-base font-medium text-foreground">
              Nueva Sección
            </h2>
            <form onSubmit={handleCreateSection} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Mención técnica
                </label>
                <select
                  value={secMencionId}
                  onChange={(e) => setSecMencionId(e.target.value)}
                  className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs outline-none"
                >
                  {data.menciones.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Año
                  </label>
                  <select
                    value={secYear}
                    onChange={(e) => setSecYear(Number(e.target.value))}
                    className="siga-subsurface h-9 w-full rounded-xl border px-2 text-xs outline-none"
                  >
                    {[1, 2, 3, 4, 5, 6].map((y) => (
                      <option key={y} value={y}>
                        {y}.º
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Letra
                  </label>
                  <input
                    required
                    maxLength={3}
                    value={secLetter}
                    onChange={(e) => setSecLetter(e.target.value.toUpperCase())}
                    className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs uppercase outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Cupos
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    max={80}
                    value={secCapacity}
                    onChange={(e) => setSecCapacity(Number(e.target.value))}
                    className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busyId === "create-sec" || !data.activeSchoolYear}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-primary text-xs font-medium text-primary-foreground disabled:opacity-50"
              >
                <Plus className="size-3.5" />
                <span>Crear sección</span>
              </button>
            </form>
            </div>
          )}

          <div
            className={cn(
              "siga-surface rounded-[26px] border p-5 sm:p-6",
              readOnly ? "lg:col-span-12" : "lg:col-span-8"
            )}
          >
            <h2 className="text-base font-medium text-foreground">
              Secciones Activas ({data.sections.length})
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {data.sections.map((s) => (
                <div
                  key={s.id}
                  className="siga-subsurface flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {s.gradeYear}.º &quot;{s.sectionLetter}&quot; · {s.mencionName}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {s.enrolledCount}/{s.capacity} estudiantes
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditSectionTarget(s);
                          setEditSecLetter(s.sectionLetter);
                          setEditSecCapacity(s.capacity);
                          setConfirmDeactivateSec(false);
                        }}
                        title="Editar o desactivar sección"
                        aria-label={`Editar sección ${s.gradeYear}.º ${s.sectionLetter}`}
                        className="grid size-7 cursor-pointer place-items-center rounded-full bg-card text-muted-foreground transition-colors hover:bg-primary/15 hover:text-primary"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <Users className="size-3.5 text-primary" aria-hidden="true" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CARGA DOCENTE */}
      {tab === "carga" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {!readOnly && (
            <div className="siga-surface rounded-[26px] border p-5 sm:p-6 lg:col-span-4">
            <h2 className="text-base font-medium text-foreground">
              Asignar Cátedra Docente
            </h2>
            <form onSubmit={handleAssignTeacher} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Sección
                </label>
                <select
                  value={assignSectionId}
                  onChange={(e) => setAssignSectionId(e.target.value)}
                  className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs outline-none"
                >
                  {data.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.gradeYear}.º &quot;{s.sectionLetter}&quot; · {s.mencionName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Asignatura del pensum
                </label>
                <select
                  value={assignSubjectId}
                  onChange={(e) => setAssignSubjectId(e.target.value)}
                  className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs outline-none"
                >
                  {availableSubjects.map((cs) => (
                    <option key={cs.id} value={cs.id}>
                      {cs.subjectName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Docente
                </label>
                <select
                  value={assignTeacherId}
                  onChange={(e) => setAssignTeacherId(e.target.value)}
                  className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs outline-none"
                >
                  {data.teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} ({t.cedula})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={
                  busyId === "assign-teacher" ||
                  !assignSubjectId ||
                  !assignTeacherId
                }
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-primary text-xs font-medium text-primary-foreground disabled:opacity-50"
              >
                <Plus className="size-3.5" />
                <span>Asignar docente</span>
              </button>
            </form>
            </div>
          )}

          <div
            className={cn(
              "siga-surface rounded-[26px] border p-5 sm:p-6",
              readOnly ? "lg:col-span-12" : "lg:col-span-8"
            )}
          >
            <h2 className="text-base font-medium text-foreground">
              Carga Horaria Activa
            </h2>
            {data.assignments.length === 0 ? (
              <div className="siga-subsurface mt-4 rounded-2xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                No hay cátedras asignadas en este período.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border/60 text-muted-foreground">
                      <th className="py-2 pr-4 font-medium">Docente</th>
                      <th className="py-2 pr-4 font-medium">Asignatura</th>
                      <th className="py-2 pr-4 font-medium">Sección</th>
                      <th className="py-2 text-right font-medium">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {data.assignments.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 pr-4 font-medium text-foreground">
                          {a.teacherName}
                        </td>
                        <td className="py-2.5 pr-4 text-foreground">
                          {a.subjectName}
                        </td>
                        <td className="py-2.5 pr-4 text-muted-foreground">
                          {a.sectionLabel}
                        </td>
                        <td className="py-2.5 text-right">
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => {
                                setReassignTarget(a);
                                const otherTeacher =
                                  data.teachers.find(
                                    (t) => t.id !== a.teacherUserId
                                  )?.id ?? a.teacherUserId;
                                setReassignTeacherId(otherTeacher);
                                setConfirmRemoveAssignment(false);
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border/70 px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                            >
                              <RefreshCw className="size-3" aria-hidden="true" />
                              <span>Reasignar</span>
                            </button>
                          )}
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

      {/* MODAL EDITAR / DESACTIVAR SECCIÓN */}
      <Dialog
        open={Boolean(editSectionTarget)}
        onOpenChange={(open) => {
          if (!open && busyId === null) {
            setEditSectionTarget(null);
            setConfirmDeactivateSec(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Editar sección</DialogTitle>
            <DialogDescription>
              {editSectionTarget
                ? `${editSectionTarget.gradeYear}.º Año · ${editSectionTarget.mencionName} (${editSectionTarget.enrolledCount} inscritos)`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editSectionTarget || submitLockRef.current) return;
              submitLockRef.current = true;
              setBusyId("edit-sec");
              try {
                const res = await updateSectionAction({
                  sectionId: editSectionTarget.id,
                  sectionLetter: editSecLetter,
                  capacity: editSecCapacity,
                  deactivate: false,
                });
                if (!res.ok) {
                  toast.error(res.message);
                  return;
                }
                toast.success("Sección actualizada.");
                setEditSectionTarget(null);
                router.refresh();
              } finally {
                submitLockRef.current = false;
                setBusyId(null);
              }
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Letra de sección
                </label>
                <Input
                  value={editSecLetter}
                  onChange={(e) =>
                    setEditSecLetter(e.target.value.toUpperCase())
                  }
                  maxLength={3}
                  disabled={busyId !== null}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Capacidad máxima
                </label>
                <Input
                  type="number"
                  min={Math.max(1, editSectionTarget?.enrolledCount ?? 1)}
                  max={80}
                  value={editSecCapacity}
                  onChange={(e) => setEditSecCapacity(Number(e.target.value))}
                  disabled={busyId !== null}
                  required
                />
              </div>
            </div>

            {confirmDeactivateSec ? (
              <div className="rounded-xl bg-[var(--fy-rose-bg)] p-3 text-xs text-[var(--fy-rose)]">
                <p className="font-semibold">
                  ¿Desactivar esta sección permanentemente?
                </p>
                <p className="mt-1">
                  Solo es posible si no tiene estudiantes activos inscritos.
                </p>
                <div className="mt-2.5 flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmDeactivateSec(false)}
                    disabled={busyId !== null}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={busyId !== null}
                    onClick={async () => {
                      if (!editSectionTarget || submitLockRef.current) return;
                      submitLockRef.current = true;
                      setBusyId("deact-sec");
                      try {
                        const res = await updateSectionAction({
                          sectionId: editSectionTarget.id,
                          sectionLetter: editSectionTarget.sectionLetter,
                          capacity: editSectionTarget.capacity,
                          deactivate: true,
                        });
                        if (!res.ok) {
                          toast.error(res.message);
                          return;
                        }
                        toast.success("Sección desactivada.");
                        setEditSectionTarget(null);
                        router.refresh();
                      } finally {
                        submitLockRef.current = false;
                        setBusyId(null);
                      }
                    }}
                  >
                    {busyId === "deact-sec" ? (
                      <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                    ) : null}
                    Confirmar baja
                  </Button>
                </div>
              </div>
            ) : null}

            <DialogFooter className="flex-wrap gap-2 sm:justify-between">
              {!confirmDeactivateSec ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-[var(--fy-rose)] hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]"
                  disabled={
                    busyId !== null ||
                    (editSectionTarget?.enrolledCount ?? 0) > 0
                  }
                  title={
                    (editSectionTarget?.enrolledCount ?? 0) > 0
                      ? "Traslada a los estudiantes inscritos antes de desactivar"
                      : "Desactivar sección"
                  }
                  onClick={() => setConfirmDeactivateSec(true)}
                >
                  <Trash2 className="mr-1.5 size-4" aria-hidden="true" />
                  Desactivar
                </Button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditSectionTarget(null)}
                  disabled={busyId !== null}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={busyId !== null}>
                  {busyId === "edit-sec" ? (
                    <Loader2 className="mr-1.5 size-4 animate-spin" />
                  ) : null}
                  Guardar
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL REASIGNAR / RETIRAR DOCENTE */}
      <Dialog
        open={Boolean(reassignTarget)}
        onOpenChange={(open) => {
          if (!open && busyId === null) {
            setReassignTarget(null);
            setConfirmRemoveAssignment(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Gestionar asignación docente</DialogTitle>
            <DialogDescription>
              {reassignTarget
                ? `${reassignTarget.subjectName} · ${reassignTarget.sectionLabel} (Actual: ${reassignTarget.teacherName})`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!reassignTarget || submitLockRef.current) return;
              submitLockRef.current = true;
              setBusyId("reassign-ta");
              try {
                const res = await manageTeacherAssignmentAction({
                  assignmentId: reassignTarget.id,
                  action: "reassign",
                  newTeacherUserId: reassignTeacherId,
                });
                if (!res.ok) {
                  toast.error(res.message);
                  return;
                }
                toast.success(
                  "Docente reasignado y notificado correctamente."
                );
                setReassignTarget(null);
                router.refresh();
              } finally {
                submitLockRef.current = false;
                setBusyId(null);
              }
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Nuevo docente titular
              </label>
              <select
                value={reassignTeacherId}
                onChange={(e) => setReassignTeacherId(e.target.value)}
                disabled={busyId !== null}
                className="h-10 w-full rounded-xl border border-border bg-background px-3 text-xs outline-none"
              >
                {data.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName} ({t.cedula})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-muted-foreground">
                Se validará automáticamente que el nuevo docente no tenga choque
                con el horario actual de esta asignatura.
              </p>
            </div>

            {confirmRemoveAssignment ? (
              <div className="rounded-xl bg-[var(--fy-rose-bg)] p-3 text-xs text-[var(--fy-rose)]">
                <p className="font-semibold">
                  ¿Retirar por completo esta asignación?
                </p>
                <p className="mt-1">
                  Solo procede si la materia aún no tiene bloques en el horario
                  ni notas/asistencias registradas.
                </p>
                <div className="mt-2.5 flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmRemoveAssignment(false)}
                    disabled={busyId !== null}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={busyId !== null}
                    onClick={async () => {
                      if (!reassignTarget || submitLockRef.current) return;
                      submitLockRef.current = true;
                      setBusyId("remove-ta");
                      try {
                        const res = await manageTeacherAssignmentAction({
                          assignmentId: reassignTarget.id,
                          action: "deactivate",
                        });
                        if (!res.ok) {
                          toast.error(res.message);
                          return;
                        }
                        toast.success("Asignación docente retirada.");
                        setReassignTarget(null);
                        router.refresh();
                      } finally {
                        submitLockRef.current = false;
                        setBusyId(null);
                      }
                    }}
                  >
                    {busyId === "remove-ta" ? (
                      <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                    ) : null}
                    Sí, retirar
                  </Button>
                </div>
              </div>
            ) : null}

            <DialogFooter className="flex-wrap gap-2 sm:justify-between">
              {!confirmRemoveAssignment ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-[var(--fy-rose)] hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]"
                  disabled={busyId !== null}
                  onClick={() => setConfirmRemoveAssignment(true)}
                >
                  <Trash2 className="mr-1.5 size-4" aria-hidden="true" />
                  Retirar asignación
                </Button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReassignTarget(null)}
                  disabled={busyId !== null}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={
                    busyId !== null ||
                    !reassignTeacherId ||
                    reassignTeacherId === reassignTarget?.teacherUserId
                  }
                >
                  {busyId === "reassign-ta" ? (
                    <Loader2 className="mr-1.5 size-4 animate-spin" />
                  ) : null}
                  Reasignar docente
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

