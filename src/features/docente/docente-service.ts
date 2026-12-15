import {
  getAuthenticatedDashboardContext,
  type DashboardUserProfile,
} from "@/lib/auth/dashboard-session";
import { isNeonDatabaseConfigured, querySingleRow, withUserDb } from "@/lib/db/neon";
import type { PoolClient } from "pg";
import type {
  AudiovisualCategory,
  AudiovisualCondition,
  AudiovisualReservationDto,
  AudiovisualReservationStatus,
  AudiovisualResourceDto,
  ClassDiaryEntryDto,
  DocenteHomeDashboardData,
  DocenteScheduleBlockDto,
  EvaluationItemDto,
  EvaluationPlanDto,
  EvaluationType,
  GradebookMatrixDto,
  GradebookPlanItem,
  GradebookScoreCell,
  GradebookStudentRow,
  LiteralGrade,
  MomentoOption,
  SectionStudentItem,
  TeacherAbsenceDto,
  TeacherSectionAssignment,
} from "./types";

function mapAssignmentRow(row: AssignmentFlatRow): TeacherSectionAssignment {
  const sectionFullName = `${row.grade_year}.º Año "${row.section_letter}"${
    row.mencion_name ? ` · ${row.mencion_name}` : ""
  }`;
  return {
    assignmentId: row.id,
    sectionId: row.section_id,
    sectionFullName,
    gradeYear: row.grade_year,
    sectionLetter: row.section_letter,
    subjectId: row.subject_id,
    subjectName: row.subject_name,
    subjectCode: row.subject_code,
    gradingScale: row.grading_scale,
    mencionName: row.mencion_name,
    mencionCode: row.mencion_code,
    schoolYearId: row.school_year_id,
    schoolYearCode: row.school_year_code,
  };
}

async function queryTeacherAssignmentsOnClient(
  client: PoolClient,
  internalUserId: string
): Promise<TeacherSectionAssignment[]> {
  const res = await client.query<AssignmentFlatRow>(
    `SELECT ta.id,
            ta.school_year_id,
            ta.section_id,
            sec.grade_year,
            sec.section_letter,
            m.name AS mencion_name,
            m.code AS mencion_code,
            subj.id AS subject_id,
            subj.code AS subject_code,
            subj.name AS subject_name,
            subj.grading_scale,
            sy.code AS school_year_code
       FROM public.teacher_assignments ta
       JOIN public.school_years sy ON sy.id = ta.school_year_id AND sy.is_current = true
       JOIN public.sections sec ON sec.id = ta.section_id
       JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
       JOIN public.subjects subj ON subj.id = cs.subject_id
       LEFT JOIN public.menciones m ON m.id = sec.mencion_id
      WHERE ta.teacher_user_id = $1::uuid
        AND ta.is_active = true
      LIMIT 60`,
    [internalUserId]
  );
  return res.rows.map(mapAssignmentRow);
}

async function queryMomentosOnClient(
  client: PoolClient,
  schoolYearId: string
): Promise<MomentoOption[]> {
  const res = await client.query<{
    id: string;
    moment_number: number;
    name: string;
    status: string;
    start_date: string | null;
    end_date: string | null;
  }>(
    `SELECT id, moment_number, name, status, start_date, end_date
       FROM public.momentos
      WHERE school_year_id = $1::uuid
      ORDER BY moment_number ASC`,
    [schoolYearId]
  );
  return res.rows.map((m) => ({
    id: m.id,
    number: m.moment_number,
    name: m.name,
    status: m.status as MomentoOption["status"],
    startDate: m.start_date,
    endDate: m.end_date,
  }));
}

async function querySectionStudentsOnClient(
  client: PoolClient,
  sectionId: string
): Promise<SectionStudentItem[]> {
  const res = await client.query<{
    id: string;
    student_user_id: string;
    first_name: string;
    last_name: string;
    cedula: string;
    avatar_webp_url: string | null;
  }>(
    `SELECT e.id,
            e.student_user_id,
            u.first_name,
            u.last_name,
            u.cedula,
            u.avatar_webp_url
       FROM public.enrollments e
       JOIN public.users u ON u.id = e.student_user_id
      WHERE e.section_id = $1::uuid
        AND e.enrollment_status = 'active'
        AND e.deleted_at IS NULL
      ORDER BY u.last_name ASC, u.first_name ASC
      LIMIT 120`,
    [sectionId]
  );
  return res.rows.map((r) => ({
    enrollmentId: r.id,
    studentUserId: r.student_user_id,
    firstName: r.first_name,
    lastName: r.last_name,
    cedula: r.cedula,
    avatarWebpUrl: r.avatar_webp_url,
    status: "present" as const,
  }));
}

