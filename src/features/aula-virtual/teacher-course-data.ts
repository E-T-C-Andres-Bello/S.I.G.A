import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { getControlEstudiosPermissions } from "@/lib/auth/rbac";
import {
  callNeonRpcTableSafe,
  isNeonDatabaseConfigured,
  withUserDb,
} from "@/lib/db/neon";
import type {
  AssignmentAiPreEvaluationDto,
  AulaVirtualCourseWorkspaceData,
  CourseAssignmentDto,
  CourseAssignmentSubmissionDto,
  CourseEvaluationItemOptionDto,
  CourseExamQuestionTeacherDto,
  CourseForumType,
  CourseGradebookRowDto,
  CourseLiveLinkDto,
  CourseMaterialDto,
  CourseMaterialType,
  CourseParticipantDto,
  CourseSiblingSectionDto,
  ExamQuestionType,
} from "./teacher-course-types";

export * from "./teacher-course-types";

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
  teacher_email: string | null;
  virtual_course_id: string | null;
  welcome_message: string | null;
  ai_tutor_enabled: boolean | null;
  is_published: boolean | null;
  template_initialized: boolean | null;
  banner_url: string | null;
  accent_color: string | null;
  course_purpose: string | null;
  curricular_competency: string | null;
  professional_competency: string | null;
  facilitator_bio: string | null;
  facilitator_email: string | null;
  facilitator_contact_url: string | null;
  schedule_notes: string | null;
  live_links_json: unknown;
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
  teacher_email: string | null;
  virtual_course_id: string | null;
  welcome_message: string | null;
  ai_tutor_enabled: boolean | null;
  is_published: boolean | null;
  template_initialized: boolean | null;
  banner_url: string | null;
  accent_color: string | null;
  course_purpose: string | null;
  curricular_competency: string | null;
  professional_competency: string | null;
  facilitator_bio: string | null;
  facilitator_email: string | null;
  facilitator_contact_url: string | null;
  schedule_notes: string | null;
  live_links_json: unknown;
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

