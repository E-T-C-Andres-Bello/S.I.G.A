export type CourseMaterialType =
  | "pdf"
  | "slides"
  | "video_link"
  | "code_snippet"
  | "guide"
  | "live_class"
  | "url"
  | "page"
  | "label"
  | "file";

export type ExamQuestionType =
  | "single_choice"
  | "multiple_choice"
  | "true_false";

export type CourseForumType = "announcements" | "qa" | "general";

export type CourseCompletionKind = "material" | "assignment" | "exam" | "forum";

export const MATERIAL_TYPE_LABELS: Record<CourseMaterialType, string> = {
  pdf: "Guía PDF",
  slides: "Presentación / Láminas",
  video_link: "Video Explicativo",
  code_snippet: "Práctica / Código",
  guide: "Guía de Estudio",
  live_class: "Clase en Vivo",
  url: "Enlace Externo",
  page: "Página de Contenido",
  label: "Etiqueta / Sub-bloque",
  file: "Archivo Adjunto",
};

export const FORUM_TYPE_LABELS: Record<CourseForumType, string> = {
  announcements: "Cartelera Informativa (Solo Docente)",
  qa: "Foro de Dudas y Respuestas",
  general: "Foro General / Debate",
};

export const QUESTION_TYPE_LABELS: Record<ExamQuestionType, string> = {
  single_choice: "Selección Simple",
  multiple_choice: "Selección Múltiple",
  true_false: "Verdadero o Falso",
};

export interface CourseLiveLinkDto {
  id: string;
  title: string;
  platform: "google_meet" | "zoom" | "jitsi" | "youtube" | "other";
  url: string;
  scheduleLabel: string;
  sectionHint: string;
}

export interface CourseSiblingSectionDto {
  teacherAssignmentId: string;
  sectionLabel: string;
  teacherName: string;
  isPublished: boolean;
}

export interface CourseMaterialDto {
  id: string;
  courseModuleId: string;
  title: string;
  materialType: CourseMaterialType;
  storagePathOrUrl: string | null;
  description: string | null;
  contentMarkdown: string | null;
  sectionGroup: string | null;
  sortOrder: number;
  isVisible: boolean;
  fileStorageKey: string | null;
  fileName: string | null;
  fileMimeType: string | null;
  fileSizeBytes: number | null;
  liveScheduleLabel: string | null;
  ragStatus: string;
  createdAt: string;
}

export interface AssignmentAiPreEvaluationDto {
  suggestedScore: number;
  maxSimilarityPercent: number;
  similarSubmissionCount: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  analyzedAt: string;
}

export interface CourseAssignmentSubmissionDto {
  id: string;
  assignmentId: string;
  enrollmentId: string;
  studentName: string;
  studentCedula: string | null;
  filePath: string | null;
  fileStorageKey: string | null;
  fileName: string | null;
  fileMimeType: string | null;
  fileSizeBytes: number | null;
  textAnswer: string | null;
  submittedAt: string;
  isLate: boolean;
  teacherFeedback: string | null;
  aiPreEvaluation: AssignmentAiPreEvaluationDto | null;
  syncedScore: number | null;
  syncedLiteral: string | null;
}

export interface CourseAssignmentDto {
  id: string;
  courseModuleId: string;
  title: string;
  instructions: string;
  dueAt: string | null;
  allowLate: boolean;
  rubricItems: Array<{ criteria: string; maxPoints: number }>;
  sectionGroup: string | null;
  sortOrder: number;
  isVisible: boolean;
  linkedEvaluationItemId: string | null;
  submissions: CourseAssignmentSubmissionDto[];
  mySubmission: CourseAssignmentSubmissionDto | null;
}

export interface CourseForumDto {
  id: string;
  virtualCourseId: string;
  courseModuleId: string | null;
  title: string;
  description: string | null;
  forumType: CourseForumType;
  sectionGroup: string | null;
  sortOrder: number;
  isVisible: boolean;
  isLocked: boolean;
  topicsCount: number;
  lastActivityAt: string | null;
}

export interface CourseForumPostDto {
  id: string;
  topicId: string;
  authorUserId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  authorIsTeacher: boolean;
  parentPostId: string | null;
  body: string;
  isTeacherEndorsed: boolean;
  createdAt: string;
}