export async function querySectionAttendanceContextOnClient(
  client: PoolClient,
  internalUserId: string,
  teacherAssignmentId: string,
  isAdminRole = false
): Promise<{
  students: SectionStudentItem[];
  diary: ClassDiaryEntryDto[];
} | null> {
  const assignRow = await querySingleRow<{ id: string; section_id: string }>(
    client,
    `SELECT id, section_id
       FROM public.teacher_assignments
      WHERE id = $1::uuid
        AND is_active = true
        AND ($2::boolean = true OR teacher_user_id = $3::uuid)
      LIMIT 1`,
    [teacherAssignmentId, isAdminRole, internalUserId]
  );

  if (!assignRow) {
    return null;
  }

  const [students, diaryRes] = await Promise.all([
    querySectionStudentsOnClient(client, assignRow.section_id),
    client.query<{
      id: string;
      teacher_assignment_id: string;
      entry_date: string;
      topic_covered: string;
      classroom_incidents: string | null;
      derive_to_orientation: boolean;
      created_at: string;
    }>(
      `SELECT id, teacher_assignment_id, entry_date, topic_covered, classroom_incidents, derive_to_orientation, created_at
         FROM public.class_diary_entries
        WHERE teacher_assignment_id = $1::uuid
        ORDER BY entry_date DESC, created_at DESC
        LIMIT 15`,
      [assignRow.id]
    ),
  ]);

  return {
    students,
    diary: diaryRes.rows.map((d) => ({
      id: d.id,
      teacherAssignmentId: d.teacher_assignment_id,
      entryDate: d.entry_date,
      topicCovered: d.topic_covered,
      classroomIncidents: d.classroom_incidents,
      deriveToOrientation: d.derive_to_orientation,
      createdAt: d.created_at,
    })),
  };
}

/**
 * Carga consolidada en una sola transacción Neon RLS para `/docente/asistencia`.
 */
export async function getDocenteAsistenciaPageData(
  profile: DashboardUserProfile
): Promise<{
  assignments: TeacherSectionAssignment[];
  momentos: MomentoOption[];
  initialMomentoId: string;
  initialStudents: SectionStudentItem[];
  initialDiary: ClassDiaryEntryDto[];
  initialAbsences: TeacherAbsenceDto[];
}> {
  if (!isNeonDatabaseConfigured()) {
    return {
      assignments: [],
      momentos: [],
      initialMomentoId: "",
      initialStudents: [],
      initialDiary: [],
      initialAbsences: [],
    };
  }

  try {
    return await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const assignments = await queryTeacherAssignmentsOnClient(
          client,
          profile.internalUserId
        );
        const first = assignments[0];

        const momentos = first?.schoolYearId
          ? await queryMomentosOnClient(client, first.schoolYearId)
          : [];
        const preferredMomento =
          momentos.find((m) => m.status === "open") ?? momentos[0];
        const initialStudents = first
          ? await querySectionStudentsOnClient(client, first.sectionId)
          : [];

        const diaryRes = first
          ? await client.query<{
              id: string;
              teacher_assignment_id: string;
              entry_date: string;
              topic_covered: string;
              classroom_incidents: string | null;
              derive_to_orientation: boolean;
              created_at: string;
            }>(
              `SELECT id, teacher_assignment_id, entry_date, topic_covered, classroom_incidents, derive_to_orientation, created_at
                 FROM public.class_diary_entries
                WHERE teacher_assignment_id = $1::uuid
                ORDER BY entry_date DESC, created_at DESC
                LIMIT 15`,
              [first.assignmentId]
            )
          : { rows: [] };

        const absRes = await client.query<{
          id: string;
          absence_date: string;
          reason_category: string;
          observation: string | null;
          affected_blocks: unknown;
          status: string;
          created_at: string;
        }>(
          `SELECT id, absence_date, reason_category, observation, affected_blocks, status, created_at
             FROM public.teacher_absences
            WHERE teacher_user_id = $1::uuid
            ORDER BY absence_date DESC, created_at DESC
            LIMIT 15`,
          [profile.internalUserId]
        );

        return {
          assignments,
          momentos,
          initialMomentoId: preferredMomento?.id ?? "",
          initialStudents,
          initialDiary: diaryRes.rows.map((d) => ({
            id: d.id,
            teacherAssignmentId: d.teacher_assignment_id,
            entryDate: d.entry_date,
            topicCovered: d.topic_covered,
            classroomIncidents: d.classroom_incidents,
            deriveToOrientation: d.derive_to_orientation,
            createdAt: d.created_at,
          })),
          initialAbsences: absRes.rows.map((a) => ({
            id: a.id,
            absenceDate: a.absence_date,
            reasonCategory: a.reason_category as TeacherAbsenceDto["reasonCategory"],
            observation: a.observation,
            affectedBlocks: Array.isArray(a.affected_blocks)
              ? (a.affected_blocks as string[])
              : [],
            status: a.status as TeacherAbsenceDto["status"],
            createdAt: a.created_at,
          })),
        };
      }
    );
  } catch (error) {
    console.warn("Aviso al cargar vista docente de asistencia:", error);
    return {
      assignments: [],
      momentos: [],
      initialMomentoId: "",
      initialStudents: [],
      initialDiary: [],
      initialAbsences: [],
    };
  }
}

/**
 * Consulta un plan de evaluación ponderado y sus actividades sobre una conexión RLS activa.
 */
