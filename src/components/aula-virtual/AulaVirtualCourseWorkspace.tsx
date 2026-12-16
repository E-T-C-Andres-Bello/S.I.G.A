"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  GraduationCap,
  Layers,
  Link2,
  ListChecks,
  Pencil,
  Plus,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Video,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  CourseExamRunner,
  type ActiveExamState,
} from "@/components/aula-virtual/CourseExamRunner";
import { CourseForumDrawer } from "@/components/aula-virtual/CourseForumDrawer";
import { CourseGradesTab } from "@/components/aula-virtual/CourseGradesTab";
import { CourseHomeHeaderCard } from "@/components/aula-virtual/CourseHomeHeaderCard";
import { CourseParticipantsTab } from "@/components/aula-virtual/CourseParticipantsTab";
import { CourseTopicContentView } from "@/components/aula-virtual/CourseTopicContentView";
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
  createCourseModuleAction,
  createOnlineExamAction,
  deleteAssignmentAction,
  deleteExamQuestionAction,
  deleteOnlineExamAction,
  gradeAssignmentSubmissionAction,
  initializeCourseTemplateAction,
  reorderCourseModulesAction,
  startStudentExamAction,
  submitStudentAssignmentAction,
  submitStudentExamAction,
  updateAssignmentAction,
  updateExamQuestionAction,
  updateOnlineExamAction,
  upsertVirtualCourseAction,
} from "@/features/aula-virtual/teacher-course-actions";
import {
  QUESTION_TYPE_LABELS,
  type AulaVirtualCourseWorkspaceData,
  type CourseAssignmentDto,
  type CourseExamQuestionTeacherDto,
  type CourseForumDto,
  type CourseLiveLinkDto,
  type CourseOnlineExamDto,
  type ExamQuestionType,
} from "@/features/aula-virtual/teacher-course-types";
import { cn } from "@/lib/utils";

type CourseMainTab =
  | "course"
  | "participants"
  | "grades"
  | "evaluations"
  | "settings";

type EvalSubTab = "assignments" | "exams";