export interface CourseForumTopicDto {
  id: string;
  forumId: string;
  authorUserId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  authorIsTeacher: boolean;
  title: string;
  body: string;
  isPinned: boolean;
  isLocked: boolean;
  postsCount: number;
  createdAt: string;
  updatedAt: string;
  posts: CourseForumPostDto[];
}

export interface CourseModuleDto {
  id: string;
  title: string;
  summary: string | null;
  sortOrder: number;
  isVisible: boolean;
  isHomeTab: boolean;
  materials: CourseMaterialDto[];
  assignments: CourseAssignmentDto[];
}

export interface CourseExamQuestionTeacherDto {
  id: string;
  questionType: ExamQuestionType;
  prompt: string;
  options: string[];
  correctAnswer: number | number[];
  points: number;
  generatedByAi: boolean;
  sortOrder: number;
}

export interface CourseOnlineExamDto {
  id: string;
  courseModuleId: string | null;
  sectionGroup: string | null;
  sortOrder: number;
  title: string;
  opensAt: string;
  closesAt: string;
  isCurrentlyOpen: boolean;
  durationMinutes: number;
  maxAttempts: number;
  syncToEvaluationItemId: string | null;
  questionCount: number;
  questions: CourseExamQuestionTeacherDto[];
  myAttemptsCount: number;
  myBestScore: number | null;
  myAttempts: Array<{
    attemptNumber: number;
    computedScore: number | null;
    submittedAt: string | null;
  }>;
  attemptsSummary: Array<{
    id: string;
    studentName: string;
    attemptNumber: number;
    computedScore: number | null;
    submittedAt: string | null;
  }>;
}

export interface CourseEvaluationItemOptionDto {
  id: string;
  title: string;
  evaluationType: string;
  weightPercent: number;
  maxPoints: number;
  momentoName: string;
  planStatus: "draft" | "published" | "locked";
  linkedAssignmentId: string | null;
  linkedExamId: string | null;
}

export interface CourseParticipantDto {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  courseRole: "teacher" | "student";
  lastAccessedAt: string | null;
  completedItemsCount: number;
  cedula: string | null;
}

export interface CourseGradebookRowDto {
  evaluationItemId: string;
  title: string;
  evaluationType: string;
  momentoNumber: number;
  momentoName: string;
  weightPercent: number;
  maxPoints: number;
  scheduledDate: string | null;
  myNumericScore: number | null;
  myLiteralGrade: string | null;
  courseAverageScore: number | null;
  gradedStudentsCount: number;
  totalStudentsCount: number;
}

export interface CourseMomentFinalSummaryDto {
  momentoNumber: number;
  momentoName: string;
  finalNumeric: number | null;
  finalLiteral: string | null;
}

export interface AulaVirtualCourseWorkspaceData {
  mode: "teacher" | "supervisor" | "student";
  canEdit: boolean;
  currentUserId: string;
  myEnrollmentId: string | null;
  teacherAssignmentId: string | null;
  virtualCourseId: string | null;
  curriculumSubjectId: string;
  subjectCode: string;
  subjectName: string;
  gradingScale: "NUMERIC_1_20" | "LITERAL_A_E";
  sectionLabel: string | null;
  teacherName: string | null;
  mencionName: string | null;
  gradeYear: number | null;
  welcomeMessage: string;
  aiTutorEnabled: boolean;
  isPublished: boolean;
  templateInitialized: boolean;
  bannerUrl: string | null;
  accentColor: string | null;
  coursePurpose: string | null;
  curricularCompetency: string | null;
  professionalCompetency: string | null;
  facilitatorBio: string | null;
  facilitatorEmail: string | null;
  facilitatorContactUrl: string | null;
  scheduleNotes: string | null;
  liveLinks: CourseLiveLinkDto[];
  siblingSections: CourseSiblingSectionDto[];
  modules: CourseModuleDto[];
  exams: CourseOnlineExamDto[];
  forums: CourseForumDto[];
  participants: CourseParticipantDto[];
  gradebookItems: CourseGradebookRowDto[];
  momentFinals: CourseMomentFinalSummaryDto[];
  completedKeys: string[];
  evaluationItems: CourseEvaluationItemOptionDto[];
}
