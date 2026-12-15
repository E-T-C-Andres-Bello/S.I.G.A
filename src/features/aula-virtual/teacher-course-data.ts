import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { isNeonDatabaseConfigured, withUserDb } from "@/lib/db/neon";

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

interface StaffMatchRow {
  teacher_assignment_id: string;
  curriculum_subject_id: string;
  subject_code: string;
  subject_name: string;
  grading_scale: "NUMERIC_1_20" | "LITERAL_A_E";
  grade_year: number;
  section_letter: string;
  mencion_name: string | null;
  teacher_user_id: string;
  teacher_name: string;
  virtual_course_id: string | null;
  welcome_message: string | null;
  ai_tutor_enabled: boolean | null;
  is_published: boolean | null;
}

interface StudentMatchRow {
  enrollment_id: string;
  curriculum_subject_id: string;
  subject_code: string;
  subject_name: string;
  grading_scale: "NUMERIC_1_20" | "LITERAL_A_E";
  grade_year: number;
  section_letter: string;
  mencion_name: string | null;
  teacher_assignment_id: string | null;
  teacher_name: string | null;
  virtual_course_id: string | null;
  welcome_message: string | null;
  ai_tutor_enabled: boolean | null;
  is_published: boolean | null;
}

function parseRubric(raw: unknown): Array<{ criteria: string; maxPoints: number }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const rec = item as Record<string, unknown>;
      const criteria =
        typeof rec.criteria === "string" ? rec.criteria.trim() : "";
      const maxPoints = Number(rec.maxPoints ?? rec.max_points ?? 0);
      if (!criteria || !Number.isFinite(maxPoints) || maxPoints <= 0) return null;
      return { criteria, maxPoints };
    })
    .filter((v): v is { criteria: string; maxPoints: number } => v !== null);
}

function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => String(item ?? "").trim()).filter(Boolean);
}

function parseCorrectAnswer(raw: unknown): number | number[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => Number(item))
      .filter((n) => Number.isInteger(n) && n >= 0)
      .sort((a, b) => a - b);
  }
  const num = Number(raw);
  return Number.isInteger(num) && num >= 0 ? num : 0;
}

