"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  Layers,
  Link2,
  ListChecks,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  addExamQuestionAction,
  createAssignmentAction,
  createCourseMaterialAction,
  createCourseModuleAction,
  createOnlineExamAction,
  deleteAssignmentAction,
  deleteCourseMaterialAction,
  deleteCourseModuleAction,
  deleteExamQuestionAction,
  deleteOnlineExamAction,
  gradeAssignmentSubmissionAction,
  startStudentExamAction,
  submitStudentAssignmentAction,
  submitStudentExamAction,
  toggleModuleVisibilityAction,
  upsertVirtualCourseAction,
} from "@/features/aula-virtual/teacher-course-actions";
import {
  MATERIAL_TYPE_LABELS,
  QUESTION_TYPE_LABELS,
  type AulaVirtualCourseWorkspaceData,
  type CourseMaterialType,
  type ExamQuestionType,
} from "@/features/aula-virtual/teacher-course-types";
import { cn } from "@/lib/utils";

type CourseTab = "units" | "assignments" | "exams" | "settings";

interface AulaVirtualCourseWorkspaceProps {
  data: AulaVirtualCourseWorkspaceData;
}

interface StudentActiveExamState {
  examId: string;
  examTitle: string;
  questions: Array<{
    id: string;
    questionType: ExamQuestionType;
    prompt: string;
    options: string[];
    points: number;
    sortOrder: number;
  }>;
  answers: Record<string, number | number[]>;
}

function formatDateTimeShort(iso: string | null): string {
  if (!iso) return "Sin fecha límite";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("es-VE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsed);
}

function toSafeHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")) {
    return trimmed;
  }
  return null;
}

