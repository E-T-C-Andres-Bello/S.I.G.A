import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import {
  isNeonDatabaseConfigured,
  withUserDb,
  type NeonAuthSessionContext,
} from "@/lib/db/neon";
import { formatVenezuelanCedulaDisplay } from "@/lib/validators/auth";
import {
  computeInternshipHoursSummary,
  internshipNormativeReviewSchema,
  type AcademicTutorRubricKey,
  type InternshipHoursSummary,
  type InternshipNormativeReview,
  type InternshipSector,
} from "@/lib/validators/pasantias";

export interface TutorInternWeeklyLog {
  id: string;
  weekNumber: number;
  hoursLogged: number;
  activitiesSummary: string;
  tutorApproved: boolean;
  tutorComment: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TutorInternReport {
  id: string;
  versionNumber: number;
  academicStatus: string;
  aiNormativeReview: InternshipNormativeReview | null;
  tutorFeedback: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface TutorInternEvaluation {
  id: string;
  evaluatorType: "company_tutor" | "academic_tutor";
  rubricScores: Partial<Record<AcademicTutorRubricKey, number>>;
  finalScore: number;
  observations: string | null;
  submittedAt: string;
}

export interface TutorAssignedInternItem {
  placementId: string;
  status: string;
  startDate: string;
  endDate: string;
  companyTutorName: string;
  companyTutorEmail: string | null;
  student: {
    userId: string;
    fullName: string;
    cedulaDisplay: string;
    institutionalEmail: string | null;
    avatarWebpUrl: string | null;
    sectionLetter: string | null;
    mencionName: string | null;
    schoolYearName: string | null;
  };
  company: {
    id: string;
    rif: string;
    businessName: string;
    sector: InternshipSector;
    parishZone: string;
    address: string;
  };
  hours: InternshipHoursSummary;
  weeklyLogs: TutorInternWeeklyLog[];
  reports: TutorInternReport[];
  evaluations: TutorInternEvaluation[];
  pendingLogsCount: number;
  reportsAwaitingReviewCount: number;
  academicEvaluation: TutorInternEvaluation | null;
  companyEvaluation: TutorInternEvaluation | null;
}

export interface TeacherInternshipTutorData {
  tutorFullName: string;
  interns: TutorAssignedInternItem[];
  summary: {
    totalInterns: number;
    pendingLogsTotal: number;
    reportsAwaitingReviewTotal: number;
    evaluatedCount: number;
  };
}

interface RawTutorPlacementRow {
  placement_id: string;
  status: string;
  start_date: string;
  end_date: string;
  company_tutor_name: string;
  company_tutor_email: string | null;
  student_user_id: string;
  student_first_name: string;
  student_last_name: string;
  student_cedula: string;
  student_email: string | null;
  student_avatar_url: string | null;
  section_letter: string | null;
  mencion_name: string | null;
  school_year_name: string | null;
  company_id: string;
  company_rif: string;
  company_business_name: string;
  company_sector: InternshipSector;
  company_parish_zone: string;
  company_address: string;
  logs_json: Array<{
    id: string;
    week_number: number;
    hours_logged: number | string;
    activities_summary: string;
    tutor_approved: boolean;
    tutor_comment: string | null;
    created_at: string;
    updated_at: string;
  }> | null;
  reports_json: Array<{
    id: string;
    version_number: number;
    academic_status: string;
    ai_normative_review: unknown;
    tutor_feedback: string | null;
    reviewed_at: string | null;
    created_at: string;
  }> | null;
  evaluations_json: Array<{
    id: string;
    evaluator_type: "company_tutor" | "academic_tutor";
    rubric_scores_json: unknown;
    final_score: number | string;
    observations: string | null;
    submitted_at: string;
  }> | null;
}

function parseRubricScores(
  raw: unknown
): Partial<Record<AcademicTutorRubricKey, number>> {
  if (!raw || typeof raw !== "object") return {};
  const out: Partial<Record<AcademicTutorRubricKey, number>> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const num = Number(v);
    if (Number.isFinite(num)) {
      out[k as AcademicTutorRubricKey] = num;
    }
  }
  return out;
}

export async function getTeacherInternshipTutorData(
  profile: DashboardUserProfile
): Promise<TeacherInternshipTutorData> {
  const tutorFullName = `${profile.firstName} ${profile.lastName}`.trim();
  const empty: TeacherInternshipTutorData = {
    tutorFullName,
    interns: [],
    summary: {
      totalInterns: 0,
      pendingLogsTotal: 0,
      reportsAwaitingReviewTotal: 0,
      evaluatedCount: 0,
    },
  };

  if (!isNeonDatabaseConfigured()) {
    return empty;
  }

  const authSession: NeonAuthSessionContext = {
    authUserId: profile.authUserId,
    email: profile.authEmail,
  };

  return withUserDb(authSession, async (client) => {
    const queryResult = await client.query<RawTutorPlacementRow>(
      `SELECT ip.id AS placement_id,
              ip.status,
              ip.start_date,
              ip.end_date,
              ip.company_tutor_name,
              ip.company_tutor_email,
              stu.id AS student_user_id,
              stu.first_name AS student_first_name,
              stu.last_name AS student_last_name,
              stu.cedula AS student_cedula,
              stu.institutional_email AS student_email,
              stu.avatar_webp_url AS student_avatar_url,
              sec.section_letter,
              m.name AS mencion_name,
              sy.name AS school_year_name,
              ic.id AS company_id,
              ic.rif AS company_rif,
              ic.business_name AS company_business_name,
              ic.sector AS company_sector,
              ic.parish_zone AS company_parish_zone,
              ic.address AS company_address,
              COALESCE((
                SELECT json_agg(l_row ORDER BY l_row.week_number ASC)
                  FROM (
                    SELECT l.id, l.week_number, l.hours_logged, l.activities_summary,
                           l.tutor_approved, l.tutor_comment, l.created_at, l.updated_at
                      FROM public.internship_weekly_logs l
                     WHERE l.placement_id = ip.id
                  ) l_row
              ), '[]'::json) AS logs_json,
              COALESCE((
                SELECT json_agg(r_row ORDER BY r_row.version_number DESC)
                  FROM (
                    SELECT r.id, r.version_number, r.academic_status, r.ai_normative_review,
                           r.tutor_feedback, r.reviewed_at, r.created_at
                      FROM public.internship_reports r
                     WHERE r.placement_id = ip.id
                  ) r_row
              ), '[]'::json) AS reports_json,
              COALESCE((
                SELECT json_agg(ev_row ORDER BY ev_row.submitted_at DESC)
                  FROM (
                    SELECT ev.id, ev.evaluator_type, ev.rubric_scores_json,
                           ev.final_score, ev.observations, ev.submitted_at
                      FROM public.internship_evaluations ev
                     WHERE ev.placement_id = ip.id
                  ) ev_row
              ), '[]'::json) AS evaluations_json
         FROM public.internship_placements ip
         JOIN public.enrollments e ON e.id = ip.enrollment_id
         JOIN public.school_years sy ON sy.id = e.school_year_id
         JOIN public.users stu ON stu.id = e.student_user_id
         JOIN public.internship_companies ic ON ic.id = ip.company_id
         LEFT JOIN public.sections sec ON sec.id = e.section_id
         LEFT JOIN public.menciones m ON m.id = e.mencion_id
        WHERE ip.academic_tutor_user_id = $1::uuid
          AND e.deleted_at IS NULL
          AND stu.deleted_at IS NULL
        ORDER BY sy.is_current DESC,
                 CASE ip.status WHEN 'active' THEN 0 WHEN 'postulated' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END,
                 stu.last_name ASC,
                 stu.first_name ASC`,
      [profile.internalUserId]
    );
    const rows = queryResult.rows;

    const interns: TutorAssignedInternItem[] = rows.map((row) => {
      const weeklyLogs: TutorInternWeeklyLog[] = (row.logs_json ?? []).map(
        (l) => ({
          id: l.id,
          weekNumber: Number(l.week_number),
          hoursLogged: Number(l.hours_logged),
          activitiesSummary: l.activities_summary,
          tutorApproved: Boolean(l.tutor_approved),
          tutorComment: l.tutor_comment,
          createdAt: l.created_at,
          updatedAt: l.updated_at,
        })
      );

      const reports: TutorInternReport[] = (row.reports_json ?? []).map((r) => {
        const parsedReview = r.ai_normative_review
          ? internshipNormativeReviewSchema.safeParse(r.ai_normative_review)
          : null;
        return {
          id: r.id,
          versionNumber: Number(r.version_number),
          academicStatus: r.academic_status,
          aiNormativeReview:
            parsedReview && parsedReview.success ? parsedReview.data : null,
          tutorFeedback: r.tutor_feedback,
          reviewedAt: r.reviewed_at,
          createdAt: r.created_at,
        };
      });

      const evaluations: TutorInternEvaluation[] = (
        row.evaluations_json ?? []
      ).map((ev) => ({
        id: ev.id,
        evaluatorType: ev.evaluator_type,
        rubricScores: parseRubricScores(ev.rubric_scores_json),
        finalScore: Number(ev.final_score),
        observations: ev.observations,
        submittedAt: ev.submitted_at,
      }));

      const academicEvaluation =
        evaluations.find((e) => e.evaluatorType === "academic_tutor") ?? null;
      const companyEvaluation =
        evaluations.find((e) => e.evaluatorType === "company_tutor") ?? null;

      const pendingLogsCount = weeklyLogs.filter((l) => !l.tutorApproved).length;
      const reportsAwaitingReviewCount = reports.filter(
        (r) =>
          r.academicStatus === "submitted" ||
          r.academicStatus === "ai_reviewed" ||
          r.academicStatus === "draft"
      ).length;

      return {
        placementId: row.placement_id,
        status: row.status,
        startDate: row.start_date,
        endDate: row.end_date,
        companyTutorName: row.company_tutor_name,
        companyTutorEmail: row.company_tutor_email,
        student: {
          userId: row.student_user_id,
          fullName: `${row.student_first_name} ${row.student_last_name}`.trim(),
          cedulaDisplay: formatVenezuelanCedulaDisplay(row.student_cedula),
          institutionalEmail: row.student_email,
          avatarWebpUrl: row.student_avatar_url,
          sectionLetter: row.section_letter,
          mencionName: row.mencion_name,
          schoolYearName: row.school_year_name,
        },
        company: {
          id: row.company_id,
          rif: row.company_rif,
          businessName: row.company_business_name,
          sector: row.company_sector,
          parishZone: row.company_parish_zone,
          address: row.company_address,
        },
        hours: computeInternshipHoursSummary(weeklyLogs),
        weeklyLogs,
        reports,
        evaluations,
        pendingLogsCount,
        reportsAwaitingReviewCount,
        academicEvaluation,
        companyEvaluation,
      };
    });

    return {
      tutorFullName,
      interns,
      summary: {
        totalInterns: interns.length,
        pendingLogsTotal: interns.reduce((s, i) => s + i.pendingLogsCount, 0),
        reportsAwaitingReviewTotal: interns.reduce(
          (s, i) => s + i.reportsAwaitingReviewCount,
          0
        ),
        evaluatedCount: interns.filter((i) => i.academicEvaluation !== null)
          .length,
      },
    };
  });
}