export async function queryEvaluationPlanOnClient(
  client: PoolClient,
  internalUserId: string,
  teacherAssignmentId: string,
  momentoId: string
): Promise<EvaluationPlanDto | null> {
  const assignmentCheck = await querySingleRow<{ id: string }>(
    client,
    `SELECT id
       FROM public.teacher_assignments
      WHERE id = $1::uuid
        AND teacher_user_id = $2::uuid
        AND is_active = true
      LIMIT 1`,
    [teacherAssignmentId, internalUserId]
  );

  if (!assignmentCheck) {
    return null;
  }

  const plan = await querySingleRow<{
    id: string;
    teacher_assignment_id: string;
    momento_id: string;
    title: string;
    planning_ai_notes: string | null;
    status: string;
  }>(
    client,
    `SELECT id, teacher_assignment_id, momento_id, title, planning_ai_notes, status
       FROM public.evaluation_plans
      WHERE teacher_assignment_id = $1::uuid
        AND momento_id = $2::uuid
      LIMIT 1`,
    [teacherAssignmentId, momentoId]
  );

  if (!plan) {
    return null;
  }

  const itemsRes = await client.query<{
    id: string;
    title: string;
    evaluation_type: string;
    weight_percent: number;
    max_points: number;
    scheduled_date: string | null;
  }>(
    `SELECT id, title, evaluation_type, weight_percent, max_points, scheduled_date
       FROM public.evaluation_items
      WHERE evaluation_plan_id = $1::uuid
      ORDER BY created_at ASC`,
    [plan.id]
  );

  const formattedItems: EvaluationItemDto[] = itemsRes.rows.map((it) => ({
    id: it.id,
    title: it.title,
    evaluationType: it.evaluation_type as EvaluationType,
    weightPercent: Number(it.weight_percent),
    maxPoints: Number(it.max_points),
    scheduledDate: it.scheduled_date,
  }));

  const totalWeight = formattedItems.reduce((acc, it) => acc + it.weightPercent, 0);

  return {
    id: plan.id,
    teacherAssignmentId: plan.teacher_assignment_id,
    momentoId: plan.momento_id,
    title: plan.title,
    planningAiNotes: plan.planning_ai_notes,
    status: plan.status as EvaluationPlanDto["status"],
    items: formattedItems,
    totalWeight,
  };
}

/**
 * Carga consolidada en una sola transacción Neon RLS para `/docente/planificacion`.
 */
export async function getDocentePlanificacionPageData(
  profile: DashboardUserProfile
): Promise<{
  assignments: TeacherSectionAssignment[];
  momentos: MomentoOption[];
  initialAssignmentId: string;
  initialMomentoId: string;
  initialPlan: EvaluationPlanDto | null;
}> {
  if (!isNeonDatabaseConfigured()) {
    return {
      assignments: [],
      momentos: [],
      initialAssignmentId: "",
      initialMomentoId: "",
      initialPlan: null,
    };
  }

  try {
    return await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const assignments = await queryTeacherAssignmentsOnClient(
          client,
          profile.internalUserId
        );
        const first = assignments[0];
        const momentos = first?.schoolYearId
          ? await queryMomentosOnClient(client, first.schoolYearId)
          : [];
        const preferredMomento =
          momentos.find((m) => m.status === "open") ?? momentos[0];

        const initialAssignmentId = first?.assignmentId ?? "";
        const initialMomentoId = preferredMomento?.id ?? "";

        const initialPlan =
          initialAssignmentId && initialMomentoId
            ? await queryEvaluationPlanOnClient(
                client,
                profile.internalUserId,
                initialAssignmentId,
                initialMomentoId
              )
            : null;

        return {
          assignments,
          momentos,
          initialAssignmentId,
          initialMomentoId,
          initialPlan,
        };
      }
    );
  } catch (error) {
    console.warn("Aviso al cargar vista docente de planificación:", error);
    return {
      assignments: [],
      momentos: [],
      initialAssignmentId: "",
      initialMomentoId: "",
      initialPlan: null,
    };
  }
}

/**
 * Construye la matriz completa de calificaciones (plan, actividades, notas parciales,
 * definitivas, observaciones y % asistencia real) para una asignación y momento.
 */
