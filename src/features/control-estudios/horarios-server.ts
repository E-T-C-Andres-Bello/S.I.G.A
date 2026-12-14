import type { PoolClient, QueryResultRow } from "pg";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import {
  assertAuthorizedRole,
  getControlEstudiosPermissions,
} from "@/lib/auth/rbac";
import { isNeonDatabaseConfigured, withUserDb } from "@/lib/db/neon";
import type {
  SchoolYearItem,
  SectionItem,
  TeacherOption,
} from "./core-schemas";
import {
  normalizeTimeHHMM,
  type ControlEstudiosHorariosData,
  type ScheduleAssignmentOption,
  type ScheduleBlockAdminItem,
} from "./horarios-schemas";

async function queryRows<T extends QueryResultRow>(
  client: PoolClient,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const result = await client.query<T>(sql, params);
  return result.rows;
}

export async function getControlEstudiosHorariosData(
  profile: DashboardUserProfile
): Promise<
  | { ok: true; data: ControlEstudiosHorariosData }
  | { ok: false; message: string }
> {
  const auth = assertAuthorizedRole(
    profile,
    [
      "control_estudios",
      "direccion",
      "subdirector_academico",
      "subdirector_tecnico",
      "coordinador_formacion_cientifica",
      "coordinador_formacion_general",
      "coordinador_mencion",
    ],
    {
      requireVerifiedWorkspace: true,
    }
  );
  if (!auth.ok) return auth;

  const componentScope = getControlEstudiosPermissions(
    profile.primaryRole
  ).componentScope;
  const mencionScope =
    profile.primaryRole === "coordinador_mencion"
      ? profile.activeRoleMencionId
      : null;

  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "Servicio de datos no disponible." };
  }

  return withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    async (client) => {
      const syRows = await queryRows<{
        id: string;
        code: string;
        name: string;
        start_date: string;
        end_date: string;
        status: string;
        is_current: boolean;
      }>(
        client,
        `SELECT id, code, name, start_date, end_date, status, is_current
           FROM public.school_years
          ORDER BY is_current DESC, start_date DESC
          LIMIT 1`
      );

      const activeSyRaw = syRows[0] ?? null;
      const activeSchoolYear: SchoolYearItem | null = activeSyRaw
        ? {
            id: activeSyRaw.id,
            code: activeSyRaw.code,
            name: activeSyRaw.name,
            startDate: activeSyRaw.start_date,
            endDate: activeSyRaw.end_date,
            status: activeSyRaw.status,
            isCurrent: activeSyRaw.is_current,
          }
        : null;

      if (!activeSchoolYear) {
        return {
          ok: true as const,
          data: {
            activeSchoolYear: null,
            sections: [],
            assignments: [],
            schedules: [],
            teachers: [],
          },
        };
      }

      const [sectionsRaw, assignmentsRaw, schedulesRaw, teachersRaw] =
        await Promise.all([
          queryRows<{
            id: string;
            school_year_id: string;
            mencion_id: string;
            mencion_name: string;
            grade_year: number;
            section_letter: string;
            capacity: number;
            enrolled_count: number;
          }>(
            client,
            `SELECT s.id,
                    s.school_year_id,
                    s.mencion_id,
                    m.name AS mencion_name,
                    s.grade_year,
                    s.section_letter,
                    s.capacity,
                    COUNT(e.id) FILTER (WHERE e.enrollment_status = 'active' AND e.deleted_at IS NULL)::int AS enrolled_count
               FROM public.sections s
               JOIN public.menciones m ON m.id = s.mencion_id
               LEFT JOIN public.enrollments e ON e.section_id = s.id
              WHERE s.school_year_id = $1::uuid
                AND s.deleted_at IS NULL
              GROUP BY s.id, m.name
              ORDER BY s.grade_year ASC, m.name ASC, s.section_letter ASC`,
            [activeSchoolYear.id]
          ),
          queryRows<{
            id: string;
            section_id: string;
            curriculum_subject_id: string;
            subject_id: string;
            subject_code: string;
            subject_name: string;
            weekly_hours: number;
            is_technical_core: boolean;
            curriculum_component: string | null;
            teacher_user_id: string;
            teacher_name: string;
          }>(
            client,
            `SELECT ta.id,
                    ta.section_id,
                    ta.curriculum_subject_id,
                    sub.id AS subject_id,
                    sub.code AS subject_code,
                    sub.name AS subject_name,
                    cs.weekly_hours,
                    sub.is_technical_core,
                    cs.curriculum_component,
                    ta.teacher_user_id,
                    u.first_name || ' ' || u.last_name AS teacher_name
               FROM public.teacher_assignments ta
               JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
               JOIN public.subjects sub ON sub.id = cs.subject_id
               JOIN public.users u ON u.id = ta.teacher_user_id
              WHERE ta.school_year_id = $1::uuid
                AND ta.is_active = true
                AND u.deleted_at IS NULL
              ORDER BY cs.display_order ASC NULLS LAST, sub.name ASC`,
            [activeSchoolYear.id]
          ),
          queryRows<{
            id: string;
            school_year_id: string;
            section_id: string;
            section_label: string;
            grade_year: number;
            section_letter: string;
            mencion_id: string;
            mencion_name: string;
            teacher_assignment_id: string;
            curriculum_subject_id: string;
            subject_id: string;
            subject_code: string;
            subject_name: string;
            is_technical_core: boolean;
            curriculum_component: string | null;
            weekly_hours: number;
            teacher_user_id: string;
            teacher_name: string;
            day_of_week: number;
            block_label: string;
            start_time: string;
            end_time: string;
            room_label: string;
          }>(
            client,
            `SELECT ss.id,
                    ss.school_year_id,
                    ss.section_id,
                    s.grade_year || '.º "' || s.section_letter || '" · ' || m.name AS section_label,
                    s.grade_year,
                    s.section_letter,
                    s.mencion_id,
                    m.name AS mencion_name,
                    ss.teacher_assignment_id,
                    ta.curriculum_subject_id,
                    sub.id AS subject_id,
                    sub.code AS subject_code,
                    sub.name AS subject_name,
                    sub.is_technical_core,
                    cs.curriculum_component,
                    cs.weekly_hours,
                    ta.teacher_user_id,
                    u.first_name || ' ' || u.last_name AS teacher_name,
                    ss.day_of_week,
                    ss.block_label,
                    to_char(ss.start_time, 'HH24:MI') AS start_time,
                    to_char(ss.end_time, 'HH24:MI') AS end_time,
                    ss.room_label
               FROM public.section_schedules ss
               JOIN public.sections s ON s.id = ss.section_id
               JOIN public.menciones m ON m.id = s.mencion_id
               JOIN public.teacher_assignments ta ON ta.id = ss.teacher_assignment_id
               JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
               JOIN public.subjects sub ON sub.id = cs.subject_id
               JOIN public.users u ON u.id = ta.teacher_user_id
              WHERE ss.school_year_id = $1::uuid
                AND ss.is_active = true
                AND s.deleted_at IS NULL
                AND ta.is_active = true
              ORDER BY ss.day_of_week ASC, ss.start_time ASC`,
            [activeSchoolYear.id]
          ),
          queryRows<{ id: string; full_name: string; cedula: string }>(
            client,
            `SELECT DISTINCT u.id, u.first_name || ' ' || u.last_name AS full_name, u.cedula
               FROM public.users u
               JOIN public.user_roles ur ON ur.user_id = u.id
               JOIN public.roles r ON r.id = ur.role_id
              WHERE u.deleted_at IS NULL
                AND u.is_active = true
                AND ur.is_active = true
                AND r.code = 'docente'
              ORDER BY full_name ASC`
          ),
        ]);

      const sections: SectionItem[] = sectionsRaw
        .filter((s) => !mencionScope || s.mencion_id === mencionScope)
        .map((s) => ({
          id: s.id,
          schoolYearId: s.school_year_id,
          mencionId: s.mencion_id,
          mencionName: s.mencion_name,
          gradeYear: s.grade_year,
          sectionLetter: s.section_letter,
          capacity: s.capacity,
          enrolledCount: Number(s.enrolled_count ?? 0),
        }));
      const visibleSectionIds = new Set(sections.map((s) => s.id));

      const assignments: ScheduleAssignmentOption[] = assignmentsRaw
        .filter(
          (a) =>
            visibleSectionIds.has(a.section_id) &&
            (!componentScope || a.curriculum_component === componentScope)
        )
        .map((a) => ({
          id: a.id,
          sectionId: a.section_id,
          curriculumSubjectId: a.curriculum_subject_id,
          subjectId: a.subject_id,
          subjectCode: a.subject_code,
          subjectName: a.subject_name,
          weeklyHours: Number(a.weekly_hours ?? 0),
          isTechnicalCore: Boolean(a.is_technical_core),
          curriculumComponent: a.curriculum_component,
          teacherUserId: a.teacher_user_id,
          teacherName: a.teacher_name,
        }));

      const schedules: ScheduleBlockAdminItem[] = schedulesRaw
        .filter(
          (row) =>
            visibleSectionIds.has(row.section_id) &&
            (!componentScope || row.curriculum_component === componentScope)
        )
        .map((row) => ({
        id: row.id,
        schoolYearId: row.school_year_id,
        sectionId: row.section_id,
        sectionLabel: row.section_label,
        gradeYear: row.grade_year,
        sectionLetter: row.section_letter,
        mencionId: row.mencion_id,
        mencionName: row.mencion_name,
        teacherAssignmentId: row.teacher_assignment_id,
        curriculumSubjectId: row.curriculum_subject_id,
        subjectId: row.subject_id,
        subjectCode: row.subject_code,
        subjectName: row.subject_name,
        isTechnicalCore: Boolean(row.is_technical_core),
        weeklyHoursTarget: Number(row.weekly_hours ?? 0),
        teacherUserId: row.teacher_user_id,
        teacherName: row.teacher_name,
        dayOfWeek: Number(row.day_of_week),
        blockLabel: row.block_label,
        startTime: normalizeTimeHHMM(row.start_time),
        endTime: normalizeTimeHHMM(row.end_time),
        roomLabel: row.room_label,
      }));

      const teachers: TeacherOption[] = teachersRaw.map((t) => ({
        id: t.id,
        fullName: t.full_name,
        cedula: t.cedula,
      }));

      return {
        ok: true as const,
        data: {
          activeSchoolYear,
          sections,
          assignments,
          schedules,
          teachers,
        },
      };
    }
  );
}
