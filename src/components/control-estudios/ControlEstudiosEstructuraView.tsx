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
  Plus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  assignTeacherAction,
  createSchoolYearAction,
  createSectionAction,
  manageMomentoStatusAction,
  manageSchoolYearAction,
} from "@/features/control-estudios/core-actions";
import type { ControlEstudiosEstructuraData } from "@/features/control-estudios/core-schemas";

const MOMENTO_STATUS_LABELS: Record<string, string> = {
  scheduled: "Programado",
  open: "Abierto",
  locked: "Bloqueado",
  closed: "Cerrado",
};

export function ControlEstudiosEstructuraView({
  data,
  embedded = false,
}: {
  data: ControlEstudiosEstructuraData;
  embedded?: boolean;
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
        <header className="siga-glass-surface flex flex-col gap-3 rounded-[26px] border p-5 sm:flex-row sm:items-center sm:justify-between">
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
            <span className="siga-glass-pill rounded-full border px-3.5 py-1.5 text-xs font-medium text-foreground">
              Vigente: {data.activeSchoolYear.name}
            </span>
          )}
        </header>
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
                  : "siga-glass-pill text-muted-foreground hover:text-foreground"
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
          <div className="siga-glass-surface rounded-[26px] border p-5 sm:p-6 lg:col-span-7">
            <h2 className="text-base font-medium text-foreground">
              Momentos Pedagógicos ({data.activeSchoolYear?.name ?? "Sin período"})
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Controla las ventanas de carga de calificaciones para docentes.
            </p>

            {data.momentos.length === 0 ? (
              <div className="siga-glass-inner mt-4 rounded-2xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                No hay momentos configurados para el período actual.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {data.momentos.map((m) => (
                  <div
                    key={m.id}
                    className="siga-glass-inner flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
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
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-5 lg:col-span-5">
            <div className="siga-glass-surface rounded-[26px] border p-5 sm:p-6">
              <h2 className="text-base font-medium text-foreground">
                Años Escolares
              </h2>
              <div className="mt-3 space-y-2">
                {data.schoolYears.map((sy) => (
                  <div
                    key={sy.id}
                    className="siga-glass-inner flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-foreground">{sy.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {sy.code} · {sy.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!sy.isCurrent && sy.status !== "closed" && (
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
                    className="siga-glass-inner h-9 rounded-xl border px-3 text-xs outline-none focus:border-primary"
                  />
                  <input
                    required
                    placeholder="Nombre (Año Escolar...)"
                    value={syName}
                    onChange={(e) => setSyName(e.target.value)}
                    className="siga-glass-inner h-9 rounded-xl border px-3 text-xs outline-none focus:border-primary"
                  />
                  <input
                    required
                    type="date"
                    value={syStart}
                    onChange={(e) => setSyStart(e.target.value)}
                    className="siga-glass-inner h-9 rounded-xl border px-3 text-xs outline-none focus:border-primary"
                  />
                  <input
                    required
                    type="date"
                    value={syEnd}
                    onChange={(e) => setSyEnd(e.target.value)}
                    className="siga-glass-inner h-9 rounded-xl border px-3 text-xs outline-none focus:border-primary"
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
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SECCIONES */}
      {tab === "secciones" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="siga-glass-surface rounded-[26px] border p-5 sm:p-6 lg:col-span-4">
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
                  className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none"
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
                    className="siga-glass-inner h-9 w-full rounded-xl border px-2 text-xs outline-none"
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
                    className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs uppercase outline-none"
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
                    className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none"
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

          <div className="siga-glass-surface rounded-[26px] border p-5 sm:p-6 lg:col-span-8">
            <h2 className="text-base font-medium text-foreground">
              Secciones Activas ({data.sections.length})
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {data.sections.map((s) => (
                <div
                  key={s.id}
                  className="siga-glass-inner flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      {s.gradeYear}.º &quot;{s.sectionLetter}&quot; · {s.mencionName}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {s.enrolledCount}/{s.capacity} estudiantes
                    </p>
                  </div>
                  <Users className="size-3.5 text-primary" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CARGA DOCENTE */}
      {tab === "carga" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="siga-glass-surface rounded-[26px] border p-5 sm:p-6 lg:col-span-4">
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
                  className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none"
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
                  className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none"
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
                  className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none"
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

          <div className="siga-glass-surface rounded-[26px] border p-5 sm:p-6 lg:col-span-8">
            <h2 className="text-base font-medium text-foreground">
              Carga Horaria Activa
            </h2>
            {data.assignments.length === 0 ? (
              <div className="siga-glass-inner mt-4 rounded-2xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                No hay cátedras asignadas en este período.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border/60 text-muted-foreground">
                      <th className="py-2 pr-4 font-medium">Docente</th>
                      <th className="py-2 pr-4 font-medium">Asignatura</th>
                      <th className="py-2 font-medium">Sección</th>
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
                        <td className="py-2.5 text-muted-foreground">
                          {a.sectionLabel}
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
    </div>
  );
}