export async function queryGradebookMatrixOnClient(
  client: PoolClient,
  profile: DashboardUserProfile,
  teacherAssignmentId: string,
  momentoId: string
): Promise<GradebookMatrixDto | null> {
  const isAdminRole =
    profile.primaryRole === "direccion" || profile.primaryRole === "control_estudios";

  const assignRes = await client.query<
    AssignmentFlatRow & { curriculum_subject_id: string }
  >(
    `SELECT ta.id,
            ta.school_year_id,
            ta.section_id,
            ta.curriculum_subject_id,
            sec.grade_year,
            sec.section_letter,
            m.name AS mencion_name,
            m.code AS mencion_code,
            subj.id AS subject_id,
            subj.code AS subject_code,
            subj.name AS subject_name,
            subj.grading_scale,
            sy.code AS school_year_code
       FROM public.teacher_assignments ta
       JOIN public.school_years sy ON sy.id = ta.school_year_id
       JOIN public.sections sec ON sec.id = ta.section_id
       JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
       JOIN public.subjects subj ON subj.id = cs.subject_id
       LEFT JOIN public.menciones m ON m.id = sec.mencion_id
      WHERE ta.id = $1::uuid
        AND ta.is_active = true
        AND ($2::boolean = true OR ta.teacher_user_id = $3::uuid)
      LIMIT 1`,
    [teacherAssignmentId, isAdminRole, profile.internalUserId]
  );

  const assignRow = assignRes.rows[0];
  if (!assignRow) return null;

  const momentoRes = await client.query<{
    id: string;
    moment_number: number;
    name: string;
    status: string;
    start_date: string | null;
    end_date: string | null;
    grade_entry_open_at: string | null;
    grade_entry_close_at: string | null;
  }>(
    `SELECT id,
            moment_number,
            name,
            status,
            start_date,
            end_date,
            grade_entry_open_at,
            grade_entry_close_at
       FROM public.momentos
      WHERE id = $1::uuid
        AND school_year_id = $2::uuid
      LIMIT 1`,
    [momentoId, assignRow.school_year_id]
  );

  const momentoRow = momentoRes.rows[0];
  if (!momentoRow) return null;

  const planRes = await client.query<{
    id: string;
    title: string;
    status: string;
  }>(
    `SELECT id, title, status
       FROM public.evaluation_plans
      WHERE teacher_assignment_id = $1::uuid
        AND momento_id = $2::uuid
      LIMIT 1`,
    [teacherAssignmentId, momentoId]
  );
  const planRow = planRes.rows[0] ?? null;

  const items: GradebookPlanItem[] = planRow
    ? (
        await client.query<{
          id: string;
          title: string;
          evaluation_type: string;
          weight_percent: number;
          max_points: number;
          scheduled_date: string | null;
        }>(
          `SELECT id, title, evaluation_type, weight_percent, max_points, scheduled_date
             FROM public.evaluation_items
            WHERE evaluation_plan_id = $1::uuid
            ORDER BY created_at ASC`,
          [planRow.id]
        )
      ).rows.map((it) => ({
        id: it.id,
        title: it.title,
        evaluationType: it.evaluation_type as EvaluationType,
        weightPercent: Number(it.weight_percent),
        maxPoints: Number(it.max_points),
        scheduledDate: it.scheduled_date,
      }))
    : [];

  const studentsBase = await querySectionStudentsOnClient(
    client,
    assignRow.section_id
  );
  const enrollmentIds = studentsBase.map((s) => s.enrollmentId);
  const itemIds = items.map((i) => i.id);

  const scoresMap = new Map<string, Record<string, GradebookScoreCell>>();
  if (enrollmentIds.length > 0 && itemIds.length > 0) {
    const scoresRes = await client.query<{
      id: string;
      evaluation_item_id: string;
      enrollment_id: string;
      numeric_score: number | null;
      literal_grade: string | null;
      source: string;
      updated_at: string;
    }>(
      `SELECT id,
              evaluation_item_id,
              enrollment_id,
              numeric_score,
              literal_grade,
              source,
              updated_at
         FROM public.student_scores
        WHERE evaluation_item_id = ANY($1::uuid[])
          AND enrollment_id = ANY($2::uuid[])
          AND deleted_at IS NULL`,
      [itemIds, enrollmentIds]
    );

    for (const row of scoresRes.rows) {
      const entry = scoresMap.get(row.enrollment_id) ?? {};
      entry[row.evaluation_item_id] = {
        scoreId: row.id,
        numericScore:
          row.numeric_score !== null ? Number(row.numeric_score) : null,
        literalGrade: (row.literal_grade as LiteralGrade | null) ?? null,
        source: row.source,
        updatedAt: row.updated_at,
      };
      scoresMap.set(row.enrollment_id, entry);
    }
  }

  const finalGradesMap = new Map<
    string,
    {
      rawWeightedAvg: number | null;
      finalNumeric: number | null;
      finalLiteral: LiteralGrade | null;
      qualitativeObservation: string | null;
      isLocked: boolean;
      reopenedUntil: string | null;
    }
  >();

  if (enrollmentIds.length > 0) {
    const fgRes = await client.query<{
      enrollment_id: string;
      raw_weighted_avg: number | null;
      final_numeric: number | null;
      final_literal: string | null;
      qualitative_observation: string | null;
      is_locked: boolean;
      reopened_until: string | null;
    }>(
      `SELECT enrollment_id,
              raw_weighted_avg,
              final_numeric,
              final_literal,
              qualitative_observation,
              is_locked,
              reopened_until
         FROM public.moment_final_grades
        WHERE enrollment_id = ANY($1::uuid[])
          AND curriculum_subject_id = $2::uuid
          AND momento_id = $3::uuid`,
      [enrollmentIds, assignRow.curriculum_subject_id, momentoId]
    );

    for (const fg of fgRes.rows) {
      finalGradesMap.set(fg.enrollment_id, {
        rawWeightedAvg:
          fg.raw_weighted_avg !== null ? Number(fg.raw_weighted_avg) : null,
        finalNumeric:
          fg.final_numeric !== null ? Number(fg.final_numeric) : null,
        finalLiteral: (fg.final_literal as LiteralGrade | null) ?? null,
        qualitativeObservation: fg.qualitative_observation,
        isLocked: fg.is_locked,
        reopenedUntil: fg.reopened_until,
      });
    }
  }

  const attendanceMap = new Map<string, number | null>();
  if (enrollmentIds.length > 0) {
    const attRes = await client.query<{
      enrollment_id: string;
      total_sessions: number;
      attended_sessions: number;
    }>(
      `SELECT ar.enrollment_id,
              COUNT(*)::int AS total_sessions,
              COUNT(*) FILTER (WHERE ar.status IN ('present', 'late', 'justified'))::int AS attended_sessions
         FROM public.attendance_records ar
         JOIN public.attendance_sessions ats ON ats.id = ar.attendance_session_id
        WHERE ats.teacher_assignment_id = $1::uuid
          AND ats.momento_id = $2::uuid
          AND ar.enrollment_id = ANY($3::uuid[])
        GROUP BY ar.enrollment_id`,
      [teacherAssignmentId, momentoId, enrollmentIds]
    );

    for (const row of attRes.rows) {
      const pct =
        row.total_sessions > 0
          ? Math.round((row.attended_sessions / row.total_sessions) * 100)
          : null;
      attendanceMap.set(row.enrollment_id, pct);
    }
  }

  const nowMs = Date.now();
  const openAtMs = momentoRow.grade_entry_open_at
    ? Date.parse(momentoRow.grade_entry_open_at)
    : null;
  const closeAtMs = momentoRow.grade_entry_close_at
    ? Date.parse(momentoRow.grade_entry_close_at)
    : null;

  const isWithinMomentWindow =
    momentoRow.status === "open" &&
    (openAtMs === null || nowMs >= openAtMs) &&
    (closeAtMs === null || nowMs <= closeAtMs);

  let lockReason: string | null = null;
  if (!isAdminRole && !isWithinMomentWindow) {
    if (momentoRow.status === "scheduled") {
      lockReason =
        "Este momento pedagógico aún no ha sido habilitado para carga de calificaciones.";
    } else if (momentoRow.status === "closed" || momentoRow.status === "locked") {
      lockReason =
        "La ventana de carga de notas para este momento pedagógico está cerrada.";
    } else if (openAtMs !== null && nowMs < openAtMs) {
      lockReason =
        "Aún no inicia la fecha de apertura para cargar calificaciones.";
    } else if (closeAtMs !== null && nowMs > closeAtMs) {
      lockReason =
        "Venció la fecha límite de carga de calificaciones de este lapso.";
    }
  }

  const students: GradebookStudentRow[] = studentsBase.map((s) => {
    const fg = finalGradesMap.get(s.enrollmentId);
    return {
      enrollmentId: s.enrollmentId,
      studentUserId: s.studentUserId,
      firstName: s.firstName,
      lastName: s.lastName,
      cedula: s.cedula,
      avatarWebpUrl: s.avatarWebpUrl,
      scoresByItemId: scoresMap.get(s.enrollmentId) ?? {},
      rawWeightedAvg: fg?.rawWeightedAvg ?? null,
      finalNumeric: fg?.finalNumeric ?? null,
      finalLiteral: fg?.finalLiteral ?? null,
      qualitativeObservation: fg?.qualitativeObservation ?? null,
      isLocked: fg?.isLocked ?? false,
      reopenedUntil: fg?.reopenedUntil ?? null,
      attendancePercent: attendanceMap.get(s.enrollmentId) ?? null,
    };
  });

  const totalWeight = items.reduce((acc, it) => acc + it.weightPercent, 0);

  return {
    assignment: mapAssignmentRow(assignRow),
    curriculumSubjectId: assignRow.curriculum_subject_id,
    momento: {
      id: momentoRow.id,
      number: momentoRow.moment_number,
      name: momentoRow.name,
      status: momentoRow.status as MomentoOption["status"],
      startDate: momentoRow.start_date,
      endDate: momentoRow.end_date,
      gradeEntryOpenAt: momentoRow.grade_entry_open_at,
      gradeEntryCloseAt: momentoRow.grade_entry_close_at,
    },
    plan: planRow
      ? {
          id: planRow.id,
          title: planRow.title,
          status: planRow.status as "draft" | "published" | "locked",
          totalWeight,
        }
      : null,
    items,
    students,
    canEditMomento: isAdminRole || isWithinMomentWindow,
    lockReason,
  };
}

