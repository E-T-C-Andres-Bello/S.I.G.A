"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Code2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  Layers,
  Link2,
  ListChecks,
  MessageSquare,
  Pencil,
  Plus,
  Presentation,
  Tag,
  Trash2,
  Upload,
  Video,
  X,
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
import { Textarea } from "@/components/ui/textarea";
import {
  createCourseForumAction,
  deleteCourseForumAction,
  updateCourseForumAction,
} from "@/features/aula-virtual/course-forums-actions";
import {
  createCourseMaterialAction,
  deleteCourseMaterialAction,
  deleteCourseModuleAction,
  toggleCourseItemCompletionAction,
  toggleMaterialVisibilityAction,
  toggleModuleVisibilityAction,
  updateCourseMaterialAction,
  updateCourseModuleAction,
} from "@/features/aula-virtual/teacher-course-actions";
import {
  FORUM_TYPE_LABELS,
  MATERIAL_TYPE_LABELS,
  type AulaVirtualCourseWorkspaceData,
  type CourseCompletionKind,
  type CourseForumDto,
  type CourseForumType,
  type CourseMaterialDto,
  type CourseMaterialType,
  type CourseModuleDto,
  type CourseOnlineExamDto,
} from "@/features/aula-virtual/teacher-course-types";
import { cn } from "@/lib/utils";

interface CourseTopicContentViewProps {
  courseData: AulaVirtualCourseWorkspaceData;
  activeModule: CourseModuleDto;
  moduleForums: CourseForumDto[];
  moduleExams: CourseOnlineExamDto[];
  editMode: boolean;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  onMoveModule: (direction: "left" | "right") => void;
  onAfterModuleDeleted: () => void;
  onOpenForum: (forum: CourseForumDto) => void;
  onJumpToEvaluations: (target: "assignments" | "exams") => void;
}

type PickerChoice =
  | { kind: "material"; materialType: CourseMaterialType }
  | { kind: "forum" };

const PICKER_GROUPS: Array<{
  groupLabel: string;
  items: Array<{
    id: string;
    label: string;
    hint: string;
    choice: PickerChoice;
  }>;
}> = [
  {
    groupLabel: "Recursos y Estructura",
    items: [
      {
        id: "label",
        label: "Etiqueta / Sub-bloque",
        hint: "Separador o aviso visual dentro del tema",
        choice: { kind: "material", materialType: "label" },
      },
      {
        id: "page",
        label: "Página de Contenido",
        hint: "Lectura formateada dentro del aula (sin descargar)",
        choice: { kind: "material", materialType: "page" },
      },
      {
        id: "guide",
        label: "Guía de Estudio",
        hint: "Guía didáctica descargable o en línea",
        choice: { kind: "material", materialType: "guide" },
      },
      {
        id: "code_snippet",
        label: "Práctica / Código",
        hint: "Enlace a repositorio, ejercicio o bloque técnico",
        choice: { kind: "material", materialType: "code_snippet" },
      },
    ],
  },
  {
    groupLabel: "Archivos y Clases en Vivo",
    items: [
      {
        id: "file",
        label: "Archivo (PDF / Office / Imagen)",
        hint: "Sube un documento directo al aula",
        choice: { kind: "material", materialType: "file" },
      },
      {
        id: "slides",
        label: "Presentación / Láminas",
        hint: "Diapositivas de clase",
        choice: { kind: "material", materialType: "slides" },
      },
      {
        id: "live_class",
        label: "Clase en Vivo",
        hint: "Sala de Google Meet, Zoom o Jitsi del tema",
        choice: { kind: "material", materialType: "live_class" },
      },
      {
        id: "url",
        label: "Enlace Web / Video",
        hint: "Recurso externo o video explicativo",
        choice: { kind: "material", materialType: "url" },
      },
    ],
  },
  {
    groupLabel: "Interacción",
    items: [
      {
        id: "forum",
        label: "Foro de Discusión / Cartelera",
        hint: "Cartelera de avisos, foro Q&A o debate abierto",
        choice: { kind: "forum" },
      },
    ],
  },
];

function toSafeHref(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")) {
    return trimmed;
  }
  return null;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getMaterialIcon(type: CourseMaterialType) {
  switch (type) {
    case "pdf":
    case "file":
      return FileText;
    case "slides":
      return Presentation;
    case "video_link":
    case "live_class":
      return Video;
    case "code_snippet":
      return Code2;
    case "page":
      return BookOpen;
    case "label":
      return Tag;
    case "url":
      return Link2;
    default:
      return FileText;
  }
}