export async function getAulaVirtualCourseWorkspaceData(
  profile: DashboardUserProfile,
  courseParam: string,
  requestedAssignmentId?: string | null
): Promise<AulaVirtualCourseWorkspaceData | null> {
  if (!isNeonDatabaseConfigured()) return null;

  const cleanParam = decodeURIComponent(courseParam).trim();
  const cleanCode = cleanParam.toUpperCase();
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      cleanParam
    );

  const authSession = {
    authUserId: profile.authUserId,
    email: profile.authEmail,
  };

  const isStudent = profile.primaryRole === "estudiante";
  const isTeacherOwn = profile.primaryRole === "docente";

  return withUserDb(authSession, async (client) => {
    if (isStudent) {
      const studentRes = await client.query<StudentMatchRow>(
        `WITH active_enr AS (
           SELECT e.id AS enrollment_id,
                  e.section_id,
                  e.school_year_id,
                  e.grade_year,
                  e.mencion_id,
                  s.section_letter,
                  m.name AS mencion_name
             FROM public.enrollments e
             JOIN public.school_years sy ON sy.id = e.school_year_id AND sy.is_current = true
             LEFT JOIN public.sections s ON s.id = e.section_id
             LEFT JOIN public.menciones m ON m.id = e.mencion_id
            WHERE e.student_user_id = $1::uuid
              AND e.deleted_at IS NULL
            ORDER BY e.created_at DESC
            LIMIT 1
         )
         SELECT ae.enrollment_id,
                cs.id AS curriculum_subject_id,
                subj.code AS subject_code,
                subj.name AS subject_name,
                subj.grading_scale,
                ae.grade_year,
                COALESCE(ae.section_letter, 'A') AS section_letter,
                ae.mencion_name,
                ta.id AS teacher_assignment_id,
                CASE WHEN u.id IS NOT NULL THEN TRIM(u.first_name || ' ' || u.last_name) ELSE NULL END AS teacher_name,
                vc.id AS virtual_course_id,
                vc.welcome_message,
                vc.ai_tutor_enabled,
                vc.is_published
           FROM active_enr ae
           JOIN public.curriculum_subjects cs
             ON cs.grade_year = ae.grade_year
            AND cs.is_active = true
            AND (cs.mencion_id IS NULL OR cs.mencion_id = ae.mencion_id)
           JOIN public.subjects subj ON subj.id = cs.subject_id
           LEFT JOIN public.teacher_assignments ta
             ON ta.curriculum_subject_id = cs.id
            AND ta.section_id = ae.section_id
            AND ta.school_year_id = ae.school_year_id
            AND ta.is_active = true
           LEFT JOIN public.users u ON u.id = ta.teacher_user_id
           LEFT JOIN public.virtual_courses vc ON vc.teacher_assignment_id = ta.id
          WHERE UPPER(subj.code) = $2
             OR ($3::boolean AND (cs.id::text = $4 OR vc.id::text = $4 OR ta.id::text = $4))
          LIMIT 1`,
        [profile.internalUserId, cleanCode, isUuid, cleanParam]
      );

      const matched = studentRes.rows[0];
      if (!matched) return null;

      if (!matched.virtual_course_id || !matched.is_published) {
        return {
          mode: "student",
          canEdit: false,
          teacherAssignmentId: matched.teacher_assignment_id,
          virtualCourseId: matched.virtual_course_id,
          curriculumSubjectId: matched.curriculum_subject_id,
          subjectCode: matched.subject_code,
          subjectName: matched.subject_name,
          gradingScale: matched.grading_scale,
          sectionLabel: `${matched.grade_year}.º Año · Sec. ${matched.section_letter}${matched.mencion_name ? ` · ${matched.mencion_name}` : ""}`,
          teacherName: matched.teacher_name,
          mencionName: matched.mencion_name,
          gradeYear: matched.grade_year,
          welcomeMessage:
            matched.welcome_message ??
            "Tu docente está preparando las unidades de aprendizaje de esta asignatura.",
          aiTutorEnabled: matched.ai_tutor_enabled ?? true,
          isPublished: false,
          siblingSections: [],
          modules: [],
          exams: [],
          evaluationItems: [],
        };
      }

      const [modRes, matRes, asgRes, subRes, examRes, attRes] = await Promise.all([
        client.query<{
          id: string;
          title: string;
          sort_order: number;
          is_visible: boolean;
        }>(
          `SELECT id, title, sort_order, is_visible
             FROM public.course_modules
            WHERE virtual_course_id = $1::uuid
              AND is_visible = true
            ORDER BY sort_order ASC, created_at ASC`,
          [matched.virtual_course_id]
        ),
        client.query<{
          id: string;
          course_module_id: string;
          title: string;
          material_type: CourseMaterialType;
          storage_path_or_url: string;
          rag_status: string;
          created_at: string;
        }>(
          `SELECT m.id, m.course_module_id, m.title, m.material_type, m.storage_path_or_url, m.rag_status, m.created_at
             FROM public.course_materials m
             JOIN public.course_modules cm ON cm.id = m.course_module_id
            WHERE cm.virtual_course_id = $1::uuid
              AND cm.is_visible = true
            ORDER BY m.created_at ASC`,
          [matched.virtual_course_id]
        ),
        client.query<{
          id: string;
          course_module_id: string;
          title: string;
          instructions: string;
          due_at: string | null;
          allow_late: boolean;
          rubric_json: unknown;
        }>(
          `SELECT a.id, a.course_module_id, a.title, a.instructions, a.due_at, a.allow_late, a.rubric_json
             FROM public.assignments a
             JOIN public.course_modules cm ON cm.id = a.course_module_id
            WHERE cm.virtual_course_id = $1::uuid
              AND cm.is_visible = true
            ORDER BY a.created_at ASC`,
          [matched.virtual_course_id]
        ),
        client.query<{
          id: string;
          assignment_id: string;
          enrollment_id: string;
          file_path: string | null;
          text_answer: string | null;
          submitted_at: string;
          is_late: boolean;
          teacher_feedback: string | null;
        }>(
          `SELECT s.id, s.assignment_id, s.enrollment_id, s.file_path, s.text_answer, s.submitted_at, s.is_late, s.teacher_feedback
             FROM public.assignment_submissions s
            WHERE s.enrollment_id = $1::uuid`,
          [matched.enrollment_id]
        ),
        client.query<{
          id: string;
          title: string;
          opens_at: string;
          closes_at: string;
          duration_minutes: number;
          max_attempts: number;
          sync_to_evaluation_item_id: string | null;
        }>(
          `SELECT id, title, opens_at, closes_at, duration_minutes, max_attempts, sync_to_evaluation_item_id
             FROM public.online_exams
            WHERE virtual_course_id = $1::uuid
            ORDER BY opens_at DESC`,
          [matched.virtual_course_id]
        ),
        client.query<{
          online_exam_id: string;
          computed_score: string | number | null;
        }>(
          `SELECT online_exam_id, computed_score
             FROM public.exam_attempts
            WHERE enrollment_id = $1::uuid`,
          [matched.enrollment_id]
        ),
      ]);

      const subByAssignment = new Map<string, CourseAssignmentSubmissionDto>();
      for (const s of subRes.rows) {
        subByAssignment.set(s.assignment_id, {
          id: s.id,
          assignmentId: s.assignment_id,
          enrollmentId: s.enrollment_id,
          studentName: `${profile.firstName} ${profile.lastName}`,
          studentCedula: profile.cedula,
          filePath: s.file_path,
          textAnswer: s.text_answer,
          submittedAt: s.submitted_at,
          isLate: s.is_late,
          teacherFeedback: s.teacher_feedback,
          syncedScore: null,
          syncedLiteral: null,
        });
      }

      const matsByMod = new Map<string, CourseMaterialDto[]>();
      for (const mat of matRes.rows) {
        const list = matsByMod.get(mat.course_module_id) ?? [];
        list.push({
          id: mat.id,
          courseModuleId: mat.course_module_id,
          title: mat.title,
          materialType: mat.material_type,
          storagePathOrUrl: mat.storage_path_or_url,
          ragStatus: mat.rag_status,
          createdAt: mat.created_at,
        });
        matsByMod.set(mat.course_module_id, list);
      }

      const asgByMod = new Map<string, CourseAssignmentDto[]>();
      for (const a of asgRes.rows) {
        const list = asgByMod.get(a.course_module_id) ?? [];
        list.push({
          id: a.id,
          courseModuleId: a.course_module_id,
          title: a.title,
          instructions: a.instructions,
          dueAt: a.due_at,
          allowLate: a.allow_late,
          rubricItems: parseRubric(a.rubric_json),
          linkedEvaluationItemId: null,
          submissions: [],
          mySubmission: subByAssignment.get(a.id) ?? null,
        });
        asgByMod.set(a.course_module_id, list);
      }

      const attemptsByExam = new Map<string, number[]>();
      for (const att of attRes.rows) {
        const list = attemptsByExam.get(att.online_exam_id) ?? [];
        if (att.computed_score !== null) {
          list.push(Number(att.computed_score));
        } else {
          list.push(0);
        }
        attemptsByExam.set(att.online_exam_id, list);
      }

      return {
        mode: "student",
        canEdit: false,
        teacherAssignmentId: matched.teacher_assignment_id,
        virtualCourseId: matched.virtual_course_id,
        curriculumSubjectId: matched.curriculum_subject_id,
        subjectCode: matched.subject_code,
        subjectName: matched.subject_name,
        gradingScale: matched.grading_scale,
        sectionLabel: `${matched.grade_year}.º Año · Sec. ${matched.section_letter}${matched.mencion_name ? ` · ${matched.mencion_name}` : ""}`,
        teacherName: matched.teacher_name,
        mencionName: matched.mencion_name,
        gradeYear: matched.grade_year,
        welcomeMessage:
          matched.welcome_message ??
          "Bienvenido al Aula Virtual de esta asignatura.",
        aiTutorEnabled: matched.ai_tutor_enabled ?? true,
        isPublished: true,
        siblingSections: [],
        modules: modRes.rows.map((m) => ({
          id: m.id,
          title: m.title,
          sortOrder: m.sort_order,
          isVisible: m.is_visible,
          materials: matsByMod.get(m.id) ?? [],
          assignments: asgByMod.get(m.id) ?? [],
        })),
        exams: examRes.rows.map((ex) => {
          const scores = attemptsByExam.get(ex.id) ?? [];
          const nowMs = Date.now();
          const isCurrentlyOpen =
            nowMs >= Date.parse(ex.opens_at) &&
            nowMs <= Date.parse(ex.closes_at);
          return {
            id: ex.id,
            title: ex.title,
            opensAt: ex.opens_at,
            closesAt: ex.closes_at,
            isCurrentlyOpen,
            durationMinutes: ex.duration_minutes,
            maxAttempts: ex.max_attempts,
            syncToEvaluationItemId: ex.sync_to_evaluation_item_id,
            questionCount: 0,
            questions: [],
            myAttemptsCount: scores.length,
            myBestScore: scores.length > 0 ? Math.max(...scores) : null,
            attemptsSummary: [],
          };
        }),
        evaluationItems: [],
      };
    }

    // Modo Docente / Supervisión Académica
    const staffMatchesRes = await client.query<StaffMatchRow>(
      `SELECT ta.id AS teacher_assignment_id,
              cs.id AS curriculum_subject_id,
              subj.code AS subject_code,
              subj.name AS subject_name,
              subj.grading_scale,
              sec.grade_year,
              sec.section_letter,
              m.name AS mencion_name,
              ta.teacher_user_id,
              TRIM(u.first_name || ' ' || u.last_name) AS teacher_name,
              vc.id AS virtual_course_id,
              vc.welcome_message,
              vc.ai_tutor_enabled,
              vc.is_published
         FROM public.teacher_assignments ta
         JOIN public.school_years sy ON sy.id = ta.school_year_id AND sy.is_current = true
         JOIN public.sections sec ON sec.id = ta.section_id
         LEFT JOIN public.menciones m ON m.id = sec.mencion_id
         JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
         JOIN public.subjects subj ON subj.id = cs.subject_id
         JOIN public.users u ON u.id = ta.teacher_user_id
         LEFT JOIN public.virtual_courses vc ON vc.teacher_assignment_id = ta.id
        WHERE ta.is_active = true
          AND (NOT $1::boolean OR ta.teacher_user_id = $2::uuid)
          AND (
            UPPER(subj.code) = $3
            OR ($4::boolean AND (
              ta.id::text = $5
              OR vc.id::text = $5
              OR cs.id::text = $5
            ))
          )
        ORDER BY sec.grade_year ASC, sec.section_letter ASC
        LIMIT 30`,
      [isTeacherOwn, profile.internalUserId, cleanCode, isUuid, cleanParam]
    );

    const matches = staffMatchesRes.rows;
    if (matches.length === 0) return null;

    const selected =
      (requestedAssignmentId
        ? matches.find((m) => m.teacher_assignment_id === requestedAssignmentId)
        : undefined) ?? matches[0];

    const canEdit =
      selected.teacher_user_id === profile.internalUserId ||
      profile.primaryRole === "direccion" ||
      profile.primaryRole === "subdirector_academico" ||
      profile.primaryRole === "subdirector_tecnico";

    const evalItemsRes = await client.query<{
      id: string;
      title: string;
      evaluation_type: string;
      weight_percent: string | number;
      max_points: string | number;
      momento_name: string;
      plan_status: "draft" | "published" | "locked";
      linked_assignment_id: string | null;
      linked_exam_id: string | null;
    }>(
      `SELECT ei.id,
              ei.title,
              ei.evaluation_type,
              ei.weight_percent,
              ei.max_points,
              mom.name AS momento_name,
              ep.status AS plan_status,
              ei.linked_assignment_id,
              ei.linked_exam_id
         FROM public.evaluation_plans ep
         JOIN public.momentos mom ON mom.id = ep.momento_id
         JOIN public.evaluation_items ei ON ei.evaluation_plan_id = ep.id
        WHERE ep.teacher_assignment_id = $1::uuid
        ORDER BY mom.moment_number ASC, ei.created_at ASC`,
      [selected.teacher_assignment_id]
    );

    const evalItems: CourseEvaluationItemOptionDto[] = evalItemsRes.rows.map(
      (r) => ({
        id: r.id,
        title: r.title,
        evaluationType: r.evaluation_type,
        weightPercent: Number(r.weight_percent),
        maxPoints: Number(r.max_points),
        momentoName: r.momento_name,
        planStatus: r.plan_status,
        linkedAssignmentId: r.linked_assignment_id,
        linkedExamId: r.linked_exam_id,
      })
    );

    const linkedItemByAssignment = new Map<string, string>();
    for (const ei of evalItems) {
      if (ei.linkedAssignmentId) {
        linkedItemByAssignment.set(ei.linkedAssignmentId, ei.id);
      }
    }

    const siblingSections: CourseSiblingSectionDto[] = matches.map((m) => ({
      teacherAssignmentId: m.teacher_assignment_id,
      sectionLabel: `${m.grade_year}.º Año · Sec. ${m.section_letter}${m.mencion_name ? ` · ${m.mencion_name}` : ""}`,
      teacherName: m.teacher_name,
      isPublished: Boolean(m.is_published),
    }));

    if (!selected.virtual_course_id) {
      return {
        mode: isTeacherOwn ? "teacher" : "supervisor",
        canEdit,
        teacherAssignmentId: selected.teacher_assignment_id,
        virtualCourseId: null,
        curriculumSubjectId: selected.curriculum_subject_id,
        subjectCode: selected.subject_code,
        subjectName: selected.subject_name,
        gradingScale: selected.grading_scale,
        sectionLabel: `${selected.grade_year}.º Año · Sec. ${selected.section_letter}${selected.mencion_name ? ` · ${selected.mencion_name}` : ""}`,
        teacherName: selected.teacher_name,
        mencionName: selected.mencion_name,
        gradeYear: selected.grade_year,
        welcomeMessage:
          "Bienvenido al entorno de aprendizaje virtual de esta asignatura. Revisa las unidades, guías y actividades asignadas.",
        aiTutorEnabled: true,
        isPublished: false,
        siblingSections,
        modules: [],
        exams: [],
        evaluationItems: evalItems,
      };
    }

    const vcId = selected.virtual_course_id;
    const [modRes, matRes, asgRes, subRes, examRes, qRes, attRes] =
      await Promise.all([
        client.query<{
          id: string;
          title: string;
          sort_order: number;
          is_visible: boolean;
        }>(
          `SELECT id, title, sort_order, is_visible
             FROM public.course_modules
            WHERE virtual_course_id = $1::uuid
            ORDER BY sort_order ASC, created_at ASC`,
          [vcId]
        ),
        client.query<{
          id: string;
          course_module_id: string;
          title: string;
          material_type: CourseMaterialType;
          storage_path_or_url: string;
          rag_status: string;
          created_at: string;
        }>(
          `SELECT m.id, m.course_module_id, m.title, m.material_type, m.storage_path_or_url, m.rag_status, m.created_at
             FROM public.course_materials m
             JOIN public.course_modules cm ON cm.id = m.course_module_id
            WHERE cm.virtual_course_id = $1::uuid
            ORDER BY m.created_at ASC`,
          [vcId]
        ),
        client.query<{
          id: string;
          course_module_id: string;
          title: string;
          instructions: string;
          due_at: string | null;
          allow_late: boolean;
          rubric_json: unknown;
        }>(
          `SELECT a.id, a.course_module_id, a.title, a.instructions, a.due_at, a.allow_late, a.rubric_json
             FROM public.assignments a
             JOIN public.course_modules cm ON cm.id = a.course_module_id
            WHERE cm.virtual_course_id = $1::uuid
            ORDER BY a.created_at ASC`,
          [vcId]
        ),
        client.query<{
          id: string;
          assignment_id: string;
          enrollment_id: string;
          student_name: string;
          student_cedula: string | null;
          file_path: string | null;
          text_answer: string | null;
          submitted_at: string;
          is_late: boolean;
          teacher_feedback: string | null;
          synced_score: string | number | null;
          synced_literal: string | null;
        }>(
          `SELECT s.id,
                  s.assignment_id,
                  s.enrollment_id,
                  TRIM(u.first_name || ' ' || u.last_name) AS student_name,
                  u.cedula AS student_cedula,
                  s.file_path,
                  s.text_answer,
                  s.submitted_at,
                  s.is_late,
                  s.teacher_feedback,
                  ss.numeric_score AS synced_score,
                  ss.literal_grade AS synced_literal
             FROM public.assignment_submissions s
             JOIN public.assignments a ON a.id = s.assignment_id
             JOIN public.course_modules cm ON cm.id = a.course_module_id
             JOIN public.enrollments e ON e.id = s.enrollment_id
             JOIN public.users u ON u.id = e.student_user_id
             LEFT JOIN public.evaluation_items ei ON ei.linked_assignment_id = a.id
             LEFT JOIN public.student_scores ss
               ON ss.evaluation_item_id = ei.id
              AND ss.enrollment_id = s.enrollment_id
              AND ss.deleted_at IS NULL
            WHERE cm.virtual_course_id = $1::uuid
            ORDER BY s.submitted_at DESC`,
          [vcId]
        ),
        client.query<{
          id: string;
          title: string;
          opens_at: string;
          closes_at: string;
          duration_minutes: number;
          max_attempts: number;
          sync_to_evaluation_item_id: string | null;
        }>(
          `SELECT id, title, opens_at, closes_at, duration_minutes, max_attempts, sync_to_evaluation_item_id
             FROM public.online_exams
            WHERE virtual_course_id = $1::uuid
            ORDER BY opens_at DESC`,
          [vcId]
        ),
        client.query<{
          id: string;
          online_exam_id: string;
          question_type: ExamQuestionType;
          prompt: string;
          options_json: unknown;
          correct_answer_json: unknown;
          points: string | number;
          generated_by_ai: boolean;
          sort_order: number;
        }>(
          `SELECT eq.id,
                  eq.online_exam_id,
                  eq.question_type,
                  eq.prompt,
                  eq.options_json,
                  eq.correct_answer_json,
                  eq.points,
                  eq.generated_by_ai,
                  eq.sort_order
             FROM public.exam_questions eq
             JOIN public.online_exams oe ON oe.id = eq.online_exam_id
            WHERE oe.virtual_course_id = $1::uuid
            ORDER BY eq.sort_order ASC, eq.created_at ASC`,
          [vcId]
        ),
        client.query<{
          id: string;
          online_exam_id: string;
          student_name: string;
          attempt_number: number;
          computed_score: string | number | null;
          submitted_at: string | null;
        }>(
          `SELECT ea.id,
                  ea.online_exam_id,
                  TRIM(u.first_name || ' ' || u.last_name) AS student_name,
                  ea.attempt_number,
                  ea.computed_score,
                  ea.submitted_at
             FROM public.exam_attempts ea
             JOIN public.online_exams oe ON oe.id = ea.online_exam_id
             JOIN public.enrollments e ON e.id = ea.enrollment_id
             JOIN public.users u ON u.id = e.student_user_id
            WHERE oe.virtual_course_id = $1::uuid
            ORDER BY ea.submitted_at DESC NULLS LAST`,
          [vcId]
        ),
      ]);

    const subsByAsg = new Map<string, CourseAssignmentSubmissionDto[]>();
    for (const s of subRes.rows) {
      const list = subsByAsg.get(s.assignment_id) ?? [];
      list.push({
        id: s.id,
        assignmentId: s.assignment_id,
        enrollmentId: s.enrollment_id,
        studentName: s.student_name,
        studentCedula: s.student_cedula,
        filePath: s.file_path,
        textAnswer: s.text_answer,
        submittedAt: s.submitted_at,
        isLate: s.is_late,
        teacherFeedback: s.teacher_feedback,
        syncedScore:
          s.synced_score !== null && s.synced_score !== undefined
            ? Number(s.synced_score)
            : null,
        syncedLiteral: s.synced_literal,
      });
      subsByAsg.set(s.assignment_id, list);
    }

    const matsByMod = new Map<string, CourseMaterialDto[]>();
    for (const mat of matRes.rows) {
      const list = matsByMod.get(mat.course_module_id) ?? [];
      list.push({
        id: mat.id,
        courseModuleId: mat.course_module_id,
        title: mat.title,
        materialType: mat.material_type,
        storagePathOrUrl: mat.storage_path_or_url,
        ragStatus: mat.rag_status,
        createdAt: mat.created_at,
      });
      matsByMod.set(mat.course_module_id, list);
    }

    const asgByMod = new Map<string, CourseAssignmentDto[]>();
    for (const a of asgRes.rows) {
      const list = asgByMod.get(a.course_module_id) ?? [];
      list.push({
        id: a.id,
        courseModuleId: a.course_module_id,
        title: a.title,
        instructions: a.instructions,
        dueAt: a.due_at,
        allowLate: a.allow_late,
        rubricItems: parseRubric(a.rubric_json),
        linkedEvaluationItemId: linkedItemByAssignment.get(a.id) ?? null,
        submissions: subsByAsg.get(a.id) ?? [],
        mySubmission: null,
      });
      asgByMod.set(a.course_module_id, list);
    }

    const questionsByExam = new Map<string, CourseExamQuestionTeacherDto[]>();
    for (const q of qRes.rows) {
      const list = questionsByExam.get(q.online_exam_id) ?? [];
      list.push({
        id: q.id,
        questionType: q.question_type,
        prompt: q.prompt,
        options: parseStringArray(q.options_json),
        correctAnswer: parseCorrectAnswer(q.correct_answer_json),
        points: Number(q.points),
        generatedByAi: q.generated_by_ai,
        sortOrder: q.sort_order,
      });
      questionsByExam.set(q.online_exam_id, list);
    }

    const attemptsByExam = new Map<
      string,
      Array<{
        id: string;
        studentName: string;
        attemptNumber: number;
        computedScore: number | null;
        submittedAt: string | null;
      }>
    >();
    for (const att of attRes.rows) {
      const list = attemptsByExam.get(att.online_exam_id) ?? [];
      list.push({
        id: att.id,
        studentName: att.student_name,
        attemptNumber: att.attempt_number,
        computedScore:
          att.computed_score !== null ? Number(att.computed_score) : null,
        submittedAt: att.submitted_at,
      });
      attemptsByExam.set(att.online_exam_id, list);
    }

    return {
      mode: isTeacherOwn ? "teacher" : "supervisor",
      canEdit,
      teacherAssignmentId: selected.teacher_assignment_id,
      virtualCourseId: vcId,
      curriculumSubjectId: selected.curriculum_subject_id,
      subjectCode: selected.subject_code,
      subjectName: selected.subject_name,
      gradingScale: selected.grading_scale,
      sectionLabel: `${selected.grade_year}.º Año · Sec. ${selected.section_letter}${selected.mencion_name ? ` · ${selected.mencion_name}` : ""}`,
      teacherName: selected.teacher_name,
      mencionName: selected.mencion_name,
      gradeYear: selected.grade_year,
      welcomeMessage:
        selected.welcome_message ??
        "Bienvenido al entorno de aprendizaje virtual de esta asignatura.",
      aiTutorEnabled: selected.ai_tutor_enabled ?? true,
      isPublished: Boolean(selected.is_published),
      siblingSections,
      modules: modRes.rows.map((m) => ({
        id: m.id,
        title: m.title,
        sortOrder: m.sort_order,
        isVisible: m.is_visible,
        materials: matsByMod.get(m.id) ?? [],
        assignments: asgByMod.get(m.id) ?? [],
      })),
      exams: examRes.rows.map((ex) => {
        const qs = questionsByExam.get(ex.id) ?? [];
        const nowMs = Date.now();
        const isCurrentlyOpen =
          nowMs >= Date.parse(ex.opens_at) && nowMs <= Date.parse(ex.closes_at);
        return {
          id: ex.id,
          title: ex.title,
          opensAt: ex.opens_at,
          closesAt: ex.closes_at,
          isCurrentlyOpen,
          durationMinutes: ex.duration_minutes,
          maxAttempts: ex.max_attempts,
          syncToEvaluationItemId: ex.sync_to_evaluation_item_id,
          questionCount: qs.length,
          questions: qs,
          myAttemptsCount: 0,
          myBestScore: null,
          attemptsSummary: attemptsByExam.get(ex.id) ?? [],
        };
      }),
      evaluationItems: evalItems,
    };
  });
}