/**
 * Carga consolidada en una sola transacción Neon RLS para `/docente/notas`.
 */
export async function getDocenteNotasPageData(
  profile: DashboardUserProfile
): Promise<{
  assignments: TeacherSectionAssignment[];
  momentos: MomentoOption[];
  initialGradebook: GradebookMatrixDto | null;
}> {
  if (!isNeonDatabaseConfigured()) {
    return { assignments: [], momentos: [], initialGradebook: null };
  }

  try {
    return await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const assignments = await queryTeacherAssignmentsOnClient(
          client,
          profile.internalUserId
        );
        const first = assignments[0];
        const momentos = first?.schoolYearId
          ? await queryMomentosOnClient(client, first.schoolYearId)
          : [];

        const preferredMomento =
          momentos.find((m) => m.status === "open") ?? momentos[0];

        const initialGradebook =
          first && preferredMomento
            ? await queryGradebookMatrixOnClient(
                client,
                profile,
                first.assignmentId,
                preferredMomento.id
              )
            : null;

        return { assignments, momentos, initialGradebook };
      }
    );
  } catch (error) {
    console.warn("Aviso al cargar vista docente de notas:", error);
    return { assignments: [], momentos: [], initialGradebook: null };
  }
}

interface AssignmentFlatRow {
  id: string;
  school_year_id: string;
  section_id: string;
  grade_year: number;
  section_letter: string;
  mencion_name: string | null;
  mencion_code: string | null;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  grading_scale: string;
  school_year_code: string;
}

/**
 * Consulta todas las asignaturas y secciones activas asignadas al docente autenticado (Neon + RLS).
 */
export async function getTeacherAssignments(): Promise<TeacherSectionAssignment[]> {
  const profile = await getAuthenticatedDashboardContext();
  if (!isNeonDatabaseConfigured()) return [];

  try {
    const rows = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const res = await client.query<AssignmentFlatRow>(
          `SELECT ta.id,
                  ta.school_year_id,
                  ta.section_id,
                  sec.grade_year,
                  sec.section_letter,
                  m.name AS mencion_name,
                  m.code AS mencion_code,
                  subj.id AS subject_id,
                  subj.code AS subject_code,
                  subj.name AS subject_name,
                  subj.grading_scale,
                  sy.code AS school_year_code
             FROM public.teacher_assignments ta
             JOIN public.school_years sy ON sy.id = ta.school_year_id AND sy.is_current = true
             JOIN public.sections sec ON sec.id = ta.section_id
             JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
             JOIN public.subjects subj ON subj.id = cs.subject_id
             LEFT JOIN public.menciones m ON m.id = sec.mencion_id
            WHERE ta.teacher_user_id = $1::uuid
              AND ta.is_active = true`,
          [profile.internalUserId]
        );
        return res.rows;
      }
    );

    return rows.map((row) => {
      const sectionFullName = `${row.grade_year}.º Año "${row.section_letter}"${
        row.mencion_name ? ` · ${row.mencion_name}` : ""
      }`;

      return {
        assignmentId: row.id,
        sectionId: row.section_id,
        sectionFullName,
        gradeYear: row.grade_year,
        sectionLetter: row.section_letter,
        subjectId: row.subject_id,
        subjectName: row.subject_name,
        subjectCode: row.subject_code,
        gradingScale: row.grading_scale,
        mencionName: row.mencion_name,
        mencionCode: row.mencion_code,
        schoolYearId: row.school_year_id,
        schoolYearCode: row.school_year_code,
      };
    });
  } catch (error) {
    console.warn("Aviso al consultar asignaciones del docente:", error);
    return [];
  }
}

