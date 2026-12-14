import type { PoolClient, QueryResultRow } from "pg";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import { isNeonDatabaseConfigured, withUserDb } from "@/lib/db/neon";
import type {
  AdminOrientationReferralItem,
  OrientacionDashboardData,
  OrientationFollowupItem,
  OrientationRecordCategory,
  OrientationRecordSummary,
  OrientationReferralItem,
  OrientationStudentOption,
} from "./schemas";

async function queryRows<T extends QueryResultRow>(
  client: PoolClient,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const res = await client.query<T>(sql, params);
  return res.rows;
}

/**
 * Carga confidencial del módulo de Orientación y Psicopedagogía.
 * Sin caché compartida (K12): acceso exclusivo para `orientacion` y `direccion`.
 */
export async function getOrientacionDashboardData(
  profile: DashboardUserProfile
): Promise<
  | { ok: true; data: OrientacionDashboardData }
  | { ok: false; message: string }
> {
  const auth = assertAuthorizedRole(profile, ["orientacion", "direccion"], {
    requireVerifiedWorkspace: true,
  });
  if (!auth.ok) return auth;

  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "Servicio de datos no disponible." };
  }

  return withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    async (client) => {
      const syRows = await queryRows<{ id: string; name: string }>(
        client,
        `SELECT id, name
           FROM public.school_years
          ORDER BY is_current DESC, start_date DESC
          LIMIT 1`
      );
      const activeSy = syRows[0] ?? null;

      const [studentsRaw, recordsRaw, followupsRaw, referralsRaw, adminReferralsRaw] =
        await Promise.all([
          activeSy
            ? queryRows<{
                student_user_id: string;
                full_name: string;
                cedula: string;
                section_label: string;
                emergency_contact_name: string | null;
                emergency_contact_phone: string | null;
                emergency_contact_relationship: string | null;
              }>(
                client,
                `SELECT e.student_user_id,
                        u.first_name || ' ' || u.last_name AS full_name,
                        u.cedula,
                        s.grade_year || '.º "' || s.section_letter || '" · ' || m.name AS section_label,
                        e.emergency_contact_name,
                        e.emergency_contact_phone,
                        e.emergency_contact_relationship
                   FROM public.enrollments e
                   JOIN public.users u ON u.id = e.student_user_id
                   JOIN public.sections s ON s.id = e.section_id
                   JOIN public.menciones m ON m.id = e.mencion_id
                  WHERE e.school_year_id = $1::uuid
                    AND e.enrollment_status = 'active'
                    AND e.deleted_at IS NULL
                    AND u.deleted_at IS NULL
                  ORDER BY u.last_name ASC, u.first_name ASC
                  LIMIT 300`,
                [activeSy.id]
              )
            : Promise.resolve([]),
          queryRows<{
            id: string;
            student_user_id: string;
            student_name: string;
            cedula: string;
            case_code: string;
            record_category: OrientationRecordCategory;
            summary: string;
            risk_level: "low" | "medium" | "high";
            status: "open" | "monitoring" | "closed";
            created_at: string;
            followups_count: number;
          }>(
            client,
            `SELECT r.id, r.student_user_id,
                    u.first_name || ' ' || u.last_name AS student_name,
                    u.cedula,
                    r.case_code, r.record_category, r.summary,
                    r.risk_level, r.status, r.created_at,
                    COUNT(f.id)::int AS followups_count
               FROM public.orientation_records r
               JOIN public.users u ON u.id = r.student_user_id
               LEFT JOIN public.orientation_followups f ON f.orientation_record_id = r.id
              GROUP BY r.id, u.first_name, u.last_name, u.cedula
              ORDER BY r.created_at DESC
              LIMIT 100`
          ),
          queryRows<{
            id: string;
            orientation_record_id: string;
            session_date: string;
            observations: string;
            agreements: string | null;
            next_review_date: string | null;
            recorded_by_name: string;
            created_at: string;
          }>(
            client,
            `SELECT f.id, f.orientation_record_id, f.session_date,
                    f.observations, f.agreements, f.next_review_date,
                    u.first_name || ' ' || u.last_name AS recorded_by_name,
                    f.created_at
               FROM public.orientation_followups f
               JOIN public.users u ON u.id = f.recorded_by
              ORDER BY f.session_date DESC, f.created_at DESC
              LIMIT 150`
          ),
          queryRows<{
            id: string;
            entry_date: string;
            teacher_name: string;
            subject_name: string;
            section_label: string;
            topic_covered: string;
            classroom_incidents: string | null;
          }>(
            client,
            `SELECT d.id, d.entry_date,
                    u.first_name || ' ' || u.last_name AS teacher_name,
                    sub.name AS subject_name,
                    s.grade_year || '.º "' || s.section_letter || '" · ' || m.name AS section_label,
                    d.topic_covered, d.classroom_incidents
               FROM public.class_diary_entries d
               JOIN public.users u ON u.id = d.author_user_id
               JOIN public.teacher_assignments ta ON ta.id = d.teacher_assignment_id
               JOIN public.sections s ON s.id = ta.section_id
               JOIN public.menciones m ON m.id = s.mencion_id
               JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
               JOIN public.subjects sub ON sub.id = cs.subject_id
              WHERE d.derive_to_orientation = true
              ORDER BY d.entry_date DESC
              LIMIT 40`
          ),
          queryRows<{
            id: string;
            student_user_id: string;
            student_name: string;
            cedula: string;
            section_label: string | null;
            referred_by_name: string;
            source: "analitica_bi" | "coordinacion" | "control_estudios" | "manual";
            risk_level: "low" | "medium" | "high";
            reason: string;
            status: "pending" | "accepted" | "dismissed";
            orientation_record_id: string | null;
            created_at: string;
          }>(
            client,
            `SELECT oref.id,
                    oref.student_user_id,
                    st.first_name || ' ' || st.last_name AS student_name,
                    st.cedula,
                    (
                      SELECT s.grade_year || '.º "' || s.section_letter || '" · ' || m.name
                        FROM public.enrollments e
                        JOIN public.sections s ON s.id = e.section_id
                        JOIN public.menciones m ON m.id = e.mencion_id
                       WHERE e.student_user_id = oref.student_user_id
                         AND e.enrollment_status = 'active'
                         AND e.deleted_at IS NULL
                       ORDER BY e.created_at DESC
                       LIMIT 1
                    ) AS section_label,
                    COALESCE(rb.first_name || ' ' || rb.last_name, 'Coordinación Académica') AS referred_by_name,
                    oref.source,
                    oref.risk_level,
                    oref.reason,
                    oref.status,
                    oref.orientation_record_id,
                    oref.created_at
               FROM public.orientation_referrals oref
               JOIN public.users st ON st.id = oref.student_user_id
               LEFT JOIN public.users rb ON rb.id = oref.referred_by
              ORDER BY (oref.status = 'pending') DESC, oref.created_at DESC
              LIMIT 80`
          ),
        ]);

      const students: OrientationStudentOption[] = studentsRaw.map((st) => ({
        studentUserId: st.student_user_id,
        fullName: st.full_name,
        cedula: st.cedula,
        sectionLabel: st.section_label,
        emergencyContactName: st.emergency_contact_name,
        emergencyContactPhone: st.emergency_contact_phone,
        emergencyContactRelationship: st.emergency_contact_relationship,
      }));

      const studentEmergencyMap = new Map(
        students.map((st) => [st.studentUserId, st])
      );

      return {
        ok: true as const,
        data: {
          activeSchoolYearId: activeSy?.id ?? null,
          activeSchoolYearName: activeSy?.name ?? null,
          students,
          records: recordsRaw.map((r) => {
            const st = studentEmergencyMap.get(r.student_user_id);
            return {
              id: r.id,
              studentUserId: r.student_user_id,
              studentName: r.student_name,
              cedula: r.cedula,
              caseCode: r.case_code,
              recordCategory: r.record_category,
              summary: r.summary,
              riskLevel: r.risk_level,
              status: r.status,
              createdAt: r.created_at,
              followupsCount: Number(r.followups_count ?? 0),
              emergencyContactName: st?.emergencyContactName ?? null,
              emergencyContactPhone: st?.emergencyContactPhone ?? null,
              emergencyContactRelationship:
                st?.emergencyContactRelationship ?? null,
            };
          }) as OrientationRecordSummary[],
          followups: followupsRaw.map((f) => ({
            id: f.id,
            orientationRecordId: f.orientation_record_id,
            sessionDate: f.session_date,
            observations: f.observations,
            agreements: f.agreements,
            nextReviewDate: f.next_review_date,
            recordedByName: f.recorded_by_name,
            createdAt: f.created_at,
          })) as OrientationFollowupItem[],
          referrals: referralsRaw.map((d) => ({
            id: d.id,
            entryDate: d.entry_date,
            teacherName: d.teacher_name,
            subjectName: d.subject_name,
            sectionLabel: d.section_label,
            topicCovered: d.topic_covered,
            classroomIncidents: d.classroom_incidents,
          })) as OrientationReferralItem[],
          adminReferrals: adminReferralsRaw.map((ar) => ({
            id: ar.id,
            studentUserId: ar.student_user_id,
            studentName: ar.student_name,
            cedula: ar.cedula,
            sectionLabel: ar.section_label ?? "Sin sección activa",
            referredByName: ar.referred_by_name,
            source: ar.source,
            riskLevel: ar.risk_level,
            reason: ar.reason,
            status: ar.status,
            orientationRecordId: ar.orientation_record_id,
            createdAt: ar.created_at,
          })) as AdminOrientationReferralItem[],
        },
      };
    }
  );
}