function parseLiveLinks(raw: unknown): CourseLiveLinkDto[] {
  if (!Array.isArray(raw)) return [];
  const allowedPlatforms = new Set([
    "google_meet",
    "zoom",
    "jitsi",
    "youtube",
    "other",
  ]);
  return raw
    .map((item): CourseLiveLinkDto | null => {
      if (!item || typeof item !== "object") return null;
      const rec = item as Record<string, unknown>;
      const url = typeof rec.url === "string" ? rec.url.trim() : "";
      const title = typeof rec.title === "string" ? rec.title.trim() : "";
      if (!url || !/^https?:\/\//i.test(url) || !title) return null;
      const platformRaw =
        typeof rec.platform === "string" ? rec.platform : "other";
      const platform = allowedPlatforms.has(platformRaw)
        ? (platformRaw as CourseLiveLinkDto["platform"])
        : "other";
      return {
        id:
          typeof rec.id === "string" && rec.id.trim()
            ? rec.id
            : crypto.randomUUID(),
        title,
        platform,
        url,
        scheduleLabel:
          typeof rec.scheduleLabel === "string" ? rec.scheduleLabel.trim() : "",
        sectionHint:
          typeof rec.sectionHint === "string" ? rec.sectionHint.trim() : "",
      };
    })
    .filter((v): v is CourseLiveLinkDto => v !== null);
}

function parseAiPreEvaluation(raw: unknown): AssignmentAiPreEvaluationDto | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const suggestedScore = Number(r.suggestedScore ?? r.suggested_score ?? NaN);
  const summary = typeof r.summary === "string" ? r.summary.trim() : "";
  if (!Number.isFinite(suggestedScore) || !summary) return null;
  const maxSimilarityPercent = Math.max(
    0,
    Math.min(100, Number(r.maxSimilarityPercent ?? r.max_similarity_percent ?? 0) || 0)
  );
  const similarSubmissionCount = Math.max(
    0,
    Math.trunc(Number(r.similarSubmissionCount ?? r.similar_submission_count ?? 0) || 0)
  );
  return {
    suggestedScore: Math.max(0, Math.min(20, suggestedScore)),
    maxSimilarityPercent,
    similarSubmissionCount,
    summary,
    strengths: parseStringArray(r.strengths),
    improvements: parseStringArray(r.improvements),
    analyzedAt:
      typeof r.analyzedAt === "string" ? r.analyzedAt : new Date().toISOString(),
  };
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
                u.institutional_email AS teacher_email,
                vc.id AS virtual_course_id,
                vc.welcome_message,
                vc.ai_tutor_enabled,
                vc.is_published,
                vc.template_initialized,
                vc.banner_url,
                vc.accent_color,
                vc.course_purpose,
                vc.curricular_competency,
                vc.professional_competency,
                vc.facilitator_bio,
                vc.facilitator_email,
                vc.facilitator_contact_url,
                vc.schedule_notes,
                vc.live_links_json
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
          currentUserId: profile.internalUserId,
          myEnrollmentId: matched.enrollment_id,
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
          templateInitialized: Boolean(matched.template_initialized),
          bannerUrl: matched.banner_url,
          accentColor: matched.accent_color,
          coursePurpose: matched.course_purpose,
          curricularCompetency: matched.curricular_competency,
          professionalCompetency: matched.professional_competency,
          facilitatorBio: matched.facilitator_bio,
          facilitatorEmail: matched.facilitator_email ?? matched.teacher_email,
          facilitatorContactUrl: matched.facilitator_contact_url,
          scheduleNotes: matched.schedule_notes,
          liveLinks: parseLiveLinks(matched.live_links_json),
          siblingSections: [],
          modules: [],
          exams: [],
          forums: [],
          participants: [],
          gradebookItems: [],
          momentFinals: [],
          completedKeys: [],
          evaluationItems: [],
        };
      }

      // Registrar último acceso del estudiante (best-effort)
      try {
        await client.query(`SELECT public.siga_touch_course_access($1::uuid)`, [
          matched.virtual_course_id,
        ]);
      } catch {
        // Ignorar si falla
      }

      const [
        modRes,
        matRes,
        asgRes,
        subRes,
        examRes,
        attRes,
        forumRes,
        compRes,
        participantsRows,
        gradeItemsRes,
        finalsRes,
      ] = await Promise.all([
        client.query<{
          id: string;
          title: string;
          summary: string | null;
          sort_order: number;
          is_visible: boolean;
          is_home_tab: boolean;
        }>(
          `SELECT id, title, summary, sort_order, is_visible, is_home_tab
             FROM public.course_modules
            WHERE virtual_course_id = $1::uuid
              AND is_visible = true
            ORDER BY is_home_tab DESC, sort_order ASC, created_at ASC`,
          [matched.virtual_course_id]
        ),
        client.query<{
          id: string;
          course_module_id: string;
          title: string;
          material_type: CourseMaterialType;
          storage_path_or_url: string | null;
          description: string | null;
          content_markdown: string | null;
          section_group: string | null;
          sort_order: number;
          is_visible: boolean;
          file_storage_key: string | null;
          file_name: string | null;
          file_mime_type: string | null;
          file_size_bytes: number | null;
          live_schedule_label: string | null;
          rag_status: string;
          created_at: string;
        }>(
          `SELECT m.id,
                  m.course_module_id,
                  m.title,
                  m.material_type,
                  m.storage_path_or_url,
                  m.description,
                  m.content_markdown,
                  m.section_group,
                  m.sort_order,
                  m.is_visible,
                  m.file_storage_key,
                  m.file_name,
                  m.file_mime_type,
                  m.file_size_bytes,
                  m.live_schedule_label,
                  m.rag_status,
                  m.created_at
             FROM public.course_materials m
             JOIN public.course_modules cm ON cm.id = m.course_module_id
            WHERE cm.virtual_course_id = $1::uuid
              AND cm.is_visible = true
              AND m.is_visible = true
            ORDER BY m.sort_order ASC, m.created_at ASC`,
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
          section_group: string | null;
          sort_order: number;
          is_visible: boolean;
          linked_evaluation_item_id: string | null;
        }>(
          `SELECT a.id,
                  a.course_module_id,
                  a.title,
                  a.instructions,
                  a.due_at,
                  a.allow_late,
                  a.rubric_json,
                  a.section_group,
                  a.sort_order,
                  a.is_visible,
                  ei.id AS linked_evaluation_item_id
             FROM public.assignments a
             JOIN public.course_modules cm ON cm.id = a.course_module_id
             LEFT JOIN public.evaluation_items ei ON ei.linked_assignment_id = a.id
            WHERE cm.virtual_course_id = $1::uuid
              AND cm.is_visible = true
              AND a.is_visible = true
            ORDER BY a.sort_order ASC, a.created_at ASC`,
          [matched.virtual_course_id]
        ),
        client.query<{
          id: string;
          assignment_id: string;
          enrollment_id: string;
          file_path: string | null;
          file_storage_key: string | null;
          file_name: string | null;
          file_mime_type: string | null;
          file_size_bytes: number | null;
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
                  s.file_path,
                  s.file_storage_key,
                  s.file_name,
                  s.file_mime_type,
                  s.file_size_bytes,
                  s.text_answer,
                  s.submitted_at,
                  s.is_late,
                  s.teacher_feedback,
                  ss.numeric_score AS synced_score,
                  ss.literal_grade AS synced_literal
             FROM public.assignment_submissions s
             JOIN public.assignments a ON a.id = s.assignment_id
             LEFT JOIN public.evaluation_items ei ON ei.linked_assignment_id = a.id
             LEFT JOIN public.student_scores ss
               ON ss.evaluation_item_id = ei.id
              AND ss.enrollment_id = s.enrollment_id
              AND ss.deleted_at IS NULL
            WHERE s.enrollment_id = $1::uuid`,
          [matched.enrollment_id]
        ),
        client.query<{
          id: string;
          course_module_id: string | null;
          section_group: string | null;
          sort_order: number;
          title: string;
          opens_at: string;
          closes_at: string;
          duration_minutes: number;
          max_attempts: number;
          sync_to_evaluation_item_id: string | null;
        }>(
          `SELECT id,
                  course_module_id,
                  section_group,
                  sort_order,
                  title,
                  opens_at,
                  closes_at,
                  duration_minutes,
                  max_attempts,
                  sync_to_evaluation_item_id
             FROM public.online_exams
            WHERE virtual_course_id = $1::uuid
            ORDER BY sort_order ASC, opens_at DESC`,
          [matched.virtual_course_id]
        ),
        client.query<{
          online_exam_id: string;
          attempt_number: number;
          computed_score: string | number | null;
          submitted_at: string | null;
        }>(
          `SELECT online_exam_id, attempt_number, computed_score, submitted_at
             FROM public.exam_attempts
            WHERE enrollment_id = $1::uuid
            ORDER BY attempt_number ASC`,
          [matched.enrollment_id]
        ),
        client.query<{
          id: string;
          virtual_course_id: string;
          course_module_id: string | null;
          title: string;
          description: string | null;
          forum_type: CourseForumType;
          section_group: string | null;
          sort_order: number;
          is_visible: boolean;
          is_locked: boolean;
          topics_count: number;
          last_activity_at: string | null;
        }>(
          `SELECT cf.id,
                  cf.virtual_course_id,
                  cf.course_module_id,
                  cf.title,
                  cf.description,
                  cf.forum_type,
                  cf.section_group,
                  cf.sort_order,
                  cf.is_visible,
                  cf.is_locked,
                  COALESCE((
                    SELECT count(*)::int
                      FROM public.course_forum_topics cft
                     WHERE cft.forum_id = cf.id
                  ), 0) AS topics_count,
                  (
                    SELECT max(cft.updated_at)::text
                      FROM public.course_forum_topics cft
                     WHERE cft.forum_id = cf.id
                  ) AS last_activity_at
             FROM public.course_forums cf
            WHERE cf.virtual_course_id = $1::uuid
              AND cf.is_visible = true
            ORDER BY cf.sort_order ASC, cf.created_at ASC`,
          [matched.virtual_course_id]
        ),
        client.query<{ item_kind: string; item_id: string }>(
          `SELECT item_kind, item_id
             FROM public.course_item_completions
            WHERE virtual_course_id = $1::uuid
              AND user_id = $2::uuid`,
          [matched.virtual_course_id, profile.internalUserId]
        ),
        callNeonRpcTableSafe<{
          user_id: string;
          full_name: string;
          avatar_url: string | null;
          course_role: "teacher" | "student";
          last_accessed_at: string | null;
          completed_items_count: number;
          cedula: string | null;
        }>(client, "siga_get_course_participants", {
          p_virtual_course_id: matched.virtual_course_id,
        }),
        matched.teacher_assignment_id
          ? client.query<{
              evaluation_item_id: string;
              title: string;
              evaluation_type: string;
              momento_number: number;
              momento_name: string;
              weight_percent: string | number;
              max_points: string | number;
              scheduled_date: string | null;
              numeric_score: string | number | null;
              literal_grade: string | null;
            }>(
              `SELECT ei.id AS evaluation_item_id,
                      ei.title,
                      ei.evaluation_type,
                      mom.moment_number AS momento_number,
                      mom.name AS momento_name,
                      ei.weight_percent,
                      ei.max_points,
                      ei.scheduled_date::text,
                      ss.numeric_score,
                      ss.literal_grade
                 FROM public.evaluation_plans ep
                 JOIN public.momentos mom ON mom.id = ep.momento_id
                 JOIN public.evaluation_items ei ON ei.evaluation_plan_id = ep.id
                 LEFT JOIN public.student_scores ss
                   ON ss.evaluation_item_id = ei.id
                  AND ss.enrollment_id = $2::uuid
                  AND ss.deleted_at IS NULL
                WHERE ep.teacher_assignment_id = $1::uuid
                ORDER BY mom.moment_number ASC, ei.scheduled_date ASC NULLS LAST, ei.created_at ASC`,
              [matched.teacher_assignment_id, matched.enrollment_id]
            )
          : Promise.resolve({ rows: [] }),
        client.query<{
          momento_number: number;
          momento_name: string;
          final_numeric: string | number | null;
          final_literal: string | null;
        }>(
          `SELECT mom.moment_number,
                  mom.name AS momento_name,
                  mfg.final_numeric,
                  mfg.final_literal
             FROM public.moment_final_grades mfg
             JOIN public.momentos mom ON mom.id = mfg.momento_id
            WHERE mfg.enrollment_id = $1::uuid
              AND mfg.curriculum_subject_id = $2::uuid
            ORDER BY mom.moment_number ASC`,
          [matched.enrollment_id, matched.curriculum_subject_id]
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
          fileStorageKey: s.file_storage_key,
          fileName: s.file_name,
          fileMimeType: s.file_mime_type,
          fileSizeBytes: s.file_size_bytes,
          textAnswer: s.text_answer,
          submittedAt: s.submitted_at,
          isLate: s.is_late,
          teacherFeedback: s.teacher_feedback,
          syncedScore:
            s.synced_score !== null && s.synced_score !== undefined
              ? Number(s.synced_score)
              : null,
          syncedLiteral: s.synced_literal,
          aiPreEvaluation: null,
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
          description: mat.description,
          contentMarkdown: mat.content_markdown,
          sectionGroup: mat.section_group,
          sortOrder: mat.sort_order,
          isVisible: mat.is_visible,
          fileStorageKey: mat.file_storage_key,
          fileName: mat.file_name,
          fileMimeType: mat.file_mime_type,
          fileSizeBytes: mat.file_size_bytes,
          liveScheduleLabel: mat.live_schedule_label,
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
          sectionGroup: a.section_group,
          sortOrder: a.sort_order,
          isVisible: a.is_visible,
          linkedEvaluationItemId: a.linked_evaluation_item_id,
          submissions: [],
          mySubmission: subByAssignment.get(a.id) ?? null,
        });
        asgByMod.set(a.course_module_id, list);
      }

      const attemptsByExam = new Map<
        string,
        Array<{
          attemptNumber: number;
          computedScore: number | null;
          submittedAt: string | null;
        }>
      >();
      for (const att of attRes.rows) {
        const list = attemptsByExam.get(att.online_exam_id) ?? [];
        list.push({
          attemptNumber: att.attempt_number,
          computedScore:
            att.computed_score !== null ? Number(att.computed_score) : null,
          submittedAt: att.submitted_at,
        });
        attemptsByExam.set(att.online_exam_id, list);
      }

      return {
        mode: "student",
        canEdit: false,
        currentUserId: profile.internalUserId,
        myEnrollmentId: matched.enrollment_id,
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
        templateInitialized: Boolean(matched.template_initialized),
        bannerUrl: matched.banner_url,
        accentColor: matched.accent_color,
        coursePurpose: matched.course_purpose,
        curricularCompetency: matched.curricular_competency,
        professionalCompetency: matched.professional_competency,
        facilitatorBio: matched.facilitator_bio,
        facilitatorEmail: matched.facilitator_email ?? matched.teacher_email,
        facilitatorContactUrl: matched.facilitator_contact_url,
        scheduleNotes: matched.schedule_notes,
        liveLinks: parseLiveLinks(matched.live_links_json),
        siblingSections: [],
        modules: modRes.rows.map((m) => ({
          id: m.id,
          title: m.title,
          summary: m.summary,
          sortOrder: m.sort_order,
          isVisible: m.is_visible,
          isHomeTab: m.is_home_tab,
          materials: matsByMod.get(m.id) ?? [],
          assignments: asgByMod.get(m.id) ?? [],
        })),
        exams: examRes.rows.map((ex) => {
          const myAtts = attemptsByExam.get(ex.id) ?? [];
          const scores = myAtts.map((a) => a.computedScore ?? 0);
          const nowMs = Date.now();
          const isCurrentlyOpen =
            nowMs >= Date.parse(ex.opens_at) &&
            nowMs <= Date.parse(ex.closes_at);
          return {
            id: ex.id,
            courseModuleId: ex.course_module_id,
            sectionGroup: ex.section_group,
            sortOrder: ex.sort_order,
            title: ex.title,
            opensAt: ex.opens_at,
            closesAt: ex.closes_at,
            isCurrentlyOpen,
            durationMinutes: ex.duration_minutes,
            maxAttempts: ex.max_attempts,
            syncToEvaluationItemId: ex.sync_to_evaluation_item_id,
            questionCount: 0,
            questions: [],
            myAttemptsCount: myAtts.length,
            myBestScore: scores.length > 0 ? Math.max(...scores) : null,
            myAttempts: myAtts,
            attemptsSummary: [],
          };
        }),
        forums: forumRes.rows.map((f) => ({
          id: f.id,
          virtualCourseId: f.virtual_course_id,
          courseModuleId: f.course_module_id,
          title: f.title,
          description: f.description,
          forumType: f.forum_type,
          sectionGroup: f.section_group,
          sortOrder: f.sort_order,
          isVisible: f.is_visible,
          isLocked: f.is_locked,
          topicsCount: f.topics_count,
          lastActivityAt: f.last_activity_at,
        })),
        participants: participantsRows.map((p) => ({
          userId: p.user_id,
          fullName: p.full_name,
          avatarUrl: p.avatar_url,
          courseRole: p.course_role,
          lastAccessedAt: p.last_accessed_at,
          completedItemsCount: p.completed_items_count ?? 0,
          cedula: p.cedula,
        })),
        gradebookItems: gradeItemsRes.rows.map((g) => ({
          evaluationItemId: g.evaluation_item_id,
          title: g.title,
          evaluationType: g.evaluation_type,
          momentoNumber: g.momento_number,
          momentoName: g.momento_name,
          weightPercent: Number(g.weight_percent),
          maxPoints: Number(g.max_points),
          scheduledDate: g.scheduled_date,
          myNumericScore:
            g.numeric_score !== null && g.numeric_score !== undefined
              ? Number(g.numeric_score)
              : null,
          myLiteralGrade: g.literal_grade,
          courseAverageScore: null,
          gradedStudentsCount: 0,
          totalStudentsCount: 0,
        })),
        momentFinals: finalsRes.rows.map((mf) => ({
          momentoNumber: mf.momento_number,
          momentoName: mf.momento_name,
          finalNumeric:
            mf.final_numeric !== null && mf.final_numeric !== undefined
              ? Number(mf.final_numeric)
              : null,
          finalLiteral: mf.final_literal,
        })),
        completedKeys: compRes.rows.map((c) => `${c.item_kind}:${c.item_id}`),
        evaluationItems: [],
      };
    }

    // Modo Docente / Supervisión Académica
    const componentScope = getControlEstudiosPermissions(
      profile.primaryRole
    ).componentScope;
    const mencionScope =
      profile.primaryRole === "coordinador_mencion"
        ? profile.activeRoleMencionId
        : null;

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
              u.institutional_email AS teacher_email,
              vc.id AS virtual_course_id,
              vc.welcome_message,
              vc.ai_tutor_enabled,
              vc.is_published,
              vc.template_initialized,
              vc.banner_url,
              vc.accent_color,
              vc.course_purpose,
              vc.curricular_competency,
              vc.professional_competency,
              vc.facilitator_bio,
              vc.facilitator_email,
              vc.facilitator_contact_url,
              vc.schedule_notes,
              vc.live_links_json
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
          AND ($6::text IS NULL OR cs.curriculum_component = $6::text)
          AND ($7::uuid IS NULL OR sec.mencion_id = $7::uuid)
        ORDER BY sec.grade_year ASC, sec.section_letter ASC
        LIMIT 30`,
      [
        isTeacherOwn,
        profile.internalUserId,
        cleanCode,
        isUuid,
        cleanParam,
        componentScope,
        mencionScope,
      ]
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
      profile.primaryRole === "subdirector_tecnico" ||
      profile.primaryRole === "coordinador_mencion";

    const evalItemsRes = await client.query<{
      id: string;
      title: string;
      evaluation_type: string;
      weight_percent: string | number;
      max_points: string | number;
      scheduled_date: string | null;
      momento_number: number;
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
              ei.scheduled_date::text,
              mom.moment_number,
              mom.name AS momento_name,
              ep.status AS plan_status,
              ei.linked_assignment_id,
              ei.linked_exam_id
         FROM public.evaluation_plans ep
         JOIN public.momentos mom ON mom.id = ep.momento_id
         JOIN public.evaluation_items ei ON ei.evaluation_plan_id = ep.id
        WHERE ep.teacher_assignment_id = $1::uuid
        ORDER BY mom.moment_number ASC, ei.scheduled_date ASC NULLS LAST, ei.created_at ASC`,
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
        currentUserId: profile.internalUserId,
        myEnrollmentId: null,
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
        templateInitialized: false,
        bannerUrl: null,
        accentColor: null,
        coursePurpose: null,
        curricularCompetency: null,
        professionalCompetency: null,
        facilitatorBio: null,
        facilitatorEmail: selected.teacher_email,
        facilitatorContactUrl: null,
        scheduleNotes: null,
        liveLinks: [],
        siblingSections,
        modules: [],
        exams: [],
        forums: [],
        participants: [],
        gradebookItems: evalItemsRes.rows.map((r) => ({
          evaluationItemId: r.id,
          title: r.title,
          evaluationType: r.evaluation_type,
          momentoNumber: r.momento_number,
          momentoName: r.momento_name,
          weightPercent: Number(r.weight_percent),
          maxPoints: Number(r.max_points),
          scheduledDate: r.scheduled_date,
          myNumericScore: null,
          myLiteralGrade: null,
          courseAverageScore: null,
          gradedStudentsCount: 0,
          totalStudentsCount: 0,
        })),
        momentFinals: [],
        completedKeys: [],
        evaluationItems: evalItems,
      };
    }

    const vcId = selected.virtual_course_id;

    try {
      await client.query(`SELECT public.siga_touch_course_access($1::uuid)`, [vcId]);
    } catch {
      // Best-effort
    }

    const [
      modRes,
      matRes,
      asgRes,
      subRes,
      examRes,
      qRes,
      attRes,
      forumRes,
      participantsRows,
      gradeAggRes,
    ] = await Promise.all([
      client.query<{
        id: string;
        title: string;
        summary: string | null;
        sort_order: number;
        is_visible: boolean;
        is_home_tab: boolean;
      }>(
        `SELECT id, title, summary, sort_order, is_visible, is_home_tab
           FROM public.course_modules
          WHERE virtual_course_id = $1::uuid
          ORDER BY is_home_tab DESC, sort_order ASC, created_at ASC`,
        [vcId]
      ),
      client.query<{
        id: string;
        course_module_id: string;
        title: string;
        material_type: CourseMaterialType;
        storage_path_or_url: string | null;
        description: string | null;
        content_markdown: string | null;
        section_group: string | null;
        sort_order: number;
        is_visible: boolean;
        file_storage_key: string | null;
        file_name: string | null;
        file_mime_type: string | null;
        file_size_bytes: number | null;
        live_schedule_label: string | null;
        rag_status: string;
        created_at: string;
      }>(
        `SELECT m.id,
                m.course_module_id,
                m.title,
                m.material_type,
                m.storage_path_or_url,
                m.description,
                m.content_markdown,
                m.section_group,
                m.sort_order,
                m.is_visible,
                m.file_storage_key,
                m.file_name,
                m.file_mime_type,
                m.file_size_bytes,
                m.live_schedule_label,
                m.rag_status,
                m.created_at
           FROM public.course_materials m
           JOIN public.course_modules cm ON cm.id = m.course_module_id
          WHERE cm.virtual_course_id = $1::uuid
          ORDER BY m.sort_order ASC, m.created_at ASC`,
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
        section_group: string | null;
        sort_order: number;
        is_visible: boolean;
      }>(
        `SELECT a.id,
                a.course_module_id,
                a.title,
                a.instructions,
                a.due_at,
                a.allow_late,
                a.rubric_json,
                a.section_group,
                a.sort_order,
                a.is_visible
           FROM public.assignments a
           JOIN public.course_modules cm ON cm.id = a.course_module_id
          WHERE cm.virtual_course_id = $1::uuid
          ORDER BY a.sort_order ASC, a.created_at ASC`,
        [vcId]
      ),
      client.query<{
        id: string;
        assignment_id: string;
        enrollment_id: string;
        student_name: string;
        student_cedula: string | null;
        file_path: string | null;
        file_storage_key: string | null;
        file_name: string | null;
        file_mime_type: string | null;
        file_size_bytes: number | null;
        text_answer: string | null;
        submitted_at: string;
        is_late: boolean;
        ai_pre_evaluation: unknown;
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
                s.file_storage_key,
                s.file_name,
                s.file_mime_type,
                s.file_size_bytes,
                s.text_answer,
                s.submitted_at,
                s.is_late,
                s.ai_pre_evaluation,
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
        course_module_id: string | null;
        section_group: string | null;
        sort_order: number;
        title: string;
        opens_at: string;
        closes_at: string;
        duration_minutes: number;
        max_attempts: number;
        sync_to_evaluation_item_id: string | null;
      }>(
        `SELECT id,
                course_module_id,
                section_group,
                sort_order,
                title,
                opens_at,
                closes_at,
                duration_minutes,
                max_attempts,
                sync_to_evaluation_item_id
           FROM public.online_exams
          WHERE virtual_course_id = $1::uuid
          ORDER BY sort_order ASC, opens_at DESC`,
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
      client.query<{
        id: string;
        virtual_course_id: string;
        course_module_id: string | null;
        title: string;
        description: string | null;
        forum_type: CourseForumType;
        section_group: string | null;
        sort_order: number;
        is_visible: boolean;
        is_locked: boolean;
        topics_count: number;
        last_activity_at: string | null;
      }>(
        `SELECT cf.id,
                cf.virtual_course_id,
                cf.course_module_id,
                cf.title,
                cf.description,
                cf.forum_type,
                cf.section_group,
                cf.sort_order,
                cf.is_visible,
                cf.is_locked,
                COALESCE((
                  SELECT count(*)::int
                    FROM public.course_forum_topics cft
                   WHERE cft.forum_id = cf.id
                ), 0) AS topics_count,
                (
                  SELECT max(cft.updated_at)::text
                    FROM public.course_forum_topics cft
                   WHERE cft.forum_id = cf.id
                ) AS last_activity_at
           FROM public.course_forums cf
          WHERE cf.virtual_course_id = $1::uuid
          ORDER BY cf.sort_order ASC, cf.created_at ASC`,
        [vcId]
      ),
      callNeonRpcTableSafe<{
        user_id: string;
        full_name: string;
        avatar_url: string | null;
        course_role: "teacher" | "student";
        last_accessed_at: string | null;
        completed_items_count: number;
        cedula: string | null;
      }>(client, "siga_get_course_participants", {
        p_virtual_course_id: vcId,
      }),
      client.query<{
        evaluation_item_id: string;
        avg_score: string | number | null;
        graded_count: number;
      }>(
        `SELECT ss.evaluation_item_id,
                ROUND(AVG(ss.numeric_score), 2) AS avg_score,
                count(*)::int AS graded_count
           FROM public.student_scores ss
           JOIN public.evaluation_items ei ON ei.id = ss.evaluation_item_id
           JOIN public.evaluation_plans ep ON ep.id = ei.evaluation_plan_id
          WHERE ep.teacher_assignment_id = $1::uuid
            AND ss.deleted_at IS NULL
          GROUP BY ss.evaluation_item_id`,
        [selected.teacher_assignment_id]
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
        fileStorageKey: s.file_storage_key,
        fileName: s.file_name,
        fileMimeType: s.file_mime_type,
        fileSizeBytes: s.file_size_bytes,
        textAnswer: s.text_answer,
        submittedAt: s.submitted_at,
        isLate: s.is_late,
        teacherFeedback: s.teacher_feedback,
        aiPreEvaluation: parseAiPreEvaluation(s.ai_pre_evaluation),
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
        description: mat.description,
        contentMarkdown: mat.content_markdown,
        sectionGroup: mat.section_group,
        sortOrder: mat.sort_order,
        isVisible: mat.is_visible,
        fileStorageKey: mat.file_storage_key,
        fileName: mat.file_name,
        fileMimeType: mat.file_mime_type,
        fileSizeBytes: mat.file_size_bytes,
        liveScheduleLabel: mat.live_schedule_label,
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
        sectionGroup: a.section_group,
        sortOrder: a.sort_order,
        isVisible: a.is_visible,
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

    const aggByEvalItem = new Map<
      string,
      { avgScore: number | null; gradedCount: number }
    >();
    for (const g of gradeAggRes.rows) {
      aggByEvalItem.set(g.evaluation_item_id, {
        avgScore: g.avg_score !== null ? Number(g.avg_score) : null,
        gradedCount: g.graded_count,
      });
    }

    const totalStudentsCount = participantsRows.filter(
      (p) => p.course_role === "student"
    ).length;

    const gradebookItems: CourseGradebookRowDto[] = evalItemsRes.rows.map(
      (r) => {
        const agg = aggByEvalItem.get(r.id);
        return {
          evaluationItemId: r.id,
          title: r.title,
          evaluationType: r.evaluation_type,
          momentoNumber: r.momento_number,
          momentoName: r.momento_name,
          weightPercent: Number(r.weight_percent),
          maxPoints: Number(r.max_points),
          scheduledDate: r.scheduled_date,
          myNumericScore: null,
          myLiteralGrade: null,
          courseAverageScore: agg?.avgScore ?? null,
          gradedStudentsCount: agg?.gradedCount ?? 0,
          totalStudentsCount,
        };
      }
    );

    const participants: CourseParticipantDto[] = participantsRows.map((p) => ({
      userId: p.user_id,
      fullName: p.full_name,
      avatarUrl: p.avatar_url,
      courseRole: p.course_role,
      lastAccessedAt: p.last_accessed_at,
      completedItemsCount: p.completed_items_count ?? 0,
      cedula: p.cedula,
    }));

    return {
      mode: isTeacherOwn ? "teacher" : "supervisor",
      canEdit,
      currentUserId: profile.internalUserId,
      myEnrollmentId: null,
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
      templateInitialized: Boolean(selected.template_initialized),
      bannerUrl: selected.banner_url,
      accentColor: selected.accent_color,
      coursePurpose: selected.course_purpose,
      curricularCompetency: selected.curricular_competency,
      professionalCompetency: selected.professional_competency,
      facilitatorBio: selected.facilitator_bio,
      facilitatorEmail: selected.facilitator_email ?? selected.teacher_email,
      facilitatorContactUrl: selected.facilitator_contact_url,
      scheduleNotes: selected.schedule_notes,
      liveLinks: parseLiveLinks(selected.live_links_json),
      siblingSections,
      modules: modRes.rows.map((m) => ({
        id: m.id,
        title: m.title,
        summary: m.summary,
        sortOrder: m.sort_order,
        isVisible: m.is_visible,
        isHomeTab: m.is_home_tab,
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
          courseModuleId: ex.course_module_id,
          sectionGroup: ex.section_group,
          sortOrder: ex.sort_order,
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
          myAttempts: [],
          attemptsSummary: attemptsByExam.get(ex.id) ?? [],
        };
      }),
      forums: forumRes.rows.map((f) => ({
        id: f.id,
        virtualCourseId: f.virtual_course_id,
        courseModuleId: f.course_module_id,
        title: f.title,
        description: f.description,
        forumType: f.forum_type,
        sectionGroup: f.section_group,
        sortOrder: f.sort_order,
        isVisible: f.is_visible,
        isLocked: f.is_locked,
        topicsCount: f.topics_count,
        lastActivityAt: f.last_activity_at,
      })),
      participants,
      gradebookItems,
      momentFinals: [],
      completedKeys: [],
      evaluationItems: evalItems,
    };
  });
}