/**
 * Consulta los Momentos Pedagógicos del año escolar vigente.
 */
export async function getActiveMomentos(schoolYearId: string): Promise<MomentoOption[]> {
  const profile = await getAuthenticatedDashboardContext();
  if (!isNeonDatabaseConfigured() || !schoolYearId) return [];

  try {
    const rows = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const res = await client.query<{
          id: string;
          moment_number: number;
          name: string;
          status: string;
          start_date: string | null;
          end_date: string | null;
        }>(
          `SELECT id, moment_number, name, status, start_date, end_date
             FROM public.momentos
            WHERE school_year_id = $1::uuid
            ORDER BY moment_number ASC`,
          [schoolYearId]
        );
        return res.rows;
      }
    );

    return rows.map((m) => ({
      id: m.id,
      number: m.moment_number,
      name: m.name,
      status: m.status as MomentoOption["status"],
      startDate: m.start_date,
      endDate: m.end_date,
    }));
  } catch (error) {
    console.warn("Aviso al consultar momentos pedagógicos:", error);
    return [];
  }
}

/**
 * Consulta la nómina de estudiantes matriculados en una sección para el pase de asistencia.
 */
export async function getSectionStudents(sectionId: string): Promise<SectionStudentItem[]> {
  const profile = await getAuthenticatedDashboardContext();
  if (!isNeonDatabaseConfigured() || !sectionId) return [];

  try {
    const rows = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const res = await client.query<{
          id: string;
          student_user_id: string;
          first_name: string;
          last_name: string;
          cedula: string;
          avatar_webp_url: string | null;
        }>(
          `SELECT e.id,
                  e.student_user_id,
                  u.first_name,
                  u.last_name,
                  u.cedula,
                  u.avatar_webp_url
             FROM public.enrollments e
             JOIN public.users u ON u.id = e.student_user_id
            WHERE e.section_id = $1::uuid
              AND e.enrollment_status = 'active'
              AND e.deleted_at IS NULL`,
          [sectionId]
        );
        return res.rows;
      }
    );

    return rows
      .map((r) => ({
        enrollmentId: r.id,
        studentUserId: r.student_user_id,
        firstName: r.first_name,
        lastName: r.last_name,
        cedula: r.cedula,
        avatarWebpUrl: r.avatar_webp_url,
        status: "present" as const,
      }))
      .sort((a, b) => a.lastName.localeCompare(b.lastName, "es"));
  } catch (error) {
    console.warn("Aviso al consultar estudiantes de la sección:", error);
    return [];
  }
}

/**
 * Consulta las últimas anotaciones del diario de clases de la asignatura.
 */
export async function getClassDiaryEntries(teacherAssignmentId: string): Promise<ClassDiaryEntryDto[]> {
  const profile = await getAuthenticatedDashboardContext();
  if (!isNeonDatabaseConfigured() || !teacherAssignmentId) return [];

  try {
    const rows = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const res = await client.query<{
          id: string;
          teacher_assignment_id: string;
          entry_date: string;
          topic_covered: string;
          classroom_incidents: string | null;
          derive_to_orientation: boolean;
          created_at: string;
        }>(
          `SELECT id, teacher_assignment_id, entry_date, topic_covered, classroom_incidents, derive_to_orientation, created_at
             FROM public.class_diary_entries
            WHERE teacher_assignment_id = $1::uuid
            ORDER BY entry_date DESC
            LIMIT 10`,
          [teacherAssignmentId]
        );
        return res.rows;
      }
    );

    return rows.map((d) => ({
      id: d.id,
      teacherAssignmentId: d.teacher_assignment_id,
      entryDate: d.entry_date,
      topicCovered: d.topic_covered,
      classroomIncidents: d.classroom_incidents,
      deriveToOrientation: d.derive_to_orientation,
      createdAt: d.created_at,
    }));
  } catch {
    return [];
  }
}

/**
 * Consulta los avisos de inasistencia docente reportados por el profesor actual.
 */
export async function getTeacherAbsences(): Promise<TeacherAbsenceDto[]> {
  const profile = await getAuthenticatedDashboardContext();
  if (!isNeonDatabaseConfigured()) return [];

  try {
    const rows = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const res = await client.query<{
          id: string;
          absence_date: string;
          reason_category: string;
          observation: string | null;
          affected_blocks: unknown;
          status: string;
          created_at: string;
        }>(
          `SELECT id, absence_date, reason_category, observation, affected_blocks, status, created_at
             FROM public.teacher_absences
            WHERE teacher_user_id = $1::uuid
            ORDER BY absence_date DESC
            LIMIT 15`,
          [profile.internalUserId]
        );
        return res.rows;
      }
    );

    return rows.map((a) => ({
      id: a.id,
      absenceDate: a.absence_date,
      reasonCategory: a.reason_category as TeacherAbsenceDto["reasonCategory"],
      observation: a.observation,
      affectedBlocks: Array.isArray(a.affected_blocks) ? (a.affected_blocks as string[]) : [],
      status: a.status as TeacherAbsenceDto["status"],
      createdAt: a.created_at,
    }));
  } catch {
    return [];
  }
}

