import type { PoolClient, QueryResultRow } from "pg";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import {
  assertAuthorizedRole,
  getControlEstudiosPermissions,
} from "@/lib/auth/rbac";
import { getCachedAcademicCatalog } from "@/lib/db/catalog-cache";
import {
  isNeonDatabaseConfigured,
  withUserDb,
} from "@/lib/db/neon";

async function queryRows<T extends QueryResultRow>(
  client: PoolClient,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const result = await client.query<T>(sql, params);
  return result.rows;
}
import type {
  AuditLogItem,
  ControlEstudiosEstructuraData,
  ControlEstudiosInscripcionesData,
  ControlEstudiosNotasData,
  CurriculumSubjectOption,
  DOSSIER_DOC_TYPE_LIST,
  EnrolledStudentItem,
  GradeSheetRow,
  MomentoItem,
  PendingAttemptItem,
  SchoolYearItem,
  SectionItem,
  StudentDossierItem,
  TeacherAssignmentItem,
  TeacherOption,
} from "./core-schemas";

function ensureEstructuraAuthorized(profile: DashboardUserProfile) {
  return assertAuthorizedRole(
    profile,
    [
      "control_estudios",
      "direccion",
      "subdirector_academico",
      "subdirector_tecnico",
    ],
    {
      requireVerifiedWorkspace: true,
    }
  );
}

function ensureInscripcionesAuthorized(profile: DashboardUserProfile) {
  return assertAuthorizedRole(
    profile,
    ["control_estudios", "direccion", "subdirector_academico"],
    {
      requireVerifiedWorkspace: true,
    }
  );
}

function ensureNotasAuthorized(profile: DashboardUserProfile) {
  return assertAuthorizedRole(
    profile,
    [
      "control_estudios",
      "direccion",
      "subdirector_academico",
      "subdirector_tecnico",
      "coordinador_formacion_cientifica",
      "coordinador_formacion_general",
    ],
    {
      requireVerifiedWorkspace: true,
    }
  );
}

export async function getControlEstudiosEstructuraData(
  profile: DashboardUserProfile
): Promise<
  | { ok: true; data: ControlEstudiosEstructuraData }
  | { ok: false; message: string }
