import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { getCachedAcademicCatalog } from "@/lib/db/catalog-cache";
import {
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
  type NeonAuthSessionContext,
} from "@/lib/db/neon";
import { formatVenezuelanCedulaDisplay } from "@/lib/validators/auth";
import type { StudentOfficialDocumentItem } from "./tramites-data";
import {
  buildFichaAcademicaData,
  buildMultianualTrendSeries,
  buildRemainingCurriculumRows,
  buildStudentAcademicHistory,
  computeEfficiencyIndex,
  computeTechnicalCoreAverage,
  formatStudentExpedienteCode,
  type AcademicHistoryCurriculumSubjectInput,
  type FichaAcademicaSummary,
  type MultianualTrendSeries,
  type RemainingCurriculumRow,
  type StudentAcademicHistorySummary,
} from "./academic-history";

export interface StudentExpedienteGeneralInfo {
  cedulaDisplay: string;
  lastName: string;
  firstName: string;
  fullName: string;
  formalFullName: string;
  institutionalEmail: string | null;
  expedienteCode: string;
  hasEnrollment: boolean;
  statusCode: string;
  statusLabel: string;
  campusLabel: string;
  deaCode: string;
  mencionId: string | null;
  mencionCode: string | null;
  mencionName: string | null;
  mencionSpecialty: string | null;
  gradeYear: number | null;
  sectionLetter: string | null;
  schoolYearName: string | null;
  totalTakenSubjects: number;
  totalApprovedSubjects: number;
  totalCurriculumSubjects: number;
  overallAverage: number | null;
  technicalCoreAverage: number | null;
  efficiencyIndex: number | null;
}

export interface StudentAcademicHistoryPageData {
  general: StudentExpedienteGeneralInfo;
  academicHistory: StudentAcademicHistorySummary;
  fichaAcademica: FichaAcademicaSummary;
  remainingCurriculum: RemainingCurriculumRow[];
  trendSeries: MultianualTrendSeries;
  officialBulletins: StudentOfficialDocumentItem[];
}

interface EnrollmentRow {
  id: string;
  grade_year: number;
  mencion_id: string;
  school_year_id: string;
  enrollment_status: string;
  section_letter: string | null;
  mencion_code: string | null;
  mencion_name: string | null;
  mencion_specialty: string | null;
  school_year_code: string;
  school_year_name: string;
  is_current: boolean;
  start_date: string | null;
}

interface MomentRow {
  id: string;
  moment_number: number;
}

interface FinalGradeRow {
  enrollment_id: string;
  momento_id: string;
  curriculum_subject_id: string;
  final_numeric: number | null;
  final_literal: string | null;
  is_locked: boolean;
}

interface PendingAttemptRow {
  id: string;
  curriculum_subject_id: string;
  subject_code: string | null;
  subject_name: string | null;
  attempt_number: number;
  exam_date: string;
  final_numeric: number;
  passed: boolean;
}

interface OfficialBulletinRow {
  id: string;
  verification_code: string;
  document_hash: string;
  document_type: string;
  status: "valid" | "revoked";
  issued_at: string;
  revoked_at: string | null;
  revocation_reason: string | null;
  payload_snapshot: Record<string, unknown> | null;
}

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function formatPrimaryStatusLabel(
  enrollmentStatus: string | null,
  hasEnrollment: boolean
): string {
  if (!hasEnrollment || !enrollmentStatus) return "Sin matrícula activa";
  switch (enrollmentStatus) {
    case "active":
      return "Estudiante regular";
    case "pre_enrolled":
      return "Preinscrito";
    case "promoted":
      return "Promovido";
    case "graduated":
      return "Egresado · Técnico Medio";
    case "repeating":
      return "Repitiente";
    case "withdrawn":
      return "Retirado";
    default:
      return "Matrícula registrada";
  }
}

