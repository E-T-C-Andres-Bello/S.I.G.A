export type EvaluationType =
  | "exam_online"
  | "assignment_lms"
  | "lab_mention"
  | "classroom_activity"
  | "project";

export const EVALUATION_TYPE_LABELS: Record<EvaluationType, string> = {
  exam_online: "Examen Online (Aula Virtual)",
  assignment_lms: "Entrega de Tarea / Guía",
  lab_mention: "Práctica de Especialidad (Lab)",
  classroom_activity: "Actividad Presencial en Aula",
  project: "Proyecto / Exposición",
};

export interface TeacherSectionAssignment {
  assignmentId: string;
  sectionId: string;
  sectionFullName: string;
  gradeYear: number;
  sectionLetter: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  gradingScale: string;
  mencionName: string | null;
  mencionCode: string | null;
  schoolYearId: string;
  schoolYearCode: string;
}

export interface MomentoOption {
  id: string;
  number: number;
  name: string;
  status: "scheduled" | "open" | "locked" | "closed";
  startDate: string | null;
  endDate: string | null;
}

export interface EvaluationItemDto {
  id?: string;
  title: string;
  evaluationType: EvaluationType;
  weightPercent: number;
  maxPoints: number;
  scheduledDate: string | null;
}

export interface EvaluationPlanDto {
  id?: string;
  teacherAssignmentId: string;
  momentoId: string;
  title: string;
  planningAiNotes: string | null;
  status: "draft" | "published" | "locked";
  items: EvaluationItemDto[];
  totalWeight: number;
}

export type AttendanceRecordStatus = "present" | "absent" | "late" | "justified";

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceRecordStatus, string> = {
  present: "Presente",
  absent: "Ausente",
  late: "Tardanza",
  justified: "Justificada",
};

export interface SectionStudentItem {
  enrollmentId: string;
  studentUserId: string;
  firstName: string;
  lastName: string;
  cedula: string;
  avatarWebpUrl: string | null;
  status: AttendanceRecordStatus;
  note?: string;
}

export interface ClassDiaryEntryDto {
  id: string;
  teacherAssignmentId: string;
  entryDate: string;
  topicCovered: string;
  classroomIncidents: string | null;
  deriveToOrientation: boolean;
  createdAt: string;
}

export interface TeacherAbsenceDto {
  id: string;
  absenceDate: string;
  reasonCategory: "medical" | "personal" | "institutional";
  observation: string | null;
  status: "reported" | "acknowledged" | "reorganized";
  affectedBlocks: string[];
  createdAt: string;
}

export const TEACHER_ABSENCE_REASON_LABELS: Record<
  TeacherAbsenceDto["reasonCategory"],
  string
> = {
  personal: "Causa Personal",
  medical: "Causa Médica",
  institutional: "Comisión Institucional",
};

export const TEACHER_ABSENCE_STATUS_LABELS: Record<
  TeacherAbsenceDto["status"],
  string
> = {
  reported: "Reportado",
  acknowledged: "Recibido",
  reorganized: "Reorganizado",
};

export type AudiovisualCategory =
  | "videobeam"
  | "laptop"
  | "audio"
  | "didactic_kit";

export const AUDIOVISUAL_CATEGORY_LABELS: Record<AudiovisualCategory, string> = {
  videobeam: "Videobeam / Proyector",
  laptop: "Laptop / Equipo Móvil",
  audio: "Sonido y Micrófonos",
  didactic_kit: "Kit Didáctico",
};

export type AudiovisualCondition = "available" | "damaged" | "retired";

export type AudiovisualReservationStatus =
  | "reserved"
  | "checked_out"
  | "returned"
  | "cancelled";

export const AUDIOVISUAL_STATUS_LABELS: Record<
  AudiovisualReservationStatus,
  string
> = {
  reserved: "Reservado",
  checked_out: "En Uso",
  returned: "Devuelto",
  cancelled: "Cancelado",
};

export interface AudiovisualResourceDto {
  id: string;
  assetQrCode: string;
  name: string;
  category: AudiovisualCategory;
  conditionStatus: AudiovisualCondition;
}

export interface AudiovisualReservationDto {
  id: string;
  resourceId: string;
  resourceName: string;
  resourceCategory: AudiovisualCategory;
  assetQrCode: string;
  teacherName: string;
  isOwn: boolean;
  reservedDate: string;
  blockStart: string;
  blockEnd: string;
  purpose: string;
  status: AudiovisualReservationStatus;
}

export interface DocenteScheduleBlockDto {
  id: string;
  dayOfWeek: number;
  blockLabel: string;
  startTime: string;
  endTime: string;
  roomLabel: string;
  subjectName: string;
  sectionFullName: string;
}

export interface DocenteHomeDashboardData {
  schoolYearName: string | null;
  activeMomento: MomentoOption | null;
  assignments: TeacherSectionAssignment[];
  totalStudentsCovered: number;
  publishedPlansCount: number;
  draftPlansCount: number;
  attendanceSessionsCount: number;
  diaryEntriesCount: number;
  upcomingReservationsCount: number;
  assignedInternsCount: number;
  scheduleBlocks: DocenteScheduleBlockDto[];
}

export type LiteralGrade = "A" | "B" | "C" | "D" | "E";

export interface GradebookPlanItem {
  id: string;
  title: string;
  evaluationType: EvaluationType;
  weightPercent: number;
  maxPoints: number;
  scheduledDate: string | null;
}

export interface GradebookScoreCell {
  scoreId: string;
  numericScore: number | null;
  literalGrade: LiteralGrade | null;
  source: string;
  updatedAt: string;
}

export interface GradebookStudentRow {
  enrollmentId: string;
  studentUserId: string;
  firstName: string;
  lastName: string;
  cedula: string;
  avatarWebpUrl: string | null;
  scoresByItemId: Record<string, GradebookScoreCell>;
  rawWeightedAvg: number | null;
  finalNumeric: number | null;
  finalLiteral: LiteralGrade | null;
  qualitativeObservation: string | null;
  isLocked: boolean;
  reopenedUntil: string | null;
  attendancePercent: number | null;
}

export interface GradebookMatrixDto {
  assignment: TeacherSectionAssignment;
  curriculumSubjectId: string;
  momento: MomentoOption & {
    gradeEntryOpenAt: string | null;
    gradeEntryCloseAt: string | null;
  };
  plan: {
    id: string;
    title: string;
    status: "draft" | "published" | "locked";
    totalWeight: number;
  } | null;
  items: GradebookPlanItem[];
  students: GradebookStudentRow[];
  canEditMomento: boolean;
  lockReason: string | null;
}
