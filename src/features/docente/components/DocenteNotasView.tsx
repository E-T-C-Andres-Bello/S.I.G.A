"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  CloudOff,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  Lock,
  MessageSquareText,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  enqueueOfflineMutation,
  flushPendingOfflineMutations,
  listQueuedOfflineMutations,
} from "@/lib/offline/mutation-queue";
import {
  AppAvatar,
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatVenezuelanCedulaDisplay } from "@/lib/validators/auth";
import {
  getGradebookMatrixAction,
  lockAssignmentMomentGradesAction,
  registerScoresBatchAction,
  saveQualitativeObservationsAction,
} from "../docente-actions";
import {
  EVALUATION_TYPE_LABELS,
  type GradebookMatrixDto,
  type GradebookStudentRow,
  type LiteralGrade,
  type MomentoOption,
  type TeacherSectionAssignment,
} from "../types";

interface DocenteNotasViewProps {
  assignments: TeacherSectionAssignment[];
  momentos: MomentoOption[];
  initialGradebook: GradebookMatrixDto | null;
}

type NotasTabMode = "planilla" | "observaciones";

const LITERAL_OPTIONS: LiteralGrade[] = ["A", "B", "C", "D", "E"];

function buildCellKey(enrollmentId: string, evaluationItemId: string): string {
  return `${enrollmentId}::${evaluationItemId}`;
}

function isCellReopened(row: GradebookStudentRow): boolean {
  if (!row.isLocked) return true;
  if (!row.reopenedUntil) return false;
  return Date.parse(row.reopenedUntil) > Date.now();
}