export function CourseTopicContentView({
  courseData,
  activeModule,
  moduleForums,
  moduleExams,
  editMode,
  canMoveLeft,
  canMoveRight,
  onMoveModule,
  onAfterModuleDeleted,
  onOpenForum,
  onJumpToEvaluations,
}: CourseTopicContentViewProps) {
  const router = useRouter();
  const lockRef = useRef(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [completedOverride, setCompletedOverride] = useState<
    Record<string, boolean>
  >({});

  // Lector de páginas
  const [readingPage, setReadingPage] = useState<CourseMaterialDto | null>(
    null
  );

  // Edición de cabecera del tema
  const [editingModMeta, setEditingModMeta] = useState(false);
  const [modTitleDraft, setModTitleDraft] = useState(activeModule.title);
  const [modSummaryDraft, setModSummaryDraft] = useState(
    activeModule.summary ?? ""
  );

  // Selector "Añadir actividad o recurso"
  const [showPicker, setShowPicker] = useState(false);
  const [activeFormChoice, setActiveFormChoice] =
    useState<PickerChoice | null>(null);
  const [editingMaterial, setEditingMaterial] =
    useState<CourseMaterialDto | null>(null);
  const [editingForum, setEditingForum] = useState<CourseForumDto | null>(null);

  // Campos de formulario de material
  const [matTitle, setMatTitle] = useState("");
  const [matDesc, setMatDesc] = useState("");
  const [matUrl, setMatUrl] = useState("");
  const [matContent, setMatContent] = useState("");
  const [matGroup, setMatGroup] = useState("");
  const [matSchedule, setMatSchedule] = useState("");
  const [matFileKey, setMatFileKey] = useState<string | null>(null);
  const [matFileName, setMatFileName] = useState<string | null>(null);
  const [matFileMime, setMatFileMime] = useState<string | null>(null);
  const [matFileSize, setMatFileSize] = useState<number | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Campos de formulario de foro
  const [forumTitle, setForumTitle] = useState("");
  const [forumDesc, setForumDesc] = useState("");
  const [forumType, setForumType] = useState<CourseForumType>("general");
  const [forumGroup, setForumGroup] = useState("Espacio de Interacción");
  const [forumLocked, setForumLocked] = useState(false);

  const canManage = editMode && courseData.canEdit;
  const isStudent = courseData.mode === "student";

  function isItemCompleted(kind: CourseCompletionKind, id: string): boolean {
    const key = `${kind}:${id}`;
    if (key in completedOverride) return completedOverride[key];
    return courseData.completedKeys.includes(key);
  }

  async function runLocked<T>(key: string, fn: () => Promise<T>): Promise<T | null> {
    if (lockRef.current) return null;
    lockRef.current = true;
    setBusyKey(key);
    try {
      return await fn();
    } finally {
      lockRef.current = false;
      setBusyKey(null);
    }
  }

  function resetResourceForm() {
    setActiveFormChoice(null);
    setEditingMaterial(null);
    setEditingForum(null);
    setMatTitle("");
    setMatDesc("");
    setMatUrl("");
    setMatContent("");
    setMatGroup("");
    setMatSchedule("");
    setMatFileKey(null);
    setMatFileName(null);
    setMatFileMime(null);
    setMatFileSize(null);
    setForumTitle("");
    setForumDesc("");
    setForumType("general");
    setForumGroup("Espacio de Interacción");
    setForumLocked(false);
  }

  function startCreateFromPicker(choice: PickerChoice) {
    resetResourceForm();
    setShowPicker(false);
    setActiveFormChoice(choice);
    if (choice.kind === "forum") {
      setForumGroup("Espacio de Interacción");
    }
  }

  function startEditMaterial(mat: CourseMaterialDto) {
    resetResourceForm();
    setShowPicker(false);
    setEditingMaterial(mat);
    setActiveFormChoice({ kind: "material", materialType: mat.materialType });
    setMatTitle(mat.title);
    setMatDesc(mat.description ?? "");
    setMatUrl(mat.storagePathOrUrl ?? "");
    setMatContent(mat.contentMarkdown ?? "");
    setMatGroup(mat.sectionGroup ?? "");
    setMatSchedule(mat.liveScheduleLabel ?? "");
    setMatFileKey(mat.fileStorageKey);
    setMatFileName(mat.fileName);
    setMatFileMime(mat.fileMimeType);
    setMatFileSize(mat.fileSizeBytes);
  }

  function startEditForum(forum: CourseForumDto) {
    resetResourceForm();
    setShowPicker(false);
    setEditingForum(forum);
    setActiveFormChoice({ kind: "forum" });
    setForumTitle(forum.title);
    setForumDesc(forum.description ?? "");
    setForumType(forum.forumType);
    setForumGroup(forum.sectionGroup ?? "Espacio de Interacción");
    setForumLocked(forum.isLocked);
  }

  async function handleUploadMaterialFile(file: File) {
    if (!courseData.virtualCourseId) {
      toast.error("Guarda primero la configuración del curso.");
      return;
    }
    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append("scope", "material");
      fd.append("courseId", courseData.virtualCourseId);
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
      setMatFileKey(payload.storageKey);
      setMatFileName(payload.fileName ?? file.name);
      setMatFileMime(payload.mimeType ?? file.type);
      setMatFileSize(payload.sizeBytes ?? file.size);
      if (!matTitle.trim()) {
        setMatTitle(file.name.replace(/\.[^/.]+$/, ""));
      }
      toast.success("Archivo cargado y listo para guardar.");
    } catch {
      toast.error("Error de red al subir el archivo.");
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleSaveMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!activeFormChoice || activeFormChoice.kind !== "material") return;
    const mType = activeFormChoice.materialType;

    await runLocked("save-material", async () => {
      if (editingMaterial) {
        const res = await updateCourseMaterialAction({
          materialId: editingMaterial.id,
          title: matTitle,
          materialType: mType,
          storagePathOrUrl: matUrl || null,
          description: matDesc || null,
          contentMarkdown: matContent || null,
          sectionGroup: matGroup || null,
          sortOrder: editingMaterial.sortOrder,
          isVisible: editingMaterial.isVisible,
          fileStorageKey: matFileKey,
          fileName: matFileName,
          fileMimeType: matFileMime,
          fileSizeBytes: matFileSize,
          liveScheduleLabel: matSchedule || null,
          courseSlug: courseData.subjectCode,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(res.message ?? "Recurso actualizado.");
      } else {
        const res = await createCourseMaterialAction({
          courseModuleId: activeModule.id,
          title: matTitle,
          materialType: mType,
          storagePathOrUrl: matUrl || null,
          description: matDesc || null,
          contentMarkdown: matContent || null,
          sectionGroup: matGroup || null,
          sortOrder: activeModule.materials.length + 1,
          isVisible: true,
          fileStorageKey: matFileKey,
          fileName: matFileName,
          fileMimeType: matFileMime,
          fileSizeBytes: matFileSize,
          liveScheduleLabel: matSchedule || null,
          courseSlug: courseData.subjectCode,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(res.message ?? "Recurso agregado.");
      }
      resetResourceForm();
      router.refresh();
    });
  }

  async function handleSaveForum(e: React.FormEvent) {
    e.preventDefault();
    if (!courseData.virtualCourseId) return;

    await runLocked("save-forum", async () => {
      if (editingForum) {
        const res = await updateCourseForumAction({
          forumId: editingForum.id,
          title: forumTitle,
          description: forumDesc || null,
          forumType,
          sectionGroup: forumGroup || null,
          sortOrder: editingForum.sortOrder,
          isVisible: editingForum.isVisible,
          isLocked: forumLocked,
          courseSlug: courseData.subjectCode,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(res.message ?? "Foro actualizado.");
      } else {
        const res = await createCourseForumAction({
          virtualCourseId: courseData.virtualCourseId as string,
          courseModuleId: activeModule.id,
          title: forumTitle,
          description: forumDesc || null,
          forumType,
          sectionGroup: forumGroup || null,
          sortOrder: moduleForums.length + 10,
          isVisible: true,
          isLocked: forumLocked,
          courseSlug: courseData.subjectCode,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(res.message ?? "Foro creado.");
      }
      resetResourceForm();
      router.refresh();
    });
  }

  async function handleToggleCompletion(
    kind: CourseCompletionKind,
    id: string
  ) {
    if (!courseData.virtualCourseId || !isStudent) return;
    const key = `${kind}:${id}`;
    const nextVal = !isItemCompleted(kind, id);
    setCompletedOverride((prev) => ({ ...prev, [key]: nextVal }));

    const res = await toggleCourseItemCompletionAction({
      virtualCourseId: courseData.virtualCourseId,
      itemKind: kind,
      itemId: id,
      completed: nextVal,
      courseSlug: courseData.subjectCode,
    });
    if (!res.ok) {
      setCompletedOverride((prev) => ({ ...prev, [key]: !nextVal }));
      toast.error(res.error);
      return;
    }
    router.refresh();
  }

  // Agrupar elementos separando por defecto Recursos (materiales) y Actividades (tareas, exámenes, foros)
  type GroupedEntry =
    | { kind: "material"; item: CourseMaterialDto }
    | { kind: "forum"; item: CourseForumDto }
    | { kind: "assignment"; item: CourseModuleDto["assignments"][number] }
    | { kind: "exam"; item: CourseOnlineExamDto };

  const groupsMap = new Map<string, GroupedEntry[]>();
  const pushToGroup = (groupName: string | null, entry: GroupedEntry) => {
    const defaultLabel =
      entry.kind === "material" ? "Recursos" : "Actividades";
    const label = groupName?.trim() || defaultLabel;
    const list = groupsMap.get(label) ?? [];
    list.push(entry);
    groupsMap.set(label, list);
  };

  for (const mat of activeModule.materials) {
    pushToGroup(mat.sectionGroup, { kind: "material", item: mat });
  }
  for (const asg of activeModule.assignments) {
    pushToGroup(asg.sectionGroup, { kind: "assignment", item: asg });
  }
  for (const ex of moduleExams) {
    pushToGroup(ex.sectionGroup, { kind: "exam", item: ex });
  }
  for (const f of moduleForums) {
    pushToGroup(f.sectionGroup, { kind: "forum", item: f });
  }

  const GROUP_ORDER: Record<string, number> = {
    "Información Curricular": 1,
    Recursos: 2,
    Actividades: 3,
    "Espacio de Interacción": 5,
  };

  const groupedSections = Array.from(groupsMap.entries()).sort(([a], [b]) => {
    const oa = GROUP_ORDER[a] ?? 4;
    const ob = GROUP_ORDER[b] ?? 4;
    if (oa !== ob) return oa - ob;
    return a.localeCompare(b, "es");
  });
  const isEmptyTopic = groupedSections.length === 0;

  return (
    <section className="space-y-4 rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
      {/* Cabecera de la pestaña de tema */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-foreground sm:text-lg">
              {activeModule.title}
            </h2>
            {!activeModule.isVisible ? (
              <Badge variant="outline" className="rounded-full text-[10px]">
                Oculto para estudiantes
              </Badge>
            ) : null}
          </div>
          {activeModule.summary ? (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {activeModule.summary}
            </p>
          ) : null}
        </div>

        {canManage ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {!activeModule.isHomeTab ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!canMoveLeft || busyKey !== null}
                  onClick={() => onMoveModule("left")}
                  title="Mover pestaña a la izquierda"
                  className="h-8 rounded-full px-2.5 text-xs"
                >
                  <ArrowLeft className="size-3.5" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!canMoveRight || busyKey !== null}
                  onClick={() => onMoveModule("right")}
                  title="Mover pestaña a la derecha"
                  className="h-8 rounded-full px-2.5 text-xs"
                >
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Button>
              </>
            ) : null}

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setModTitleDraft(activeModule.title);
                setModSummaryDraft(activeModule.summary ?? "");
                setEditingModMeta((v) => !v);
              }}
              className="h-8 rounded-full px-3 text-xs"
            >
              <Pencil className="mr-1.5 size-3" aria-hidden="true" />
              Editar tema
            </Button>

            {!activeModule.isHomeTab ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    runLocked("vis-mod", async () => {
                      const res = await toggleModuleVisibilityAction({
                        moduleId: activeModule.id,
                        isVisible: !activeModule.isVisible,
                        courseSlug: courseData.subjectCode,
                      });
                      if (res.ok) {
                        toast.success(res.message ?? "Actualizado.");
                        router.refresh();
                      } else {
                        toast.error(res.error);
                      }
                    })
                  }
                  className="h-8 rounded-full px-3 text-xs"
                >
                  {activeModule.isVisible ? (
                    <>
                      <EyeOff className="mr-1.5 size-3.5" aria-hidden="true" />
                      Ocultar
                    </>
                  ) : (
                    <>
                      <Eye className="mr-1.5 size-3.5" aria-hidden="true" />
                      Mostrar
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label="Eliminar tema"
                  onClick={() =>
                    runLocked("del-mod", async () => {
                      const res = await deleteCourseModuleAction({
                        id: activeModule.id,
                        courseSlug: courseData.subjectCode,
                      });
                      if (res.ok) {
                        toast.success(res.message ?? "Eliminado.");
                        onAfterModuleDeleted();
                        router.refresh();
                      } else {
                        toast.error(res.error);
                      }
                    })
                  }
                  className="h-8 rounded-full px-2.5 text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </Button>
              </>
            ) : null}

            <Button
              type="button"
              size="sm"
              onClick={() => {
                resetResourceForm();
                setShowPicker((v) => !v);
              }}
              className="siga-primary h-8 rounded-full border-0 px-4 text-xs font-semibold"
            >
              <Plus className="mr-1.5 size-3.5" aria-hidden="true" />
              Añadir actividad o recurso
            </Button>
          </div>
        ) : null}
      </div>

      {/* Formulario inline para renombrar tema */}
      {canManage && editingModMeta ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runLocked("edit-mod", async () => {
              const res = await updateCourseModuleAction({
                moduleId: activeModule.id,
                title: modTitleDraft,
                summary: modSummaryDraft || null,
                isVisible: activeModule.isVisible,
                courseSlug: courseData.subjectCode,
              });
              if (!res.ok) {
                toast.error(res.error);
                return;
              }
              setEditingModMeta(false);
              toast.success(res.message ?? "Tema actualizado.");
              router.refresh();
            });
          }}
          className="space-y-2.5 rounded-[16px] border border-border bg-muted/50 p-4"
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Input
              value={modTitleDraft}
              onChange={(e) => setModTitleDraft(e.target.value)}
              placeholder="Nombre de la pestaña o tema"
              required
              minLength={2}
              className="h-9 rounded-xl bg-card text-xs"
            />
            <Input
              value={modSummaryDraft}
              onChange={(e) => setModSummaryDraft(e.target.value)}
              placeholder="Descripción breve o propósito del tema (opcional)"
              className="h-9 rounded-xl bg-card text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setEditingModMeta(false)}
              className="h-8 rounded-full text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={busyKey === "edit-mod"}
              className="siga-primary h-8 rounded-full border-0 px-4 text-xs"
            >
              Guardar tema
            </Button>
          </div>
        </form>
      ) : null}

      {/* Selector visual tipo Moodle: Añadir actividad o recurso */}
      {canManage && showPicker ? (
        <div className="space-y-4 rounded-[18px] border border-border bg-muted/45 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-foreground sm:text-sm">
              Selecciona qué deseas añadir a «{activeModule.title}»
            </h3>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setShowPicker(false)}
              className="size-7 rounded-full p-0"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>

          <div className="space-y-3">
            {PICKER_GROUPS.map((group) => (
              <div key={group.groupLabel} className="space-y-2">
                <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                  {group.groupLabel}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => startCreateFromPicker(item.choice)}
                      className="siga-focus flex cursor-pointer flex-col items-start gap-1 rounded-[14px] border border-border bg-card p-3 text-left transition-colors hover:border-[var(--fy-text)] hover:bg-[var(--fy-soft)]/30"
                    >
                      <span className="text-xs font-semibold text-foreground">
                        {item.label}
                      </span>
                      <span className="text-[11px] leading-snug text-muted-foreground">
                        {item.hint}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <span className="text-[11px] font-medium text-muted-foreground">
                Evaluaciones calificables:
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onJumpToEvaluations("assignments")}
                className="h-7 rounded-full text-[11px]"
              >
                <ClipboardList className="mr-1 size-3" aria-hidden="true" />
                Crear Tarea en este tema
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onJumpToEvaluations("exams")}
                className="h-7 rounded-full text-[11px]"
              >
                <ListChecks className="mr-1 size-3" aria-hidden="true" />
                Crear Examen Online
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Formulario de creación / edición de Material o Recurso */}
      {canManage && activeFormChoice?.kind === "material" ? (
        <form
          onSubmit={handleSaveMaterial}
          className="space-y-3 rounded-[18px] border border-border bg-muted/45 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-foreground sm:text-sm">
              {editingMaterial ? "Editar recurso" : "Nuevo recurso"} ·{" "}
              {MATERIAL_TYPE_LABELS[activeFormChoice.materialType]}
            </h3>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={resetResourceForm}
              className="size-7 rounded-full p-0"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Input
              value={matTitle}
              onChange={(e) => setMatTitle(e.target.value)}
              placeholder={
                activeFormChoice.materialType === "label"
                  ? "Ej. Información Curricular / Lecturas de la semana"
                  : "Título del recurso o clase"
              }
              required
              minLength={2}
              className="h-9 rounded-xl bg-card text-xs"
            />
            <Input
              value={matGroup}
              onChange={(e) => setMatGroup(e.target.value)}
              list="siga-section-group-suggestions"
              placeholder="Sub-bloque opcional (ej. Información Curricular)"
              className="h-9 rounded-xl bg-card text-xs"
            />
            <datalist id="siga-section-group-suggestions">
              <option value="Información Curricular" />
              <option value="Espacio de Interacción" />
              <option value="Material de Estudio" />
              <option value="Clases Grabadas y Enlaces" />
              <option value="Actividades Prácticas" />
            </datalist>
          </div>

          {activeFormChoice.materialType !== "label" ? (
            <Input
              value={matDesc}
              onChange={(e) => setMatDesc(e.target.value)}
              placeholder="Descripción breve para orientar al estudiante (opcional)"
              className="h-9 rounded-xl bg-card text-xs"
            />
          ) : (
            <Textarea
              rows={2}
              value={matDesc}
              onChange={(e) => setMatDesc(e.target.value)}
              placeholder="Texto o indicación complementaria dentro de la etiqueta (opcional)"
              className="rounded-xl bg-card text-xs"
            />
          )}

          {activeFormChoice.materialType === "page" ? (
            <Textarea
              rows={6}
              value={matContent}
              onChange={(e) => setMatContent(e.target.value)}
              placeholder="Escribe el contenido completo de la página (datos del facilitador, sinóptico, desarrollo del tema...)"
              required
              minLength={4}
              className="rounded-xl bg-card text-xs"
            />
          ) : null}

          {activeFormChoice.materialType === "live_class" ? (
            <Input
              value={matSchedule}
              onChange={(e) => setMatSchedule(e.target.value)}
              placeholder="Horario o referencia (ej. Lunes y Miércoles · 8:00 AM)"
              className="h-9 rounded-xl bg-card text-xs"
            />
          ) : null}

          {["file", "pdf", "slides", "guide"].includes(
            activeFormChoice.materialType
          ) ? (
            <div className="space-y-2 rounded-xl border border-dashed border-border bg-card p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[var(--fy-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--fy-text)] hover:opacity-90">
                  <Upload className="size-3.5" aria-hidden="true" />
                  <span>
                    {uploadingFile
                      ? "Subiendo archivo..."
                      : matFileName
                        ? "Reemplazar archivo subido"
                        : "Subir archivo (PDF, Office o Imagen · máx. 10 MB)"}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.pptx,.xlsx"
                    disabled={uploadingFile}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadMaterialFile(f);
                    }}
                    className="sr-only"
                  />
                </label>

                {matFileName ? (
                  <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    Adjunto: {matFileName} {formatBytes(matFileSize)}
                  </span>
                ) : null}
              </div>

              <Input
                value={matUrl}
                onChange={(e) => setMatUrl(e.target.value)}
                placeholder="O pega un enlace externo alternativo (Google Drive, Genially, etc.)"
                className="h-8 rounded-xl bg-muted text-xs"
              />
            </div>
          ) : null}

          {["url", "video_link", "code_snippet", "live_class"].includes(
            activeFormChoice.materialType
          ) ? (
            <Input
              value={matUrl}
              onChange={(e) => setMatUrl(e.target.value)}
              placeholder="https://... (enlace de Google Meet, YouTube, GitHub o recurso web)"
              required
              className="h-9 rounded-xl bg-card text-xs"
            />
          ) : null}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={resetResourceForm}
              className="h-8 rounded-full text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={busyKey === "save-material" || uploadingFile}
              className="siga-primary h-8 rounded-full border-0 px-5 text-xs font-semibold"
            >
              {editingMaterial ? "Guardar cambios" : "Añadir al tema"}
            </Button>
          </div>
        </form>
      ) : null}

      {/* Formulario de creación / edición de Foro */}
      {canManage && activeFormChoice?.kind === "forum" ? (
        <form
          onSubmit={handleSaveForum}
          className="space-y-3 rounded-[18px] border border-border bg-muted/45 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-foreground sm:text-sm">
              {editingForum ? "Editar foro del curso" : "Nuevo foro en este tema"}
            </h3>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={resetResourceForm}
              className="size-7 rounded-full p-0"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <Input
              value={forumTitle}
              onChange={(e) => setForumTitle(e.target.value)}
              placeholder="Nombre (ej. Cartelera Informativa / Foro de Dudas)"
              required
              minLength={2}
              className="h-9 rounded-xl bg-card text-xs sm:col-span-2"
            />
            <select
              value={forumType}
              onChange={(e) => setForumType(e.target.value as CourseForumType)}
              aria-label="Tipo de foro"
              className="siga-focus h-9 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
            >
              <option value="announcements">Cartelera (Solo docente publica)</option>
              <option value="qa">Foro de Dudas (Q&A)</option>
              <option value="general">Foro General / Cafetín</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Input
              value={forumDesc}
              onChange={(e) => setForumDesc(e.target.value)}
              placeholder="Propósito o reglas de participación (opcional)"
              className="h-9 rounded-xl bg-card text-xs"
            />
            <Input
              value={forumGroup}
              onChange={(e) => setForumGroup(e.target.value)}
              placeholder="Sub-bloque (ej. Espacio de Interacción)"
              className="h-9 rounded-xl bg-card text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={forumLocked}
                onChange={(e) => setForumLocked(e.target.checked)}
              />
              <span>Cerrar foro temporalmente a nuevas participaciones</span>
            </label>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={resetResourceForm}
                className="h-8 rounded-full text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={busyKey === "save-forum"}
                className="siga-primary h-8 rounded-full border-0 px-5 text-xs font-semibold"
              >
                {editingForum ? "Guardar foro" : "Crear foro"}
              </Button>
            </div>
          </div>
        </form>
      ) : null}

      {/* Lista agrupada de recursos, foros, tareas y exámenes del tema */}
      {isEmptyTopic ? (
        <Empty className="rounded-[16px] border border-dashed border-border bg-muted/35 py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderPlus aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle className="text-sm">
              Este tema aún no tiene contenidos publicados
            </EmptyTitle>
            <EmptyDescription className="text-xs">
              {canManage
                ? "Usa «Añadir actividad o recurso» para subir guías, crear páginas, enlaces de clases o foros."
                : "Cuando tu docente publique guías, clases o actividades en esta unidad aparecerán aquí."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="space-y-5">
          {groupedSections.map(([groupLabel, entries]) => {
            const normalized = groupLabel.toLowerCase();
            const isActivitiesGroup =
              normalized === "actividades" ||
              normalized.includes("actividad") ||
              normalized.includes("evaluac");
            const isInteractionGroup =
              normalized.includes("interacc") || normalized.includes("foro");
            const isResourcesGroup =
              normalized === "recursos" ||
              normalized.includes("recurso") ||
              normalized.includes("material") ||
              normalized.includes("información curricular");

            const GroupIcon = isActivitiesGroup
              ? ClipboardList
              : isInteractionGroup
                ? MessageSquare
                : isResourcesGroup
                  ? BookOpen
                  : Layers;

            return (
            <div key={groupLabel} className="space-y-2.5">
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide uppercase",
                    isActivitiesGroup
                      ? "border border-[var(--fy-amber)]/35 bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]"
                      : isInteractionGroup
                        ? "border border-border bg-muted text-foreground"
                        : "bg-[var(--fy-700)] text-white"
                  )}
                >
                  <GroupIcon className="size-3.5" aria-hidden="true" />
                  <span>{groupLabel}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.2 text-[10px] tabular-nums",
                      isActivitiesGroup
                        ? "bg-[var(--fy-amber)]/15"
                        : isInteractionGroup
                          ? "bg-card text-muted-foreground"
                          : "bg-white/20 text-white"
                    )}
                  >
                    {entries.length}
                  </span>
                </span>
                <div className="h-px flex-1 bg-border" />
              </div>

              <div className="divide-y divide-border overflow-hidden rounded-[16px] border border-border bg-muted/25">
                {entries.map((entry) => {
                  if (entry.kind === "material") {
                    const mat = entry.item;
                    if (mat.materialType === "label") {
                      return (
                        <div
                          key={`mat-${mat.id}`}
                          className="flex flex-wrap items-start justify-between gap-2 bg-muted/60 px-4 py-3"
                        >
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-foreground sm:text-sm">
                              {mat.title}
                            </p>
                            {mat.description ? (
                              <p className="text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
                                {mat.description}
                              </p>
                            ) : null}
                          </div>
                          {canManage ? (
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => startEditMaterial(mat)}
                                className="h-7 rounded-full px-2 text-xs"
                              >
                                <Pencil className="size-3.5" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  runLocked(`del-mat-${mat.id}`, async () => {
                                    const res = await deleteCourseMaterialAction({
                                      id: mat.id,
                                      courseSlug: courseData.subjectCode,
                                    });
                                    if (res.ok) {
                                      toast.success("Etiqueta eliminada.");
                                      router.refresh();
                                    } else {
                                      toast.error(res.error);
                                    }
                                  })
                                }
                                className="h-7 rounded-full px-2 text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      );
                    }

                    const Icon = getMaterialIcon(mat.materialType);
                    const externalHref = toSafeHref(mat.storagePathOrUrl);
                    const fileHref = mat.fileStorageKey
                      ? `/api/aula-virtual/files?scope=material&id=${encodeURIComponent(mat.id)}`
                      : null;
                    const done = isItemCompleted("material", mat.id);

                    return (
                      <div
                        key={`mat-${mat.id}`}
                        className="flex flex-wrap items-center justify-between gap-3 bg-card px-4 py-3 transition-colors hover:bg-muted/25"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <span
                            className={cn(
                              "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl",
                              mat.materialType === "live_class"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                                : "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                            )}
                          >
                            <Icon className="size-4" aria-hidden="true" />
                          </span>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {mat.materialType === "page" ? (
                                <button
                                  type="button"
                                  onClick={() => setReadingPage(mat)}
                                  className="cursor-pointer text-left text-xs font-semibold text-foreground hover:text-[var(--fy-text)] sm:text-sm"
                                >
                                  {mat.title}
                                </button>
                              ) : fileHref ? (
                                <a
                                  href={fileHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-semibold text-foreground hover:text-[var(--fy-text)] sm:text-sm"
                                >
                                  {mat.title}
                                </a>
                              ) : externalHref ? (
                                <a
                                  href={externalHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-semibold text-foreground hover:text-[var(--fy-text)] sm:text-sm"
                                >
                                  {mat.title}
                                </a>
                              ) : (
                                <span className="text-xs font-semibold text-foreground sm:text-sm">
                                  {mat.title}
                                </span>
                              )}

                              <Badge
                                variant="outline"
                                className="rounded-full text-[10px]"
                              >
                                {MATERIAL_TYPE_LABELS[mat.materialType]}
                              </Badge>
                              {!mat.isVisible ? (
                                <Badge
                                  variant="secondary"
                                  className="rounded-full text-[10px]"
                                >
                                  Oculto
                                </Badge>
                              ) : null}
                            </div>

                            {mat.description ? (
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {mat.description}
                              </p>
                            ) : null}
                            {mat.liveScheduleLabel ? (
                              <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                <Calendar className="size-3" aria-hidden="true" />
                                {mat.liveScheduleLabel}
                              </p>
                            ) : null}
                            {mat.fileName ? (
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                Archivo: {mat.fileName}{" "}
                                {formatBytes(mat.fileSizeBytes)}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {mat.materialType === "page" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setReadingPage(mat)}
                              className="h-8 rounded-full px-3 text-xs font-semibold"
                            >
                              Leer página
                            </Button>
                          ) : null}

                          {fileHref ? (
                            <a
                              href={fileHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="siga-focus inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-muted px-3 text-xs font-semibold text-foreground hover:bg-card"
                            >
                              <Download className="size-3.5" aria-hidden="true" />
                              <span>Descargar</span>
                            </a>
                          ) : externalHref ? (
                            <a
                              href={externalHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={cn(
                                "siga-focus inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold",
                                mat.materialType === "live_class"
                                  ? "siga-primary"
                                  : "border border-border bg-muted text-foreground hover:bg-card"
                              )}
                            >
                              <span>
                                {mat.materialType === "live_class"
                                  ? "Unirse"
                                  : "Abrir"}
                              </span>
                              <ExternalLink
                                className="size-3"
                                aria-hidden="true"
                              />
                            </a>
                          ) : null}

                          {isStudent ? (
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleCompletion("material", mat.id)
                              }
                              className={cn(
                                "siga-focus inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border px-3 text-[11px] font-semibold transition-colors",
                                done
                                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : "border-border bg-card text-muted-foreground hover:text-foreground"
                              )}
                            >
                              <Check className="size-3" aria-hidden="true" />
                              <span>{done ? "Hecho" : "Marcar hecho"}</span>
                            </button>
                          ) : null}

                          {canManage ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => startEditMaterial(mat)}
                                aria-label="Editar recurso"
                                className="h-8 rounded-full px-2 text-xs"
                              >
                                <Pencil className="size-3.5" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  runLocked(`vis-mat-${mat.id}`, async () => {
                                    const res =
                                      await toggleMaterialVisibilityAction({
                                        materialId: mat.id,
                                        isVisible: !mat.isVisible,
                                        courseSlug: courseData.subjectCode,
                                      });
                                    if (res.ok) {
                                      toast.success(res.message ?? "Actualizado.");
                                      router.refresh();
                                    } else {
                                      toast.error(res.error);
                                    }
                                  })
                                }
                                aria-label="Cambiar visibilidad"
                                className="h-8 rounded-full px-2 text-xs"
                              >
                                {mat.isVisible ? (
                                  <Eye className="size-3.5" aria-hidden="true" />
                                ) : (
                                  <EyeOff
                                    className="size-3.5"
                                    aria-hidden="true"
                                  />
                                )}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  runLocked(`del-mat-${mat.id}`, async () => {
                                    const res = await deleteCourseMaterialAction({
                                      id: mat.id,
                                      courseSlug: courseData.subjectCode,
                                    });
                                    if (res.ok) {
                                      toast.success("Recurso eliminado.");
                                      router.refresh();
                                    } else {
                                      toast.error(res.error);
                                    }
                                  })
                                }
                                aria-label="Eliminar recurso"
                                className="h-8 rounded-full px-2 text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </div>
                    );
                  }

                  if (entry.kind === "forum") {
                    const forum = entry.item;
                    const done = isItemCompleted("forum", forum.id);
                    return (
                      <div
                        key={`forum-${forum.id}`}
                        className="flex flex-wrap items-center justify-between gap-3 bg-card px-4 py-3 transition-colors hover:bg-muted/25"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenForum(forum)}
                          className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
                        >
                          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--fy-soft)] text-[var(--fy-text)]">
                            <MessageSquare className="size-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-foreground hover:text-[var(--fy-text)] sm:text-sm">
                                {forum.title}
                              </span>
                              <Badge
                                variant="secondary"
                                className="rounded-full text-[10px]"
                              >
                                {FORUM_TYPE_LABELS[forum.forumType]}
                              </Badge>
                              <Badge
                                variant="outline"
                                className="rounded-full text-[10px] tabular-nums"
                              >
                                {forum.topicsCount}{" "}
                                {forum.topicsCount === 1 ? "tema" : "temas"}
                              </Badge>
                            </div>
                            {forum.description ? (
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {forum.description}
                              </p>
                            ) : null}
                          </div>
                        </button>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onOpenForum(forum)}
                            className="h-8 rounded-full px-3 text-xs font-semibold"
                          >
                            Entrar al foro
                          </Button>

                          {isStudent ? (
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleCompletion("forum", forum.id)
                              }
                              className={cn(
                                "siga-focus inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border px-3 text-[11px] font-semibold transition-colors",
                                done
                                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : "border-border bg-card text-muted-foreground hover:text-foreground"
                              )}
                            >
                              <Check className="size-3" aria-hidden="true" />
                              <span>{done ? "Hecho" : "Marcar hecho"}</span>
                            </button>
                          ) : null}

                          {canManage ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => startEditForum(forum)}
                                aria-label="Editar foro"
                                className="h-8 rounded-full px-2 text-xs"
                              >
                                <Pencil className="size-3.5" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  runLocked(`del-for-${forum.id}`, async () => {
                                    const res = await deleteCourseForumAction({
                                      id: forum.id,
                                      courseSlug: courseData.subjectCode,
                                    });
                                    if (res.ok) {
                                      toast.success("Foro eliminado.");
                                      router.refresh();
                                    } else {
                                      toast.error(res.error);
                                    }
                                  })
                                }
                                aria-label="Eliminar foro"
                                className="h-8 rounded-full px-2 text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </div>
                    );
                  }

                  if (entry.kind === "assignment") {
                    const asg = entry.item;
                    const done =
                      Boolean(asg.mySubmission) ||
                      isItemCompleted("assignment", asg.id);
                    return (
                      <div
                        key={`asg-${asg.id}`}
                        className="flex flex-wrap items-center justify-between gap-3 bg-card px-4 py-3 transition-colors hover:bg-muted/25"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]">
                            <ClipboardList className="size-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-foreground sm:text-sm">
                                {asg.title}
                              </span>
                              <Badge
                                variant="outline"
                                className="rounded-full text-[10px]"
                              >
                                Tarea evaluable
                              </Badge>
                              {asg.mySubmission ? (
                                <Badge className="rounded-full bg-emerald-600 text-[10px] text-white">
                                  <CheckCircle2
                                    className="mr-1 size-3"
                                    aria-hidden="true"
                                  />
                                  Entregada
                                </Badge>
                              ) : null}
                            </div>
                            <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                              {asg.instructions}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onJumpToEvaluations("assignments")}
                            className="h-8 rounded-full px-3 text-xs font-semibold"
                          >
                            {isStudent ? "Entregar / Ver" : "Revisar entregas"}
                          </Button>
                          {isStudent ? (
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleCompletion("assignment", asg.id)
                              }
                              className={cn(
                                "siga-focus inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border px-3 text-[11px] font-semibold transition-colors",
                                done
                                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : "border-border bg-card text-muted-foreground hover:text-foreground"
                              )}
                            >
                              <Check className="size-3" aria-hidden="true" />
                              <span>{done ? "Hecho" : "Marcar hecho"}</span>
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  }

                  // exam
                  const ex = entry.item;
                  const done =
                    ex.myAttemptsCount > 0 || isItemCompleted("exam", ex.id);
                  return (
                    <div
                      key={`exam-${ex.id}`}
                      className="flex flex-wrap items-center justify-between gap-3 bg-card px-4 py-3 transition-colors hover:bg-muted/25"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--fy-soft)] text-[var(--fy-text)]">
                          <ListChecks className="size-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-foreground sm:text-sm">
                              {ex.title}
                            </span>
                            <Badge
                              className={cn(
                                "rounded-full text-[10px]",
                                ex.isCurrentlyOpen
                                  ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                                  : "bg-muted text-muted-foreground"
                              )}
                            >
                              {ex.isCurrentlyOpen ? "Disponible" : "Programado"}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                            Duración: {ex.durationMinutes} min · Intentos:{" "}
                            {ex.maxAttempts}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => onJumpToEvaluations("exams")}
                          className="h-8 rounded-full px-3 text-xs font-semibold"
                        >
                          {isStudent ? "Ir al examen" : "Gestionar examen"}
                        </Button>
                        {isStudent ? (
                          <button
                            type="button"
                            onClick={() =>
                              void handleToggleCompletion("exam", ex.id)
                            }
                            className={cn(
                              "siga-focus inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border px-3 text-[11px] font-semibold transition-colors",
                              done
                                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "border-border bg-card text-muted-foreground hover:text-foreground"
                            )}
                          >
                            <Check className="size-3" aria-hidden="true" />
                            <span>{done ? "Hecho" : "Marcar hecho"}</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* Modal lector seguro para Páginas de Contenido */}
      {readingPage ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={readingPage.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-[22px] border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/50 px-5 py-4">
              <div>
                <Badge className="rounded-full bg-[var(--fy-soft)] text-[10px] text-[var(--fy-text)]">
                  Página de Contenido
                </Badge>
                <h3 className="mt-1 text-base font-semibold text-foreground">
                  {readingPage.title}
                </h3>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setReadingPage(null)}
                aria-label="Cerrar lectura"
                className="size-8 rounded-full p-0"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-5 text-xs leading-relaxed whitespace-pre-line text-foreground sm:text-sm">
              {readingPage.description ? (
                <p className="rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
                  {readingPage.description}
                </p>
              ) : null}
              <p>{readingPage.contentMarkdown || "Sin contenido redactado."}</p>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