async function queryOptionalSafe<T>(
  client: PoolClient,
  spName: string,
  fn: () => Promise<T>,
  fallback: T
): Promise<T> {
  await client.query(`SAVEPOINT ${spName}`);
  try {
    const out = await fn();
    await client.query(`RELEASE SAVEPOINT ${spName}`);
    return out;
  } catch {
    await client.query(`ROLLBACK TO SAVEPOINT ${spName}`);
    await client.query(`RELEASE SAVEPOINT ${spName}`);
    return fallback;
  }
}

/**
 * Carga consolidada en una sola transacción Neon RLS para el inicio del Panel Docente (`/docente`).
 */
export async function getDocenteHomePageData(
  profile: DashboardUserProfile
): Promise<DocenteHomeDashboardData> {
  const empty: DocenteHomeDashboardData = {
    schoolYearName: null,
    activeMomento: null,
    assignments: [],
    totalStudentsCovered: 0,
    publishedPlansCount: 0,
    draftPlansCount: 0,
    attendanceSessionsCount: 0,
    diaryEntriesCount: 0,
    upcomingReservationsCount: 0,
    assignedInternsCount: 0,
    scheduleBlocks: [],
  };

  if (!isNeonDatabaseConfigured()) {
    return empty;
  }

  try {
    return await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const assignments = await queryTeacherAssignmentsOnClient(
          client,
          profile.internalUserId
        );

        const syRow = await querySingleRow<{ id: string; name: string }>(
          client,
          `SELECT id, name
             FROM public.school_years
            WHERE is_current = true
            LIMIT 1`
        );

        const schoolYearId = assignments[0]?.schoolYearId ?? syRow?.id ?? "";
        const momentos = schoolYearId
          ? await queryMomentosOnClient(client, schoolYearId)
          : [];
        const activeMomento =
          momentos.find((m) => m.status === "open") ?? momentos[0] ?? null;

        const assignmentIds = assignments.map((a) => a.assignmentId);
        const sectionIds = Array.from(new Set(assignments.map((a) => a.sectionId)));

        const totalStudentsCovered =
          sectionIds.length > 0
            ? Number(
                (
                  await querySingleRow<{ cnt: number }>(
                    client,
                    `SELECT COUNT(*)::int AS cnt
                       FROM public.enrollments
                      WHERE section_id = ANY($1::uuid[])
                        AND enrollment_status = 'active'
                        AND deleted_at IS NULL`,
                    [sectionIds]
                  )
                )?.cnt ?? 0
              )
            : 0;

        let publishedPlansCount = 0;
        let draftPlansCount = 0;
        if (assignmentIds.length > 0 && activeMomento) {
          const plansRes = await client.query<{ status: string; cnt: number }>(
            `SELECT status, COUNT(*)::int AS cnt
               FROM public.evaluation_plans
              WHERE teacher_assignment_id = ANY($1::uuid[])
                AND momento_id = $2::uuid
              GROUP BY status`,
            [assignmentIds, activeMomento.id]
          );
          for (const row of plansRes.rows) {
            if (row.status === "published" || row.status === "locked") {
              publishedPlansCount += row.cnt;
            } else if (row.status === "draft") {
              draftPlansCount += row.cnt;
            }
          }
        }

        const attendanceSessionsCount =
          assignmentIds.length > 0
            ? Number(
                (
                  await querySingleRow<{ cnt: number }>(
                    client,
                    `SELECT COUNT(*)::int AS cnt
                       FROM public.attendance_sessions
                      WHERE teacher_assignment_id = ANY($1::uuid[])`,
                    [assignmentIds]
                  )
                )?.cnt ?? 0
              )
            : 0;

        const diaryEntriesCount =
          assignmentIds.length > 0
            ? Number(
                (
                  await querySingleRow<{ cnt: number }>(
                    client,
                    `SELECT COUNT(*)::int AS cnt
                       FROM public.class_diary_entries
                      WHERE teacher_assignment_id = ANY($1::uuid[])`,
                    [assignmentIds]
                  )
                )?.cnt ?? 0
              )
            : 0;

        const upcomingReservationsCount = await queryOptionalSafe(
          client,
          "sp_doc_home_av",
          async () => {
            const row = await querySingleRow<{ cnt: number }>(
              client,
              `SELECT COUNT(*)::int AS cnt
                 FROM public.audiovisual_reservations
                WHERE teacher_user_id = $1::uuid
                  AND deleted_at IS NULL
                  AND status IN ('reserved', 'checked_out')
                  AND reserved_date >= CURRENT_DATE`,
              [profile.internalUserId]
            );
            return Number(row?.cnt ?? 0);
          },
          0
        );

        const assignedInternsCount = await queryOptionalSafe(
          client,
          "sp_doc_home_interns",
          async () => {
            const row = await querySingleRow<{ cnt: number }>(
              client,
              `SELECT COUNT(*)::int AS cnt
                 FROM public.internship_placements
                WHERE academic_tutor_user_id = $1::uuid
                  AND status IN ('postulated', 'active')`,
              [profile.internalUserId]
            );
            return Number(row?.cnt ?? 0);
          },
          0
        );

        const scheduleBlocks: DocenteScheduleBlockDto[] =
          assignmentIds.length > 0
            ? await queryOptionalSafe(
                client,
                "sp_doc_home_sched",
                async () => {
                  const res = await client.query<{
                    id: string;
                    day_of_week: number;
                    block_label: string;
                    start_time: string;
                    end_time: string;
                    room_label: string;
                    subject_name: string;
                    grade_year: number;
                    section_letter: string;
                    mencion_name: string | null;
                  }>(
                    `SELECT ss.id,
                            ss.day_of_week,
                            ss.block_label,
                            to_char(ss.start_time, 'HH24:MI') AS start_time,
                            to_char(ss.end_time, 'HH24:MI') AS end_time,
                            ss.room_label,
                            subj.name AS subject_name,
                            sec.grade_year,
                            sec.section_letter,
                            m.name AS mencion_name
                       FROM public.section_schedules ss
                       JOIN public.teacher_assignments ta ON ta.id = ss.teacher_assignment_id
                       JOIN public.sections sec ON sec.id = ss.section_id
                       JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
                       JOIN public.subjects subj ON subj.id = cs.subject_id
                       LEFT JOIN public.menciones m ON m.id = sec.mencion_id
                      WHERE ss.teacher_assignment_id = ANY($1::uuid[])
                        AND ss.is_active = true
                      ORDER BY ss.day_of_week ASC, ss.start_time ASC
                      LIMIT 40`,
                    [assignmentIds]
                  );
                  return res.rows.map((r) => ({
                    id: r.id,
                    dayOfWeek: r.day_of_week,
                    blockLabel: r.block_label,
                    startTime: r.start_time,
                    endTime: r.end_time,
                    roomLabel: r.room_label,
                    subjectName: r.subject_name,
                    sectionFullName: `${r.grade_year}.º Año "${r.section_letter}"${
                      r.mencion_name ? ` · ${r.mencion_name}` : ""
                    }`,
                  }));
                },
                []
              )
            : [];

        return {
          schoolYearName: syRow?.name ?? null,
          activeMomento,
          assignments,
          totalStudentsCovered,
          publishedPlansCount,
          draftPlansCount,
          attendanceSessionsCount,
          diaryEntriesCount,
          upcomingReservationsCount,
          assignedInternsCount,
          scheduleBlocks,
        };
      }
    );
  } catch (error) {
    console.warn("Aviso al cargar inicio docente:", error);
    return empty;
  }
}

