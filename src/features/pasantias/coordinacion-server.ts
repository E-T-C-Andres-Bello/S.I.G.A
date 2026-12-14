import type { PoolClient, QueryResultRow } from "pg";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole, PASANTIAS_READ_ROLES } from "@/lib/auth/rbac";
import { isNeonDatabaseConfigured, withUserDb } from "@/lib/db/neon";
import type {
  CompanySector,
  InternshipCompanyItem,
  InternshipDocItem,
  InternshipPlacementItem,
  InternshipProposalItem,
  PasantiasCoordinacionData,
  TutorOptionItem,
  UnplacedStudentItem,
} from "./coordinacion-schemas";

async function queryRows<T extends QueryResultRow>(
  client: PoolClient,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const res = await client.query<T>(sql, params);
  return res.rows;
}

export async function getPasantiasCoordinacionData(
  profile: DashboardUserProfile
): Promise<
  | { ok: true; data: PasantiasCoordinacionData }
  | { ok: false; message: string }
> {
  const auth = assertAuthorizedRole(profile, PASANTIAS_READ_ROLES, {
    requireVerifiedWorkspace: true,
  });
  if (!auth.ok) return auth;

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
      const syRows = await queryRows<{ id: string; name: string }>(
        client,
        `SELECT id, name
           FROM public.school_years
          ORDER BY is_current DESC, start_date DESC
          LIMIT 1`
      );
      const activeSy = syRows[0] ?? null;

      const [
        companiesRaw,
        proposalsRaw,
        placementsRaw,
        unplacedRaw,
        tutorsRaw,
        docsRaw,
      ] = await Promise.all([
        queryRows<{
          id: string;
          rif: string;
          business_name: string;
          sector: CompanySector;
          parish_zone: string;
          address: string;
          contact_name: string;
          contact_email: string | null;
          contact_phone: string | null;
          available_slots: number;
          is_active: boolean;
          active_placements_count: number;
        }>(
          client,
          `SELECT ic.id, ic.rif, ic.business_name, ic.sector, ic.parish_zone, ic.address,
                  ic.contact_name, ic.contact_email, ic.contact_phone, ic.available_slots, ic.is_active,
                  COUNT(ip.id) FILTER (WHERE ip.status IN ('active', 'postulated'))::int AS active_placements_count
             FROM public.internship_companies ic
             LEFT JOIN public.internship_placements ip ON ip.company_id = ic.id
            GROUP BY ic.id
            ORDER BY ic.is_active DESC, ic.business_name ASC`
        ),
        queryRows<{
          id: string;
          enrollment_id: string;
          student_name: string;
          cedula: string;
          mencion_name: string;
          company_business_name: string;
          company_rif: string;
          company_sector: CompanySector;
          company_parish_zone: string;
          company_tutor_name: string;
          company_tutor_email: string | null;
          proposed_start_date: string;
          proposed_end_date: string;
          student_notes: string | null;
          status: "pending_review" | "changes_requested" | "approved" | "rejected";
          created_at: string;
        }>(
          client,
          `SELECT p.id, p.enrollment_id,
                  u.first_name || ' ' || u.last_name AS student_name,
                  u.cedula, m.name AS mencion_name,
                  p.company_business_name, p.company_rif, p.company_sector, p.company_parish_zone,
                  p.company_tutor_name, p.company_tutor_email,
                  p.proposed_start_date, p.proposed_end_date, p.student_notes, p.status, p.created_at
             FROM public.internship_company_proposals p
             JOIN public.users u ON u.id = p.student_user_id
             JOIN public.enrollments e ON e.id = p.enrollment_id
             JOIN public.menciones m ON m.id = e.mencion_id
            ORDER BY (p.status = 'pending_review') DESC, p.created_at DESC
            LIMIT 80`
        ),
        queryRows<{
          id: string;
          enrollment_id: string;
          student_name: string;
          cedula: string;
          mencion_code: string;
          mencion_name: string;
          company_id: string;
          company_name: string;
          company_sector: CompanySector;
          academic_tutor_user_id: string;
          academic_tutor_name: string;
          company_tutor_name: string;
          company_tutor_email: string | null;
          ai_match_score: number | null;
          start_date: string;
          end_date: string;
          status: string;
          weekly_logs_count: number;
          company_eval_score: number | null;
          academic_eval_score: number | null;
        }>(
          client,
          `SELECT ip.id, ip.enrollment_id,
                  su.first_name || ' ' || su.last_name AS student_name,
                  su.cedula, m.code AS mencion_code, m.name AS mencion_name,
                  ip.company_id, ic.business_name AS company_name, ic.sector AS company_sector,
                  ip.academic_tutor_user_id,
                  tu.first_name || ' ' || tu.last_name AS academic_tutor_name,
                  ip.company_tutor_name, ip.company_tutor_email, ip.ai_match_score,
                  ip.start_date, ip.end_date, ip.status,
                  (SELECT COUNT(*)::int FROM public.internship_weekly_logs wl WHERE wl.placement_id = ip.id) AS weekly_logs_count,
                  (SELECT ie.final_score FROM public.internship_evaluations ie WHERE ie.placement_id = ip.id AND ie.evaluator_type = 'company_tutor' LIMIT 1) AS company_eval_score,
                  (SELECT ie.final_score FROM public.internship_evaluations ie WHERE ie.placement_id = ip.id AND ie.evaluator_type = 'academic_tutor' LIMIT 1) AS academic_eval_score
             FROM public.internship_placements ip
             JOIN public.internship_companies ic ON ic.id = ip.company_id
             JOIN public.enrollments e ON e.id = ip.enrollment_id
             JOIN public.users su ON su.id = e.student_user_id
             JOIN public.users tu ON tu.id = ip.academic_tutor_user_id
             JOIN public.menciones m ON m.id = e.mencion_id
            WHERE ($1::uuid IS NULL OR e.mencion_id = $1::uuid)
            ORDER BY ip.created_at DESC
            LIMIT 120`,
          [mencionScope]
        ),
        activeSy
          ? queryRows<{
              enrollment_id: string;
              student_user_id: string;
              full_name: string;
              cedula: string;
              mencion_code: string;
              mencion_name: string;
              section_label: string;
              academic_average: number | null;
            }>(
              client,
              `SELECT e.id AS enrollment_id, e.student_user_id,
                      u.first_name || ' ' || u.last_name AS full_name,
                      u.cedula, m.code AS mencion_code, m.name AS mencion_name,
                      s.grade_year || '.º "' || s.section_letter || '" · ' || m.name AS section_label,
                      ROUND(AVG(mfg.final_numeric), 2)::numeric AS academic_average
                 FROM public.enrollments e
                 JOIN public.users u ON u.id = e.student_user_id
                 JOIN public.sections s ON s.id = e.section_id
                 JOIN public.menciones m ON m.id = e.mencion_id
                 LEFT JOIN public.moment_final_grades mfg
                   ON mfg.enrollment_id = e.id
                  AND mfg.final_numeric IS NOT NULL
                WHERE e.school_year_id = $1::uuid
                  AND e.grade_year = 6
                  AND e.enrollment_status = 'active'
                  AND e.deleted_at IS NULL
                  AND ($2::uuid IS NULL OR e.mencion_id = $2::uuid)
                  AND NOT EXISTS (
                    SELECT 1 FROM public.internship_placements ip
                     WHERE ip.enrollment_id = e.id
                  )
                GROUP BY e.id, e.student_user_id, u.first_name, u.last_name, u.cedula, m.code, m.name, s.grade_year, s.section_letter
                ORDER BY u.last_name ASC, u.first_name ASC`,
              [activeSy.id, mencionScope]
            )
          : Promise.resolve([]),
        queryRows<{ id: string; full_name: string }>(
          client,
          `SELECT DISTINCT u.id, u.first_name || ' ' || u.last_name AS full_name
             FROM public.users u
             JOIN public.user_roles ur ON ur.user_id = u.id
             JOIN public.roles r ON r.id = ur.role_id
            WHERE u.deleted_at IS NULL
              AND u.is_active = true
              AND ur.is_active = true
              AND r.code = 'docente'
            ORDER BY full_name ASC`
        ),
        queryRows<{
          id: string;
          verification_code: string;
          document_type: string;
          student_name: string;
          issued_at: string;
        }>(
          client,
          `SELECT od.id, od.verification_code, od.document_type,
                  u.first_name || ' ' || u.last_name AS student_name,
                  od.issued_at
             FROM public.official_documents od
             JOIN public.users u ON u.id = od.student_user_id
            WHERE od.document_type IN ('carta_postulacion_pasantia', 'carta_aceptacion_pasantia')
            ORDER BY od.issued_at DESC
            LIMIT 30`
        ),
      ]);

      return {
        ok: true as const,
        data: {
          activeSchoolYearName: activeSy?.name ?? null,
          companies: companiesRaw.map((c) => ({
            id: c.id,
            rif: c.rif,
            businessName: c.business_name,
            sector: c.sector,
            parishZone: c.parish_zone,
            address: c.address,
            contactName: c.contact_name,
            contactEmail: c.contact_email,
            contactPhone: c.contact_phone,
            availableSlots: c.available_slots,
            isActive: c.is_active,
            activePlacementsCount: Number(c.active_placements_count ?? 0),
          })) as InternshipCompanyItem[],
          proposals: proposalsRaw.map((p) => ({
            id: p.id,
            enrollmentId: p.enrollment_id,
            studentName: p.student_name,
            cedula: p.cedula,
            mencionName: p.mencion_name,
            companyBusinessName: p.company_business_name,
            companyRif: p.company_rif,
            companySector: p.company_sector,
            companyParishZone: p.company_parish_zone,
            companyTutorName: p.company_tutor_name,
            companyTutorEmail: p.company_tutor_email,
            proposedStartDate: p.proposed_start_date,
            proposedEndDate: p.proposed_end_date,
            studentNotes: p.student_notes,
            status: p.status,
            createdAt: p.created_at,
          })) as InternshipProposalItem[],
          placements: placementsRaw.map((pl) => ({
            id: pl.id,
            enrollmentId: pl.enrollment_id,
            studentName: pl.student_name,
            cedula: pl.cedula,
            mencionCode: pl.mencion_code,
            mencionName: pl.mencion_name,
            companyId: pl.company_id,
            companyName: pl.company_name,
            companySector: pl.company_sector,
            academicTutorUserId: pl.academic_tutor_user_id,
            academicTutorName: pl.academic_tutor_name,
            companyTutorName: pl.company_tutor_name,
            companyTutorEmail: pl.company_tutor_email,
            aiMatchScore: pl.ai_match_score,
            startDate: pl.start_date,
            endDate: pl.end_date,
            status: pl.status,
            weeklyLogsCount: Number(pl.weekly_logs_count ?? 0),
            companyEvalScore: pl.company_eval_score,
            academicEvalScore: pl.academic_eval_score,
          })) as InternshipPlacementItem[],
          unplacedStudents: unplacedRaw.map((u) => ({
            enrollmentId: u.enrollment_id,
            studentUserId: u.student_user_id,
            fullName: u.full_name,
            cedula: u.cedula,
            mencionCode: u.mencion_code,
            mencionName: u.mencion_name,
            sectionLabel: u.section_label,
            academicAverage:
              u.academic_average !== null ? Number(u.academic_average) : null,
          })) as UnplacedStudentItem[],
          tutors: tutorsRaw.map((t) => ({
            id: t.id,
            fullName: t.full_name,
          })) as TutorOptionItem[],
          issuedDocuments: docsRaw.map((d) => ({
            id: d.id,
            verificationCode: d.verification_code,
            documentType: d.document_type,
            studentName: d.student_name,
            issuedAt: d.issued_at,
          })) as InternshipDocItem[],
        },
      };
    }
  );
}

