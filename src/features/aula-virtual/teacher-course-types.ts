export type CourseMaterialType =
  | "pdf"
  | "slides"
  | "video_link"
  | "code_snippet"
  | "guide";

export type ExamQuestionType =
  | "single_choice"
  | "multiple_choice"
  | "true_false";

export const MATERIAL_TYPE_LABELS: Record<CourseMaterialType, string> = {
  pdf: "Guía PDF",
  slides: "Presentación / Láminas",
  video_link: "Video Explicativo",
  code_snippet: "Práctica / Código",
  guide: "Guía de Estudio",
};

export const QUESTION_TYPE_LABELS: Record<ExamQuestionType, string> = {
  single_choice: "Selección Simple",
  multiple_choice: "Selección Múltiple",
  true_false: "Verdadero o Falso",
};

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
  storagePathOrUrl: string;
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
  linkedEvaluationItemId: string | null;
  submissions: CourseAssignmentSubmissionDto[];
  mySubmission: CourseAssignmentSubmissionDto | null;
}

export interface CourseModuleDto {
  id: string;
  title: string;
  sortOrder: number;
  isVisible: boolean;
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

export interface AulaVirtualCourseWorkspaceData {
  mode: "teacher" | "supervisor" | "student";
  canEdit: boolean;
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
  siblingSections: CourseSiblingSectionDto[];
  modules: CourseModuleDto[];
  exams: CourseOnlineExamDto[];
  evaluationItems: CourseEvaluationItemOptionDto[];
}