/**
 * Carga inventario de equipos y reservas audiovisuales del plantel en una sola transacción Neon RLS.
 */
export async function getDocenteAudiovisualPageData(
  profile: DashboardUserProfile
): Promise<{
  resources: AudiovisualResourceDto[];
  reservations: AudiovisualReservationDto[];
}> {
  if (!isNeonDatabaseConfigured()) {
    return { resources: [], reservations: [] };
  }

  try {
    return await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      async (client) => {
        const [resRows, bookRows] = await Promise.all([
          client.query<{
            id: string;
            asset_qr_code: string;
            name: string;
            category: string;
            condition_status: string;
          }>(
            `SELECT id, asset_qr_code, name, category, condition_status
               FROM public.audiovisual_resources
              WHERE condition_status <> 'retired'
              ORDER BY category ASC, name ASC
              LIMIT 100`
          ),
          client.query<{
            id: string;
            resource_id: string;
            resource_name: string;
            resource_category: string;
            asset_qr_code: string;
            teacher_user_id: string;
            teacher_first_name: string;
            teacher_last_name: string;
            reserved_date: string;
            block_start: string;
            block_end: string;
            purpose: string;
            status: string;
          }>(
            `SELECT ar.id,
                    ar.resource_id,
                    res.name AS resource_name,
                    res.category AS resource_category,
                    res.asset_qr_code,
                    ar.teacher_user_id,
                    COALESCE(u.first_name, '') AS teacher_first_name,
                    COALESCE(u.last_name, '') AS teacher_last_name,
                    ar.reserved_date,
                    to_char(ar.block_start, 'HH24:MI') AS block_start,
                    to_char(ar.block_end, 'HH24:MI') AS block_end,
                    ar.purpose,
                    ar.status
               FROM public.audiovisual_reservations ar
               JOIN public.audiovisual_resources res ON res.id = ar.resource_id
               LEFT JOIN public.users u ON u.id = ar.teacher_user_id
              WHERE ar.deleted_at IS NULL
                AND ar.status <> 'cancelled'
                AND ar.reserved_date >= (CURRENT_DATE - INTERVAL '7 days')::date
              ORDER BY ar.reserved_date ASC, ar.block_start ASC
              LIMIT 80`
          ),
        ]);

        return {
          resources: resRows.rows.map((r) => ({
            id: r.id,
            assetQrCode: r.asset_qr_code,
            name: r.name,
            category: r.category as AudiovisualCategory,
            conditionStatus: r.condition_status as AudiovisualCondition,
          })),
          reservations: bookRows.rows.map((b) => ({
            id: b.id,
            resourceId: b.resource_id,
            resourceName: b.resource_name,
            resourceCategory: b.resource_category as AudiovisualCategory,
            assetQrCode: b.asset_qr_code,
            teacherName: `${b.teacher_first_name} ${b.teacher_last_name}`.trim() || "Docente del plantel",
            isOwn: b.teacher_user_id === profile.internalUserId,
            reservedDate: b.reserved_date,
            blockStart: b.block_start,
            blockEnd: b.block_end,
            purpose: b.purpose,
            status: b.status as AudiovisualReservationStatus,
          })),
        };
      }
    );
  } catch (error) {
    console.warn("Aviso al cargar equipos audiovisuales:", error);
    return { resources: [], reservations: [] };
  }
}