export function AulaVirtualCourseWorkspace({
  data,
}: AulaVirtualCourseWorkspaceProps) {
  const router = useRouter();
  const isStaff = data.mode !== "student";
  const canEdit = data.canEdit;
  const submitLockRef = useRef(false);

  const [activeTab, setActiveTab] = useState<CourseTab>("units");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Course settings state
  const [welcomeMessage, setWelcomeMessage] = useState(data.welcomeMessage);
  const [aiTutorEnabled, setAiTutorEnabled] = useState(data.aiTutorEnabled);
  const [isPublished, setIsPublished] = useState(data.isPublished);

  // Module & Material state
  const [newModuleTitle, setNewModuleTitle] = useState("");
  const [selectedModuleForMat, setSelectedModuleForMat] = useState<string>(
    data.modules[0]?.id ?? ""
  );
  const [matTitle, setMatTitle] = useState("");
  const [matType, setMatType] = useState<CourseMaterialType>("guide");
  const [matUrl, setMatUrl] = useState("");

  // Assignment creation state
  const [asgModuleId, setAsgModuleId] = useState<string>(
    data.modules[0]?.id ?? ""
  );
  const [asgTitle, setAsgTitle] = useState("");
  const [asgInstructions, setAsgInstructions] = useState("");
  const [asgDueAt, setAsgDueAt] = useState("");
  const [asgAllowLate, setAsgAllowLate] = useState(true);
  const [asgEvalItemId, setAsgEvalItemId] = useState("");
  const [asgRubric, setAsgRubric] = useState<
    Array<{ criteria: string; maxPoints: number }>
  >([]);

  // Assignment grading drafts by submissionId
  const [gradeDrafts, setGradeDrafts] = useState<
    Record<string, { score: string; literal: string; feedback: string }>
  >({});

  // Exam creation state
  const [examTitle, setExamTitle] = useState("");
  const [examOpensAt, setExamOpensAt] = useState("");
  const [examClosesAt, setExamClosesAt] = useState("");
  const [examDuration, setExamDuration] = useState("45");
  const [examMaxAttempts, setExamMaxAttempts] = useState("1");
  const [examSyncItemId, setExamSyncItemId] = useState("");

  // Question builder state per selected exam
  const [questionExamId, setQuestionExamId] = useState<string>(
    data.exams[0]?.id ?? ""
  );
  const [qType, setQType] = useState<ExamQuestionType>("single_choice");
  const [qPrompt, setQPrompt] = useState("");
  const [qOptionsText, setQOptionsText] = useState(
    "Opción A\nOpción B\nOpción C\nOpción D"
  );
  const [qCorrectIdx, setQCorrectIdx] = useState("0");
  const [qPoints, setQPoints] = useState("2");
  const [aiTopic, setAiTopic] = useState("");

  // Student assignment draft
  const [studentAnswers, setStudentAnswers] = useState<
    Record<string, { text: string; file: string }>
  >({});
  // Student active exam session
  const [activeExam, setActiveExam] = useState<StudentActiveExamState | null>(
    null
  );

  const courseSlug = data.subjectCode;
  const allAssignments = data.modules.flatMap((m) =>
    m.assignments.map((a) => ({ ...a, moduleTitle: m.title }))
  );

  async function runLocked<T>(key: string, fn: () => Promise<T>): Promise<T | null> {
    if (submitLockRef.current) return null;
    submitLockRef.current = true;
    setBusyKey(key);
    try {
      return await fn();
    } finally {
      submitLockRef.current = false;
      setBusyKey(null);
    }
  }

  async function handleSaveCourseSettings(overridePublished?: boolean) {
    if (!data.teacherAssignmentId) {
      toast.error("No hay una asignación docente activa para esta sección.");
      return;
    }
    const targetPublished =
      overridePublished !== undefined ? overridePublished : isPublished;
    await runLocked("save-course", async () => {
      const res = await upsertVirtualCourseAction({
        teacherAssignmentId: data.teacherAssignmentId as string,
        welcomeMessage:
          welcomeMessage.trim().length >= 5
            ? welcomeMessage.trim()
            : "Bienvenido al Aula Virtual de esta asignatura.",
        aiTutorEnabled,
        isPublished: targetPublished,
        courseSlug,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setIsPublished(targetPublished);
      toast.success(res.message ?? "Configuración guardada.");
      router.refresh();
    });
  }

  async function handleCreateModule(e: React.FormEvent) {
    e.preventDefault();
    if (!data.virtualCourseId) return;
    await runLocked("create-module", async () => {
      const res = await createCourseModuleAction({
        virtualCourseId: data.virtualCourseId as string,
        title: newModuleTitle,
        sortOrder: data.modules.length + 1,
        isVisible: true,
        courseSlug,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setNewModuleTitle("");
      setSelectedModuleForMat(res.data.id);
      setAsgModuleId(res.data.id);
      toast.success(res.message ?? "Unidad creada.");
      router.refresh();
    });
  }

  async function handleCreateMaterial(e: React.FormEvent) {
    e.preventDefault();
    const targetMod = selectedModuleForMat || data.modules[0]?.id;
    if (!targetMod) {
      toast.error("Crea primero una unidad en el curso.");
      return;
    }
    await runLocked("create-material", async () => {
      const res = await createCourseMaterialAction({
        courseModuleId: targetMod,
        title: matTitle,
        materialType: matType,
        storagePathOrUrl: matUrl,
        courseSlug,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setMatTitle("");
      setMatUrl("");
      toast.success(res.message ?? "Material agregado.");
      router.refresh();
    });
  }

  async function handleSuggestRubricAi() {
    if (!asgTitle.trim()) {
      toast.error("Escribe primero el título o tema de la tarea.");
      return;
    }
    await runLocked("ai-rubric", async () => {
      const res = await fetch("/api/ai/docente/evaluacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "rubric",
          subjectName: data.subjectName,
          gradeYear: data.gradeYear ?? 4,
          topic: `${asgTitle}. ${asgInstructions}`.slice(0, 380),
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        rubricItems?: Array<{ criteria: string; maxPoints: number }>;
      };
      if (!res.ok || !json.rubricItems) {
        toast.error(json.error ?? "No se pudo sugerir la rúbrica.");
        return;
      }
      setAsgRubric(json.rubricItems);
      toast.success("Rúbrica pedagógica sugerida sobre 20 pts.");
    });
  }

  async function handleCreateAssignment(e: React.FormEvent) {
    e.preventDefault();
    const targetMod = asgModuleId || data.modules[0]?.id;
    if (!targetMod) {
      toast.error("Crea una unidad en el curso antes de asignar una tarea.");
      return;
    }
    await runLocked("create-assignment", async () => {
      const res = await createAssignmentAction({
        courseModuleId: targetMod,
        title: asgTitle,
        instructions: asgInstructions,
        dueAt: asgDueAt ? new Date(asgDueAt).toISOString() : null,
        allowLate: asgAllowLate,
        rubricItems: asgRubric,
        evaluationItemId: asgEvalItemId || null,
        courseSlug,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setAsgTitle("");
      setAsgInstructions("");
      setAsgDueAt("");
      setAsgRubric([]);
      toast.success(res.message ?? "Tarea creada.");
      router.refresh();
    });
  }

  async function handleGradeSubmission(
    submissionId: string,
    enrollmentId: string,
    linkedEvaluationItemId: string | null
  ) {
    const draft = gradeDrafts[submissionId] ?? {
      score: "",
      literal: "",
      feedback: "",
    };
    const numericScore =
      data.gradingScale === "NUMERIC_1_20" && draft.score.trim() !== ""
        ? Number(draft.score)
        : null;
    const literalGrade =
      data.gradingScale === "LITERAL_A_E" && draft.literal
        ? (draft.literal as "A" | "B" | "C" | "D" | "E")
        : null;

    await runLocked(`grade-${submissionId}`, async () => {
      const res = await gradeAssignmentSubmissionAction({
        submissionId,
        enrollmentId,
        teacherFeedback: draft.feedback.trim() || null,
        evaluationItemId: linkedEvaluationItemId,
        numericScore,
        literalGrade,
        courseSlug,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Evaluación guardada.");
      router.refresh();
    });
  }

  async function handlePreEvaluateSubmission(submissionId: string) {
    await runLocked(`preeval-${submissionId}`, async () => {
      const res = await fetch("/api/ai/docente/evaluacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "pre_evaluate",
          submissionId,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        preEvaluation?: { suggestedScore: number };
      };
      if (!res.ok || !json.preEvaluation) {
        toast.error(json.error ?? "No se pudo analizar la entrega.");
        return;
      }
      toast.success(
        `Pre-evaluación lista (sugerencia orientativa: ${json.preEvaluation.suggestedScore}/20).`
      );
      router.refresh();
    });
  }

  async function handleCreateExam(e: React.FormEvent) {
    e.preventDefault();
    if (!data.virtualCourseId) return;
    await runLocked("create-exam", async () => {
      const res = await createOnlineExamAction({
        virtualCourseId: data.virtualCourseId as string,
        title: examTitle,
        opensAt: examOpensAt,
        closesAt: examClosesAt,
        durationMinutes: Number(examDuration) || 45,
        maxAttempts: Number(examMaxAttempts) || 1,
        syncToEvaluationItemId: examSyncItemId || null,
        courseSlug,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setExamTitle("");
      setQuestionExamId(res.data.id);
      toast.success(res.message ?? "Examen creado.");
      router.refresh();
    });
  }

  async function handleAddManualQuestion(e: React.FormEvent) {
    e.preventDefault();
    const targetExam = questionExamId || data.exams[0]?.id;
    if (!targetExam) {
      toast.error("Crea primero un examen en línea.");
      return;
    }
    const options =
      qType === "true_false"
        ? ["Verdadero", "Falso"]
        : qOptionsText
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean);

    if (options.length < 2) {
      toast.error("Agrega al menos 2 opciones de respuesta.");
      return;
    }

    const correctIndices = qCorrectIdx
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0 && n < options.length);

    const correctAnswer =
      qType === "multiple_choice"
        ? correctIndices.length > 0
          ? correctIndices
          : [0]
        : correctIndices[0] ?? 0;

    await runLocked("add-question", async () => {
      const res = await addExamQuestionAction({
        onlineExamId: targetExam,
        questionType: qType,
        prompt: qPrompt,
        options,
        correctAnswer,
        points: Number(qPoints) || 2,
        generatedByAi: false,
        sortOrder:
          (data.exams.find((ex) => ex.id === targetExam)?.questions.length ?? 0) +
          1,
        courseSlug,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setQPrompt("");
      toast.success(res.message ?? "Pregunta añadida.");
      router.refresh();
    });
  }

  async function handleGenerateAiQuestions() {
    const targetExam = questionExamId || data.exams[0]?.id;
    if (!targetExam) {
      toast.error("Selecciona o crea primero un examen.");
      return;
    }
    if (aiTopic.trim().length < 3) {
      toast.error("Indica el tema o guía base para generar las preguntas.");
      return;
    }

    await runLocked("ai-questions", async () => {
      const res = await fetch("/api/ai/docente/evaluacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "questions",
          subjectName: data.subjectName,
          gradeYear: data.gradeYear ?? 4,
          topic: aiTopic.trim(),
          questionCount: 3,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        questions?: Array<{
          questionType: ExamQuestionType;
          prompt: string;
          options: string[];
          correctAnswer: number | number[];
          points: number;
        }>;
      };
      if (!res.ok || !json.questions) {
        toast.error(json.error ?? "No se pudieron generar preguntas.");
        return;
      }

      let added = 0;
      const baseOrder =
        data.exams.find((ex) => ex.id === targetExam)?.questions.length ?? 0;
      for (let i = 0; i < json.questions.length; i += 1) {
        const q = json.questions[i];
        const saveRes = await addExamQuestionAction({
          onlineExamId: targetExam,
          questionType: q.questionType,
          prompt: q.prompt,
          options: q.options,
          correctAnswer: q.correctAnswer,
          points: q.points,
          generatedByAi: true,
          sortOrder: baseOrder + i + 1,
          courseSlug,
        });
        if (saveRes.ok) added += 1;
      }
      setAiTopic("");
      toast.success(`${added} preguntas generadas e incorporadas al examen.`);
      router.refresh();
    });
  }

  async function handleStudentSubmitAssignment(assignmentId: string) {
    const draft = studentAnswers[assignmentId] ?? { text: "", file: "" };
    await runLocked(`submit-asg-${assignmentId}`, async () => {
      const res = await submitStudentAssignmentAction({
        assignmentId,
        textAnswer: draft.text.trim() || null,
        filePath: draft.file.trim() || null,
        courseSlug,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Entrega enviada.");
      router.refresh();
    });
  }

  async function handleStartStudentExam(examId: string, examTitleText: string) {
    await runLocked(`start-exam-${examId}`, async () => {
      const res = await startStudentExamAction(examId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (res.data.length === 0) {
        toast.error("Este examen aún no tiene preguntas cargadas.");
        return;
      }
      setActiveExam({
        examId,
        examTitle: examTitleText,
        questions: res.data,
        answers: {},
      });
    });
  }

  async function handleSubmitStudentExam() {
    if (!activeExam) return;
    await runLocked("submit-exam", async () => {
      const res = await submitStudentExamAction({
        onlineExamId: activeExam.examId,
        answers: activeExam.answers,
        courseSlug,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Examen enviado.");
      setActiveExam(null);
      router.refresh();
    });
  }

  // Estudiante con curso aún no publicado
  if (!isStaff && !data.isPublished) {
    return (
      <section className="rounded-[20px] bg-card p-6 shadow-[var(--fy-shadow)]">
        <Empty className="rounded-[16px] border border-dashed border-border bg-muted/45 py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Layers aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle className="text-base">
              Curso en preparación docente
            </EmptyTitle>
            <EmptyDescription className="max-w-lg text-xs sm:text-sm">
              {data.welcomeMessage} En cuanto el docente publique las unidades y
              guías de {data.subjectName}, aparecerán aquí automáticamente.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </section>
    );
  }

  const tabs: Array<{ id: CourseTab; label: string; badge?: number }> = [
    { id: "units", label: "Unidades y Materiales", badge: data.modules.length },
    { id: "assignments", label: "Tareas y Entregas", badge: allAssignments.length },
    { id: "exams", label: "Exámenes en Línea", badge: data.exams.length },
  ];
  if (canEdit) {
    tabs.push({ id: "settings", label: "Configuración" });
  }

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      {/* Índice Izquierdo */}
      <aside className="space-y-4 rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)] lg:col-span-3">
        <div>
          <span className="block border-b border-border pb-2.5 text-xs font-semibold text-foreground">
            Navegación del Curso
          </span>
          <nav className="mt-3 space-y-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "siga-focus flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors",
                  activeTab === tab.id
                    ? "bg-[var(--fy-soft)] font-semibold text-[var(--fy-text)]"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined ? (
                  <span className="rounded-full bg-card px-2 py-0.5 text-[10px] font-semibold tabular-nums text-foreground">
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            ))}
          </nav>
        </div>

        {/* Selector de secciones cuando el docente imparte la misma asignatura en varias secciones */}
        {isStaff && data.siblingSections.length > 1 ? (
          <div className="border-t border-border pt-3">
            <span className="block text-[11px] font-semibold text-muted-foreground">
              Tus secciones de esta asignatura
            </span>
            <div className="mt-2 space-y-1.5">
              {data.siblingSections.map((sec) => {
                const isCurrent =
                  sec.teacherAssignmentId === data.teacherAssignmentId;
                return (
                  <Link
                    key={sec.teacherAssignmentId}
                    href={`/aula-virtual/${encodeURIComponent(data.subjectCode)}?asignacion=${encodeURIComponent(sec.teacherAssignmentId)}`}
                    className={cn(
                      "siga-focus flex items-center justify-between rounded-xl border px-2.5 py-2 text-[11px] transition-colors",
                      isCurrent
                        ? "border-transparent bg-[var(--fy-soft)] font-semibold text-[var(--fy-text)]"
                        : "border-border bg-muted/60 text-foreground hover:bg-muted"
                    )}
                  >
                    <span className="truncate">{sec.sectionLabel}</span>
                    <span className="ml-2 shrink-0 text-[10px]">
                      {sec.isPublished ? "Publicado" : "Borrador"}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Estado de publicación rápida para el docente */}
        {canEdit && data.virtualCourseId ? (
          <div className="rounded-[14px] bg-muted p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-foreground">
                Estado del Aula
              </span>
              <Badge
                variant={data.isPublished ? "default" : "outline"}
                className="rounded-full text-[10px]"
              >
                {data.isPublished ? "Publicado" : "Borrador"}
              </Badge>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busyKey === "save-course"}
              onClick={() => handleSaveCourseSettings(!data.isPublished)}
              className="mt-2.5 h-8 w-full rounded-full text-[11px]"
            >
              {data.isPublished ? "Pasar a Borrador" : "Publicar Aula a Estudiantes"}
            </Button>
          </div>
        ) : null}
      </aside>

      {/* Lienzo Principal */}
      <section className="space-y-5 rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)] sm:p-6 lg:col-span-9">
        {/* Mensaje de Bienvenida */}
        <div className="rounded-[16px] border border-border bg-muted/55 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <BookOpen className="size-4 text-[var(--fy-text)]" aria-hidden="true" />
              Presentación de la Asignatura
            </span>
            <Badge
              variant="outline"
              className="rounded-full bg-card text-[11px]"
            >
              {data.aiTutorEnabled
                ? "Tutor Socrático IA habilitado"
                : "Tutor IA en pausa"}
            </Badge>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {data.welcomeMessage}
          </p>
        </div>

        {/* Activación inicial si el docente aún no inicializa virtual_courses */}
        {canEdit && !data.virtualCourseId ? (
          <div className="rounded-[18px] border border-dashed border-border bg-muted/40 p-6 text-center">
            <GraduationCap className="mx-auto size-8 text-[var(--fy-text)]" aria-hidden="true" />
            <h2 className="mt-2 text-base font-semibold text-foreground">
              Inicializa el Aula Virtual para {data.sectionLabel}
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
              Activa el espacio digital de esta sección para estructurar unidades,
              subir guías, recibir entregas y programar exámenes en línea.
            </p>
            <Button
              type="button"
              disabled={busyKey === "save-course"}
              onClick={() => handleSaveCourseSettings(true)}
              className="siga-primary mt-4 rounded-full border-0 text-xs font-semibold"
            >
              {busyKey === "save-course" ? (
                <>
                  <Spinner data-icon="inline-start" />
                  Activando...
                </>
              ) : (
                <>
                  <Plus className="mr-1.5 size-3.5" aria-hidden="true" />
                  Activar y Publicar Aula Virtual
                </>
              )}
            </Button>
          </div>
        ) : null}

        {/* PESTAÑA 1: UNIDADES Y MATERIALES */}
        {activeTab === "units" && (data.virtualCourseId || !canEdit) ? (
          <div className="space-y-5">
            {canEdit && data.virtualCourseId ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <form
                  onSubmit={handleCreateModule}
                  className="space-y-3 rounded-[16px] border border-border bg-muted/45 p-4"
                >
                  <h3 className="text-xs font-semibold text-foreground">
                    Nueva Unidad o Tema
                  </h3>
                  <div className="flex gap-2">
                    <Input
                      value={newModuleTitle}
                      onChange={(e) => setNewModuleTitle(e.target.value)}
                      placeholder="Ej: Unidad I · Fundamentos de Redes"
                      required
                      minLength={2}
                      className="h-9 rounded-xl bg-card text-xs"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyKey === "create-module" || !newModuleTitle.trim()}
                      className="siga-primary h-9 shrink-0 rounded-full border-0 px-4 text-xs"
                    >
                      <Plus className="mr-1 size-3.5" aria-hidden="true" />
                      Crear
                    </Button>
                  </div>
                </form>

                <form
                  onSubmit={handleCreateMaterial}
                  className="space-y-2.5 rounded-[16px] border border-border bg-muted/45 p-4"
                >
                  <h3 className="text-xs font-semibold text-foreground">
                    Agregar Material a Unidad
                  </h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <select
                      value={selectedModuleForMat || data.modules[0]?.id || ""}
                      onChange={(e) => setSelectedModuleForMat(e.target.value)}
                      aria-label="Unidad destino"
                      className="siga-focus h-9 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
                    >
                      {data.modules.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                    </select>
                    <select
                      value={matType}
                      onChange={(e) => setMatType(e.target.value as CourseMaterialType)}
                      aria-label="Tipo de material"
                      className="siga-focus h-9 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
                    >
                      {(Object.keys(MATERIAL_TYPE_LABELS) as CourseMaterialType[]).map(
                        (k) => (
                          <option key={k} value={k}>
                            {MATERIAL_TYPE_LABELS[k]}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <Input
                    value={matTitle}
                    onChange={(e) => setMatTitle(e.target.value)}
                    placeholder="Título de la guía, video o presentación"
                    required
                    className="h-9 rounded-xl bg-card text-xs"
                  />
                  <div className="flex gap-2">
                    <Input
                      value={matUrl}
                      onChange={(e) => setMatUrl(e.target.value)}
                      placeholder="https://... o ruta del documento"
                      required
                      className="h-9 rounded-xl bg-card text-xs"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        busyKey === "create-material" ||
                        data.modules.length === 0 ||
                        !matTitle.trim() ||
                        !matUrl.trim()
                      }
                      className="siga-primary h-9 shrink-0 rounded-full border-0 px-4 text-xs"
                    >
                      Subir
                    </Button>
                  </div>
                </form>
              </div>
            ) : null}

            {data.modules.length === 0 ? (
              <Empty className="rounded-[16px] border border-dashed border-border bg-muted/35 py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Layers aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle className="text-sm">
                    Sin unidades publicadas todavía
                  </EmptyTitle>
                  <EmptyDescription className="text-xs">
                    {canEdit
                      ? "Crea tu primera unidad temática usando el formulario superior."
                      : "El docente aún no ha publicado unidades temáticas en este curso."}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="space-y-4">
                {data.modules.map((mod, idx) => (
                  <article
                    key={mod.id}
                    className="rounded-[18px] border border-border bg-muted/35 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                      <div className="flex items-center gap-2">
                        <Badge className="rounded-full bg-[var(--fy-soft)] text-[var(--fy-text)] tabular-nums">
                          {idx + 1}
                        </Badge>
                        <h3 className="text-sm font-semibold text-foreground">
                          {mod.title}
                        </h3>
                        {!mod.isVisible ? (
                          <Badge variant="outline" className="rounded-full text-[10px]">
                            Oculta a estudiantes
                          </Badge>
                        ) : null}
                      </div>

                      {canEdit ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              runLocked(`vis-${mod.id}`, async () => {
                                const res = await toggleModuleVisibilityAction({
                                  moduleId: mod.id,
                                  isVisible: !mod.isVisible,
                                  courseSlug,
                                });
                                if (res.ok) {
                                  toast.success(res.message ?? "Actualizado.");
                                  router.refresh();
                                } else {
                                  toast.error(res.error);
                                }
                              })
                            }
                            className="h-7 rounded-full px-2.5 text-[11px]"
                          >
                            {mod.isVisible ? (
                              <>
                                <EyeOff className="mr-1 size-3" aria-hidden="true" />
                                Ocultar
                              </>
                            ) : (
                              <>
                                <Eye className="mr-1 size-3" aria-hidden="true" />
                                Mostrar
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              runLocked(`del-mod-${mod.id}`, async () => {
                                const res = await deleteCourseModuleAction({
                                  id: mod.id,
                                  courseSlug,
                                });
                                if (res.ok) {
                                  toast.success(res.message ?? "Unidad eliminada.");
                                  router.refresh();
                                } else {
                                  toast.error(res.error);
                                }
                              })
                            }
                            className="h-7 rounded-full px-2 text-destructive hover:bg-destructive/10"
                            aria-label="Eliminar unidad"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : null}
                    </div>

                    {mod.materials.length === 0 ? (
                      <p className="mt-3 text-xs text-muted-foreground">
                        No hay materiales cargados en esta unidad aún.
                      </p>
                    ) : (
                      <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {mod.materials.map((mat) => {
                          const href = toSafeHref(mat.storagePathOrUrl);
                          return (
                            <li
                              key={mat.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-3"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-foreground">
                                  {mat.title}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {MATERIAL_TYPE_LABELS[mat.materialType]}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                {href ? (
                                  <a
                                    href={href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="siga-focus inline-flex h-7 items-center gap-1 rounded-full bg-[var(--fy-soft)] px-2.5 text-[11px] font-semibold text-[var(--fy-text)]"
                                  >
                                    <Link2 className="size-3" aria-hidden="true" />
                                    Abrir
                                  </a>
                                ) : (
                                  <span className="truncate max-w-28 text-[11px] text-muted-foreground">
                                    {mat.storagePathOrUrl}
                                  </span>
                                )}
                                {canEdit ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() =>
                                      runLocked(`del-mat-${mat.id}`, async () => {
                                        const res = await deleteCourseMaterialAction({
                                          id: mat.id,
                                          courseSlug,
                                        });
                                        if (res.ok) {
                                          toast.success("Material eliminado.");
                                          router.refresh();
                                        } else {
                                          toast.error(res.error);
                                        }
                                      })
                                    }
                                    className="h-7 rounded-full px-1.5 text-destructive hover:bg-destructive/10"
                                    aria-label="Eliminar material"
                                  >
                                    <Trash2 className="size-3" aria-hidden="true" />
                                  </Button>
                                ) : null}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* PESTAÑA 2: TAREAS Y ENTREGAS */}
        {activeTab === "assignments" && (data.virtualCourseId || !canEdit) ? (
          <div className="space-y-5">
            {canEdit && data.virtualCourseId ? (
              <form
                onSubmit={handleCreateAssignment}
                className="space-y-3 rounded-[18px] border border-border bg-muted/45 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-foreground">
                    Crear Actividad / Entrega Digital
                  </h3>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyKey === "ai-rubric"}
                    onClick={handleSuggestRubricAi}
                    className="h-8 rounded-full text-[11px]"
                  >
                    <Sparkles className="mr-1.5 size-3.5 text-[var(--fy-text)]" aria-hidden="true" />
                    {busyKey === "ai-rubric" ? "Generando..." : "Sugerir Rúbrica IA"}
                  </Button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <select
                    value={asgModuleId || data.modules[0]?.id || ""}
                    onChange={(e) => setAsgModuleId(e.target.value)}
                    aria-label="Unidad de la tarea"
                    className="siga-focus h-9 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
                  >
                    {data.modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>

                  <Input
                    value={asgTitle}
                    onChange={(e) => setAsgTitle(e.target.value)}
                    placeholder="Título de la actividad o taller"
                    required
                    className="h-9 rounded-xl bg-card text-xs"
                  />
                </div>

                <Textarea
                  rows={3}
                  value={asgInstructions}
                  onChange={(e) => setAsgInstructions(e.target.value)}
                  placeholder="Instrucciones detalladas y criterios de entrega para los estudiantes..."
                  required
                  className="rounded-xl bg-card text-xs"
                />

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                      Fecha límite (opcional)
                    </label>
                    <Input
                      type="datetime-local"
                      value={asgDueAt}
                      onChange={(e) => setAsgDueAt(e.target.value)}
                      className="h-9 rounded-xl bg-card text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                      Vincular a evaluación oficial (opcional)
                    </label>
                    <select
                      value={asgEvalItemId}
                      onChange={(e) => setAsgEvalItemId(e.target.value)}
                      aria-label="Evaluación oficial vinculada"
                      className="siga-focus h-9 w-full rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
                    >
                      <option value="">Sin vinculación directa</option>
                      {data.evaluationItems.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.title} ({ev.momentoName} · {ev.weightPercent}%)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end">
                    <label className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-xl border border-border bg-card px-3 text-xs text-foreground">
                      <input
                        type="checkbox"
                        checked={asgAllowLate}
                        onChange={(e) => setAsgAllowLate(e.target.checked)}
                      />
                      <span>Permitir entregas tardías</span>
                    </label>
                  </div>
                </div>

                {asgRubric.length > 0 ? (
                  <div className="rounded-xl border border-border bg-card p-3">
                    <p className="text-[11px] font-semibold text-foreground">
                      Rúbrica propuesta (20 pts):
                    </p>
                    <ul className="mt-1.5 space-y-1 text-xs text-muted-foreground">
                      {asgRubric.map((r, i) => (
                        <li key={i} className="flex justify-between gap-2">
                          <span>{r.criteria}</span>
                          <span className="font-semibold tabular-nums text-foreground">
                            {r.maxPoints} pts
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={
                      busyKey === "create-assignment" || data.modules.length === 0
                    }
                    className="siga-primary rounded-full border-0 px-5 text-xs font-semibold"
                  >
                    Publicar Actividad
                  </Button>
                </div>
              </form>
            ) : null}

            {allAssignments.length === 0 ? (
              <Empty className="rounded-[16px] border border-dashed border-border bg-muted/35 py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <FileText aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle className="text-sm">
                    Sin tareas publicadas todavía
                  </EmptyTitle>
                  <EmptyDescription className="text-xs">
                    Las actividades con entrega digital aparecerán en esta sección.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="space-y-4">
                {allAssignments.map((asg) => {
                  const stDraft = studentAnswers[asg.id] ?? {
                    text: asg.mySubmission?.textAnswer ?? "",
                    file: asg.mySubmission?.filePath ?? "",
                  };
                  return (
                    <article
                      key={asg.id}
                      className="rounded-[18px] border border-border bg-muted/35 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-foreground">
                              {asg.title}
                            </h3>
                            <Badge variant="outline" className="rounded-full text-[10px]">
                              {asg.moduleTitle}
                            </Badge>
                            {asg.linkedEvaluationItemId ? (
                              <Badge className="rounded-full bg-[var(--fy-soft)] text-[var(--fy-text)] text-[10px]">
                                Sincroniza con planilla
                              </Badge>
                            ) : null}
                          </div>
                          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <Clock className="size-3" aria-hidden="true" />
                            <span>Entrega: {formatDateTimeShort(asg.dueAt)}</span>
                          </p>
                        </div>

                        {canEdit ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              runLocked(`del-asg-${asg.id}`, async () => {
                                const res = await deleteAssignmentAction({
                                  id: asg.id,
                                  courseSlug,
                                });
                                if (res.ok) {
                                  toast.success("Tarea eliminada.");
                                  router.refresh();
                                } else {
                                  toast.error(res.error);
                                }
                              })
                            }
                            className="h-7 rounded-full px-2 text-destructive hover:bg-destructive/10"
                            aria-label="Eliminar tarea"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>

                      <p className="mt-2.5 text-xs leading-relaxed text-foreground">
                        {asg.instructions}
                      </p>

                      {asg.rubricItems.length > 0 ? (
                        <div className="mt-3 rounded-xl border border-border bg-card p-3">
                          <span className="text-[11px] font-semibold text-muted-foreground">
                            Criterios de evaluación:
                          </span>
                          <div className="mt-1.5 flex flex-wrap gap-2">
                            {asg.rubricItems.map((r, i) => (
                              <Badge
                                key={i}
                                variant="secondary"
                                className="rounded-full text-[11px] tabular-nums"
                              >
                                {r.criteria} ({r.maxPoints} pts)
                              </Badge>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {/* Vista Docente: Entregas recibidas y calificación */}
                      {isStaff ? (
                        <div className="mt-4 space-y-2 border-t border-border pt-3">
                          <p className="text-xs font-semibold text-foreground">
                            Entregas recibidas ({asg.submissions.length})
                          </p>
                          {asg.submissions.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                              Aún no hay entregas enviadas por estudiantes.
                            </p>
                          ) : (
                            <div className="space-y-2.5">
                              {asg.submissions.map((sub) => {
                                const gd = gradeDrafts[sub.id] ?? {
                                  score:
                                    sub.syncedScore !== null
                                      ? String(sub.syncedScore)
                                      : "",
                                  literal: sub.syncedLiteral ?? "",
                                  feedback: sub.teacherFeedback ?? "",
                                };
                                const fileHref = sub.filePath
                                  ? toSafeHref(sub.filePath)
                                  : null;
                                return (
                                  <div
                                    key={sub.id}
                                    className="space-y-2 rounded-xl border border-border bg-card p-3"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div>
                                        <span className="text-xs font-semibold text-foreground">
                                          {sub.studentName}
                                        </span>
                                        {sub.studentCedula ? (
                                          <span className="ml-2 text-[11px] tabular-nums text-muted-foreground">
                                            C.I. {sub.studentCedula}
                                          </span>
                                        ) : null}
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        {sub.isLate ? (
                                          <Badge
                                            variant="destructive"
                                            className="rounded-full text-[10px]"
                                          >
                                            Tardía
                                          </Badge>
                                        ) : null}
                                        <span className="text-[11px] text-muted-foreground">
                                          {formatDateTimeShort(sub.submittedAt)}
                                        </span>
                                      </div>
                                    </div>

                                    {sub.textAnswer ? (
                                      <p className="rounded-lg bg-muted p-2.5 text-xs text-foreground">
                                        {sub.textAnswer}
                                      </p>
                                    ) : null}

                                    {canEdit && sub.textAnswer && sub.textAnswer.trim().length >= 10 ? (
                                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-2">
                                        <span className="text-[11px] text-muted-foreground">
                                          {sub.aiPreEvaluation
                                            ? `Análisis IA: sugerido ${sub.aiPreEvaluation.suggestedScore}/20 · Similitud máx. en sección: ${sub.aiPreEvaluation.maxSimilarityPercent}%`
                                            : "Pre-evaluación y control de similitudes disponible"}
                                        </span>
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          disabled={busyKey === `preeval-${sub.id}`}
                                          onClick={() =>
                                            handlePreEvaluateSubmission(sub.id)
                                          }
                                          className="h-7 rounded-full px-3 text-[11px]"
                                        >
                                          <Sparkles
                                            className="mr-1 size-3 text-[var(--fy-text)]"
                                            aria-hidden="true"
                                          />
                                          {busyKey === `preeval-${sub.id}`
                                            ? "Analizando..."
                                            : sub.aiPreEvaluation
                                              ? "Reanalizar IA"
                                              : "Pre-Evaluar IA"}
                                        </Button>
                                      </div>
                                    ) : null}

                                    {sub.aiPreEvaluation ? (
                                      <div className="space-y-1 rounded-lg border border-border bg-muted/35 p-2.5 text-[11px]">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <Badge className="rounded-full bg-[var(--fy-soft)] text-[var(--fy-text)] text-[10px] tabular-nums">
                                            Sugerido: {sub.aiPreEvaluation.suggestedScore}/20
                                          </Badge>
                                          <Badge
                                            variant={
                                              sub.aiPreEvaluation.maxSimilarityPercent >= 45
                                                ? "destructive"
                                                : "outline"
                                            }
                                            className="rounded-full text-[10px] tabular-nums"
                                          >
                                            Similitud: {sub.aiPreEvaluation.maxSimilarityPercent}%
                                          </Badge>
                                        </div>
                                        <p className="text-foreground">
                                          {sub.aiPreEvaluation.summary}
                                        </p>
                                      </div>
                                    ) : null}
                                    {sub.filePath ? (
                                      <p className="text-xs">
                                        Adjunto:{" "}
                                        {fileHref ? (
                                          <a
                                            href={fileHref}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="font-semibold text-[var(--fy-text)] underline"
                                          >
                                            Ver documento enviado
                                          </a>
                                        ) : (
                                          <span className="text-muted-foreground">
                                            {sub.filePath}
                                          </span>
                                        )}
                                      </p>
                                    ) : null}

                                    {canEdit ? (
                                      <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-12">
                                        {asg.linkedEvaluationItemId ? (
                                          <div className="sm:col-span-3">
                                            {data.gradingScale === "NUMERIC_1_20" ? (
                                              <Input
                                                type="number"
                                                step="0.5"
                                                min={0}
                                                max={20}
                                                value={gd.score}
                                                onChange={(e) =>
                                                  setGradeDrafts((prev) => ({
                                                    ...prev,
                                                    [sub.id]: {
                                                      ...gd,
                                                      score: e.target.value,
                                                    },
                                                  }))
                                                }
                                                placeholder="Nota 0–20"
                                                className="h-8 rounded-xl text-xs tabular-nums"
                                              />
                                            ) : (
                                              <select
                                                value={gd.literal}
                                                onChange={(e) =>
                                                  setGradeDrafts((prev) => ({
                                                    ...prev,
                                                    [sub.id]: {
                                                      ...gd,
                                                      literal: e.target.value,
                                                    },
                                                  }))
                                                }
                                                aria-label="Literal"
                                                className="siga-focus h-8 w-full rounded-xl border border-border bg-background px-2 text-xs"
                                              >
                                                <option value="">Literal</option>
                                                {["A", "B", "C", "D", "E"].map((lit) => (
                                                  <option key={lit} value={lit}>
                                                    {lit}
                                                  </option>
                                                ))}
                                              </select>
                                            )}
                                          </div>
                                        ) : null}
                                        <div
                                          className={
                                            asg.linkedEvaluationItemId
                                              ? "sm:col-span-6"
                                              : "sm:col-span-9"
                                          }
                                        >
                                          <Input
                                            value={gd.feedback}
                                            onChange={(e) =>
                                              setGradeDrafts((prev) => ({
                                                ...prev,
                                                [sub.id]: {
                                                  ...gd,
                                                  feedback: e.target.value,
                                                },
                                              }))
                                            }
                                            placeholder="Retroalimentación pedagógica..."
                                            className="h-8 rounded-xl text-xs"
                                          />
                                        </div>
                                        <div className="sm:col-span-3">
                                          <Button
                                            type="button"
                                            size="sm"
                                            disabled={busyKey === `grade-${sub.id}`}
                                            onClick={() =>
                                              handleGradeSubmission(
                                                sub.id,
                                                sub.enrollmentId,
                                                asg.linkedEvaluationItemId
                                              )
                                            }
                                            className="siga-primary h-8 w-full rounded-full border-0 text-xs"
                                          >
                                            Guardar
                                          </Button>
                                        </div>
                                      </div>
                                    ) : null}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ) : (
                        /* Vista Estudiante: Entrega de tarea */
                        <div className="mt-4 space-y-2.5 border-t border-border pt-3">
                          {asg.mySubmission ? (
                            <div className="rounded-xl border border-border bg-card p-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--fy-text)]">
                                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                                  Entrega registrada el{" "}
                                  {formatDateTimeShort(asg.mySubmission.submittedAt)}
                                </span>
                              </div>
                              {asg.mySubmission.teacherFeedback ? (
                                <p className="mt-2 rounded-lg bg-muted p-2.5 text-xs text-foreground">
                                  <span className="font-semibold">
                                    Observación docente:
                                  </span>{" "}
                                  {asg.mySubmission.teacherFeedback}
                                </p>
                              ) : null}
                            </div>
                          ) : null}

                          <div className="space-y-2">
                            <Textarea
                              rows={2}
                              value={stDraft.text}
                              onChange={(e) =>
                                setStudentAnswers((prev) => ({
                                  ...prev,
                                  [asg.id]: { ...stDraft, text: e.target.value },
                                }))
                              }
                              placeholder="Escribe aquí tu respuesta o desarrollo de la actividad..."
                              className="rounded-xl bg-card text-xs"
                            />
                            <div className="flex flex-col gap-2 sm:flex-row">
                              <Input
                                value={stDraft.file}
                                onChange={(e) =>
                                  setStudentAnswers((prev) => ({
                                    ...prev,
                                    [asg.id]: { ...stDraft, file: e.target.value },
                                  }))
                                }
                                placeholder="Enlace opcional a tu trabajo (https://...)"
                                className="h-9 rounded-xl bg-card text-xs"
                              />
                              <Button
                                type="button"
                                size="sm"
                                disabled={busyKey === `submit-asg-${asg.id}`}
                                onClick={() => handleStudentSubmitAssignment(asg.id)}
                                className="siga-primary h-9 shrink-0 rounded-full border-0 px-5 text-xs font-semibold"
                              >
                                <Send className="mr-1.5 size-3.5" aria-hidden="true" />
                                {asg.mySubmission
                                  ? "Actualizar Entrega"
                                  : "Enviar Entrega"}
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {/* PESTAÑA 3: EXÁMENES EN LÍNEA */}
        {activeTab === "exams" && (data.virtualCourseId || !canEdit) ? (
          <div className="space-y-5">
            {canEdit && data.virtualCourseId ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <form
                  onSubmit={handleCreateExam}
                  className="space-y-2.5 rounded-[18px] border border-border bg-muted/45 p-4"
                >
                  <h3 className="text-xs font-semibold text-foreground">
                    Programar Examen en Línea
                  </h3>
                  <Input
                    value={examTitle}
                    onChange={(e) => setExamTitle(e.target.value)}
                    placeholder="Título del examen o quiz"
                    required
                    className="h-9 rounded-xl bg-card text-xs"
                  />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-muted-foreground">
                        Abre
                      </label>
                      <Input
                        type="datetime-local"
                        value={examOpensAt}
                        onChange={(e) => setExamOpensAt(e.target.value)}
                        required
                        className="h-9 rounded-xl bg-card text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-muted-foreground">
                        Cierra
                      </label>
                      <Input
                        type="datetime-local"
                        value={examClosesAt}
                        onChange={(e) => setExamClosesAt(e.target.value)}
                        required
                        className="h-9 rounded-xl bg-card text-xs"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="number"
                      min={5}
                      max={240}
                      value={examDuration}
                      onChange={(e) => setExamDuration(e.target.value)}
                      placeholder="Minutos (45)"
                      className="h-9 rounded-xl bg-card text-xs tabular-nums"
                    />
                    <Input
                      type="number"
                      min={1}
                      max={5}
                      value={examMaxAttempts}
                      onChange={(e) => setExamMaxAttempts(e.target.value)}
                      placeholder="Intentos (1)"
                      className="h-9 rounded-xl bg-card text-xs tabular-nums"
                    />
                  </div>
                  <select
                    value={examSyncItemId}
                    onChange={(e) => setExamSyncItemId(e.target.value)}
                    aria-label="Sincronizar calificación con evaluación oficial"
                    className="siga-focus h-9 w-full rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
                  >
                    <option value="">
                      Sincronizar nota con planilla oficial (opcional)
                    </option>
                    {data.evaluationItems.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title} ({ev.momentoName} · {ev.weightPercent}%)
                      </option>
                    ))}
                  </select>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={busyKey === "create-exam"}
                    className="siga-primary h-9 w-full rounded-full border-0 text-xs font-semibold"
                  >
                    Crear Examen
                  </Button>
                </form>

                <div className="space-y-3 rounded-[18px] border border-border bg-muted/45 p-4">
                  <h3 className="text-xs font-semibold text-foreground">
                    Banco de Preguntas del Examen
                  </h3>
                  <select
                    value={questionExamId || data.exams[0]?.id || ""}
                    onChange={(e) => setQuestionExamId(e.target.value)}
                    aria-label="Examen seleccionado"
                    className="siga-focus h-9 w-full rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
                  >
                    {data.exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title} ({ex.questions.length} preguntas)
                      </option>
                    ))}
                  </select>

                  {/* Asistente IA para generar preguntas */}
                  <div className="flex gap-2">
                    <Input
                      value={aiTopic}
                      onChange={(e) => setAiTopic(e.target.value)}
                      placeholder="Tema para generar 3 preguntas con IA..."
                      className="h-9 rounded-xl bg-card text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={
                        busyKey === "ai-questions" || data.exams.length === 0
                      }
                      onClick={handleGenerateAiQuestions}
                      className="h-9 shrink-0 rounded-full text-xs"
                    >
                      <Sparkles className="mr-1.5 size-3.5 text-[var(--fy-text)]" aria-hidden="true" />
                      {busyKey === "ai-questions" ? "Creando..." : "IA"}
                    </Button>
                  </div>

                  {/* Formulario manual de pregunta */}
                  <form onSubmit={handleAddManualQuestion} className="space-y-2 border-t border-border pt-2">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={qType}
                        onChange={(e) => setQType(e.target.value as ExamQuestionType)}
                        aria-label="Tipo de pregunta"
                        className="siga-focus h-8 rounded-xl border border-border bg-card px-2 text-xs text-foreground"
                      >
                        {(Object.keys(QUESTION_TYPE_LABELS) as ExamQuestionType[]).map(
                          (k) => (
                            <option key={k} value={k}>
                              {QUESTION_TYPE_LABELS[k]}
                            </option>
                          )
                        )}
                      </select>
                      <Input
                        type="number"
                        step="0.5"
                        min={0.5}
                        max={20}
                        value={qPoints}
                        onChange={(e) => setQPoints(e.target.value)}
                        placeholder="Puntos"
                        className="h-8 rounded-xl bg-card text-xs tabular-nums"
                      />
                    </div>
                    <Input
                      value={qPrompt}
                      onChange={(e) => setQPrompt(e.target.value)}
                      placeholder="Enunciado de la pregunta..."
                      required
                      className="h-8 rounded-xl bg-card text-xs"
                    />
                    {qType !== "true_false" ? (
                      <Textarea
                        rows={3}
                        value={qOptionsText}
                        onChange={(e) => setQOptionsText(e.target.value)}
                        placeholder="Una opción por línea (índice 0, 1, 2...)"
                        className="rounded-xl bg-card text-xs"
                      />
                    ) : null}
                    <div className="flex items-center gap-2">
                      <Input
                        value={qCorrectIdx}
                        onChange={(e) => setQCorrectIdx(e.target.value)}
                        placeholder={
                          qType === "multiple_choice"
                            ? "Índices correctos (ej: 0,2)"
                            : "Índice correcto (0 = primera)"
                        }
                        className="h-8 rounded-xl bg-card text-xs"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={
                          busyKey === "add-question" || data.exams.length === 0
                        }
                        className="siga-primary h-8 shrink-0 rounded-full border-0 px-4 text-xs"
                      >
                        Añadir
                      </Button>
                    </div>
                  </form>
                </div>
              </div>
            ) : null}

            {/* Examen en curso del Estudiante */}
            {activeExam ? (
              <div className="space-y-4 rounded-[18px] border-2 border-[var(--fy-text)] bg-muted/45 p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-foreground">
                    {activeExam.examTitle}
                  </h3>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveExam(null)}
                    className="rounded-full text-xs"
                  >
                    Cancelar
                  </Button>
                </div>

                {activeExam.questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="space-y-2 rounded-xl border border-border bg-card p-3.5"
                  >
                    <p className="text-xs font-semibold text-foreground sm:text-sm">
                      {idx + 1}. {q.prompt}{" "}
                      <span className="text-[11px] font-normal text-muted-foreground tabular-nums">
                        ({q.points} pts)
                      </span>
                    </p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, optIdx) => {
                        const current = activeExam.answers[q.id];
                        const isChecked = Array.isArray(current)
                          ? current.includes(optIdx)
                          : current === optIdx;
                        return (
                          <label
                            key={optIdx}
                            className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs hover:bg-muted/60"
                          >
                            <input
                              type={
                                q.questionType === "multiple_choice"
                                  ? "checkbox"
                                  : "radio"
                              }
                              name={`exam-q-${q.id}`}
                              checked={isChecked}
                              onChange={() => {
                                setActiveExam((prev) => {
                                  if (!prev) return null;
                                  if (q.questionType === "multiple_choice") {
                                    const arr = Array.isArray(prev.answers[q.id])
                                      ? [...(prev.answers[q.id] as number[])]
                                      : [];
                                    const nextArr = arr.includes(optIdx)
                                      ? arr.filter((x) => x !== optIdx)
                                      : [...arr, optIdx].sort((a, b) => a - b);
                                    return {
                                      ...prev,
                                      answers: { ...prev.answers, [q.id]: nextArr },
                                    };
                                  }
                                  return {
                                    ...prev,
                                    answers: { ...prev.answers, [q.id]: optIdx },
                                  };
                                });
                              }}
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <Button
                  type="button"
                  disabled={busyKey === "submit-exam"}
                  onClick={handleSubmitStudentExam}
                  className="siga-primary rounded-full border-0 px-6 text-xs font-semibold"
                >
                  <ClipboardCheck className="mr-1.5 size-4" aria-hidden="true" />
                  Finalizar y Enviar Respuestas
                </Button>
              </div>
            ) : null}

            {/* Lista de exámenes */}
            {data.exams.length === 0 ? (
              <Empty className="rounded-[16px] border border-dashed border-border bg-muted/35 py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ListChecks aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle className="text-sm">
                    No hay exámenes programados todavía
                  </EmptyTitle>
                  <EmptyDescription className="text-xs">
                    Los cuestionarios autocalificados aparecerán aquí cuando se
                    habiliten.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="space-y-4">
                {data.exams.map((ex) => {
                  const isOpen = ex.isCurrentlyOpen;
                  const canTake =
                    !isStaff && isOpen && ex.myAttemptsCount < ex.maxAttempts;

                  return (
                    <article
                      key={ex.id}
                      className="rounded-[18px] border border-border bg-muted/35 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-foreground">
                              {ex.title}
                            </h3>
                            <Badge
                              variant={isOpen ? "default" : "outline"}
                              className="rounded-full text-[10px]"
                            >
                              {isOpen ? "Ventana Activa" : "Programado / Cerrado"}
                            </Badge>
                          </div>
                          <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                            {formatDateTimeShort(ex.opensAt)} —{" "}
                            {formatDateTimeShort(ex.closesAt)} · {ex.durationMinutes}{" "}
                            min · Máx. {ex.maxAttempts} intento(s)
                          </p>
                        </div>

                        {canEdit ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              runLocked(`del-ex-${ex.id}`, async () => {
                                const res = await deleteOnlineExamAction({
                                  id: ex.id,
                                  courseSlug,
                                });
                                if (res.ok) {
                                  toast.success("Examen eliminado.");
                                  router.refresh();
                                } else {
                                  toast.error(res.error);
                                }
                              })
                            }
                            className="h-7 rounded-full px-2 text-destructive hover:bg-destructive/10"
                            aria-label="Eliminar examen"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </Button>
                        ) : canTake ? (
                          <Button
                            type="button"
                            size="sm"
                            disabled={busyKey === `start-exam-${ex.id}`}
                            onClick={() => handleStartStudentExam(ex.id, ex.title)}
                            className="siga-primary h-8 rounded-full border-0 px-4 text-xs font-semibold"
                          >
                            Iniciar Examen
                          </Button>
                        ) : !isStaff ? (
                          <Badge variant="secondary" className="rounded-full text-xs tabular-nums">
                            Intentos: {ex.myAttemptsCount}/{ex.maxAttempts}
                            {ex.myBestScore !== null
                              ? ` · Mejor: ${ex.myBestScore.toFixed(1)}/20`
                              : ""}
                          </Badge>
                        ) : null}
                      </div>

                      {isStaff && ex.questions.length > 0 ? (
                        <div className="mt-3 space-y-1.5 border-t border-border pt-3">
                          <span className="text-[11px] font-semibold text-muted-foreground">
                            Preguntas configuradas ({ex.questions.length}):
                          </span>
                          {ex.questions.map((q, i) => (
                            <div
                              key={q.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-medium text-foreground">
                                  {i + 1}. {q.prompt}
                                </p>
                                <p className="text-[10px] text-muted-foreground">
                                  {QUESTION_TYPE_LABELS[q.questionType]} · {q.points} pts
                                  {q.generatedByAi ? " · Sugerida por IA" : ""}
                                </p>
                              </div>
                              {canEdit ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    runLocked(`del-q-${q.id}`, async () => {
                                      const res = await deleteExamQuestionAction({
                                        id: q.id,
                                        courseSlug,
                                      });
                                      if (res.ok) {
                                        toast.success("Pregunta eliminada.");
                                        router.refresh();
                                      } else {
                                        toast.error(res.error);
                                      }
                                    })
                                  }
                                  className="h-7 rounded-full px-1.5 text-destructive hover:bg-destructive/10"
                                  aria-label="Eliminar pregunta"
                                >
                                  <Trash2 className="size-3" aria-hidden="true" />
                                </Button>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      ) : null}

                      {isStaff && ex.attemptsSummary.length > 0 ? (
                        <div className="mt-3 border-t border-border pt-3">
                          <span className="text-[11px] font-semibold text-muted-foreground">
                            Intentos enviados ({ex.attemptsSummary.length}):
                          </span>
                          <div className="mt-1.5 flex flex-wrap gap-2">
                            {ex.attemptsSummary.slice(0, 12).map((att) => (
                              <Badge
                                key={att.id}
                                variant="outline"
                                className="rounded-full bg-card text-[11px] tabular-nums"
                              >
                                {att.studentName} (#{att.attemptNumber}):{" "}
                                {att.computedScore !== null
                                  ? `${att.computedScore.toFixed(1)}/20`
                                  : "En curso"}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {/* PESTAÑA 4: CONFIGURACIÓN DEL CURSO */}
        {activeTab === "settings" && canEdit ? (
          <div className="space-y-4 rounded-[18px] border border-border bg-muted/45 p-5">
            <h3 className="text-sm font-semibold text-foreground">
              Configuración General del Aula Virtual
            </h3>

            <div>
              <label
                htmlFor="course-welcome-msg"
                className="mb-1.5 block text-xs font-medium text-foreground"
              >
                Mensaje de bienvenida y orientaciones del curso
              </label>
              <Textarea
                id="course-welcome-msg"
                rows={4}
                value={welcomeMessage}
                onChange={(e) => setWelcomeMessage(e.target.value)}
                className="rounded-xl bg-card text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-card p-3 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={aiTutorEnabled}
                  onChange={(e) => setAiTutorEnabled(e.target.checked)}
                />
                <span>Habilitar Tutor Socrático IA para este curso</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-card p-3 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                />
                <span>Curso publicado y visible a estudiantes</span>
              </label>
            </div>

            <div className="flex justify-end">
              <Button
                type="button"
                disabled={busyKey === "save-course"}
                onClick={() => handleSaveCourseSettings()}
                className="siga-primary rounded-full border-0 px-5 text-xs font-semibold"
              >
                {busyKey === "save-course" ? "Guardando..." : "Guardar Cambios"}
              </Button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