export async function getStudentAcademicHistoryPageData(
  profile: DashboardUserProfile
): Promise<StudentAcademicHistoryPageData> {
  const cedulaDisplay = formatVenezuelanCedulaDisplay(profile.cedula);
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const formalFullName = `${profile.lastName}, ${profile.firstName}`
    .trim()
    .toUpperCase();

  if (!isNeonDatabaseConfigured()) {
    return {
      general: {
        cedulaDisplay,
        lastName: profile.lastName,
        firstName: profile.firstName,
        fullName,
        formalFullName,
        institutionalEmail: profile.institutionalEmail,
        expedienteCode: formatStudentExpedienteCode(profile.internalUserId, null),
        hasEnrollment: false,
        statusCode: "none",
        statusLabel: "Sin matrícula activa",
        campusLabel: 'Unare II, Puerto Ordaz · E.T.C. "Andrés Bello"',
        deaCode: "OD01340701",
        mencionId: null,
        mencionCode: null,
        mencionName: null,
        mencionSpecialty: null,
        gradeYear: null,
        sectionLetter: null,
        schoolYearName: null,
        totalTakenSubjects: 0,
        totalApprovedSubjects: 0,
        totalCurriculumSubjects: 0,
        overallAverage: null,
        technicalCoreAverage: null,
        efficiencyIndex: null,
      },
      academicHistory: {
        overallCumulativeAverage: null,
        overallEvaluatedNumericCount: 0,
        currentYearAverage: null,
        currentYearLabel: null,
        totalApprovedSubjectsCount: 0,
        totalTrackedSubjectsCount: 0,
        pendingRecoveryCount: 0,
        periods: [],
        pendingAttempts: [],
      },
      fichaAcademica: {
        sections: [],
        totalTakenCount: 0,
        totalApprovedCount: 0,
        overallAverage: null,
        technicalCoreAverage: null,
        efficiencyIndex: null,
      },
      remainingCurriculum: [],
      trendSeries: { byPeriod: [], byMoment: [] },
      officialBulletins: [],
    };
  }

  const authSession: NeonAuthSessionContext = {
    authUserId: profile.authUserId,
    email: profile.authEmail,
  };

  const [catalog, dbBundle] = await Promise.all([
    getCachedAcademicCatalog(),
    withUserDb(authSession, async (client) => {
      const snapshot = await querySingleRow<{
        enrollments_json: EnrollmentRow[] | null;
        momentos_json: MomentRow[] | null;
        final_grades_json: FinalGradeRow[] | null;
        pending_json: PendingAttemptRow[] | null;
        bulletins_json: OfficialBulletinRow[] | null;
      }>(
        client,
        `WITH enr_all AS (
           SELECT e.id,
                  e.grade_year,
                  e.mencion_id,
                  e.school_year_id,
                  e.enrollment_status,
                  sec.section_letter,
                  m.code AS mencion_code,
                  m.name AS mencion_name,
                  m.specialty AS mencion_specialty,
                  sy.code AS school_year_code,
                  sy.name AS school_year_name,
                  sy.is_current,
                  sy.start_date
             FROM public.enrollments e
             JOIN public.school_years sy ON sy.id = e.school_year_id
             LEFT JOIN public.sections sec ON sec.id = e.section_id
             LEFT JOIN public.menciones m ON m.id = e.mencion_id
            WHERE e.student_user_id = $1::uuid
              AND e.deleted_at IS NULL
         )
         SELECT
           COALESCE((
             SELECT json_agg(ea ORDER BY ea.is_current DESC, ea.start_date DESC NULLS LAST, ea.grade_year DESC)
               FROM enr_all ea
           ), '[]'::json) AS enrollments_json,
           COALESCE((
             SELECT json_agg(mo_row)
               FROM (
                 SELECT mo.id, mo.moment_number
                   FROM public.momentos mo
                  WHERE mo.school_year_id IN (SELECT DISTINCT school_year_id FROM enr_all)
               ) mo_row
           ), '[]'::json) AS momentos_json,
           COALESCE((
             SELECT json_agg(fg_row)
               FROM (
                 SELECT mfg.enrollment_id,
                        mfg.momento_id,
                        mfg.curriculum_subject_id,
                        mfg.final_numeric,
                        mfg.final_literal,
                        mfg.is_locked
                   FROM public.moment_final_grades mfg
                  WHERE mfg.enrollment_id IN (SELECT id FROM enr_all)
               ) fg_row
           ), '[]'::json) AS final_grades_json,
           COALESCE((
             SELECT json_agg(pa_row ORDER BY pa_row.exam_date DESC)
               FROM (
                 SELECT psa.id,
                        psa.curriculum_subject_id,
                        subj.code AS subject_code,
                        subj.name AS subject_name,
                        psa.attempt_number,
                        psa.exam_date,
                        psa.final_numeric,
                        psa.passed
                   FROM public.pending_subject_attempts psa
                   LEFT JOIN public.curriculum_subjects cs ON cs.id = psa.curriculum_subject_id
                   LEFT JOIN public.subjects subj ON subj.id = cs.subject_id
                  WHERE psa.student_user_id = $1::uuid
               ) pa_row
           ), '[]'::json) AS pending_json,
           COALESCE((
             SELECT json_agg(od_row ORDER BY od_row.issued_at DESC)
               FROM (
                 SELECT od.id,
                        od.verification_code,
                        od.document_hash,
                        od.document_type,
                        od.status,
                        od.issued_at,
                        od.revoked_at,
                        od.revocation_reason,
                        od.payload_snapshot
                   FROM public.official_documents od
                  WHERE od.student_user_id = $1::uuid
                    AND od.document_type IN ('boletin_momento', 'certificacion_notas')
               ) od_row
           ), '[]'::json) AS bulletins_json`,
        [profile.internalUserId]
      );

      return {
        enrollments: snapshot?.enrollments_json ?? [],
        momentos: snapshot?.momentos_json ?? [],
        finalGrades: snapshot?.final_grades_json ?? [],
        pendingAttempts: snapshot?.pending_json ?? [],
        bulletins: snapshot?.bulletins_json ?? [],
      };
    }),
  ]);

  const curriculumSubjects: AcademicHistoryCurriculumSubjectInput[] =
    catalog.curriculumRows
      .map((row) => {
        const sub = unwrapSingle(row.subjects);
        if (!sub) return null;
        return {
          curriculumSubjectId: row.id,
          mencionId: row.mencion_id,
          gradeYear: Number(row.grade_year),
          subjectCode: sub.code,
          subjectName: sub.name,
          weeklyHours: Number(row.weekly_hours),
          annualHours:
            row.annual_hours !== null && row.annual_hours !== undefined
              ? Number(row.annual_hours)
              : null,
          displayOrder: Number(row.display_order ?? 10),
          gradingScale: sub.grading_scale,
          passingThreshold: Number(sub.passing_threshold || 10),
          isTechnicalCore: Boolean(sub.is_technical_core),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

  const momentoNumberById = new Map<string, number>(
    dbBundle.momentos.map((m) => [m.id, Number(m.moment_number)])
  );

  const academicHistory = buildStudentAcademicHistory({
    enrollments: dbBundle.enrollments.map((e) => ({
      enrollmentId: e.id,
      schoolYearId: e.school_year_id,
      schoolYearCode: e.school_year_code,
      schoolYearName: e.school_year_name,
      startDate: e.start_date,
      isCurrent: Boolean(e.is_current),
      gradeYear: Number(e.grade_year),
      sectionLetter: e.section_letter,
      mencionId: e.mencion_id,
      mencionCode: e.mencion_code,
      mencionName: e.mencion_name,
      mencionSpecialty: e.mencion_specialty,
      enrollmentStatus: e.enrollment_status,
    })),
    curriculumSubjects,
    momentGrades: dbBundle.finalGrades
      .map((fg) => {
        const momentNumber = momentoNumberById.get(fg.momento_id);
        if (momentNumber === undefined) return null;
        return {
          enrollmentId: fg.enrollment_id,
          curriculumSubjectId: fg.curriculum_subject_id,
          momentNumber,
          finalNumeric:
            fg.final_numeric !== null && fg.final_numeric !== undefined
              ? Number(fg.final_numeric)
              : null,
          finalLiteral: fg.final_literal,
          isLocked: Boolean(fg.is_locked),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null),
    pendingAttempts: dbBundle.pendingAttempts.map((att) => ({
      id: att.id,
      curriculumSubjectId: att.curriculum_subject_id,
      subjectCode: att.subject_code ?? "PEND",
      subjectName: att.subject_name ?? "Asignatura pendiente",
      attemptNumber: Number(att.attempt_number),
      examDate: att.exam_date,
      finalNumeric: Number(att.final_numeric),
      passed: Boolean(att.passed),
    })),
  });

  const currentEnrollment =
    dbBundle.enrollments.find((e) => e.is_current) ??
    dbBundle.enrollments[0] ??
    null;

  const earliestEnrollment =
    dbBundle.enrollments.length > 0
      ? dbBundle.enrollments[dbBundle.enrollments.length - 1]
      : null;

  const passedPendingIds = new Set(
    dbBundle.pendingAttempts
      .filter((a) => a.passed)
      .map((a) => a.curriculum_subject_id)
  );
  const activePendingIds = new Set(
    dbBundle.pendingAttempts
      .filter((a) => !a.passed && !passedPendingIds.has(a.curriculum_subject_id))
      .map((a) => a.curriculum_subject_id)
  );

  const fichaAcademica = buildFichaAcademicaData(academicHistory);
  const remainingCurriculum = buildRemainingCurriculumRows({
    mencionId: currentEnrollment?.mencion_id ?? null,
    currentGradeYear: currentEnrollment ? Number(currentEnrollment.grade_year) : null,
    curriculumSubjects,
    periods: academicHistory.periods,
    activePendingSubjectIds: activePendingIds,
  });
  const trendSeries = buildMultianualTrendSeries(academicHistory.periods);

  const totalCurriculumInMencion = currentEnrollment
    ? curriculumSubjects.filter(
        (cs) => cs.mencionId === currentEnrollment.mencion_id
      ).length
    : 0;

  const totalTakenForSummary =
    fichaAcademica.totalTakenCount > 0
      ? fichaAcademica.totalTakenCount
      : academicHistory.totalTrackedSubjectsCount;
  const totalApprovedForSummary =
    fichaAcademica.totalTakenCount > 0
      ? fichaAcademica.totalApprovedCount
      : academicHistory.totalApprovedSubjectsCount;

  const officialBulletins: StudentOfficialDocumentItem[] =
    dbBundle.bulletins.map((row) => ({
      id: row.id,
      verificationCode: row.verification_code,
      documentHash: row.document_hash,
      documentType: row.document_type,
      status: row.status,
      issuedAt: row.issued_at,
      revokedAt: row.revoked_at,
      revocationReason: row.revocation_reason,
      payloadSnapshot: row.payload_snapshot ?? {},
    }));

  return {
    general: {
      cedulaDisplay,
      lastName: profile.lastName,
      firstName: profile.firstName,
      fullName,
      formalFullName,
      institutionalEmail: profile.institutionalEmail,
      expedienteCode: formatStudentExpedienteCode(
        profile.internalUserId,
        earliestEnrollment?.school_year_code ?? null
      ),
      hasEnrollment: Boolean(currentEnrollment),
      statusCode: currentEnrollment?.enrollment_status ?? "none",
      statusLabel: formatPrimaryStatusLabel(
        currentEnrollment?.enrollment_status ?? null,
        Boolean(currentEnrollment)
      ),
      campusLabel: 'Unare II, Puerto Ordaz · E.T.C. "Andrés Bello"',
      deaCode: "OD01340701",
      mencionId: currentEnrollment?.mencion_id ?? null,
      mencionCode: currentEnrollment?.mencion_code ?? null,
      mencionName: currentEnrollment?.mencion_name ?? null,
      mencionSpecialty: currentEnrollment?.mencion_specialty ?? null,
      gradeYear: currentEnrollment ? Number(currentEnrollment.grade_year) : null,
      sectionLetter: currentEnrollment?.section_letter ?? null,
      schoolYearName: currentEnrollment?.school_year_name ?? null,
      totalTakenSubjects: totalTakenForSummary,
      totalApprovedSubjects: totalApprovedForSummary,
      totalCurriculumSubjects: totalCurriculumInMencion,
      overallAverage: academicHistory.overallCumulativeAverage,
      technicalCoreAverage: computeTechnicalCoreAverage(academicHistory.periods),
      efficiencyIndex: computeEfficiencyIndex(
        totalApprovedForSummary,
        totalTakenForSummary
      ),
    },
    academicHistory,
    fichaAcademica,
    remainingCurriculum,
    trendSeries,
    officialBulletins,
  };
}