export function DocenteNotasView({
  assignments,
  momentos,
  initialGradebook,
}: DocenteNotasViewProps) {
  const [selectedAssignmentId, setSelectedAssignmentId] = React.useState<string>(
    initialGradebook?.assignment.assignmentId ?? assignments[0]?.assignmentId ?? ""
  );
  const [selectedMomentoId, setSelectedMomentoId] = React.useState<string>(
    initialGradebook?.momento.id ??
      momentos.find((m) => m.status === "open")?.id ??
      momentos[0]?.id ??
      ""
  );

  const [gradebook, setGradebook] = React.useState<GradebookMatrixDto | null>(
    initialGradebook
  );
  const [loadingMatrix, setLoadingMatrix] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<NotasTabMode>("planilla");
  const [searchQuery, setSearchQuery] = React.useState("");

  // Borradores locales de puntajes editados (cellKey -> string input)
  const [draftScores, setDraftScores] = React.useState<Record<string, string>>({});
  // Borradores locales de observaciones cualitativas (enrollmentId -> string)
  const [draftObservations, setDraftObservations] = React.useState<
    Record<string, string>
  >({});

  const [savingScores, setSavingScores] = React.useState(false);
  const [savingObservations, setSavingObservations] = React.useState(false);
  const [generatingAiObs, setGeneratingAiObs] = React.useState(false);
  const [lockingMoment, setLockingMoment] = React.useState(false);
  const [confirmLockOpen, setConfirmLockOpen] = React.useState(false);
  const [pendingOfflineGrades, setPendingOfflineGrades] = React.useState(0);
  const [syncingOfflineGrades, setSyncingOfflineGrades] = React.useState(false);

  const submitLockRef = React.useRef(false);

  const refreshOfflineGradesCount = React.useCallback(async () => {
    try {
      const queued = await listQueuedOfflineMutations();
      setPendingOfflineGrades(queued.filter((q) => q.kind === "grade_entry").length);
    } catch {
      // Ignorar si IndexedDB no está disponible
    }
  }, []);

  const handleFlushOfflineGrades = React.useCallback(
    async (silent = false) => {
      if (typeof window === "undefined" || !window.navigator.onLine) return;
      setSyncingOfflineGrades(true);
      try {
        const { syncedCount, failedCount } = await flushPendingOfflineMutations();
        await refreshOfflineGradesCount();
        if (syncedCount > 0) {
          toast.success(
            `Se sincronizó ${syncedCount} calificación(es) guardada(s) sin conexión.`
          );
        } else if (!silent && failedCount > 0) {
          toast.error("No se pudieron sincronizar todas las calificaciones pendientes.");
        }
      } finally {
        setSyncingOfflineGrades(false);
      }
    },
    [refreshOfflineGradesCount]
  );

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    void listQueuedOfflineMutations()
      .then((queued) => {
        if (!cancelled) {
          setPendingOfflineGrades(
            queued.filter((q) => q.kind === "grade_entry").length
          );
        }
      })
      .catch(() => {});
    const onOnline = () => {
      void handleFlushOfflineGrades(true);
    };
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
    };
  }, [handleFlushOfflineGrades]);

  const loadMatrix = React.useCallback(
    async (assignmentId: string, momentoId: string) => {
      if (!assignmentId || !momentoId) return;
      setLoadingMatrix(true);
      try {
        const nextMatrix = await getGradebookMatrixAction(assignmentId, momentoId);
        setGradebook(nextMatrix);
        setDraftScores({});
        setDraftObservations({});
      } finally {
        setLoadingMatrix(false);
      }
    },
    []
  );

  const handleAssignmentChange = (nextAssignmentId: string) => {
    setSelectedAssignmentId(nextAssignmentId);
    void loadMatrix(nextAssignmentId, selectedMomentoId);
  };

  const handleMomentoChange = (nextMomentoId: string) => {
    setSelectedMomentoId(nextMomentoId);
    void loadMatrix(selectedAssignmentId, nextMomentoId);
  };

  const isNumericScale =
    (gradebook?.assignment.gradingScale ?? "NUMERIC_1_20") === "NUMERIC_1_20";

  const filteredStudents = React.useMemo(() => {
    const list = gradebook?.students ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((s) => {
      const fullName = `${s.lastName} ${s.firstName}`.toLowerCase();
      return (
        fullName.includes(q) ||
        s.cedula.toLowerCase().includes(q) ||
        formatVenezuelanCedulaDisplay(s.cedula).toLowerCase().includes(q)
      );
    });
  }, [gradebook?.students, searchQuery]);

  const dirtyScoreEntries = React.useMemo(() => {
    if (!gradebook) return [];
    const entries: Array<{
      enrollmentId: string;
      evaluationItemId: string;
      rawValue: string;
    }> = [];

    for (const [key, rawValue] of Object.entries(draftScores)) {
      const [enrollmentId, evaluationItemId] = key.split("::");
      if (!enrollmentId || !evaluationItemId) continue;

      const trimmed = rawValue.trim();
      if (!trimmed) continue;

      const student = gradebook.students.find((s) => s.enrollmentId === enrollmentId);
      const savedCell = student?.scoresByItemId[evaluationItemId];
      const savedString = isNumericScale
        ? savedCell?.numericScore !== null && savedCell?.numericScore !== undefined
          ? String(savedCell.numericScore)
          : ""
        : (savedCell?.literalGrade ?? "");

      if (trimmed !== savedString) {
        entries.push({ enrollmentId, evaluationItemId, rawValue: trimmed });
      }
    }

    return entries;
  }, [draftScores, gradebook, isNumericScale]);

  const dirtyObservationEntries = React.useMemo(() => {
    if (!gradebook) return [];
    const out: Array<{ enrollmentId: string; qualitativeObservation: string }> = [];

    for (const [enrollmentId, value] of Object.entries(draftObservations)) {
      const student = gradebook.students.find((s) => s.enrollmentId === enrollmentId);
      if (!student) continue;
      const trimmed = value.trim();
      const saved = (student.qualitativeObservation ?? "").trim();
      if (trimmed.length >= 5 && trimmed !== saved) {
        out.push({ enrollmentId, qualitativeObservation: trimmed });
      }
    }
    return out;
  }, [draftObservations, gradebook]);

  const getCellDisplayValue = React.useCallback(
    (student: GradebookStudentRow, itemId: string): string => {
      const key = buildCellKey(student.enrollmentId, itemId);
      if (key in draftScores) {
        return draftScores[key] ?? "";
      }
      const saved = student.scoresByItemId[itemId];
      if (!saved) return "";
      if (isNumericScale) {
        return saved.numericScore !== null ? String(saved.numericScore) : "";
      }
      return saved.literalGrade ?? "";
    },
    [draftScores, isNumericScale]
  );

  const computePreviewWeighted = React.useCallback(
    (
      student: GradebookStudentRow
    ): { avg: number | null; finalNum: number | null; literal: LiteralGrade | null } => {
      if (!gradebook) return { avg: null, finalNum: null, literal: null };

      if (!isNumericScale) {
        for (let i = gradebook.items.length - 1; i >= 0; i -= 1) {
          const it = gradebook.items[i]!;
          const v = getCellDisplayValue(student, it.id).trim().toUpperCase();
          if (LITERAL_OPTIONS.includes(v as LiteralGrade)) {
            return { avg: null, finalNum: null, literal: v as LiteralGrade };
          }
        }
        return { avg: null, finalNum: null, literal: student.finalLiteral };
      }

      let weightedSum = 0;
      let hasAny = false;
      for (const item of gradebook.items) {
        const raw = getCellDisplayValue(student, item.id).trim();
        if (raw !== "") {
          const parsed = Number(raw.replace(",", "."));
          if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 20) {
            hasAny = true;
            weightedSum += (parsed * item.weightPercent) / 100;
          }
        }
      }

      if (!hasAny) {
        return {
          avg: student.rawWeightedAvg,
          finalNum: student.finalNumeric,
          literal: student.finalLiteral,
        };
      }

      const avg = Math.round(weightedSum * 100) / 100;
      const finalNum = Math.max(1, Math.min(20, Math.round(avg)));
      return { avg, finalNum, literal: null };
    },
    [getCellDisplayValue, gradebook, isNumericScale]
  );

  // Estadísticas Bento en tiempo real
  const sectionStats = React.useMemo(() => {
    const students = gradebook?.students ?? [];
    const total = students.length;
    const finals: number[] = [];
    let approvedCount = 0;
    let evaluatedCount = 0;

    for (const s of students) {
      const preview = computePreviewWeighted(s);
      if (isNumericScale && preview.finalNum !== null) {
        evaluatedCount += 1;
        finals.push(preview.finalNum);
        if (preview.finalNum >= 10) approvedCount += 1;
      } else if (!isNumericScale && preview.literal !== null) {
        evaluatedCount += 1;
        if (preview.literal !== "E") approvedCount += 1;
      }
    }

    const avgSection =
      finals.length > 0
        ? Math.round((finals.reduce((a, b) => a + b, 0) / finals.length) * 10) / 10
        : 0;
    const passRate =
      evaluatedCount > 0 ? Math.round((approvedCount / evaluatedCount) * 100) : 0;

    return {
      total,
      avgSection,
      approvedCount,
      evaluatedCount,
      passRate,
    };
  }, [computePreviewWeighted, gradebook?.students, isNumericScale]);

  const handleScoreInputChange = (
    enrollmentId: string,
    evaluationItemId: string,
    value: string
  ) => {
    const key = buildCellKey(enrollmentId, evaluationItemId);
    setDraftScores((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveScores = async () => {
    if (!gradebook || submitLockRef.current) return;
    if (dirtyScoreEntries.length === 0) {
      toast.info("No hay calificaciones nuevas o modificadas por guardar.");
      return;
    }

    const payloadScores: Array<{
      enrollmentId: string;
      evaluationItemId: string;
      numericScore: number | null;
      literalGrade: LiteralGrade | null;
    }> = [];

    for (const entry of dirtyScoreEntries) {
      if (isNumericScale) {
        const parsed = Number(entry.rawValue.replace(",", "."));
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 20) {
          toast.error(
            "Todas las calificaciones numéricas deben estar entre 1 y 20 puntos."
          );
          return;
        }
        payloadScores.push({
          enrollmentId: entry.enrollmentId,
          evaluationItemId: entry.evaluationItemId,
          numericScore: Math.round(parsed * 100) / 100,
          literalGrade: null,
        });
      } else {
        const upper = entry.rawValue.toUpperCase() as LiteralGrade;
        if (!LITERAL_OPTIONS.includes(upper)) {
          toast.error("El literal debe ser A, B, C, D o E.");
          return;
        }
        payloadScores.push({
          enrollmentId: entry.enrollmentId,
          evaluationItemId: entry.evaluationItemId,
          numericScore: null,
          literalGrade: upper,
        });
      }
    }

    submitLockRef.current = true;
    setSavingScores(true);

    const queueScoresOffline = async () => {
      try {
        for (const sc of payloadScores) {
          await enqueueOfflineMutation({
            dedupKey: `grade:${sc.evaluationItemId}:${sc.enrollmentId}`,
            kind: "grade_entry",
            payload: {
              evaluationItemId: sc.evaluationItemId,
              enrollmentId: sc.enrollmentId,
              numericScore: sc.numericScore,
              literalGrade: sc.literalGrade,
            },
          });
        }
        await refreshOfflineGradesCount();
        return true;
      } catch {
        return false;
      }
    };

    try {
      if (typeof window !== "undefined" && !window.navigator.onLine) {
        const queued = await queueScoresOffline();
        if (queued) {
          toast.info(
            `Sin conexión: se resguardaron ${payloadScores.length} calificación(es) en el dispositivo para sincronizarlas automáticamente al volver la red.`
          );
          setDraftScores({});
        } else {
          toast.error("Sin conexión y sin almacenamiento local disponible.");
        }
        return;
      }

      const res = await registerScoresBatchAction({
        teacherAssignmentId: gradebook.assignment.assignmentId,
        momentoId: gradebook.momento.id,
        scores: payloadScores,
      });

      if (res.success) {
        toast.success(res.message);
        if (res.gradebook) {
          setGradebook(res.gradebook);
        }
        setDraftScores({});
      } else {
        toast.error(res.message);
      }
    } catch {
      const queued = await queueScoresOffline();
      if (queued) {
        toast.info(
          "Conexión inestable: las calificaciones quedaron en cola local y se sincronizarán automáticamente al reconectar."
        );
        setDraftScores({});
      } else {
        toast.error("No se pudo conectar con el servidor para guardar las notas.");
      }
    } finally {
      setSavingScores(false);
      submitLockRef.current = false;
    }
  };

  const handleGenerateAiObservations = async () => {
    if (!gradebook || submitLockRef.current) return;
    if (gradebook.students.length === 0) {
      toast.info("No hay estudiantes matriculados en esta sección.");
      return;
    }

    submitLockRef.current = true;
    setGeneratingAiObs(true);

    try {
      const studentsMetrics = gradebook.students.map((st) => {
        const preview = computePreviewWeighted(st);
        const scoredItemsCount = gradebook.items.filter((it) => {
          const v = getCellDisplayValue(st, it.id).trim();
          return v.length > 0;
        }).length;

        return {
          enrollmentId: st.enrollmentId,
          firstName: st.firstName,
          finalNumeric: preview.finalNum,
          finalLiteral: preview.literal,
          rawWeightedAvg: preview.avg,
          attendancePercent: st.attendancePercent,
          scoredItemsCount,
          totalItemsCount: gradebook.items.length,
        };
      });

      const response = await fetch("/api/ai/docente/observaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectName: gradebook.assignment.subjectName,
          gradeYear: gradebook.assignment.gradeYear,
          mencion: gradebook.assignment.mencionName,
          momentoName: gradebook.momento.name,
          students: studentsMetrics,
        }),
      });

      const data = (await response.json()) as {
        success?: boolean;
        error?: string;
        observations?: Array<{ enrollmentId: string; observation: string }>;
      };

      if (!response.ok || !data.success || !data.observations) {
        toast.error(
          data.error ?? "No se pudieron generar las sugerencias cualitativas."
        );
        return;
      }

      setDraftObservations((prev) => {
        const next = { ...prev };
        for (const item of data.observations!) {
          next[item.enrollmentId] = item.observation;
        }
        return next;
      });

      setActiveTab("observaciones");
      toast.success(
        "Sugerencias generadas con base en el desempeño real. Revísalas y guarda para publicarlas en el boletín."
      );
    } catch {
      toast.error("Error de conexión al generar sugerencias cualitativas.");
    } finally {
      setGeneratingAiObs(false);
      submitLockRef.current = false;
    }
  };

  const handleSaveObservations = async () => {
    if (!gradebook || submitLockRef.current) return;
    if (dirtyObservationEntries.length === 0) {
      toast.info("No hay observaciones nuevas o editadas por guardar.");
      return;
    }

    submitLockRef.current = true;
    setSavingObservations(true);

    try {
      const res = await saveQualitativeObservationsAction({
        teacherAssignmentId: gradebook.assignment.assignmentId,
        momentoId: gradebook.momento.id,
        observations: dirtyObservationEntries,
      });

      if (res.success) {
        toast.success(res.message);
        if (res.gradebook) {
          setGradebook(res.gradebook);
        }
        setDraftObservations({});
      } else {
        toast.error(res.message);
      }
    } catch {
      toast.error("No se pudieron guardar las observaciones cualitativas.");
    } finally {
      setSavingObservations(false);
      submitLockRef.current = false;
    }
  };

  const handleConfirmLockMoment = async () => {
    if (!gradebook || submitLockRef.current) return;
    submitLockRef.current = true;
    setLockingMoment(true);

    try {
      const res = await lockAssignmentMomentGradesAction({
        teacherAssignmentId: gradebook.assignment.assignmentId,
        momentoId: gradebook.momento.id,
      });
      if (res.success) {
        toast.success(res.message);
        if (res.gradebook) {
          setGradebook(res.gradebook);
        }
        setConfirmLockOpen(false);
      } else {
        toast.error(res.message);
      }
    } catch {
      toast.error("No se pudo confirmar el cierre del momento pedagógico.");
    } finally {
      setLockingMoment(false);
      submitLockRef.current = false;
    }
  };

  if (assignments.length === 0) {
    return (
      <AppViewMotion className="flex flex-col gap-5 pb-10">
        <AppViewHead
          title="Calificaciones MPPE"
          sub="Planilla ponderada por momento pedagógico y cierre cualitativo."
          badge={
            <span className="siga-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
              <FileSpreadsheet className="size-3.5" aria-hidden="true" />
              Control de Evaluaciones
            </span>
          }
        />
        <AppCard className="py-12 text-center">
          <GraduationCap
            className="mx-auto size-11 text-muted-foreground opacity-65"
            aria-hidden="true"
          />
          <AppCardTitle className="mt-4">
            Sin secciones asignadas en el año escolar vigente
          </AppCardTitle>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Actualmente no tienes asignaturas activas asociadas a tu ficha docente.
            Si impartes clases en este período, solicita a Control de Estudios o Dirección
            vincular tu carga académica.
          </p>
        </AppCard>
      </AppViewMotion>
    );
  }

  const allStudentsLocked =
    (gradebook?.students.length ?? 0) > 0 &&
    gradebook!.students.every((s) => !isCellReopened(s));

  const canEditAny =
    Boolean(gradebook?.canEditMomento) &&
    !allStudentsLocked &&
    Boolean(gradebook?.plan) &&
    (gradebook?.items.length ?? 0) > 0;

  return (
    <AppViewMotion className="flex flex-col gap-5 pb-12">
      <AppViewHead
        title="Calificaciones y Cierre de Lapso"
        sub="Planilla ponderada oficial en escala MPPE con cálculo automático y observaciones del boletín."
        badge={
          <span className="siga-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Auditoría académica protegida
          </span>
        }
      >
        {pendingOfflineGrades > 0 ? (
          <AppChip
            onClick={() => void handleFlushOfflineGrades(false)}
            icon={syncingOfflineGrades ? RefreshCw : CloudOff}
            className={cn(syncingOfflineGrades && "[&_svg]:animate-spin")}
          >
            {syncingOfflineGrades
              ? "Sincronizando..."
              : `Sincronizar (${pendingOfflineGrades})`}
          </AppChip>
        ) : null}

        <AppChip
          onClick={handleGenerateAiObservations}
          icon={generatingAiObs ? Loader2 : Sparkles}
          className={cn(generatingAiObs && "[&_svg]:animate-spin")}
        >
          {generatingAiObs ? "Redactando..." : "Sugerir Observaciones IA"}
        </AppChip>

        {activeTab === "planilla" ? (
          <AppMagneticButton
            onClick={handleSaveScores}
            disabled={
              savingScores || loadingMatrix || dirtyScoreEntries.length === 0 || !canEditAny
            }
          >
            {savingScores ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="size-4" aria-hidden="true" />
            )}
            <span>
              Guardar Calificaciones
              {dirtyScoreEntries.length > 0 ? ` (${dirtyScoreEntries.length})` : ""}
            </span>
          </AppMagneticButton>
        ) : (
          <AppMagneticButton
            onClick={handleSaveObservations}
            disabled={
              savingObservations ||
              loadingMatrix ||
              dirtyObservationEntries.length === 0 ||
              !gradebook?.canEditMomento
            }
          >
            {savingObservations ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="size-4" aria-hidden="true" />
            )}
            <span>
              Guardar Observaciones
              {dirtyObservationEntries.length > 0
                ? ` (${dirtyObservationEntries.length})`
                : ""}
            </span>
          </AppMagneticButton>
        )}
      </AppViewHead>

      {/* Selectores de Contexto y Buscador */}
      <AppCard>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <label
              htmlFor="gradebook-assignment"
              className="block text-xs font-medium text-muted-foreground"
            >
              Asignatura y Sección
            </label>
            <div className="mt-1.5">
              <Select
                value={selectedAssignmentId}
                onValueChange={handleAssignmentChange}
                disabled={loadingMatrix}
              >
                <SelectTrigger
                  id="gradebook-assignment"
                  className="w-full rounded-xl bg-muted/50"
                >
                  <SelectValue placeholder="Seleccionar asignatura..." />
                </SelectTrigger>
                <SelectContent>
                  {assignments.map((a) => (
                    <SelectItem key={a.assignmentId} value={a.assignmentId}>
                      <span className="font-medium">{a.subjectName}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        ({a.sectionFullName})
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="lg:col-span-4">
            <label
              htmlFor="gradebook-momento"
              className="block text-xs font-medium text-muted-foreground"
            >
              Momento Pedagógico
            </label>
            <div className="mt-1.5">
              <Select
                value={selectedMomentoId}
                onValueChange={handleMomentoChange}
                disabled={loadingMatrix}
              >
                <SelectTrigger
                  id="gradebook-momento"
                  className="w-full rounded-xl bg-muted/50"
                >
                  <SelectValue placeholder="Seleccionar momento..." />
                </SelectTrigger>
                <SelectContent>
                  {momentos.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}{" "}
                      {m.status === "open"
                        ? "· Ventana abierta"
                        : m.status === "scheduled"
                          ? "· Programado"
                          : "· Cerrado"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="gradebook-search"
              className="block text-xs font-medium text-muted-foreground"
            >
              Buscar estudiante
            </label>
            <div className="relative mt-1.5">
              <Search
                className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="gradebook-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nombre o cédula..."
                className="rounded-xl bg-muted/50 pl-9 text-sm"
              />
            </div>
          </div>
        </div>
      </AppCard>

      {/* 4 Indicadores Bento */}
      <section
        aria-label="Resumen académico de la sección"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <AppStatCard
          hero
          title="Matrícula activa"
          value={sectionStats.total}
          trendBadge={gradebook?.assignment.subjectCode ?? "MPPE"}
          note={gradebook?.assignment.sectionFullName ?? "Sección asignada"}
        />
        <AppStatCard
          title="Promedio de sección"
          value={sectionStats.evaluatedCount > 0 ? sectionStats.avgSection : null}
          decimals={true}
          suffix={isNumericScale ? " pts" : ""}
          note={
            sectionStats.evaluatedCount > 0
              ? `${sectionStats.evaluatedCount} estudiante(s) evaluados`
              : "Sin notas cargadas"
          }
        />
        <AppStatCard
          title="Aprobación parcial"
          value={sectionStats.evaluatedCount > 0 ? sectionStats.passRate : null}
          suffix="%"
          trendBadge={
            sectionStats.evaluatedCount > 0
              ? `${sectionStats.approvedCount}/${sectionStats.evaluatedCount}`
              : undefined
          }
          trendPositive={
            sectionStats.evaluatedCount > 0
              ? sectionStats.passRate >= 50
              : undefined
          }
          note={
            sectionStats.evaluatedCount > 0
              ? `${sectionStats.approvedCount} aprobado(s) en el lapso`
              : "En espera de calificaciones"
          }
        />
        <AppStatCard
          title="Plan de evaluación"
          value={gradebook?.plan?.totalWeight ?? 0}
          suffix="%"
          note={
            gradebook?.plan
              ? gradebook.plan.status === "published"
                ? "Plan oficial publicado"
                : gradebook.plan.status === "locked"
                  ? "Plan cerrado"
                  : "Borrador pendiente"
              : "Sin plan creado"
          }
          href="/docente/planificacion"
          actionLabel="Abrir Planificación Académica"
        />
      </section>

      {/* Avisos de Estado del Lapso / Plan */}
      {!gradebook?.plan || gradebook.items.length === 0 ? (
        <AppCard className="border border-[color-mix(in_oklab,var(--fy-amber)_35%,transparent)] bg-[var(--fy-amber-bg)]">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 size-5 shrink-0 text-[var(--fy-amber)]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-foreground">
                  No hay actividades evaluativas definidas para este momento pedagógico
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Crea y publica tu Plan de Evaluación ponderado al 100 % antes de cargar
                  calificaciones parciales.
                </p>
              </div>
            </div>
            <Button asChild size="sm" className="w-fit rounded-full">
              <Link href="/docente/planificacion">Ir a Planificación Académica</Link>
            </Button>
          </div>
        </AppCard>
      ) : gradebook.plan.status === "draft" ? (
        <AppCard className="border border-[color-mix(in_oklab,var(--fy-amber)_35%,transparent)] bg-[var(--fy-amber-bg)]">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 size-5 shrink-0 text-[var(--fy-amber)]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-foreground">
                  El Plan de Evaluación aún está en borrador ({gradebook.plan.totalWeight} %)
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Para que el promedio ponderado refleje el 100 % oficial, recuerda publicar
                  el plan desde Planificación.
                </p>
              </div>
            </div>
            <Button asChild variant="outline" size="sm" className="w-fit rounded-full">
              <Link href="/docente/planificacion">Completar al 100 %</Link>
            </Button>
          </div>
        </AppCard>
      ) : null}

      {gradebook?.lockReason ? (
        <AppCard className="border border-[color-mix(in_oklab,var(--fy-rose)_35%,transparent)] bg-[var(--fy-rose-bg)]">
          <div className="flex items-start gap-3">
            <Lock
              className="mt-0.5 size-5 shrink-0 text-[var(--fy-rose)]"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Modo de solo lectura
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {gradebook.lockReason}
              </p>
            </div>
          </div>
        </AppCard>
      ) : null}

      {/* Selector de Vista (Planilla Numérica vs Observaciones Cualitativas y Cierre) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AppSegmented
          id="docente-notas-tabs"
          label="Modo de trabajo en calificaciones"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            {
              id: "planilla",
              label: "Matriz de Evaluaciones",
              icon: FileSpreadsheet,
              count: gradebook?.items.length ?? 0,
            },
            {
              id: "observaciones",
              label: "Observaciones y Cierre",
              icon: MessageSquareText,
              count: gradebook?.students.filter((s) => Boolean(s.qualitativeObservation)).length ?? 0,
            },
          ]}
        />

        {gradebook?.plan?.status === "published" && !allStudentsLocked ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setConfirmLockOpen(true)}
            className="rounded-full text-xs"
          >
            <Lock className="size-3.5" aria-hidden="true" />
            Cerrar Momento Pedagógico
          </Button>
        ) : allStudentsLocked && gradebook?.students.length ? (
          <Badge variant="secondary" className="gap-1.5 px-3 py-1 text-xs">
            <Lock className="size-3" aria-hidden="true" />
            Momento cerrado y auditado
          </Badge>
        ) : null}
      </div>

      {/* CONTENIDO PRINCIPAL */}
      {loadingMatrix ? (
        <AppCard className="flex h-64 items-center justify-center">
          <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
            <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            <span>Cargando planilla de calificaciones...</span>
          </div>
        </AppCard>
      ) : activeTab === "planilla" ? (
        <AppCard className="overflow-hidden p-0 sm:p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-5 py-4">
            <div>
              <AppCardTitle>
                {gradebook?.assignment.subjectName ?? "Asignatura"} ·{" "}
                {gradebook?.momento.name ?? "Momento"}
              </AppCardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {isNumericScale
                  ? "Ingresa puntajes del 1 al 20 por cada evaluación. El promedio ponderado se calcula automáticamente."
                  : "Selecciona el literal correspondiente (A–E) para cada evaluación."}
              </p>
            </div>
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {filteredStudents.length} estudiante(s)
            </span>
          </div>

          {filteredStudents.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              No se encontraron estudiantes matriculados en esta sección.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border/70 bg-muted/45 text-xs text-muted-foreground">
                    <th className="sticky left-0 z-10 min-w-[230px] bg-card px-4 py-3 font-semibold text-foreground">
                      Estudiante
                    </th>
                    {(gradebook?.items ?? []).map((item) => (
                      <th
                        key={item.id}
                        className="min-w-[140px] px-3 py-3 text-center font-medium"
                      >
                        <div className="line-clamp-2 font-semibold text-foreground">
                          {item.title}
                        </div>
                        <div className="mt-1 flex items-center justify-center gap-1.5 text-[11px] tabular-nums">
                          <span className="rounded-full bg-[var(--fy-soft)] px-2 py-0.5 font-semibold text-[var(--fy-text)]">
                            {item.weightPercent} %
                          </span>
                          <span className="truncate text-muted-foreground">
                            {EVALUATION_TYPE_LABELS[item.evaluationType]?.split(" ")[0] ??
                              "Eval."}
                          </span>
                        </div>
                      </th>
                    ))}
                    <th className="min-w-[115px] px-3 py-3 text-center font-semibold text-foreground">
                      Ponderado
                    </th>
                    <th className="min-w-[110px] px-4 py-3 text-center font-semibold text-foreground">
                      Definitiva
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredStudents.map((student) => {
                    const rowEditable =
                      Boolean(gradebook?.canEditMomento) &&
                      isCellReopened(student) &&
                      (gradebook?.items.length ?? 0) > 0;
                    const preview = computePreviewWeighted(student);
                    const fullName = `${student.lastName}, ${student.firstName}`;
                    const isPassing = isNumericScale
                      ? (preview.finalNum ?? 0) >= 10
                      : preview.literal !== null && preview.literal !== "E";

                    return (
                      <tr
                        key={student.enrollmentId}
                        className="transition-colors hover:bg-muted/30"
                      >
                        <td className="sticky left-0 z-10 bg-card px-4 py-3">
                          <div className="flex items-center gap-3">
                            <AppAvatar
                              name={`${student.firstName} ${student.lastName}`}
                              src={student.avatarWebpUrl}
                              size={36}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-foreground sm:text-sm">
                                {fullName}
                              </p>
                              <div className="flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                                <span>
                                  {formatVenezuelanCedulaDisplay(student.cedula)}
                                </span>
                                {student.attendancePercent !== null ? (
                                  <span
                                    className={cn(
                                      "rounded-full px-1.5 py-0.2 font-medium",
                                      student.attendancePercent < 75
                                        ? "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                                        : "bg-muted text-muted-foreground"
                                    )}
                                  >
                                    Asist. {student.attendancePercent}%
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </td>

                        {(gradebook?.items ?? []).map((item) => {
                          const cellKey = buildCellKey(student.enrollmentId, item.id);
                          const val = getCellDisplayValue(student, item.id);
                          const isDirty = cellKey in draftScores;
                          const savedCell = student.scoresByItemId[item.id];
                          const isSynced =
                            savedCell && savedCell.source !== "manual";

                          return (
                            <td key={item.id} className="px-3 py-2.5 text-center">
                              {isNumericScale ? (
                                <div className="mx-auto flex max-w-[96px] flex-col items-center gap-1">
                                  <Input
                                    type="number"
                                    min={1}
                                    max={20}
                                    step={0.5}
                                    disabled={!rowEditable || savingScores}
                                    value={val}
                                    onChange={(e) =>
                                      handleScoreInputChange(
                                        student.enrollmentId,
                                        item.id,
                                        e.target.value
                                      )
                                    }
                                    placeholder="—"
                                    aria-label={`Nota de ${student.firstName} ${student.lastName} en ${item.title}`}
                                    className={cn(
                                      "h-9 text-center font-medium tabular-nums",
                                      isDirty &&
                                        "border-[var(--fy-700)] ring-2 ring-[var(--fy-700)]/25"
                                    )}
                                  />
                                  {isSynced ? (
                                    <span className="text-[10px] font-medium text-[var(--fy-text)]">
                                      Sincronizada
                                    </span>
                                  ) : null}
                                </div>
                              ) : (
                                <Select
                                  value={val}
                                  disabled={!rowEditable || savingScores}
                                  onValueChange={(nextVal) =>
                                    handleScoreInputChange(
                                      student.enrollmentId,
                                      item.id,
                                      nextVal
                                    )
                                  }
                                >
                                  <SelectTrigger
                                    className={cn(
                                      "mx-auto h-9 w-[80px] justify-center tabular-nums",
                                      isDirty &&
                                        "border-[var(--fy-700)] ring-2 ring-[var(--fy-700)]/25"
                                    )}
                                  >
                                    <SelectValue placeholder="—" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {LITERAL_OPTIONS.map((lit) => (
                                      <SelectItem key={lit} value={lit}>
                                        {lit}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              )}
                            </td>
                          );
                        })}

                        <td className="px-3 py-3 text-center text-xs font-medium text-muted-foreground tabular-nums">
                          {preview.avg !== null ? preview.avg.toFixed(2) : "—"}
                        </td>

                        <td className="px-4 py-3 text-center tabular-nums">
                          {isNumericScale ? (
                            preview.finalNum !== null ? (
                              <span
                                className={cn(
                                  "inline-flex min-w-[3rem] items-center justify-center rounded-full px-2.5 py-1 text-xs font-semibold",
                                  isPassing
                                    ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                                    : "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                                )}
                              >
                                {String(preview.finalNum).padStart(2, "0")} / 20
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )
                          ) : preview.literal ? (
                            <span
                              className={cn(
                                "inline-flex min-w-[2.5rem] items-center justify-center rounded-full px-2.5 py-1 text-xs font-semibold",
                                isPassing
                                  ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                                  : "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                              )}
                            >
                              {preview.literal}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </AppCard>
      ) : (
        /* Pestaña 2: Observaciones Cualitativas para Boletín + Revisión IA */
        <AppCard>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
            <div>
              <AppCardTitle>Observaciones Cualitativas del Boletín</AppCardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Redacta o genera con Inteligencia Artificial descripciones personalizadas basadas
                en las calificaciones y asistencia reales de cada estudiante.
              </p>
            </div>
            <AppChip
              onClick={handleGenerateAiObservations}
              icon={generatingAiObs ? Loader2 : Sparkles}
              className={cn(generatingAiObs && "[&_svg]:animate-spin")}
            >
              {generatingAiObs ? "Generando..." : "Autoredactar con IA"}
            </AppChip>
          </div>

          {filteredStudents.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No hay estudiantes matriculados en esta sección.
            </p>
          ) : (
            <div className="space-y-4">
              {filteredStudents.map((student) => {
                const currentText =
                  student.enrollmentId in draftObservations
                    ? (draftObservations[student.enrollmentId] ?? "")
                    : (student.qualitativeObservation ?? "");
                const isDirty =
                  student.enrollmentId in draftObservations &&
                  currentText.trim() !==
                    (student.qualitativeObservation ?? "").trim();
                const preview = computePreviewWeighted(student);
                const editable =
                  Boolean(gradebook?.canEditMomento) && isCellReopened(student);

                return (
                  <div
                    key={student.enrollmentId}
                    className="rounded-[14px] bg-muted/50 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <AppAvatar
                          name={`${student.firstName} ${student.lastName}`}
                          src={student.avatarWebpUrl}
                          size={34}
                        />
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            {student.lastName}, {student.firstName}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {formatVenezuelanCedulaDisplay(student.cedula)}
                            {student.attendancePercent !== null
                              ? ` · Asistencia ${student.attendancePercent}%`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 tabular-nums">
                        {isNumericScale && preview.finalNum !== null ? (
                          <Badge variant="secondary">
                            Definitiva: {preview.finalNum} / 20
                          </Badge>
                        ) : !isNumericScale && preview.literal ? (
                          <Badge variant="secondary">Literal: {preview.literal}</Badge>
                        ) : (
                          <Badge variant="outline">Sin definitiva</Badge>
                        )}
                        {isDirty ? (
                          <Badge>Sin guardar</Badge>
                        ) : student.qualitativeObservation ? (
                          <Badge variant="secondary">Guardada</Badge>
                        ) : null}
                      </div>
                    </div>

                    <Textarea
                      rows={3}
                      disabled={!editable || savingObservations}
                      value={currentText}
                      onChange={(e) =>
                        setDraftObservations((prev) => ({
                          ...prev,
                          [student.enrollmentId]: e.target.value,
                        }))
                      }
                      placeholder="Escribe la observación pedagógica para el boletín de este estudiante..."
                      className={cn(
                        "mt-3 bg-card text-sm",
                        isDirty && "border-[var(--fy-700)] ring-2 ring-[var(--fy-700)]/20"
                      )}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </AppCard>
      )}

      {/* Diálogo de Confirmación de Cierre de Momento */}
      <Dialog open={confirmLockOpen} onOpenChange={setConfirmLockOpen}>
        <DialogContent className="rounded-[20px] bg-card p-6 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Lock className="size-4 text-[var(--fy-amber)]" aria-hidden="true" />
              Confirmar cierre de momento pedagógico
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed text-muted-foreground">
              Al cerrar este lapso para{" "}
              <strong className="text-foreground">
                {gradebook?.assignment.subjectName}
              </strong>{" "}
              ({gradebook?.assignment.sectionFullName}), las calificaciones y
              observaciones quedarán bloqueadas para evitar cambios accidentales. Si luego
              necesitas corregir una nota, deberás solicitar reapertura a Control de
              Estudios.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="mt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={lockingMoment}
              onClick={() => setConfirmLockOpen(false)}
              className="rounded-full"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={lockingMoment}
              onClick={handleConfirmLockMoment}
              className="rounded-full"
            >
              {lockingMoment ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <BookOpen className="size-4" aria-hidden="true" />
              )}
              Confirmar Cierre Oficial
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppViewMotion>
  );
}