> {
  const auth = ensureEstructuraAuthorized(profile);
  if (!auth.ok) return auth;
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "Base de datos no configurada." };
  }

  const catalog = await getCachedAcademicCatalog();
  const menciones = catalog.menciones.map((m) => ({
    id: m.id,
    code: m.code,
    name: m.name,
  }));
  const mencionesMap = new Map(menciones.map((m) => [m.id, m.name]));

  const curriculumSubjects: CurriculumSubjectOption[] = catalog.curriculumRows.map(
    (c) => ({
      id: c.id,
      mencionId: c.mencion_id,
      mencionName: mencionesMap.get(c.mencion_id) ?? "Mención",
      gradeYear: c.grade_year,
      subjectName: c.subjects.name,
      gradingScale: c.subjects.grading_scale,
    })
  );

  return withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    async (client) => {
      const schoolYearsRaw = await queryRows<{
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
          ORDER BY is_current DESC, start_date DESC`
      );

      const schoolYears: SchoolYearItem[] = schoolYearsRaw.map((y) => ({
        id: y.id,
        code: y.code,
        name: y.name,
        startDate: y.start_date,
        endDate: y.end_date,
        status: y.status,
        isCurrent: y.is_current,
      }));

      const activeSchoolYear =
        schoolYears.find((y) => y.isCurrent) ?? schoolYears[0] ?? null;

      const [momentosRaw, sectionsRaw, assignmentsRaw, teachersRaw] =
        await Promise.all([
          activeSchoolYear
            ? queryRows<{
                id: string;
                school_year_id: string;
                moment_number: 1 | 2 | 3;
                name: string;
                start_date: string;
                end_date: string;
                status: "scheduled" | "open" | "locked" | "closed";
              }>(
                client,
                `SELECT id, school_year_id, moment_number, name, start_date, end_date, status
                   FROM public.momentos
                  WHERE school_year_id = $1::uuid
                  ORDER BY moment_number ASC`,
                [activeSchoolYear.id]
              )
            : Promise.resolve([]),
          activeSchoolYear
            ? queryRows<{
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
                `SELECT s.id, s.school_year_id, s.mencion_id, m.name AS mencion_name,
                        s.grade_year, s.section_letter, s.capacity,
                        COUNT(e.id) FILTER (WHERE e.enrollment_status = 'active' AND e.deleted_at IS NULL)::int AS enrolled_count
                   FROM public.sections s
                   JOIN public.menciones m ON m.id = s.mencion_id
                   LEFT JOIN public.enrollments e ON e.section_id = s.id
                  WHERE s.school_year_id = $1::uuid
                    AND s.deleted_at IS NULL
                  GROUP BY s.id, m.name
                  ORDER BY m.name ASC, s.grade_year ASC, s.section_letter ASC`,
                [activeSchoolYear.id]
              )
            : Promise.resolve([]),
          activeSchoolYear
            ? queryRows<{
                id: string;
                section_id: string;
                section_label: string;
                subject_name: string;
                teacher_user_id: string;
                teacher_name: string;
              }>(
                client,
                `SELECT ta.id, ta.section_id,
                        s.grade_year || '.º "' || s.section_letter || '" · ' || m.name AS section_label,
                        sub.name AS subject_name,
                        ta.teacher_user_id,
                        u.first_name || ' ' || u.last_name AS teacher_name
                   FROM public.teacher_assignments ta
                   JOIN public.sections s ON s.id = ta.section_id
                   JOIN public.menciones m ON m.id = s.mencion_id
                   JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
                   JOIN public.subjects sub ON sub.id = cs.subject_id
                   JOIN public.users u ON u.id = ta.teacher_user_id
                  WHERE ta.school_year_id = $1::uuid
                    AND ta.is_active = true
                  ORDER BY s.grade_year ASC, s.section_letter ASC, sub.name ASC`,
                [activeSchoolYear.id]
              )
            : Promise.resolve([]),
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

      return {
        ok: true as const,
        data: {
          schoolYears,
          activeSchoolYear,
          momentos: momentosRaw.map((m) => ({
            id: m.id,
            schoolYearId: m.school_year_id,
            momentNumber: m.moment_number,
            name: m.name,
            startDate: m.start_date,
            endDate: m.end_date,
            status: m.status,
          })),
          menciones,
          sections: sectionsRaw.map((s) => ({
            id: s.id,
            schoolYearId: s.school_year_id,
            mencionId: s.mencion_id,
            mencionName: s.mencion_name,
            gradeYear: s.grade_year,
            sectionLetter: s.section_letter,
            capacity: s.capacity,
            enrolledCount: Number(s.enrolled_count ?? 0),
          })),
          assignments: assignmentsRaw.map((a) => ({
            id: a.id,
            sectionId: a.section_id,
            sectionLabel: a.section_label,
            subjectName: a.subject_name,
            teacherUserId: a.teacher_user_id,
            teacherName: a.teacher_name,
          })) as TeacherAssignmentItem[],
          teachers: teachersRaw.map((t) => ({
            id: t.id,
            fullName: t.full_name,
            cedula: t.cedula,
          })) as TeacherOption[],
          curriculumSubjects,
        },
      };
    }
  );
}

export async function getControlEstudiosInscripcionesData(
  profile: DashboardUserProfile
): Promise<
  | { ok: true; data: ControlEstudiosInscripcionesData }
  | { ok: false; message: string }
> {
  const auth = ensureInscripcionesAuthorized(profile);
  if (!auth.ok) return auth;
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "Base de datos no configurada." };
  }

  return withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    async (client) => {
      const schoolYearsRaw = await queryRows<{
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
          ORDER BY is_current DESC, start_date DESC`
      );

      const schoolYears: SchoolYearItem[] = schoolYearsRaw.map((y) => ({
        id: y.id,
        code: y.code,
        name: y.name,
        startDate: y.start_date,
        endDate: y.end_date,
        status: y.status,
        isCurrent: y.is_current,
      }));
      const activeSchoolYear =
        schoolYears.find((y) => y.isCurrent) ?? schoolYears[0] ?? null;

      if (!activeSchoolYear) {
        return {
          ok: true as const,
          data: {
            schoolYears,
            activeSchoolYear: null,
            sections: [],
            students: [],
          },
        };
      }

      const [sectionsRaw, studentsRaw, dossierRaw] = await Promise.all([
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
          `SELECT s.id, s.school_year_id, s.mencion_id, m.name AS mencion_name,
                  s.grade_year, s.section_letter, s.capacity,
                  COUNT(e.id) FILTER (WHERE e.enrollment_status = 'active' AND e.deleted_at IS NULL)::int AS enrolled_count
             FROM public.sections s
             JOIN public.menciones m ON m.id = s.mencion_id
             LEFT JOIN public.enrollments e ON e.section_id = s.id
            WHERE s.school_year_id = $1::uuid
              AND s.deleted_at IS NULL
            GROUP BY s.id, m.name
            ORDER BY m.name ASC, s.grade_year ASC, s.section_letter ASC`,
          [activeSchoolYear.id]
        ),
        queryRows<{
          enrollment_id: string;
          student_user_id: string;
          full_name: string;
          cedula: string;
          access_tier: "provisional_cedula" | "verified_workspace" | "suspended";
          institutional_email: string | null;
          section_id: string;
          section_label: string;
          grade_year: number;
          mencion_name: string;
          enrollment_status: string;
          enrollment_type: string;
          emergency_contact_name: string | null;
          emergency_contact_cedula: string | null;
          emergency_contact_phone: string | null;
          emergency_contact_relationship: string | null;
        }>(
          client,
          `SELECT e.id AS enrollment_id, u.id AS student_user_id,
                  u.first_name || ' ' || u.last_name AS full_name,
                  u.cedula, u.access_tier, u.institutional_email,
                  e.section_id,
                  s.grade_year || '.º "' || s.section_letter || '" · ' || m.name AS section_label,
                  e.grade_year, m.name AS mencion_name,
                  e.enrollment_status, e.enrollment_type,
                  e.emergency_contact_name,
                  e.emergency_contact_cedula,
                  e.emergency_contact_phone,
                  e.emergency_contact_relationship
             FROM public.enrollments e
             JOIN public.users u ON u.id = e.student_user_id
             JOIN public.sections s ON s.id = e.section_id
             JOIN public.menciones m ON m.id = e.mencion_id
            WHERE e.school_year_id = $1::uuid
              AND e.deleted_at IS NULL
              AND u.deleted_at IS NULL
            ORDER BY e.grade_year ASC, s.section_letter ASC, u.last_name ASC
            LIMIT 250`,
          [activeSchoolYear.id]
        ),
        queryRows<{
          id: string;
          student_user_id: string;
          document_type: (typeof DOSSIER_DOC_TYPE_LIST)[number];
          storage_path: string;
          ocr_verified: boolean;
          created_at: string;
        }>(
          client,
          `SELECT sdd.id,
                  sdd.student_user_id,
                  sdd.document_type,
                  sdd.storage_path,
                  sdd.ocr_verified,
                  sdd.created_at
             FROM public.student_dossier_documents sdd
            WHERE EXISTS (
              SELECT 1
                FROM public.enrollments e
               WHERE e.student_user_id = sdd.student_user_id
                 AND e.school_year_id = $1::uuid
                 AND e.deleted_at IS NULL
            )
            ORDER BY sdd.created_at DESC`,
          [activeSchoolYear.id]
        ),
      ]);

      const dossierByStudent = new Map<string, StudentDossierItem[]>();
      for (const d of dossierRaw) {
        if (!dossierByStudent.has(d.student_user_id)) {
          dossierByStudent.set(d.student_user_id, []);
        }
        const list = dossierByStudent.get(d.student_user_id)!;
        if (!list.some((item) => item.documentType === d.document_type)) {
          list.push({
            id: d.id,
            documentType: d.document_type,
            storagePath: d.storage_path,
            hasDigitalFile: d.storage_path.startsWith("dossiers/"),
            verified: Boolean(d.ocr_verified),
            createdAt: d.created_at,
          });
        }
      }

      return {
        ok: true as const,
        data: {
          schoolYears,
          activeSchoolYear,
          sections: sectionsRaw.map((s) => ({
            id: s.id,
            schoolYearId: s.school_year_id,
            mencionId: s.mencion_id,
            mencionName: s.mencion_name,
            gradeYear: s.grade_year,
            sectionLetter: s.section_letter,
            capacity: s.capacity,
            enrolledCount: Number(s.enrolled_count ?? 0),
          })),
          students: studentsRaw.map((st) => ({
            enrollmentId: st.enrollment_id,
            studentUserId: st.student_user_id,
            fullName: st.full_name,
            cedula: st.cedula,
            accessTier: st.access_tier,
            institutionalEmail: st.institutional_email,
            sectionId: st.section_id,
            sectionLabel: st.section_label,
            gradeYear: st.grade_year,
            mencionName: st.mencion_name,
            enrollmentStatus: st.enrollment_status,
            enrollmentType: st.enrollment_type,
            emergencyContactName: st.emergency_contact_name,
            emergencyContactCedula: st.emergency_contact_cedula,
            emergencyContactPhone: st.emergency_contact_phone,
            emergencyContactRelationship: st.emergency_contact_relationship,
            dossierDocs: dossierByStudent.get(st.student_user_id) ?? [],
          })) as EnrolledStudentItem[],
        },
      };
    }
  );
}

