"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ClipboardCheck,
  FileSpreadsheet,
  History,
  LockOpen,
  Plus,
  Printer,
  Save,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { BatchBoletinesPayload } from "@/components/pdf/BatchBoletinesPdf";
import {
  manageMomentoStatusAction,
  saveControlEstudiosGradeAction,
  savePendingSubjectAttemptAction,
} from "@/features/control-estudios/core-actions";
import { issueSectionBoletinesBatchAction } from "@/features/control-estudios/tramites-admin-actions";
import type { ControlEstudiosNotasData } from "@/features/control-estudios/core-schemas";

export function ControlEstudiosNotasView({
  data,
  embedded = false,
  readOnly = false,
  canEmitBoletines = true,
}: {
  data: ControlEstudiosNotasData;
  embedded?: boolean;
  readOnly?: boolean;
  canEmitBoletines?: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<"actas" | "pendientes" | "auditoria">(
    "actas"
  );
  const [busy, setBusy] = React.useState(false);

  // Emisión masiva 3-en-1 de boletines de la sección
  const [boletinesOpen, setBoletinesOpen] = React.useState(false);
  const [boletinesPayload, setBoletinesPayload] =
    React.useState<BatchBoletinesPayload | null>(null);
  const [boletinesBusy, setBoletinesBusy] = React.useState<
    null | "issuing" | "pdf" | "zip"
  >(null);
  const [zipProgress, setZipProgress] = React.useState<{
    current: number;
    total: number;
  } | null>(null);
  const boletinesLockRef = React.useRef(false);

  async function handleEmitSectionBoletines() {
    if (!data.selectedSectionId || !data.selectedMomentoId) {
      toast.error("Selecciona primero una sección y un momento académico.");
      return;
    }
    if (boletinesLockRef.current) return;
    boletinesLockRef.current = true;
    setBoletinesBusy("issuing");
    setBoletinesPayload(null);
    setBoletinesOpen(true);
    try {
      const res = await issueSectionBoletinesBatchAction({
        sectionId: data.selectedSectionId,
        momentoId: data.selectedMomentoId,
      });
      if (!res.ok) {
        toast.error(res.message);
        setBoletinesOpen(false);
        return;
      }
      setBoletinesPayload(res.data);
      toast.success(
        `Boletines listos para ${res.data.totalStudents} estudiantes (${res.data.issuedNewCount} nuevos emitidos, ${res.data.reusedCount} vigentes).`
      );
    } finally {
      setBoletinesBusy(null);
      boletinesLockRef.current = false;
    }
  }

  async function handleDownloadSinglePdf() {
    if (!boletinesPayload || boletinesBusy) return;
    setBoletinesBusy("pdf");
    try {
      const { exportBatchBoletinesSinglePdf } = await import(
        "@/components/pdf/BatchBoletinesPdf"
      );
      await exportBatchBoletinesSinglePdf(boletinesPayload);
      toast.success("PDF multipágina descargado.");
    } catch {
      toast.error("No se pudo generar el PDF multipágina.");
    } finally {
      setBoletinesBusy(null);
    }
  }

  async function handleDownloadZip() {
    if (!boletinesPayload || boletinesBusy) return;
    setBoletinesBusy("zip");
    setZipProgress({ current: 0, total: boletinesPayload.totalStudents });
    try {
      const { exportBatchBoletinesZip } = await import(
        "@/components/pdf/BatchBoletinesPdf"
      );
      await exportBatchBoletinesZip(boletinesPayload, (current, total) => {
        setZipProgress({ current, total });
      });
      toast.success("Paquete ZIP de boletines individuales descargado.");
    } catch {
      toast.error("No se pudo generar el archivo ZIP de boletines.");
    } finally {
      setBoletinesBusy(null);
      setZipProgress(null);
    }
  }

  // Edición de acta
  const [draftGrades, setDraftGrades] = React.useState<Record<string, string>>(
    {}
  );
  const [auditReason, setAuditReason] = React.useState(
    "Consolidación normativa de acta MPPE"
  );

  // Materia pendiente (hasta 4 momentos)
  const [pendStudentId, setPendStudentId] = React.useState(
    data.gradeRows[0]?.studentUserId ?? ""
  );
  const [pendSubjectId, setPendSubjectId] = React.useState(
    data.selectedCurriculumSubjectId ?? data.curriculumSubjects[0]?.id ?? ""
  );
  const [pendAttempt, setPendAttempt] = React.useState<number>(1);
  const [pendGrade, setPendGrade] = React.useState<number>(10);

  const selectedSection = React.useMemo(
    () => data.sections.find((s) => s.id === data.selectedSectionId) ?? null,
    [data.sections, data.selectedSectionId]
  );

  const sectionSubjects = React.useMemo(() => {
    if (!selectedSection) return data.curriculumSubjects;
    return data.curriculumSubjects.filter(
      (cs) =>
        cs.mencionId === selectedSection.mencionId &&
        cs.gradeYear === selectedSection.gradeYear
    );
  }, [data.curriculumSubjects, selectedSection]);

  const currentMomento = React.useMemo(
    () => data.momentos.find((m) => m.id === data.selectedMomentoId) ?? null,
    [data.momentos, data.selectedMomentoId]
  );

  const handleFilterNav = (
    secId: string | null,
    momId: string | null,
    subId: string | null
  ) => {
    const params = new URLSearchParams();
    if (embedded) params.set("tab", "notas");
    if (secId) params.set("sectionId", secId);
    if (momId) params.set("momentoId", momId);
    if (subId) params.set("subjectId", subId);
    const basePath = embedded
      ? "/control-estudios/gestion"
      : "/control-estudios/notas";
    router.push(`${basePath}?${params.toString()}`);
  };

  const handleSaveGrade = async (enrollmentId: string) => {
    if (!data.selectedCurriculumSubjectId || !data.selectedMomentoId || busy) {
      return;
    }
    const rawVal = draftGrades[enrollmentId];
    if (!rawVal) {
      toast.error("Ingresa una calificación antes de guardar.");
      return;
    }

    setBusy(true);
    try {
      const isLiteral = data.gradingScale === "LITERAL_A_E";
      const res = await saveControlEstudiosGradeAction({
        enrollmentId,
        curriculumSubjectId: data.selectedCurriculumSubjectId,
        momentoId: data.selectedMomentoId,
        finalNumeric: isLiteral ? null : Number(rawVal),
        finalLiteral: isLiteral ? rawVal.toUpperCase() : null,
        reason: auditReason,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success("Calificación consolidada y registrada en bitácora.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleReopenMomento = async () => {
    if (!currentMomento || busy) return;
    setBusy(true);
    try {
      const res = await manageMomentoStatusAction({
        momentoId: currentMomento.id,
        newStatus: "open",
        reason: auditReason || "Reapertura auditada desde Control de Estudios",
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success("Momento reabierto con traza en bitácora.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSavePending = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data.activeSchoolYear || !pendStudentId || !pendSubjectId || busy) {
      return;
    }
    setBusy(true);
    try {
      const res = await savePendingSubjectAttemptAction({
        studentUserId: pendStudentId,
        schoolYearId: data.activeSchoolYear.id,
        curriculumSubjectId: pendSubjectId,
        attemptNumber: pendAttempt,
        finalNumeric: pendGrade,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success("Evaluación de materia pendiente registrada.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="font-hero flex flex-col gap-5 pb-10">
      {!embedded && (
        <header className="siga-surface flex flex-col gap-3 rounded-[26px] border p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/12 px-2.5 py-0.5 text-[11px] font-medium text-primary dark:text-[#7dd3fc]">
              <ClipboardCheck className="size-3.5" />
              Control de Estudios · Motor Normativo MPPE
            </span>
            <h1 className="mt-1 text-xl font-medium tracking-tight text-foreground sm:text-2xl">
              Calificaciones (1–20 / A–E), Materias Pendientes y Auditoría
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEmitBoletines && (
              <button
                type="button"
                disabled={
                  busy ||
                  boletinesBusy !== null ||
                  !data.selectedSectionId ||
                  !data.selectedMomentoId
                }
                onClick={handleEmitSectionBoletines}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground shadow-xs hover:opacity-95 disabled:opacity-50"
              >
                <FileSpreadsheet className="size-3.5" />
                <span>Emitir boletines de la sección</span>
              </button>
            )}

            {!readOnly && currentMomento && currentMomento.status !== "open" && (
              <button
                type="button"
                disabled={busy}
                onClick={handleReopenMomento}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-amber-600 px-4 text-xs font-medium text-white shadow-xs hover:bg-amber-700 disabled:opacity-50"
              >
                <LockOpen className="size-3.5" />
                <span>Reabrir {currentMomento.name}</span>
              </button>
            )}
          </div>
        </header>
      )}

      {readOnly && (
        <div className="siga-subsurface rounded-2xl border px-4 py-2.5 text-xs text-muted-foreground">
          Vista de supervisión en solo lectura. Puedes consultar las actas y registros de tu ámbito sin modificar calificaciones.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "actas", label: "Consolidación MPPE", icon: ClipboardCheck },
            {
              key: "pendientes",
              label: `Materias Pendientes (${data.pendingAttempts.length})`,
              icon: ShieldCheck,
            },
            {
              key: "auditoria",
              label: `Bitácora Inmutable (${data.recentAuditLogs.length})`,
              icon: History,
            },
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

        {embedded && canEmitBoletines && (
          <button
            type="button"
            disabled={
              busy ||
              boletinesBusy !== null ||
              !data.selectedSectionId ||
              !data.selectedMomentoId
            }
            onClick={handleEmitSectionBoletines}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground shadow-xs hover:opacity-95 disabled:opacity-50"
          >
            <FileSpreadsheet className="size-3.5" />
            <span>Emitir boletines de la sección</span>
          </button>
        )}
      </div>

      {/* TAB 1: CONSOLIDACIÓN MPPE */}
      {tab === "actas" && (
        <div className="siga-surface space-y-4 rounded-[26px] border p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <select
              value={data.selectedSectionId ?? ""}
              onChange={(e) =>
                handleFilterNav(e.target.value, data.selectedMomentoId, null)
              }
              className="siga-subsurface h-9 rounded-xl border px-3 text-xs outline-none"
            >
              {data.sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.gradeYear}.º &quot;{s.sectionLetter}&quot; · {s.mencionName}
                </option>
              ))}
            </select>

            <select
              value={data.selectedMomentoId ?? ""}
              onChange={(e) =>
                handleFilterNav(
                  data.selectedSectionId,
                  e.target.value,
                  data.selectedCurriculumSubjectId
                )
              }
              className="siga-subsurface h-9 rounded-xl border px-3 text-xs outline-none"
            >
              {data.momentos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.status})
                </option>
              ))}
            </select>

            <select
              value={data.selectedCurriculumSubjectId ?? ""}
              onChange={(e) =>
                handleFilterNav(
                  data.selectedSectionId,
                  data.selectedMomentoId,
                  e.target.value
                )
              }
              className="siga-subsurface h-9 rounded-xl border px-3 text-xs outline-none"
            >
              {sectionSubjects.map((cs) => (
                <option key={cs.id} value={cs.id}>
                  {cs.subjectName}
                </option>
              ))}
            </select>

            <input
              value={auditReason}
              onChange={(e) => setAuditReason(e.target.value)}
              placeholder="Motivo de corrección / acta"
              className="siga-subsurface h-9 rounded-xl border px-3 text-xs outline-none"
            />
          </div>

          {data.gradeRows.length === 0 ? (
            <div className="siga-subsurface rounded-2xl border border-dashed p-8 text-center text-xs text-muted-foreground">
              No hay estudiantes activos en la sección seleccionada.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border/60 text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Estudiante</th>
                    <th className="py-2 pr-4 font-medium">Cédula</th>
                    <th className="py-2 pr-4 font-medium">Nota Actual</th>
                    <th className="py-2 pr-4 font-medium">
                      Nueva Nota ({data.gradingScale === "LITERAL_A_E" ? "A–E" : "1–20"})
                    </th>
                    <th className="py-2 font-medium text-right">Guardar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {data.gradeRows.map((row) => {
                    const currentVal =
                      data.gradingScale === "LITERAL_A_E"
                        ? (row.finalLiteral ?? "—")
                        : (row.finalNumeric ?? "—");
                    return (
                      <tr key={row.enrollmentId}>
                        <td className="py-2.5 pr-4 font-medium text-foreground">
                          {row.fullName}
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums text-muted-foreground">
                          {row.cedula}
                        </td>
                        <td className="py-2.5 pr-4 font-semibold text-foreground">
                          {currentVal}
                        </td>
                        <td className="py-2.5 pr-4">
                          {readOnly ? (
                            <span className="text-xs text-muted-foreground">
                              Solo lectura
                            </span>
                          ) : data.gradingScale === "LITERAL_A_E" ? (
                            <select
                              value={
                                draftGrades[row.enrollmentId] ??
                                row.finalLiteral ??
                                ""
                              }
                              onChange={(e) =>
                                setDraftGrades((prev) => ({
                                  ...prev,
                                  [row.enrollmentId]: e.target.value,
                                }))
                              }
                              className="siga-subsurface h-8 w-24 rounded-lg border px-2 text-xs outline-none"
                            >
                              <option value="">—</option>
                              {["A", "B", "C", "D", "E"].map((lit) => (
                                <option key={lit} value={lit}>
                                  {lit}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="number"
                              min={1}
                              max={20}
                              placeholder={
                                row.finalNumeric ? String(row.finalNumeric) : "1-20"
                              }
                              value={draftGrades[row.enrollmentId] ?? ""}
                              onChange={(e) =>
                                setDraftGrades((prev) => ({
                                  ...prev,
                                  [row.enrollmentId]: e.target.value,
                                }))
                              }
                              className="siga-subsurface h-8 w-20 rounded-lg border px-2 text-xs outline-none"
                            />
                          )}
                        </td>
                        <td className="py-2.5 text-right">
                          {!readOnly && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSaveGrade(row.enrollmentId)}
                              className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[11px] font-medium text-primary-foreground"
                            >
                              <Save className="size-3" />
                              <span>Guardar</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MATERIAS PENDIENTES */}
      {tab === "pendientes" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {!readOnly && (
            <form
              onSubmit={handleSavePending}
              className="siga-surface space-y-3 rounded-[26px] border p-5 sm:p-6 lg:col-span-4"
            >
            <h2 className="text-base font-medium text-foreground">
              Registrar Materia Pendiente
            </h2>
            <p className="text-xs text-muted-foreground">
              Hasta 4 momentos reglamentarios (escala 1–20).
            </p>

            <select
              required
              value={pendStudentId}
              onChange={(e) => setPendStudentId(e.target.value)}
              className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs outline-none"
            >
              {data.gradeRows.map((g) => (
                <option key={g.studentUserId} value={g.studentUserId}>
                  {g.fullName} ({g.cedula})
                </option>
              ))}
            </select>

            <select
              required
              value={pendSubjectId}
              onChange={(e) => setPendSubjectId(e.target.value)}
              className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs outline-none"
            >
              {data.curriculumSubjects.map((cs) => (
                <option key={cs.id} value={cs.id}>
                  {cs.subjectName} · {cs.gradeYear}.º ({cs.mencionName})
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={pendAttempt}
                onChange={(e) => setPendAttempt(Number(e.target.value))}
                className="siga-subsurface h-9 rounded-xl border px-3 text-xs outline-none"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    Momento {n}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={20}
                value={pendGrade}
                onChange={(e) => setPendGrade(Number(e.target.value))}
                className="siga-subsurface h-9 rounded-xl border px-3 text-xs outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !pendStudentId || !pendSubjectId}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-primary text-xs font-medium text-primary-foreground disabled:opacity-50"
            >
              <Plus className="size-3.5" />
              <span>Registrar intento</span>
            </button>
          </form>
          )}

          <div
            className={cn(
              "siga-surface rounded-[26px] border p-5 sm:p-6",
              readOnly ? "lg:col-span-12" : "lg:col-span-8"
            )}
          >
            <h2 className="text-base font-medium text-foreground">
              Historial de Materias Pendientes
            </h2>
            {data.pendingAttempts.length === 0 ? (
              <div className="siga-subsurface mt-4 rounded-2xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                No hay evaluaciones de materia pendiente registradas.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border/60 text-muted-foreground">
                      <th className="py-2 pr-4 font-medium">Estudiante</th>
                      <th className="py-2 pr-4 font-medium">Asignatura</th>
                      <th className="py-2 pr-4 font-medium">Intento</th>
                      <th className="py-2 pr-4 font-medium">Nota</th>
                      <th className="py-2 font-medium text-right">Resultado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {data.pendingAttempts.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-4 font-medium text-foreground">
                          {p.studentName}
                        </td>
                        <td className="py-2.5 pr-4 text-foreground">
                          {p.subjectName}
                        </td>
                        <td className="py-2.5 pr-4 text-muted-foreground">
                          Momento {p.attemptNumber}/4
                        </td>
                        <td className="py-2.5 pr-4 font-semibold text-foreground">
                          {p.finalNumeric} pts
                        </td>
                        <td className="py-2.5 text-right">
                          <span
                            className={cn(
                              "rounded-full px-2.5 py-0.5 text-[10px] font-semibold",
                              p.passed
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                                : "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                            )}
                          >
                            {p.passed ? "Aprobada" : "Reprobada"}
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

      {/* TAB 3: AUDITORÍA INMUTABLE */}
      {tab === "auditoria" && (
        <div className="siga-surface rounded-[26px] border p-5 sm:p-6">
          <h2 className="text-base font-medium text-foreground">
            Bitácora Inmutable de Calificaciones y Cierres
          </h2>
          <div className="mt-4 space-y-2">
            {data.recentAuditLogs.length === 0 ? (
              <div className="siga-subsurface rounded-2xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                Sin movimientos registrados en la bitácora.
              </div>
            ) : (
              data.recentAuditLogs.map((log) => (
                <div
                  key={log.id}
                  className="siga-subsurface flex flex-col justify-between gap-2 rounded-2xl border px-4 py-3 text-xs sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      {log.actorName} ·{" "}
                      <span className="text-primary dark:text-[#7dd3fc]">
                        {log.action}
                      </span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {log.reason ?? "Registro operativo"}
                    </p>
                  </div>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString("es-VE")}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* DIÁLOGO DE EMISIÓN MASIVA 3-EN-1 DE BOLETINES */}
      <Dialog open={boletinesOpen} onOpenChange={setBoletinesOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Emisión Masiva de Boletines Oficiales</DialogTitle>
            <DialogDescription>
              Generación verificable con código QR institucional para la sección y
              momento académico seleccionados.
            </DialogDescription>
          </DialogHeader>

          {boletinesBusy === "issuing" && !boletinesPayload ? (
            <div className="rounded-2xl border border-border bg-muted/50 p-6 text-center text-xs text-muted-foreground">
              Consolidando calificaciones, promedios de sección, posiciones y
              sellos digitales de verificación...
            </div>
          ) : boletinesPayload ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-border bg-muted/40 p-3">
                  <p className="text-[11px] text-muted-foreground">Estudiantes</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                    {boletinesPayload.totalStudents}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-muted/40 p-3">
                  <p className="text-[11px] text-muted-foreground">Nuevos</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {boletinesPayload.issuedNewCount}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-muted/40 p-3">
                  <p className="text-[11px] text-muted-foreground">Vigentes</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                    {boletinesPayload.reusedCount}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-muted/40 p-3">
                  <p className="text-[11px] text-muted-foreground">
                    Prom. Sección
                  </p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-primary dark:text-[#7dd3fc]">
                    {boletinesPayload.sectionAverage !== null
                      ? boletinesPayload.sectionAverage.toFixed(2)
                      : "—"}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-card p-3.5 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">
                  {boletinesPayload.gradeYear}.º Año Sección &quot;
                  {boletinesPayload.sectionLetter}&quot; ·{" "}
                  {boletinesPayload.mencionName}
                </p>
                <p className="mt-1">
                  {boletinesPayload.momentoName} ({boletinesPayload.schoolYearName}
                  ). Los estudiantes activos ya recibieron la notificación en su
                  bandeja de trámites para consultar su boletín oficial.
                </p>
              </div>

              {boletinesBusy === "zip" && zipProgress && (
                <div className="rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-foreground">
                  Generando boletín {zipProgress.current} de{" "}
                  {zipProgress.total} para el paquete ZIP...
                </div>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled={boletinesBusy !== null || boletinesPayload.totalStudents === 0}
                  onClick={handleDownloadSinglePdf}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-medium text-primary-foreground shadow-xs hover:opacity-95 disabled:opacity-50"
                >
                  <Printer className="size-4" />
                  <span>
                    {boletinesBusy === "pdf"
                      ? "Generando PDF..."
                      : "PDF multipágina (Impresión)"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={boletinesBusy !== null || boletinesPayload.totalStudents === 0}
                  onClick={handleDownloadZip}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-muted px-4 text-xs font-medium text-foreground hover:bg-muted/80 disabled:opacity-50"
                >
                  <Archive className="size-4" />
                  <span>
                    {boletinesBusy === "zip"
                      ? "Empaquetando ZIP..."
                      : "ZIP individuales"}
                  </span>
                </button>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <button
              type="button"
              onClick={() => setBoletinesOpen(false)}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-border px-4 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Cerrar
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