interface AulaVirtualCourseWorkspaceProps {
  data: AulaVirtualCourseWorkspaceData;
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

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

function toSafeHref(raw: string | null): string | null {
  if (!raw) return null;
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

  const [mainTab, setMainTab] = useState<CourseMainTab>("course");
  const [evalSubTab, setEvalSubTab] = useState<EvalSubTab>("assignments");
  const [editMode, setEditMode] = useState<boolean>(canEdit);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Pestaña de tema seleccionada dentro de "Curso"
  const [selectedModuleId, setSelectedModuleId] = useState<string>(
    () => data.modules[0]?.id ?? ""
  );
  const [newTopicTitle, setNewTopicTitle] = useState("");
  const [showNewTopicInput, setShowNewTopicInput] = useState(false);

  // Foro abierto
  const [activeForum, setActiveForum] = useState<CourseForumDto | null>(null);

  // Configuración completa del curso
  const [welcomeMessage, setWelcomeMessage] = useState(data.welcomeMessage);
  const [aiTutorEnabled, setAiTutorEnabled] = useState(data.aiTutorEnabled);
  const [isPublished, setIsPublished] = useState(data.isPublished);
  const [bannerUrl, setBannerUrl] = useState(data.bannerUrl ?? "");
  const [accentColor, setAccentColor] = useState(data.accentColor ?? "");
  const [coursePurpose, setCoursePurpose] = useState(data.coursePurpose ?? "");
  const [curricularCompetency, setCurricularCompetency] = useState(
    data.curricularCompetency ?? ""
  );
  const [professionalCompetency, setProfessionalCompetency] = useState(
    data.professionalCompetency ?? ""
  );
  const [facilitatorBio, setFacilitatorBio] = useState(
    data.facilitatorBio ?? ""
  );
  const [facilitatorEmail, setFacilitatorEmail] = useState(
    data.facilitatorEmail ?? ""
  );
  const [facilitatorContactUrl, setFacilitatorContactUrl] = useState(
    data.facilitatorContactUrl ?? ""
  );
  const [scheduleNotes, setScheduleNotes] = useState(data.scheduleNotes ?? "");
  const [liveLinks, setLiveLinks] = useState<CourseLiveLinkDto[]>(
    data.liveLinks
  );
  const [uploadingBanner, setUploadingBanner] = useState(false);

  // Nuevo enlace de clase en vivo en Configuración
  const [newLiveTitle, setNewLiveTitle] = useState("");
  const [newLivePlatform, setNewLivePlatform] =
    useState<CourseLiveLinkDto["platform"]>("google_meet");
  const [newLiveUrl, setNewLiveUrl] = useState("");
  const [newLiveSchedule, setNewLiveSchedule] = useState("");
  const [newLiveSectionHint, setNewLiveSectionHint] = useState("");

  // Tareas (crear / editar)
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(
    null
  );
  const [asgModuleId, setAsgModuleId] = useState<string>(
    data.modules.find((m) => !m.isHomeTab)?.id ?? data.modules[0]?.id ?? ""
  );
  const [asgTitle, setAsgTitle] = useState("");
  const [asgInstructions, setAsgInstructions] = useState("");
  const [asgDueAt, setAsgDueAt] = useState("");
  const [asgAllowLate, setAsgAllowLate] = useState(true);
  const [asgEvalItemId, setAsgEvalItemId] = useState("");
  const [asgSectionGroup, setAsgSectionGroup] = useState("");
  const [rubricItems, setRubricItems] = useState<
    Array<{ criteria: string; maxPoints: number }>
  >([
    { criteria: "Dominio conceptual y precisión técnica", maxPoints: 10 },
    { criteria: "Presentación, orden y puntualidad", maxPoints: 10 },
  ]);

  // Entrega estudiantil (texto, enlace o archivo subido)
  const [studentDrafts, setStudentDrafts] = useState<
    Record<
      string,
      {
        text: string;
        fileUrl: string;
        fileStorageKey?: string | null;
        fileName?: string | null;
        fileMimeType?: string | null;
        fileSizeBytes?: number | null;
      }
    >
  >({});
  const [uploadingSubFor, setUploadingSubFor] = useState<string | null>(null);

  // Calificación docente + desglose por criterios de rúbrica
  const [gradeDrafts, setGradeDrafts] = useState<
    Record<
      string,
      {
        score: string;
        literal: string;
        feedback: string;
        criteriaScores: Record<number, string>;
      }
    >
  >({});

  // Exámenes (crear / editar)
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [examModuleId, setExamModuleId] = useState<string>("");
  const [examTitle, setExamTitle] = useState("");
  const [examOpensAt, setExamOpensAt] = useState("");
  const [examClosesAt, setExamClosesAt] = useState("");
  const [examDuration, setExamDuration] = useState("45");
  const [examMaxAttempts, setExamMaxAttempts] = useState("1");
  const [examSyncItemId, setExamSyncItemId] = useState("");

  // Preguntas de examen (crear / editar)
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(
    null
  );
  const [qExamId, setQExamId] = useState<string>(data.exams[0]?.id ?? "");
  const [qType, setQType] = useState<ExamQuestionType>("single_choice");
  const [qPrompt, setQPrompt] = useState("");
  const [qOptionsText, setQOptionsText] = useState(
    "Opción A\nOpción B\nOpción C\nOpción D"
  );
  const [qCorrectIdx, setQCorrectIdx] = useState("0");
  const [qPoints, setQPoints] = useState("2");

  // Generador IA para exámenes
  const [aiExamTopic, setAiExamTopic] = useState("");
  const [aiQuestionCount, setAiQuestionCount] = useState("3");

  // Examen activo del estudiante
  const [activeExam, setActiveExam] = useState<ActiveExamState | null>(null);

  const allAssignments = data.modules.flatMap((m) =>
    m.assignments.map((a) => ({ ...a, moduleTitle: m.title }))
  );

  const activeModule =
    data.modules.find((m) => m.id === selectedModuleId) ??
    data.modules[0] ??
    null;

  const nonHomeModules = data.modules.filter((m) => !m.isHomeTab);
  const activeNonHomeIdx = activeModule
    ? nonHomeModules.findIndex((m) => m.id === activeModule.id)
    : -1;

  const totalTrackableItems =
    data.modules.reduce(
      (acc, m) =>
        acc +
        m.materials.filter((mat) => mat.materialType !== "label").length +
        m.assignments.length,
      0
    ) +
    data.exams.length +
    data.forums.length;

  const pageGuideSources = data.modules.flatMap((m) =>
    m.materials
      .filter((mat) => Boolean(mat.contentMarkdown || mat.description))
      .map((mat) => ({
        id: mat.id,
        label: `${m.title} · ${mat.title}`,
        excerpt: (mat.contentMarkdown ?? mat.description ?? "").slice(0, 360),
      }))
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

  async function handleSaveCourseSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!data.teacherAssignmentId) return;

    await runLocked("save-course", async () => {
      const res = await upsertVirtualCourseAction({
        teacherAssignmentId: data.teacherAssignmentId as string,
        welcomeMessage,
        aiTutorEnabled,
        isPublished,
        courseSlug: data.subjectCode,
        bannerUrl: bannerUrl.trim() || null,
        accentColor: accentColor.trim() || null,
        coursePurpose: coursePurpose.trim() || null,
        curricularCompetency: curricularCompetency.trim() || null,
        professionalCompetency: professionalCompetency.trim() || null,
        facilitatorBio: facilitatorBio.trim() || null,
        facilitatorEmail: facilitatorEmail.trim() || null,
        facilitatorContactUrl: facilitatorContactUrl.trim() || null,
        scheduleNotes: scheduleNotes.trim() || null,
        liveLinks,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Curso actualizado.");
      router.refresh();
    });
  }

  async function handleQuickActivateCourse() {
    if (!data.teacherAssignmentId) return;
    await runLocked("quick-activate", async () => {
      const res = await upsertVirtualCourseAction({
        teacherAssignmentId: data.teacherAssignmentId as string,
        welcomeMessage,
        aiTutorEnabled: true,
        isPublished: true,
        courseSlug: data.subjectCode,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Aula activada. Ya puedes aplicar la estructura inicial.");
      router.refresh();
    });
  }

  async function handleInitializeTemplate() {
    if (!data.virtualCourseId) return;
    await runLocked("init-template", async () => {
      const res = await initializeCourseTemplateAction({
        virtualCourseId: data.virtualCourseId as string,
        courseSlug: data.subjectCode,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Estructura inicial creada.");
      router.refresh();
    });
  }

  async function handleUploadBanner(file: File) {
    if (!data.virtualCourseId) {
      toast.error("Activa primero el curso antes de subir la portada.");
      return;
    }
    setUploadingBanner(true);
    try {
      const fd = new FormData();
      fd.append("scope", "banner");
      fd.append("courseId", data.virtualCourseId);
      fd.append("file", file);

      const res = await fetch("/api/aula-virtual/files", {
        method: "POST",
        body: fd,
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        message?: string;
        publicUrl?: string;
      };
      if (!res.ok || !payload.ok || !payload.publicUrl) {
        toast.error(payload.message ?? "No se pudo subir la portada.");
        return;
      }
      setBannerUrl(payload.publicUrl);
      toast.success("Portada cargada. Pulsa Guardar Configuración para aplicarla.");
    } catch {
      toast.error("Error de red al subir la portada.");
    } finally {
      setUploadingBanner(false);
    }
  }

  function handleAddLiveLink() {
    const t = newLiveTitle.trim();
    const u = newLiveUrl.trim();
    if (t.length < 2 || !/^https?:\/\//i.test(u)) {
      toast.error("Ingresa un título y un enlace válido (https://...).");
      return;
    }
    setLiveLinks((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        title: t,
        platform: newLivePlatform,
        url: u,
        scheduleLabel: newLiveSchedule.trim(),
        sectionHint: newLiveSectionHint.trim(),
      },
    ]);
    setNewLiveTitle("");
    setNewLiveUrl("");
    setNewLiveSchedule("");
    setNewLiveSectionHint("");
  }

  async function handleCreateTopicTab(e: React.FormEvent) {
    e.preventDefault();
    if (!data.virtualCourseId || newTopicTitle.trim().length < 2) return;
    await runLocked("create-topic", async () => {
      const res = await createCourseModuleAction({
        virtualCourseId: data.virtualCourseId as string,
        title: newTopicTitle.trim(),
        sortOrder: data.modules.length + 1,
        isVisible: true,
        isHomeTab: false,
        courseSlug: data.subjectCode,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setNewTopicTitle("");
      setShowNewTopicInput(false);
      setSelectedModuleId(res.data.id);
      toast.success(res.message ?? "Tema creado.");
      router.refresh();
    });
  }

  async function handleMoveModule(direction: "left" | "right") {
    if (!data.virtualCourseId || activeNonHomeIdx < 0) return;
    const targetIdx =
      direction === "left" ? activeNonHomeIdx - 1 : activeNonHomeIdx + 1;
    if (targetIdx < 0 || targetIdx >= nonHomeModules.length) return;

    const reordered = [...nonHomeModules];
    const [moved] = reordered.splice(activeNonHomeIdx, 1);
    reordered.splice(targetIdx, 0, moved);

    const homeIds = data.modules.filter((m) => m.isHomeTab).map((m) => m.id);
    const orderedIds = [...homeIds, ...reordered.map((m) => m.id)];

    await runLocked("reorder-mods", async () => {
      const res = await reorderCourseModulesAction({
        virtualCourseId: data.virtualCourseId as string,
        orderedModuleIds: orderedIds,
        courseSlug: data.subjectCode,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Orden actualizado.");
      router.refresh();
    });
  }

  async function handleGenerateAiRubric() {
    if (!asgTitle.trim()) {
      toast.error("Escribe primero el título de la tarea.");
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
      const payload = (await res.json()) as {
        rubricItems?: Array<{ criteria: string; maxPoints: number }>;
        error?: string;
      };
      if (!res.ok || !payload.rubricItems) {
        toast.error(payload.error ?? "No se pudo generar la rúbrica.");
        return;
      }
      setRubricItems(payload.rubricItems);
      toast.success("Rúbrica ponderada sobre 20 pts sugerida.");
    });
  }

  function resetAssignmentForm() {
    setEditingAssignmentId(null);
    setAsgTitle("");
    setAsgInstructions("");
    setAsgDueAt("");
    setAsgAllowLate(true);
    setAsgEvalItemId("");
    setAsgSectionGroup("");
    setRubricItems([
      { criteria: "Dominio conceptual y precisión técnica", maxPoints: 10 },
      { criteria: "Presentación, orden y puntualidad", maxPoints: 10 },
    ]);
  }

  function startEditAssignment(asg: CourseAssignmentDto) {
    setEditingAssignmentId(asg.id);
    setAsgModuleId(asg.courseModuleId);
    setAsgTitle(asg.title);
    setAsgInstructions(asg.instructions);
    setAsgDueAt(toDatetimeLocalValue(asg.dueAt));
    setAsgAllowLate(asg.allowLate);
    setAsgEvalItemId(asg.linkedEvaluationItemId ?? "");
    setAsgSectionGroup(asg.sectionGroup ?? "");
    setRubricItems(
      asg.rubricItems.length > 0
        ? asg.rubricItems
        : [{ criteria: "Desempeño general", maxPoints: 20 }]
    );
  }

  async function handleSaveAssignment(e: React.FormEvent) {
    e.preventDefault();
    const targetMod =
      asgModuleId ||
      data.modules.find((m) => !m.isHomeTab)?.id ||
      data.modules[0]?.id;
    if (!targetMod) {
      toast.error("Crea primero un tema en el curso.");
      return;
    }

    await runLocked("save-asg", async () => {
      if (editingAssignmentId) {
        const res = await updateAssignmentAction({
          assignmentId: editingAssignmentId,
          title: asgTitle,
          instructions: asgInstructions,
          dueAt: asgDueAt || null,
          allowLate: asgAllowLate,
          sectionGroup: asgSectionGroup || null,
          sortOrder: 0,
          isVisible: true,
          rubricItems,
          evaluationItemId: asgEvalItemId || null,
          courseSlug: data.subjectCode,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(res.message ?? "Tarea actualizada.");
      } else {
        const res = await createAssignmentAction({
          courseModuleId: targetMod,
          title: asgTitle,
          instructions: asgInstructions,
          dueAt: asgDueAt || null,
          allowLate: asgAllowLate,
          sectionGroup: asgSectionGroup || null,
          sortOrder: 0,
          isVisible: true,
          rubricItems,
          evaluationItemId: asgEvalItemId || null,
          courseSlug: data.subjectCode,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(res.message ?? "Tarea creada.");
      }
      resetAssignmentForm();
      router.refresh();
    });
  }

  async function handleUploadStudentSubmissionFile(
    assignmentId: string,
    file: File
  ) {
    setUploadingSubFor(assignmentId);
    try {
      const fd = new FormData();
      fd.append("scope", "submission");
      fd.append("assignmentId", assignmentId);
      fd.append("file", file);

      const res = await fetch("/api/aula-virtual/files", {
        method: "POST",
        body: fd,
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        message?: string;
        storageKey?: string;
        fileName?: string;
        mimeType?: string;
        sizeBytes?: number;
      };
      if (!res.ok || !payload.ok || !payload.storageKey) {
        toast.error(payload.message ?? "No se pudo subir el archivo.");
        return;
      }
      setStudentDrafts((prev) => {
        const cur = prev[assignmentId] ?? { text: "", fileUrl: "" };
        return {
          ...prev,
          [assignmentId]: {
            ...cur,
            fileStorageKey: payload.storageKey ?? null,
            fileName: payload.fileName ?? file.name,
            fileMimeType: payload.mimeType ?? file.type,
            fileSizeBytes: payload.sizeBytes ?? file.size,
          },
        };
      });
      toast.success("Archivo adjuntado a tu borrador de entrega.");
    } catch {
      toast.error("Error de red al subir tu archivo.");
    } finally {
      setUploadingSubFor(null);
    }
  }

  async function handleSubmitStudentAssignment(assignmentId: string) {
    const draft = studentDrafts[assignmentId] ?? { text: "", fileUrl: "" };
    await runLocked(`sub-asg-${assignmentId}`, async () => {
      const res = await submitStudentAssignmentAction({
        assignmentId,
        textAnswer: draft.text || null,
        filePath: draft.fileUrl || null,
        fileStorageKey: draft.fileStorageKey ?? null,
        fileName: draft.fileName ?? null,
        fileMimeType: draft.fileMimeType ?? null,
        fileSizeBytes: draft.fileSizeBytes ?? null,
        courseSlug: data.subjectCode,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Entrega registrada.");
      router.refresh();
    });
  }

  async function handleGradeSubmission(
    submissionId: string,
    enrollmentId: string,
    linkedEvalItemId: string | null,
    currentFeedback: string | null,
    currentScore: number | null,
    currentLiteral: string | null
  ) {
    const draft = gradeDrafts[submissionId] ?? {
      score: currentScore !== null ? String(currentScore) : "",
      literal: currentLiteral ?? "",
      feedback: currentFeedback ?? "",
      criteriaScores: {},
    };
    const numericVal =
      draft.score.trim() !== "" ? Number(draft.score.trim()) : null;
    if (
      numericVal !== null &&
      (Number.isNaN(numericVal) || numericVal < 0 || numericVal > 20)
    ) {
      toast.error("La nota numérica debe estar entre 0 y 20 puntos.");
      return;
    }

    await runLocked(`grade-${submissionId}`, async () => {
      const res = await gradeAssignmentSubmissionAction({
        submissionId,
        enrollmentId,
        teacherFeedback: draft.feedback || null,
        evaluationItemId: linkedEvalItemId,
        numericScore: data.gradingScale === "NUMERIC_1_20" ? numericVal : null,
        literalGrade:
          data.gradingScale === "LITERAL_A_E" && draft.literal
            ? (draft.literal as "A" | "B" | "C" | "D" | "E")
            : null,
        courseSlug: data.subjectCode,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Calificación registrada.");
      router.refresh();
    });
  }

  async function handleAiPreEvaluate(submissionId: string) {
    await runLocked(`ai-preeval-${submissionId}`, async () => {
      const res = await fetch("/api/ai/docente/evaluacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "pre_evaluate", submissionId }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(payload.error ?? "No se pudo ejecutar la pre-evaluación.");
        return;
      }
      toast.success("Pre-evaluación IA y verificación de similitud completadas.");
      router.refresh();
    });
  }

  function resetExamForm() {
    setEditingExamId(null);
    setExamModuleId("");
    setExamTitle("");
    setExamOpensAt("");
    setExamClosesAt("");
    setExamDuration("45");
    setExamMaxAttempts("1");
    setExamSyncItemId("");
  }

  function startEditExam(ex: CourseOnlineExamDto) {
    setEditingExamId(ex.id);
    setExamModuleId(ex.courseModuleId ?? "");
    setExamTitle(ex.title);
    setExamOpensAt(toDatetimeLocalValue(ex.opensAt));
    setExamClosesAt(toDatetimeLocalValue(ex.closesAt));
    setExamDuration(String(ex.durationMinutes));
    setExamMaxAttempts(String(ex.maxAttempts));
    setExamSyncItemId(ex.syncToEvaluationItemId ?? "");
  }

  async function handleSaveExam(e: React.FormEvent) {
    e.preventDefault();
    if (!data.virtualCourseId) return;
    await runLocked("save-exam", async () => {
      if (editingExamId) {
        const res = await updateOnlineExamAction({
          onlineExamId: editingExamId,
          courseModuleId: examModuleId || null,
          sectionGroup: null,
          sortOrder: 0,
          title: examTitle,
          opensAt: examOpensAt,
          closesAt: examClosesAt,
          durationMinutes: Number(examDuration) || 45,
          maxAttempts: Number(examMaxAttempts) || 1,
          syncToEvaluationItemId: examSyncItemId || null,
          courseSlug: data.subjectCode,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(res.message ?? "Examen actualizado.");
      } else {
        const res = await createOnlineExamAction({
          virtualCourseId: data.virtualCourseId as string,
          courseModuleId: examModuleId || null,
          sectionGroup: null,
          sortOrder: 0,
          title: examTitle,
          opensAt: examOpensAt,
          closesAt: examClosesAt,
          durationMinutes: Number(examDuration) || 45,
          maxAttempts: Number(examMaxAttempts) || 1,
          syncToEvaluationItemId: examSyncItemId || null,
          courseSlug: data.subjectCode,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        setQExamId(res.data.id);
        toast.success(res.message ?? "Examen creado.");
      }
      resetExamForm();
      router.refresh();
    });
  }

  function resetQuestionForm() {
    setEditingQuestionId(null);
    setQPrompt("");
    setQOptionsText("Opción A\nOpción B\nOpción C\nOpción D");
    setQCorrectIdx("0");
    setQPoints("2");
  }

  function startEditQuestion(
    examId: string,
    q: CourseExamQuestionTeacherDto
  ) {
    setQExamId(examId);
    setEditingQuestionId(q.id);
    setQType(q.questionType);
    setQPrompt(q.prompt);
    setQOptionsText(q.options.join("\n"));
    setQCorrectIdx(
      Array.isArray(q.correctAnswer)
        ? q.correctAnswer.join(",")
        : String(q.correctAnswer)
    );
    setQPoints(String(q.points));
  }

  async function handleSaveQuestion(e: React.FormEvent) {
    e.preventDefault();
    const targetExam = qExamId || data.exams[0]?.id;
    if (!targetExam) return;

    const options =
      qType === "true_false"
        ? ["Verdadero", "Falso"]
        : qOptionsText
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean);

    const parsedCorrect =
      qType === "multiple_choice"
        ? qCorrectIdx
            .split(",")
            .map((n) => Number(n.trim()))
            .filter((n) => Number.isInteger(n) && n >= 0 && n < options.length)
        : Math.max(0, Math.min(options.length - 1, Number(qCorrectIdx) || 0));

    await runLocked("save-question", async () => {
      if (editingQuestionId) {
        const res = await updateExamQuestionAction({
          questionId: editingQuestionId,
          questionType: qType,
          prompt: qPrompt,
          options,
          correctAnswer: parsedCorrect,
          points: Number(qPoints) || 2,
          sortOrder: 0,
          courseSlug: data.subjectCode,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(res.message ?? "Pregunta actualizada.");
      } else {
        const res = await addExamQuestionAction({
          onlineExamId: targetExam,
          questionType: qType,
          prompt: qPrompt,
          options,
          correctAnswer: parsedCorrect,
          points: Number(qPoints) || 2,
          generatedByAi: false,
          sortOrder: 0,
          courseSlug: data.subjectCode,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(res.message ?? "Pregunta añadida.");
      }
      resetQuestionForm();
      router.refresh();
    });
  }

  async function handleAiGenerateQuestions() {
    const targetExam = qExamId || data.exams[0]?.id;
    if (!targetExam || aiExamTopic.trim().length < 3) {
      toast.error("Selecciona un examen y describe el tema o pega un fragmento de guía.");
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
          topic: aiExamTopic.trim(),
          questionCount: Number(aiQuestionCount) || 3,
        }),
      });
      const payload = (await res.json()) as {
        questions?: Array<{
          questionType: ExamQuestionType;
          prompt: string;
          options: string[];
          correctAnswer: number | number[];
          points: number;
        }>;
        error?: string;
      };
      if (!res.ok || !payload.questions) {
        toast.error(payload.error ?? "No se pudieron generar las preguntas.");
        return;
      }

      let saved = 0;
      for (const q of payload.questions) {
        const saveRes = await addExamQuestionAction({
          onlineExamId: targetExam,
          questionType: q.questionType,
          prompt: q.prompt,
          options: q.options,
          correctAnswer: q.correctAnswer,
          points: q.points,
          generatedByAi: true,
          sortOrder: saved,
          courseSlug: data.subjectCode,
        });
        if (saveRes.ok) saved += 1;
      }
      setAiExamTopic("");
      toast.success(`${saved} preguntas generadas con IA y añadidas al examen.`);
      router.refresh();
    });
  }

  async function handleStartExam(exam: CourseOnlineExamDto) {
    await runLocked(`start-exam-${exam.id}`, async () => {
      const res = await startStudentExamAction(exam.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (res.data.length === 0) {
        toast.error("Este examen aún no tiene preguntas cargadas.");
        return;
      }
      setActiveExam({
        examId: exam.id,
        examTitle: exam.title,
        durationMinutes: exam.durationMinutes,
        questions: res.data,
        answers: {},
      });
    });
  }

  async function handleSubmitStudentExam(autoSubmitted = false) {
    if (!activeExam) return;
    await runLocked("submit-exam", async () => {
      const res = await submitStudentExamAction({
        onlineExamId: activeExam.examId,
        answers: activeExam.answers,
        courseSlug: data.subjectCode,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setActiveExam(null);
      toast.success(
        autoSubmitted
          ? `Tiempo finalizado. ${res.message ?? "Examen enviado automáticamente."}`
          : (res.message ?? "Examen calificado.")
      );
      router.refresh();
    });
  }

  const tabs: Array<{
    id: CourseMainTab;
    label: string;
    icon: typeof BookOpen;
    count?: number;
  }> = [
    {
      id: "course",
      label: "Curso",
      icon: BookOpen,
      count: data.modules.length,
    },
    {
      id: "participants",
      label: "Participantes",
      icon: Users,
      count: data.participants.length,
    },
    {
      id: "grades",
      label: "Calificaciones",
      icon: GraduationCap,
    },
    {
      id: "evaluations",
      label: "Evaluaciones",
      icon: ListChecks,
      count: allAssignments.length + data.exams.length,
    },
  ];
  if (canEdit) {
    tabs.push({ id: "settings", label: "Configuración", icon: Settings });
  }

  return (
    <div className="space-y-5">
      {/* Selector de Sección para Docentes con varias secciones */}
      {isStaff && data.siblingSections.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-[20px] bg-card p-3.5 shadow-[var(--fy-shadow)]">
          <span className="px-2 text-xs font-semibold text-muted-foreground">
            Sección activa:
          </span>
          {data.siblingSections.map((sec) => {
            const isSelected =
              sec.teacherAssignmentId === data.teacherAssignmentId;
            return (
              <Link
                key={sec.teacherAssignmentId}
                href={`/aula-virtual/${encodeURIComponent(data.subjectCode)}?asignacion=${encodeURIComponent(sec.teacherAssignmentId)}`}
                className={cn(
                  "siga-focus inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                  isSelected
                    ? "siga-primary font-semibold"
                    : "border border-border bg-muted text-foreground hover:bg-card"
                )}
              >
                <span>{sec.sectionLabel}</span>
                {!sec.isPublished ? (
                  <span className="rounded-full bg-black/15 px-1.5 py-0.2 text-[10px]">
                    Borrador
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ) : null}

      {/* Barra superior estilo Moodle + Interruptor Modo Edición */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-card p-1 shadow-[var(--fy-shadow)]">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMainTab(tab.id)}
                className={cn(
                  "siga-focus inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                  mainTab === tab.id
                    ? "siga-primary font-semibold"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
                {typeof tab.count === "number" ? (
                  <span className="rounded-full bg-black/10 px-1.5 text-[10px] tabular-nums dark:bg-white/10">
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && data.virtualCourseId ? (
            <button
              type="button"
              role="switch"
              aria-checked={editMode}
              onClick={() => setEditMode((prev) => !prev)}
              className={cn(
                "siga-focus inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-xs font-semibold shadow-[var(--fy-shadow)] transition-colors",
                editMode
                  ? "border-[var(--fy-text)] bg-[var(--fy-soft)] text-[var(--fy-text)]"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              <span>Modo Edición: {editMode ? "Activo" : "Vista Estudiante"}</span>
            </button>
          ) : null}

          <Badge
            variant="outline"
            className="rounded-full bg-card px-3 py-1 text-[11px]"
          >
            {data.isPublished ? "Curso Publicado" : "Borrador"}
          </Badge>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: CURSO (PESTAÑAS DE TEMAS + INICIO + RECURSOS + FOROS)          */}
      {/* ===================================================================== */}
      {mainTab === "course" ? (
        !data.virtualCourseId ? (
          <section className="rounded-[20px] bg-card p-6 shadow-[var(--fy-shadow)]">
            <Empty className="rounded-[16px] border border-dashed border-border bg-muted/35 py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Layers aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle className="text-base">
                  {canEdit
                    ? "Activa el Aula Virtual de esta asignatura"
                    : "El docente aún no ha publicado este curso"}
                </EmptyTitle>
                <EmptyDescription className="max-w-md text-xs">
                  {canEdit
                    ? "Con un clic puedes habilitar el aula para tu sección y cargar la estructura inicial con pestaña Inicio, bloques curriculares y foros."
                    : "En cuanto el profesor publique el curso, verás aquí la presentación, clases en vivo, guías y foros."}
                </EmptyDescription>
              </EmptyHeader>
              {canEdit ? (
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Button
                    type="button"
                    disabled={busyKey === "quick-activate"}
                    onClick={handleQuickActivateCourse}
                    className="siga-primary rounded-full border-0 px-5 text-xs font-semibold"
                  >
                    <Sparkles className="mr-1.5 size-3.5" aria-hidden="true" />
                    Activar Aula Virtual ahora
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setMainTab("settings")}
                    className="rounded-full text-xs"
                  >
                    Configurar portada primero
                  </Button>
                </div>
              ) : null}
            </Empty>
          </section>
        ) : (
          <div className="space-y-4">
            {/* Sugerencia de 1 clic para aplicar plantilla inicial */}
            {canEdit && editMode && !data.templateInitialized ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[var(--fy-text)]/35 bg-[var(--fy-soft)]/50 p-4">
                <div>
                  <p className="text-xs font-semibold text-foreground sm:text-sm">
                    ¿Quieres iniciar con la estructura completa estilo campus?
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Crea automáticamente la pestaña <strong>Inicio</strong>{" "}
                    (Facilitador, Sinóptico, Cronograma, Cartelera Informativa,
                    Foro de Bienvenida, Foro de Dudas y Cafetín Virtual) más{" "}
                    <strong>Tema 1</strong>.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={busyKey === "init-template"}
                  onClick={handleInitializeTemplate}
                  className="siga-primary h-9 shrink-0 rounded-full border-0 px-4 text-xs font-semibold"
                >
                  <Wand2 className="mr-1.5 size-3.5" aria-hidden="true" />
                  Aplicar estructura inicial
                </Button>
              </div>
            ) : null}

            {/* Barra horizontal de pestañas de temas (Inicio, Tema 1, Tema 2...) */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] bg-card p-3 shadow-[var(--fy-shadow)]">
              <div className="flex flex-wrap items-center gap-1.5">
                {data.modules.map((mod) => {
                  const isActive = activeModule?.id === mod.id;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => setSelectedModuleId(mod.id)}
                      className={cn(
                        "siga-focus inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                        isActive
                          ? "siga-primary font-semibold"
                          : "border border-border bg-muted/60 text-foreground hover:bg-muted",
                        !mod.isVisible && "opacity-65"
                      )}
                    >
                      <span>{mod.title}</span>
                      {!mod.isVisible ? (
                        <span className="text-[10px]">(Oculto)</span>
                      ) : null}
                    </button>
                  );
                })}

                {canEdit && editMode ? (
                  showNewTopicInput ? (
                    <form
                      onSubmit={handleCreateTopicTab}
                      className="flex items-center gap-1.5"
                    >
                      <Input
                        value={newTopicTitle}
                        onChange={(e) => setNewTopicTitle(e.target.value)}
                        placeholder={`Tema ${nonHomeModules.length + 1}`}
                        required
                        minLength={2}
                        className="h-8 w-40 rounded-full bg-muted text-xs"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={busyKey === "create-topic"}
                        className="siga-primary h-8 rounded-full border-0 px-3 text-xs"
                      >
                        Crear
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setShowNewTopicInput(false)}
                        className="size-8 rounded-full p-0"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </Button>
                    </form>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setShowNewTopicInput(true)}
                      className="h-8 rounded-full border-dashed px-3 text-xs font-semibold"
                    >
                      <Plus className="mr-1 size-3.5" aria-hidden="true" />
                      Nuevo tema
                    </Button>
                  )
                ) : null}
              </div>
            </div>

            {/* Ficha y clases en vivo en Inicio (o cuando aún no hay temas) */}
            {!activeModule || activeModule.isHomeTab ? (
              <CourseHomeHeaderCard
                data={data}
                onOpenSettings={
                  canEdit ? () => setMainTab("settings") : undefined
                }
              />
            ) : null}

            {/* Contenido del tema seleccionado */}
            {activeModule ? (
              <CourseTopicContentView
                key={activeModule.id}
                courseData={data}
                activeModule={activeModule}
                moduleForums={data.forums.filter((f) =>
                  activeModule.isHomeTab
                    ? f.courseModuleId === activeModule.id ||
                      f.courseModuleId === null
                    : f.courseModuleId === activeModule.id
                )}
                moduleExams={data.exams.filter(
                  (ex) => ex.courseModuleId === activeModule.id
                )}
                editMode={editMode}
                canMoveLeft={!activeModule.isHomeTab && activeNonHomeIdx > 0}
                canMoveRight={
                  !activeModule.isHomeTab &&
                  activeNonHomeIdx >= 0 &&
                  activeNonHomeIdx < nonHomeModules.length - 1
                }
                onMoveModule={handleMoveModule}
                onAfterModuleDeleted={() =>
                  setSelectedModuleId(data.modules[0]?.id ?? "")
                }
                onOpenForum={(forum) => setActiveForum(forum)}
                onJumpToEvaluations={(sub) => {
                  setEvalSubTab(sub);
                  setMainTab("evaluations");
                }}
              />
            ) : (
              <section className="rounded-[20px] bg-card p-6 shadow-[var(--fy-shadow)]">
                <Empty className="rounded-[16px] border border-dashed border-border bg-muted/35 py-10">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <BookOpen aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle className="text-sm">
                      Aún no hay temas creados en este curso
                    </EmptyTitle>
                    <EmptyDescription className="text-xs">
                      {canEdit
                        ? "Pulsa «Aplicar estructura inicial» o «+ Nuevo tema» para comenzar a organizar tus clases."
                        : "Tu docente aún está organizando las secciones de este curso."}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </section>
            )}
          </div>
        )
      ) : null}

      {/* ===================================================================== */}
      {/* TAB 2: PARTICIPANTES                                                  */}
      {/* ===================================================================== */}
      {mainTab === "participants" ? (
        <CourseParticipantsTab
          participants={data.participants}
          canEdit={canEdit}
          totalTrackableItems={totalTrackableItems}
          currentUserId={data.currentUserId}
        />
      ) : null}

      {/* ===================================================================== */}
      {/* TAB 3: CALIFICACIONES                                                 */}
      {/* ===================================================================== */}
      {mainTab === "grades" ? (
        <CourseGradesTab
          mode={data.mode}
          gradingScale={data.gradingScale}
          gradebookItems={data.gradebookItems}
          momentFinals={data.momentFinals}
        />
      ) : null}

      {/* ===================================================================== */}
      {/* TAB 4: EVALUACIONES (TAREAS Y EXÁMENES ONLINE)                        */}
      {/* ===================================================================== */}
      {mainTab === "evaluations" ? (
        <div className="space-y-4">
          <div className="inline-flex items-center gap-1 rounded-full border border-border bg-card p-1 shadow-[var(--fy-shadow)]">
            <button
              type="button"
              onClick={() => setEvalSubTab("assignments")}
              className={cn(
                "siga-focus cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium transition-colors",
                evalSubTab === "assignments"
                  ? "siga-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Tareas y Entregas ({allAssignments.length})
            </button>
            <button
              type="button"
              onClick={() => setEvalSubTab("exams")}
              className={cn(
                "siga-focus cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium transition-colors",
                evalSubTab === "exams"
                  ? "siga-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Exámenes Online ({data.exams.length})
            </button>
          </div>

          {/* SUBTAB TAREAS */}
          {evalSubTab === "assignments" ? (
            <section className="space-y-5 rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
              {canEdit && data.virtualCourseId ? (
                <form
                  onSubmit={handleSaveAssignment}
                  className="space-y-3 rounded-[18px] border border-border bg-muted/45 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-foreground sm:text-sm">
                      {editingAssignmentId
                        ? "Editar Actividad Evaluativa"
                        : "Nueva Tarea o Entrega Evaluativa"}
                    </h3>
                    <div className="flex items-center gap-2">
                      {editingAssignmentId ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={resetAssignmentForm}
                          className="h-8 rounded-full text-xs"
                        >
                          Cancelar edición
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyKey === "ai-rubric"}
                        onClick={handleGenerateAiRubric}
                        className="h-8 rounded-full text-xs"
                      >
                        <Sparkles className="mr-1.5 size-3.5" aria-hidden="true" />
                        Sugerir Rúbrica con IA
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {!editingAssignmentId ? (
                      <select
                        value={asgModuleId}
                        onChange={(e) => setAsgModuleId(e.target.value)}
                        aria-label="Tema del curso"
                        className="siga-focus h-9 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
                      >
                        {data.modules.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.title}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    <Input
                      value={asgTitle}
                      onChange={(e) => setAsgTitle(e.target.value)}
                      placeholder="Título de la tarea..."
                      required
                      minLength={3}
                      className={cn(
                        "h-9 rounded-xl bg-card text-xs",
                        editingAssignmentId ? "sm:col-span-2" : ""
                      )}
                    />
                    <Input
                      value={asgSectionGroup}
                      onChange={(e) => setAsgSectionGroup(e.target.value)}
                      placeholder="Sub-bloque opcional"
                      className="h-9 rounded-xl bg-card text-xs"
                    />
                  </div>

                  <Textarea
                    rows={3}
                    value={asgInstructions}
                    onChange={(e) => setAsgInstructions(e.target.value)}
                    placeholder="Instrucciones claras de entrega y formato esperado..."
                    required
                    minLength={5}
                    className="rounded-xl bg-card text-xs"
                  />

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] text-muted-foreground">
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
                      <label className="mb-1 block text-[11px] text-muted-foreground">
                        Vincular con planilla MPPE
                      </label>
                      <select
                        value={asgEvalItemId}
                        onChange={(e) => setAsgEvalItemId(e.target.value)}
                        className="siga-focus h-9 w-full rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
                      >
                        <option value="">Sin vínculo directo</option>
                        {data.evaluationItems.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            {ev.momentoName} · {ev.title} ({ev.weightPercent}%)
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="mt-5 flex cursor-pointer items-center gap-2 text-xs text-foreground">
                      <input
                        type="checkbox"
                        checked={asgAllowLate}
                        onChange={(e) => setAsgAllowLate(e.target.checked)}
                      />
                      <span>Permitir entregas tardías</span>
                    </label>
                  </div>

                  {/* Editor rápido de criterios de rúbrica */}
                  <div className="space-y-2 rounded-xl border border-border bg-card p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-foreground">
                        Criterios de Rúbrica (Total:{" "}
                        {rubricItems.reduce((s, r) => s + r.maxPoints, 0)} pts)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRubricItems((prev) => [
                            ...prev,
                            { criteria: "Nuevo criterio", maxPoints: 5 },
                          ])
                        }
                        className="cursor-pointer text-[11px] font-semibold text-[var(--fy-text)]"
                      >
                        + Añadir criterio
                      </button>
                    </div>
                    {rubricItems.map((r, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Input
                          value={r.criteria}
                          onChange={(e) =>
                            setRubricItems((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, criteria: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="h-8 rounded-lg bg-muted text-xs"
                        />
                        <Input
                          type="number"
                          step="0.5"
                          min={0.5}
                          max={20}
                          value={r.maxPoints}
                          onChange={(e) =>
                            setRubricItems((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      maxPoints: Number(e.target.value) || 1,
                                    }
                                  : item
                              )
                            )
                          }
                          className="h-8 w-20 rounded-lg bg-muted text-xs tabular-nums"
                        />
                        {rubricItems.length > 1 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setRubricItems((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            aria-label="Quitar criterio"
                            className="cursor-pointer p-1 text-destructive"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyKey === "save-asg"}
                      className="siga-primary h-9 rounded-full border-0 px-5 text-xs font-semibold"
                    >
                      {editingAssignmentId
                        ? "Guardar Cambios de Tarea"
                        : "Publicar Tarea"}
                    </Button>
                  </div>
                </form>
              ) : null}

              {allAssignments.length === 0 ? (
                <Empty className="rounded-[16px] border border-dashed border-border bg-muted/35 py-10">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <ClipboardCheck aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle className="text-sm">
                      No hay tareas asignadas en este curso
                    </EmptyTitle>
                    <EmptyDescription className="text-xs">
                      Las actividades digitales y entregas aparecerán aquí.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="space-y-4">
                  {allAssignments.map((asg) => {
                    const draft = studentDrafts[asg.id] ?? {
                      text: asg.mySubmission?.textAnswer ?? "",
                      fileUrl: asg.mySubmission?.filePath ?? "",
                      fileStorageKey: asg.mySubmission?.fileStorageKey ?? null,
                      fileName: asg.mySubmission?.fileName ?? null,
                      fileMimeType: asg.mySubmission?.fileMimeType ?? null,
                      fileSizeBytes: asg.mySubmission?.fileSizeBytes ?? null,
                    };
                    const myFileDownloadHref = asg.mySubmission?.fileStorageKey
                      ? `/api/aula-virtual/files?scope=submission&id=${encodeURIComponent(asg.mySubmission.id)}`
                      : null;

                    return (
                      <article
                        key={asg.id}
                        className="space-y-3 rounded-[18px] border border-border bg-muted/35 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge
                                variant="secondary"
                                className="rounded-full text-[10px]"
                              >
                                {asg.moduleTitle}
                              </Badge>
                              <h3 className="text-sm font-semibold text-foreground sm:text-base">
                                {asg.title}
                              </h3>
                            </div>
                            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                              <Clock className="size-3" aria-hidden="true" />
                              Entrega: {formatDateTimeShort(asg.dueAt)}
                              {asg.linkedEvaluationItemId ? " · Sincronizada con planilla" : ""}
                            </p>
                          </div>

                          {canEdit ? (
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => startEditAssignment(asg)}
                                aria-label="Editar tarea"
                                className="h-7 rounded-full px-2 text-xs"
                              >
                                <Pencil className="size-3.5" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  runLocked(`del-asg-${asg.id}`, async () => {
                                    const res = await deleteAssignmentAction({
                                      id: asg.id,
                                      courseSlug: data.subjectCode,
                                    });
                                    if (res.ok) {
                                      toast.success("Tarea eliminada.");
                                      router.refresh();
                                    } else {
                                      toast.error(res.error);
                                    }
                                  })
                                }
                                aria-label="Eliminar tarea"
                                className="h-7 rounded-full px-2 text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          ) : null}
                        </div>

                        <p className="text-xs leading-relaxed whitespace-pre-line text-foreground">
                          {asg.instructions}
                        </p>

                        {asg.rubricItems.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {asg.rubricItems.map((r, idx) => (
                              <Badge
                                key={idx}
                                variant="outline"
                                className="rounded-full bg-card text-[10px] tabular-nums"
                              >
                                {r.criteria}: {r.maxPoints} pts
                              </Badge>
                            ))}
                          </div>
                        ) : null}

                        {/* Buzón del Estudiante */}
                        {!isStaff ? (
                          <div className="space-y-2.5 rounded-xl border border-border bg-card p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-foreground">
                                {asg.mySubmission
                                  ? `Tu entrega (${formatDateTimeShort(asg.mySubmission.submittedAt)})`
                                  : "Enviar tu respuesta o archivo"}
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {asg.mySubmission?.syncedScore !== null &&
                                asg.mySubmission?.syncedScore !== undefined ? (
                                  <Badge className="rounded-full bg-[var(--fy-soft)] text-xs font-semibold text-[var(--fy-text)] tabular-nums">
                                    Nota: {asg.mySubmission.syncedScore} / 20
                                  </Badge>
                                ) : asg.mySubmission?.syncedLiteral ? (
                                  <Badge className="rounded-full bg-[var(--fy-soft)] text-xs font-semibold text-[var(--fy-text)]">
                                    Literal {asg.mySubmission.syncedLiteral}
                                  </Badge>
                                ) : asg.mySubmission ? (
                                  <Badge
                                    variant="secondary"
                                    className="rounded-full text-[11px]"
                                  >
                                    <CheckCircle2
                                      className="mr-1 size-3"
                                      aria-hidden="true"
                                    />
                                    Enviada
                                  </Badge>
                                ) : null}
                              </div>
                            </div>

                            {asg.mySubmission?.teacherFeedback ? (
                              <p className="rounded-lg bg-[var(--fy-soft)] px-3 py-2 text-xs text-[var(--fy-text)]">
                                <strong>Observación docente:</strong>{" "}
                                {asg.mySubmission.teacherFeedback}
                              </p>
                            ) : null}

                            {myFileDownloadHref ? (
                              <div className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2 text-xs">
                                <span className="truncate">
                                  Archivo enviado:{" "}
                                  <strong>{asg.mySubmission?.fileName}</strong>
                                </span>
                                <a
                                  href={myFileDownloadHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-semibold text-[var(--fy-text)]"
                                >
                                  <Download className="size-3.5" aria-hidden="true" />
                                  Descargar
                                </a>
                              </div>
                            ) : null}

                            <Textarea
                              rows={2}
                              value={draft.text}
                              onChange={(e) =>
                                setStudentDrafts((prev) => ({
                                  ...prev,
                                  [asg.id]: { ...draft, text: e.target.value },
                                }))
                              }
                              placeholder="Escribe aquí tu respuesta o resumen de la actividad..."
                              className="rounded-xl bg-muted text-xs"
                            />

                            <div className="flex flex-wrap items-center gap-2">
                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1.5 text-xs font-medium text-foreground hover:bg-card">
                                <Upload className="size-3.5" aria-hidden="true" />
                                <span>
                                  {uploadingSubFor === asg.id
                                    ? "Subiendo..."
                                    : draft.fileName
                                      ? `Adjunto: ${draft.fileName}`
                                      : "Adjuntar archivo (PDF/Office/Img)"}
                                </span>
                                <input
                                  type="file"
                                  accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.pptx,.xlsx"
                                  disabled={uploadingSubFor === asg.id}
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) {
                                      void handleUploadStudentSubmissionFile(
                                        asg.id,
                                        f
                                      );
                                    }
                                  }}
                                  className="sr-only"
                                />
                              </label>

                              <Input
                                value={draft.fileUrl}
                                onChange={(e) =>
                                  setStudentDrafts((prev) => ({
                                    ...prev,
                                    [asg.id]: { ...draft, fileUrl: e.target.value },
                                  }))
                                }
                                placeholder="O enlace opcional (Drive, GitHub, etc.)"
                                className="h-9 min-w-[200px] flex-1 rounded-xl bg-muted text-xs"
                              />
                              <Button
                                type="button"
                                size="sm"
                                disabled={
                                  busyKey === `sub-asg-${asg.id}` ||
                                  uploadingSubFor === asg.id
                                }
                                onClick={() =>
                                  handleSubmitStudentAssignment(asg.id)
                                }
                                className="siga-primary h-9 shrink-0 rounded-full border-0 px-4 text-xs font-semibold"
                              >
                                <Send className="mr-1.5 size-3.5" aria-hidden="true" />
                                {asg.mySubmission ? "Actualizar Entrega" : "Enviar"}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          /* Revisión docente de entregas con desglose por rúbrica */
                          <div className="space-y-2.5 border-t border-border pt-3">
                            <p className="text-xs font-semibold text-foreground">
                              Entregas recibidas ({asg.submissions.length})
                            </p>
                            {asg.submissions.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                Ningún estudiante ha entregado esta actividad aún.
                              </p>
                            ) : (
                              asg.submissions.map((sub) => {
                                const gd = gradeDrafts[sub.id] ?? {
                                  score:
                                    sub.syncedScore !== null
                                      ? String(sub.syncedScore)
                                      : "",
                                  literal: sub.syncedLiteral ?? "",
                                  feedback: sub.teacherFeedback ?? "",
                                  criteriaScores: {},
                                };
                                const safeLink = toSafeHref(sub.filePath);
                                const privateFileHref = sub.fileStorageKey
                                  ? `/api/aula-virtual/files?scope=submission&id=${encodeURIComponent(sub.id)}`
                                  : null;

                                return (
                                  <div
                                    key={sub.id}
                                    className="space-y-2.5 rounded-xl border border-border bg-card p-3.5"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div>
                                        <span className="text-xs font-semibold text-foreground">
                                          {sub.studentName}
                                        </span>
                                        <span className="ml-2 text-[11px] text-muted-foreground">
                                          {formatDateTimeShort(sub.submittedAt)}
                                          {sub.isLate ? " · Tardía" : ""}
                                        </span>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {sub.syncedScore !== null ? (
                                          <Badge className="rounded-full bg-[var(--fy-soft)] text-[11px] font-semibold text-[var(--fy-text)] tabular-nums">
                                            Planilla: {sub.syncedScore} / 20
                                          </Badge>
                                        ) : null}
                                        {canEdit && sub.textAnswer ? (
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={
                                              busyKey === `ai-preeval-${sub.id}`
                                            }
                                            onClick={() =>
                                              handleAiPreEvaluate(sub.id)
                                            }
                                            className="h-7 rounded-full text-[11px]"
                                          >
                                            <Sparkles
                                              className="mr-1 size-3"
                                              aria-hidden="true"
                                            />
                                            Pre-evaluar IA
                                          </Button>
                                        ) : null}
                                      </div>
                                    </div>

                                    {sub.textAnswer ? (
                                      <p className="rounded-lg bg-muted/50 p-2.5 text-xs whitespace-pre-line text-foreground">
                                        {sub.textAnswer}
                                      </p>
                                    ) : null}

                                    <div className="flex flex-wrap items-center gap-3">
                                      {privateFileHref ? (
                                        <a
                                          href={privateFileHref}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--fy-text)] hover:underline"
                                        >
                                          <Download
                                            className="size-3.5"
                                            aria-hidden="true"
                                          />
                                          Descargar archivo ({sub.fileName ?? "adjunto"})
                                        </a>
                                      ) : null}
                                      {safeLink ? (
                                        <a
                                          href={safeLink}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--fy-text)] hover:underline"
                                        >
                                          <Link2
                                            className="size-3"
                                            aria-hidden="true"
                                          />
                                          Ver enlace adjunto
                                        </a>
                                      ) : null}
                                    </div>

                                    {sub.aiPreEvaluation ? (
                                      <div className="rounded-lg border border-border bg-muted/40 p-2.5 text-[11px]">
                                        <p className="font-semibold text-foreground">
                                          Orientación IA: nota sugerida{" "}
                                          {sub.aiPreEvaluation.suggestedScore}/20 ·
                                          Similitud entre pares:{" "}
                                          {sub.aiPreEvaluation.maxSimilarityPercent}
                                          %
                                        </p>
                                        <p className="mt-1 text-muted-foreground">
                                          {sub.aiPreEvaluation.summary}
                                        </p>
                                      </div>
                                    ) : null}

                                    {/* Calificación desglosada por criterios de rúbrica */}
                                    {canEdit &&
                                    data.gradingScale === "NUMERIC_1_20" &&
                                    asg.rubricItems.length > 0 ? (
                                      <div className="grid grid-cols-1 gap-2 rounded-lg bg-muted/40 p-2.5 sm:grid-cols-2">
                                        {asg.rubricItems.map((crit, cIdx) => (
                                          <div
                                            key={cIdx}
                                            className="flex items-center justify-between gap-2 text-[11px]"
                                          >
                                            <span className="truncate text-muted-foreground">
                                              {crit.criteria} (/{crit.maxPoints})
                                            </span>
                                            <Input
                                              type="number"
                                              step="0.5"
                                              min={0}
                                              max={crit.maxPoints}
                                              value={
                                                gd.criteriaScores[cIdx] ?? ""
                                              }
                                              onChange={(e) => {
                                                const nextCriteria = {
                                                  ...gd.criteriaScores,
                                                  [cIdx]: e.target.value,
                                                };
                                                const sum =
                                                  asg.rubricItems.reduce(
                                                    (acc, _, i) =>
                                                      acc +
                                                      (Number(
                                                        nextCriteria[i]
                                                      ) || 0),
                                                    0
                                                  );
                                                setGradeDrafts((prev) => ({
                                                  ...prev,
                                                  [sub.id]: {
                                                    ...gd,
                                                    criteriaScores: nextCriteria,
                                                    score: String(
                                                      Math.min(20, sum)
                                                    ),
                                                  },
                                                }));
                                              }}
                                              placeholder={`0–${crit.maxPoints}`}
                                              className="h-7 w-20 rounded-lg bg-card text-xs tabular-nums"
                                            />
                                          </div>
                                        ))}
                                      </div>
                                    ) : null}

                                    {canEdit ? (
                                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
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
                                            className="h-8 rounded-xl bg-muted text-xs tabular-nums sm:col-span-3"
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
                                            className="h-8 rounded-xl border border-border bg-muted px-2 text-xs sm:col-span-3"
                                          >
                                            <option value="">Literal</option>
                                            {["A", "B", "C", "D", "E"].map((l) => (
                                              <option key={l} value={l}>
                                                {l}
                                              </option>
                                            ))}
                                          </select>
                                        )}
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
                                          placeholder="Retroalimentación para el estudiante..."
                                          className="h-8 rounded-xl bg-muted text-xs sm:col-span-6"
                                        />
                                        <Button
                                          type="button"
                                          size="sm"
                                          disabled={busyKey === `grade-${sub.id}`}
                                          onClick={() =>
                                            handleGradeSubmission(
                                              sub.id,
                                              sub.enrollmentId,
                                              asg.linkedEvaluationItemId,
                                              sub.teacherFeedback,
                                              sub.syncedScore,
                                              sub.syncedLiteral
                                            )
                                          }
                                          className="siga-primary h-8 rounded-full border-0 text-xs sm:col-span-3"
                                        >
                                          Guardar Nota
                                        </Button>
                                      </div>
                                    ) : null}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          ) : (
            /* SUBTAB EXÁMENES ONLINE */
            <section className="space-y-5 rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
              {canEdit && data.virtualCourseId ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {/* Crear o editar examen */}
                  <form
                    onSubmit={handleSaveExam}
                    className="space-y-3 rounded-[18px] border border-border bg-muted/45 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-foreground sm:text-sm">
                        {editingExamId
                          ? "Editar Examen en Línea"
                          : "Programar Examen en Línea"}
                      </h3>
                      {editingExamId ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={resetExamForm}
                          className="h-7 rounded-full text-xs"
                        >
                          Cancelar
                        </Button>
                      ) : null}
                    </div>
                    <Input
                      value={examTitle}
                      onChange={(e) => setExamTitle(e.target.value)}
                      placeholder="Título del cuestionario..."
                      required
                      className="h-9 rounded-xl bg-card text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[10px] text-muted-foreground">
                          Apertura
                        </label>
                        <Input
                          type="datetime-local"
                          value={examOpensAt}
                          onChange={(e) => setExamOpensAt(e.target.value)}
                          required
                          className="h-8 rounded-xl bg-card text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-muted-foreground">
                          Cierre
                        </label>
                        <Input
                          type="datetime-local"
                          value={examClosesAt}
                          onChange={(e) => setExamClosesAt(e.target.value)}
                          required
                          className="h-8 rounded-xl bg-card text-xs"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-[10px] text-muted-foreground">
                          Minutos
                        </label>
                        <Input
                          type="number"
                          min={5}
                          max={240}
                          value={examDuration}
                          onChange={(e) => setExamDuration(e.target.value)}
                          className="h-8 rounded-xl bg-card text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-muted-foreground">
                          Intentos
                        </label>
                        <Input
                          type="number"
                          min={1}
                          max={5}
                          value={examMaxAttempts}
                          onChange={(e) => setExamMaxAttempts(e.target.value)}
                          className="h-8 rounded-xl bg-card text-xs tabular-nums"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="mb-1 block text-[10px] text-muted-foreground">
                          Mostrar también en tema
                        </label>
                        <select
                          value={examModuleId}
                          onChange={(e) => setExamModuleId(e.target.value)}
                          className="h-8 w-full rounded-xl border border-border bg-card px-2 text-xs"
                        >
                          <option value="">Solo en Evaluaciones</option>
                          {data.modules.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] text-muted-foreground">
                        Sincronizar calificación con planilla oficial
                      </label>
                      <select
                        value={examSyncItemId}
                        onChange={(e) => setExamSyncItemId(e.target.value)}
                        className="h-8 w-full rounded-xl border border-border bg-card px-2 text-xs"
                      >
                        <option value="">Solo nota interna del examen</option>
                        {data.evaluationItems.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            {ev.momentoName} · {ev.title} ({ev.weightPercent}%)
                          </option>
                        ))}
                      </select>
                    </div>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyKey === "save-exam"}
                      className="siga-primary h-9 rounded-full border-0 px-5 text-xs font-semibold"
                    >
                      {editingExamId ? "Guardar Cambios" : "Crear Examen"}
                    </Button>
                  </form>

                  {/* Generador IA y Constructor de Preguntas */}
                  <div className="space-y-3 rounded-[18px] border border-border bg-muted/45 p-4">
                    <h3 className="text-xs font-semibold text-foreground sm:text-sm">
                      Banco de Preguntas y Asistente IA
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={qExamId || data.exams[0]?.id || ""}
                        onChange={(e) => setQExamId(e.target.value)}
                        aria-label="Seleccionar examen"
                        className="h-8 flex-1 rounded-xl border border-border bg-card px-2.5 text-xs"
                      >
                        {data.exams.length === 0 ? (
                          <option value="">Crea un examen primero</option>
                        ) : (
                          data.exams.map((ex) => (
                            <option key={ex.id} value={ex.id}>
                              {ex.title}
                            </option>
                          ))
                        )}
                      </select>
                      <Input
                        type="number"
                        min={2}
                        max={6}
                        value={aiQuestionCount}
                        onChange={(e) => setAiQuestionCount(e.target.value)}
                        className="h-8 w-16 rounded-xl bg-card text-xs tabular-nums"
                      />
                    </div>

                    {pageGuideSources.length > 0 ? (
                      <select
                        value=""
                        onChange={(e) => {
                          const found = pageGuideSources.find(
                            (p) => p.id === e.target.value
                          );
                          if (found) {
                            setAiExamTopic(
                              `${found.label}: ${found.excerpt}`.slice(0, 390)
                            );
                          }
                        }}
                        aria-label="Tomar contexto de una página o guía del curso"
                        className="h-8 w-full rounded-xl border border-border bg-card px-2.5 text-xs text-muted-foreground"
                      >
                        <option value="">
                          Opcional: cargar tema desde una página del curso...
                        </option>
                        {pageGuideSources.map((src) => (
                          <option key={src.id} value={src.id}>
                            {src.label}
                          </option>
                        ))}
                      </select>
                    ) : null}

                    <div className="flex gap-2">
                      <Input
                        value={aiExamTopic}
                        onChange={(e) => setAiExamTopic(e.target.value)}
                        placeholder="Tema para generar preguntas IA..."
                        className="h-8 rounded-xl bg-card text-xs"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={
                          busyKey === "ai-questions" || data.exams.length === 0
                        }
                        onClick={handleAiGenerateQuestions}
                        className="h-8 shrink-0 rounded-full text-xs"
                      >
                        <Sparkles className="mr-1 size-3.5" aria-hidden="true" />
                        Generar
                      </Button>
                    </div>

                    <form
                      onSubmit={handleSaveQuestion}
                      className="space-y-2 border-t border-border pt-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-muted-foreground">
                          {editingQuestionId
                            ? "Editando pregunta"
                            : "Añadir pregunta manual"}
                        </span>
                        {editingQuestionId ? (
                          <button
                            type="button"
                            onClick={resetQuestionForm}
                            className="cursor-pointer text-[11px] font-semibold text-[var(--fy-text)]"
                          >
                            Cancelar edición
                          </button>
                        ) : null}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={qType}
                          onChange={(e) =>
                            setQType(e.target.value as ExamQuestionType)
                          }
                          className="h-8 rounded-xl border border-border bg-card px-2 text-xs"
                        >
                          {(Object.keys(QUESTION_TYPE_LABELS) as ExamQuestionType[]).map(
                            (qt) => (
                              <option key={qt} value={qt}>
                                {QUESTION_TYPE_LABELS[qt]}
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
                            busyKey === "save-question" ||
                            data.exams.length === 0
                          }
                          className="siga-primary h-8 shrink-0 rounded-full border-0 px-4 text-xs"
                        >
                          {editingQuestionId ? "Guardar" : "Añadir"}
                        </Button>
                      </div>
                    </form>
                  </div>
                </div>
              ) : null}

              {/* Reproductor con Cronómetro Regresivo para Estudiantes */}
              {activeExam ? (
                <CourseExamRunner
                  activeExam={activeExam}
                  submitting={busyKey === "submit-exam"}
                  onChangeAnswers={(next) =>
                    setActiveExam((prev) =>
                      prev ? { ...prev, answers: next } : null
                    )
                  }
                  onSubmit={handleSubmitStudentExam}
                  onCancel={() => setActiveExam(null)}
                />
              ) : null}

              {/* Lista de Exámenes */}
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
                              <h3 className="text-sm font-semibold text-foreground sm:text-base">
                                {ex.title}
                              </h3>
                              <Badge
                                className={cn(
                                  "rounded-full text-[10px]",
                                  isOpen
                                    ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                                    : "bg-muted text-muted-foreground"
                                )}
                              >
                                {isOpen ? "Abierto ahora" : "Fuera de ventana"}
                              </Badge>
                              {ex.syncToEvaluationItemId ? (
                                <Badge
                                  variant="outline"
                                  className="rounded-full text-[10px]"
                                >
                                  Sincronizado con planilla
                                </Badge>
                              ) : null}
                            </div>
                            <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                              Ventana: {formatDateTimeShort(ex.opensAt)} —{" "}
                              {formatDateTimeShort(ex.closesAt)} ·{" "}
                              {ex.durationMinutes} min · Máx. {ex.maxAttempts}{" "}
                              {ex.maxAttempts === 1 ? "intento" : "intentos"}
                            </p>
                          </div>

                          {canEdit ? (
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => startEditExam(ex)}
                                aria-label="Editar examen"
                                className="h-7 rounded-full px-2 text-xs"
                              >
                                <Pencil className="size-3.5" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  runLocked(`del-ex-${ex.id}`, async () => {
                                    const res = await deleteOnlineExamAction({
                                      id: ex.id,
                                      courseSlug: data.subjectCode,
                                    });
                                    if (res.ok) {
                                      toast.success("Examen eliminado.");
                                      router.refresh();
                                    } else {
                                      toast.error(res.error);
                                    }
                                  })
                                }
                                aria-label="Eliminar examen"
                                className="h-7 rounded-full px-2 text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          ) : null}
                        </div>

                        {!isStaff ? (
                          <div className="mt-3 space-y-2 border-t border-border pt-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs text-muted-foreground tabular-nums">
                                Intentos usados: {ex.myAttemptsCount} /{" "}
                                {ex.maxAttempts}
                                {ex.myBestScore !== null
                                  ? ` · Mejor nota: ${ex.myBestScore.toFixed(2)} / 20`
                                  : ""}
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                disabled={
                                  !canTake || busyKey === `start-exam-${ex.id}`
                                }
                                onClick={() => handleStartExam(ex)}
                                className="siga-primary h-8 rounded-full border-0 px-4 text-xs font-semibold"
                              >
                                {busyKey === `start-exam-${ex.id}` ? (
                                  <>
                                    <Spinner data-icon="inline-start" />
                                    Cargando...
                                  </>
                                ) : (
                                  "Presentar Examen"
                                )}
                              </Button>
                            </div>

                            {ex.myAttempts.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {ex.myAttempts.map((att) => (
                                  <Badge
                                    key={att.attemptNumber}
                                    variant="outline"
                                    className="rounded-full bg-card text-[10px] tabular-nums"
                                  >
                                    Intento {att.attemptNumber}:{" "}
                                    {att.computedScore !== null
                                      ? `${att.computedScore.toFixed(2)} / 20`
                                      : "—"}
                                  </Badge>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <div className="mt-3 space-y-2 border-t border-border pt-3 text-xs">
                            <p className="font-semibold text-foreground">
                              Preguntas ({ex.questions.length}) · Intentos
                              estudiantiles ({ex.attemptsSummary.length})
                            </p>
                            {ex.questions.map((q, qIdx) => (
                              <div
                                key={q.id}
                                className="flex items-center justify-between gap-2 rounded-xl bg-card px-3 py-2"
                              >
                                <span className="truncate">
                                  {qIdx + 1}. {q.prompt}{" "}
                                  <span className="text-[11px] text-muted-foreground tabular-nums">
                                    ({q.points} pts
                                    {q.generatedByAi ? " · IA" : ""})
                                  </span>
                                </span>
                                {canEdit ? (
                                  <div className="flex shrink-0 items-center gap-1">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => startEditQuestion(ex.id, q)}
                                      aria-label="Editar pregunta"
                                      className="h-6 rounded-full px-1.5 text-xs"
                                    >
                                      <Pencil
                                        className="size-3"
                                        aria-hidden="true"
                                      />
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      onClick={() =>
                                        runLocked(`del-q-${q.id}`, async () => {
                                          const res =
                                            await deleteExamQuestionAction({
                                              id: q.id,
                                              courseSlug: data.subjectCode,
                                            });
                                          if (res.ok) {
                                            toast.success("Pregunta eliminada.");
                                            router.refresh();
                                          } else {
                                            toast.error(res.error);
                                          }
                                        })
                                      }
                                      aria-label="Eliminar pregunta"
                                      className="h-6 rounded-full px-1.5 text-destructive"
                                    >
                                      <Trash2
                                        className="size-3"
                                        aria-hidden="true"
                                      />
                                    </Button>
                                  </div>
                                ) : null}
                              </div>
                            ))}
                            {ex.attemptsSummary.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {ex.attemptsSummary.slice(0, 12).map((att) => (
                                  <Badge
                                    key={att.id}
                                    variant="secondary"
                                    className="rounded-full text-[10px] tabular-nums"
                                  >
                                    {att.studentName} (#{att.attemptNumber}):{" "}
                                    {att.computedScore !== null
                                      ? `${att.computedScore}/20`
                                      : "En curso"}
                                  </Badge>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      ) : null}

      {/* ===================================================================== */}
      {/* TAB 5: CONFIGURACIÓN DEL CURSO (PORTADA, FICHA, CLASES EN VIVO)       */}
      {/* ===================================================================== */}
      {mainTab === "settings" && canEdit ? (
        <section className="rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
          <form onSubmit={handleSaveCourseSettings} className="space-y-6">
            {/* Bloque 1: Publicación y Bienvenida */}
            <div className="space-y-4 border-b border-border pb-5">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Configuración General e Identidad del Curso
                </h2>
                <p className="text-xs text-muted-foreground">
                  Personaliza cómo ven esta asignatura tus estudiantes tanto en
                  Mis Cursos como en la pestaña Inicio.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-foreground">
                    Portada / Banner del curso
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-muted px-3.5 py-2 text-xs font-medium text-foreground hover:bg-card",
                        (!data.virtualCourseId || uploadingBanner) &&
                          "pointer-events-none opacity-60"
                      )}
                    >
                      <Upload className="size-3.5" aria-hidden="true" />
                      <span>
                        {uploadingBanner
                          ? "Subiendo portada..."
                          : "Subir imagen (PNG/JPG/WebP)"}
                      </span>
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp"
                        disabled={!data.virtualCourseId || uploadingBanner}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadBanner(f);
                        }}
                        className="sr-only"
                      />
                    </label>
                    <Input
                      value={bannerUrl}
                      onChange={(e) => setBannerUrl(e.target.value)}
                      placeholder="O pega URL de imagen (https://...)"
                      className="h-9 flex-1 rounded-xl bg-muted text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-foreground">
                    Color de acento de tarjeta (opcional)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      "#1c47c4",
                      "#1d7347",
                      "#0f766e",
                      "#b1491d",
                      "#4f46e5",
                      "#be123c",
                    ].map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setAccentColor(hex)}
                        aria-label={`Elegir color ${hex}`}
                        style={{ backgroundColor: hex }}
                        className={cn(
                          "size-7 cursor-pointer rounded-full border-2 transition-transform hover:scale-105",
                          accentColor.toLowerCase() === hex
                            ? "border-foreground ring-2 ring-border"
                            : "border-transparent"
                        )}
                      />
                    ))}
                    <Input
                      value={accentColor}
                      onChange={(e) => setAccentColor(e.target.value)}
                      placeholder="#1c47c4"
                      className="h-8 w-28 rounded-xl bg-muted font-mono text-xs"
                    />
                    {accentColor ? (
                      <button
                        type="button"
                        onClick={() => setAccentColor("")}
                        className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Restablecer
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  Mensaje de bienvenida
                </label>
                <Textarea
                  rows={2}
                  value={welcomeMessage}
                  onChange={(e) => setWelcomeMessage(e.target.value)}
                  required
                  minLength={5}
                  className="rounded-xl bg-muted text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                  <input
                    type="checkbox"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                  />
                  <span>Curso publicado y visible para estudiantes</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                  <input
                    type="checkbox"
                    checked={aiTutorEnabled}
                    onChange={(e) => setAiTutorEnabled(e.target.checked)}
                  />
                  <span>Habilitar Tutor Socrático IA para este curso</span>
                </label>
              </div>
            </div>

            {/* Bloque 2: Propósito y Competencias */}
            <div className="space-y-3 border-b border-border pb-5">
              <h3 className="text-sm font-semibold text-foreground">
                Propósito y Competencias (Visible en Resumen y Pestaña Inicio)
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Propósito de la asignatura
                  </label>
                  <Textarea
                    rows={4}
                    value={coursePurpose}
                    onChange={(e) => setCoursePurpose(e.target.value)}
                    placeholder="Qué aprenderá el estudiante y su utilidad práctica..."
                    className="rounded-xl bg-muted text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Competencia de la unidad curricular
                  </label>
                  <Textarea
                    rows={4}
                    value={curricularCompetency}
                    onChange={(e) => setCurricularCompetency(e.target.value)}
                    placeholder="Capacidades académicas a desarrollar..."
                    className="rounded-xl bg-muted text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Competencia profesional / técnica
                  </label>
                  <Textarea
                    rows={4}
                    value={professionalCompetency}
                    onChange={(e) => setProfessionalCompetency(e.target.value)}
                    placeholder="Aplicación laboral o técnica de la mención..."
                    className="rounded-xl bg-muted text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Bloque 3: Ficha del Facilitador */}
            <div className="space-y-3 border-b border-border pb-5">
              <h3 className="text-sm font-semibold text-foreground">
                Ficha de Contacto y Horarios del Facilitador
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Correo de atención estudiantil
                  </label>
                  <Input
                    type="email"
                    value={facilitatorEmail}
                    onChange={(e) => setFacilitatorEmail(e.target.value)}
                    placeholder="docente@etcandresbello.org"
                    className="h-9 rounded-xl bg-muted text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Canal o portafolio opcional
                  </label>
                  <Input
                    value={facilitatorContactUrl}
                    onChange={(e) => setFacilitatorContactUrl(e.target.value)}
                    placeholder="https://..."
                    className="h-9 rounded-xl bg-muted text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Horarios de clase / asesoría
                  </label>
                  <Input
                    value={scheduleNotes}
                    onChange={(e) => setScheduleNotes(e.target.value)}
                    placeholder="Ej. Lunes y Miércoles · 8:00 AM"
                    className="h-9 rounded-xl bg-muted text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Nota o presentación del facilitador
                </label>
                <Textarea
                  rows={2}
                  value={facilitatorBio}
                  onChange={(e) => setFacilitatorBio(e.target.value)}
                  placeholder="Presentación breve, normas de entrega o recomendaciones de estudio..."
                  className="rounded-xl bg-muted text-xs"
                />
              </div>
            </div>

            {/* Bloque 4: Clases Online Recurrentes */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Video
                  className="size-4 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-semibold text-foreground">
                  Enlaces a Clases Online (Google Meet / Zoom / Jitsi / YouTube)
                </h3>
              </div>

              {liveLinks.length > 0 ? (
                <div className="space-y-2">
                  {liveLinks.map((lk) => (
                    <div
                      key={lk.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground">
                          {lk.title}{" "}
                          <span className="font-normal text-muted-foreground">
                            ({lk.platform.replace("_", " ")})
                          </span>
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {lk.url}
                          {lk.scheduleLabel ? ` · ${lk.scheduleLabel}` : ""}
                          {lk.sectionHint ? ` · ${lk.sectionHint}` : ""}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setLiveLinks((prev) =>
                            prev.filter((item) => item.id !== lk.id)
                          )
                        }
                        aria-label="Quitar enlace"
                        className="h-7 rounded-full px-2 text-destructive"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-2 rounded-2xl border border-dashed border-border bg-muted/30 p-3.5 sm:grid-cols-12">
                <Input
                  value={newLiveTitle}
                  onChange={(e) => setNewLiveTitle(e.target.value)}
                  placeholder="Título (ej. Clase Online Sección A)"
                  className="h-8 rounded-xl bg-card text-xs sm:col-span-3"
                />
                <select
                  value={newLivePlatform}
                  onChange={(e) =>
                    setNewLivePlatform(
                      e.target.value as CourseLiveLinkDto["platform"]
                    )
                  }
                  aria-label="Plataforma de clase"
                  className="h-8 rounded-xl border border-border bg-card px-2 text-xs sm:col-span-2"
                >
                  <option value="google_meet">Google Meet</option>
                  <option value="zoom">Zoom</option>
                  <option value="jitsi">Jitsi Meet</option>
                  <option value="youtube">YouTube Live</option>
                  <option value="other">Otra</option>
                </select>
                <Input
                  value={newLiveUrl}
                  onChange={(e) => setNewLiveUrl(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="h-8 rounded-xl bg-card text-xs sm:col-span-3"
                />
                <Input
                  value={newLiveSchedule}
                  onChange={(e) => setNewLiveSchedule(e.target.value)}
                  placeholder="Horario (ej. Mar y Jue 9:00 AM)"
                  className="h-8 rounded-xl bg-card text-xs sm:col-span-2"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddLiveLink}
                  className="h-8 rounded-full text-xs font-semibold sm:col-span-2"
                >
                  <Plus className="mr-1 size-3.5" aria-hidden="true" />
                  Agregar
                </Button>
              </div>
            </div>

            <div className="flex justify-end border-t border-border pt-4">
              <Button
                type="submit"
                disabled={busyKey === "save-course"}
                className="siga-primary h-10 rounded-full border-0 px-6 text-xs font-semibold"
              >
                {busyKey === "save-course"
                  ? "Guardando..."
                  : "Guardar Toda la Configuración"}
              </Button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Modal / Drawer interactivo de Foro */}
      {activeForum ? (
        <CourseForumDrawer
          key={activeForum.id}
          forum={activeForum}
          courseSlug={data.subjectCode}
          currentUserId={data.currentUserId}
          canEdit={canEdit}
          onClose={() => setActiveForum(null)}
        />
      ) : null}
    </div>
  );
}