export async function getControlEstudiosNotasData(
  profile: DashboardUserProfile,
  requestedSectionId?: string | null,
  requestedMomentoId?: string | null,
  requestedSubjectId?: string | null
): Promise<
  | { ok: true; data: ControlEstudiosNotasData }
  | { ok: false; message: string }
> {
  const auth = ensureNotasAuthorized(profile);
  if (!auth.ok) return auth;
  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "Base de datos no configurada." };
  }

  const componentScope = getControlEstudiosPermissions(
    profile.primaryRole
  ).componentScope;
  const catalog = await getCachedAcademicCatalog();
  const mencionesMap = new Map(catalog.menciones.map((m) => [m.id, m.name]));
  const curriculumSubjects: CurriculumSubjectOption[] = catalog.curriculumRows
    .filter((c) => !componentScope || c.curriculum_component === componentScope)
    .map((c) => ({
      id: c.id,
      mencionId: c.mencion_id,
      mencionName: mencionesMap.get(c.mencion_id) ?? "Mención",
      gradeYear: c.grade_year,
      subjectName: c.subjects.name,
      gradingScale: c.subjects.grading_scale,
    }));

  return withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    async (client) => {
      const syRow = await queryRows<{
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

      const activeSchoolYear: SchoolYearItem | null = syRow[0]
        ? {
            id: syRow[0].id,
            code: syRow[0].code,
            name: syRow[0].name,
            startDate: syRow[0].start_date,
            endDate: syRow[0].end_date,
            status: syRow[0].status,
            isCurrent: syRow[0].is_current,
          }
        : null;

      if (!activeSchoolYear) {
        return {
          ok: true as const,
          data: {
            activeSchoolYear: null,
            momentos: [],
            sections: [],
            curriculumSubjects,
            selectedSectionId: null,
            selectedMomentoId: null,
            selectedCurriculumSubjectId: null,
            gradingScale: "NUMERIC_1_20" as const,
            gradeRows: [],
            pendingAttempts: [],
            recentAuditLogs: [],
          },
        };
      }

      const [momentosRaw, sectionsRaw, pendingRaw, auditRaw] = await Promise.all([
        queryRows<{
          id: string;
          school_year_id: string;
          moment_number: 1 | 2 | 3;
          name: string;
          start_date: string;
          end_date: string;
          status: "scheduled" | "open" | "locked" | "closed";
        }>(
          client,
          `SELECT id, school_year_id, moment_number, name, start_date, end_date, status
             FROM public.momentos
            WHERE school_year_id = $1::uuid
            ORDER BY moment_number ASC`,
          [activeSchoolYear.id]
        ),
        queryRows<{
          id: string;
          school_year_id: string;
          mencion_id: string;
          mencion_name: string;
          grade_year: number;
          section_letter: string;
          capacity: number;
        }>(
          client,
          `SELECT s.id, s.school_year_id, s.mencion_id, m.name AS mencion_name,
                  s.grade_year, s.section_letter, s.capacity
             FROM public.sections s
             JOIN public.menciones m ON m.id = s.mencion_id
            WHERE s.school_year_id = $1::uuid
              AND s.deleted_at IS NULL
            ORDER BY m.name ASC, s.grade_year ASC, s.section_letter ASC`,
          [activeSchoolYear.id]
        ),
        queryRows<{
          id: string;
          student_user_id: string;
          student_name: string;
          cedula: string;
          subject_name: string;
          attempt_number: number;
          final_numeric: number;
          passed: boolean;
          exam_date: string;
        }>(
          client,
          `SELECT psa.id, psa.student_user_id,
                  u.first_name || ' ' || u.last_name AS student_name,
                  u.cedula, sub.name AS subject_name,
                  psa.attempt_number, psa.final_numeric, psa.passed, psa.exam_date
             FROM public.pending_subject_attempts psa
             JOIN public.users u ON u.id = psa.student_user_id
             JOIN public.curriculum_subjects cs ON cs.id = psa.curriculum_subject_id
             JOIN public.subjects sub ON sub.id = cs.subject_id
            WHERE psa.school_year_id = $1::uuid
              AND ($2::text IS NULL OR cs.curriculum_component = $2::text)
            ORDER BY psa.created_at DESC
            LIMIT 50`,
          [activeSchoolYear.id, componentScope]
        ),
        queryRows<{
          id: string;
          target_table: string;
          action: string;
          actor_name: string;
          reason: string | null;
          created_at: string;
        }>(
          client,
          `SELECT gal.id, gal.target_table, gal.action,
                  u.first_name || ' ' || u.last_name AS actor_name,
                  gal.reason, gal.created_at
             FROM public.grade_audit_logs gal
             JOIN public.users u ON u.id = gal.actor_user_id
            ORDER BY gal.created_at DESC
            LIMIT 25`
        ),
      ]);

      const momentos: MomentoItem[] = momentosRaw.map((m) => ({
        id: m.id,
        schoolYearId: m.school_year_id,
        momentNumber: m.moment_number,
        name: m.name,
        startDate: m.start_date,
        endDate: m.end_date,
        status: m.status,
      }));

      const sections: SectionItem[] = sectionsRaw.map((s) => ({
        id: s.id,
        schoolYearId: s.school_year_id,
        mencionId: s.mencion_id,
        mencionName: s.mencion_name,
        gradeYear: s.grade_year,
        sectionLetter: s.section_letter,
        capacity: s.capacity,
        enrolledCount: 0,
      }));

      const selectedSection =
        (requestedSectionId
          ? sections.find((s) => s.id === requestedSectionId)
          : null) ??
        sections[0] ??
        null;

      const selectedMomento =
        (requestedMomentoId
          ? momentos.find((m) => m.id === requestedMomentoId)
          : null) ??
        momentos.find((m) => m.status === "open") ??
        momentos[0] ??
        null;

      const sectionSubjects = selectedSection
        ? curriculumSubjects.filter(
            (cs) =>
              cs.mencionId === selectedSection.mencionId &&
              cs.gradeYear === selectedSection.gradeYear
          )
        : [];

      const selectedSubject =
        (requestedSubjectId
          ? sectionSubjects.find((cs) => cs.id === requestedSubjectId)
          : null) ??
        sectionSubjects[0] ??
        null;

      let gradeRows: GradeSheetRow[] = [];
      if (selectedSection && selectedMomento && selectedSubject) {
        const rawGrades = await queryRows<{
          enrollment_id: string;
          student_user_id: string;
          full_name: string;
          cedula: string;
          final_numeric: number | null;
          final_literal: "A" | "B" | "C" | "D" | "E" | null;
        }>(
          client,
          `SELECT e.id AS enrollment_id, u.id AS student_user_id,
                  u.first_name || ' ' || u.last_name AS full_name,
                  u.cedula,
                  mfg.final_numeric, mfg.final_literal
             FROM public.enrollments e
             JOIN public.users u ON u.id = e.student_user_id
             LEFT JOIN public.moment_final_grades mfg
               ON mfg.enrollment_id = e.id
              AND mfg.curriculum_subject_id = $2::uuid
              AND mfg.momento_id = $3::uuid
            WHERE e.section_id = $1::uuid
              AND e.enrollment_status = 'active'
              AND e.deleted_at IS NULL
            ORDER BY u.last_name ASC, u.first_name ASC`,
          [selectedSection.id, selectedSubject.id, selectedMomento.id]
        );
        gradeRows = rawGrades.map((g) => ({
          enrollmentId: g.enrollment_id,
          studentUserId: g.student_user_id,
          fullName: g.full_name,
          cedula: g.cedula,
          finalNumeric: g.final_numeric,
          finalLiteral: g.final_literal,
        }));
      }

      return {
        ok: true as const,
        data: {
          activeSchoolYear,
          momentos,
          sections,
          curriculumSubjects,
          selectedSectionId: selectedSection?.id ?? null,
          selectedMomentoId: selectedMomento?.id ?? null,
          selectedCurriculumSubjectId: selectedSubject?.id ?? null,
          gradingScale: selectedSubject?.gradingScale ?? "NUMERIC_1_20",
          gradeRows,
          pendingAttempts: pendingRaw.map((p) => ({
            id: p.id,
            studentUserId: p.student_user_id,
            studentName: p.student_name,
            cedula: p.cedula,
            subjectName: p.subject_name,
            attemptNumber: p.attempt_number,
            finalNumeric: p.final_numeric,
            passed: p.passed,
            examDate: p.exam_date,
          })) as PendingAttemptItem[],
          recentAuditLogs: auditRaw.map((a) => ({
            id: a.id,
            targetTable: a.target_table,
            action: a.action,
            actorName: a.actor_name,
            reason: a.reason,
            createdAt: a.created_at,
          })) as AuditLogItem[],
        },
      };
    }
  );
}
