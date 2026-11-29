import type { PendingSubjectAttemptSummary } from "./dashboard-data";

/**
 * Replica el redondeo oficial MPPE: promedio ponderado redondeado al entero más cercano entre 1 y 20.
 */
export function computeMppeFinalNumeric(rawWeightedAvg: number): number {
  return Math.max(1, Math.min(20, Math.round(rawWeightedAvg)));
}

export type AcademicHistorySubjectStatus =
  | "approved"
  | "in_progress"
  | "needs_improvement"
  | "pending_recovery"
  | "ungraded";

export interface AcademicHistoryMomentValue {
  numeric: number | null;
  literal: string | null;
  isLocked: boolean;
}

export interface AcademicHistorySubjectRow {
  curriculumSubjectId: string;
  subjectCode: string;
  subjectName: string;
  weeklyHours: number;
  annualHours: number | null;
  displayOrder: number;
  gradingScale: "NUMERIC_1_20" | "LITERAL_A_E";
  passingThreshold: number;
  isTechnicalCore: boolean;
  moment1: AcademicHistoryMomentValue | null;
  moment2: AcademicHistoryMomentValue | null;
  moment3: AcademicHistoryMomentValue | null;
  gradedMomentsCount: number;
  definitiveNumeric: number | null;
  definitiveLiteral: string | null;
  isDefinitiveFinal: boolean;
  recoveredViaPending: boolean;
  recoveryNumeric: number | null;
  isPassing: boolean;
  status: AcademicHistorySubjectStatus;
}

export interface AcademicHistoryPeriod {
  enrollmentId: string;
  schoolYearId: string;
  schoolYearCode: string;
  schoolYearName: string;
  startDate: string | null;
  isCurrent: boolean;
  gradeYear: number;
  sectionLetter: string | null;
  mencionCode: string | null;
  mencionName: string | null;
  mencionSpecialty: string | null;
  enrollmentStatus: string;
  enrollmentStatusLabel: string;
  periodAverage: number | null;
  gradedNumericSubjectsCount: number;
  passedCount: number;
  totalSubjects: number;
  subjects: AcademicHistorySubjectRow[];
}

export interface StudentAcademicHistorySummary {
  overallCumulativeAverage: number | null;
  overallEvaluatedNumericCount: number;
  currentYearAverage: number | null;
  currentYearLabel: string | null;
  totalApprovedSubjectsCount: number;
  totalTrackedSubjectsCount: number;
  pendingRecoveryCount: number;
  periods: AcademicHistoryPeriod[];
  pendingAttempts: PendingSubjectAttemptSummary[];
}

export interface AcademicHistoryEnrollmentInput {
  enrollmentId: string;
  schoolYearId: string;
  schoolYearCode: string;
  schoolYearName: string;
  startDate: string | null;
  isCurrent: boolean;
  gradeYear: number;
  sectionLetter: string | null;
  mencionId: string;
  mencionCode: string | null;
  mencionName: string | null;
  mencionSpecialty: string | null;
  enrollmentStatus: string;
}

export interface AcademicHistoryCurriculumSubjectInput {
  curriculumSubjectId: string;
  mencionId: string;
  gradeYear: number;
  subjectCode: string;
  subjectName: string;
  weeklyHours: number;
  annualHours: number | null;
  displayOrder: number;
  gradingScale: "NUMERIC_1_20" | "LITERAL_A_E";
  passingThreshold: number;
  isTechnicalCore: boolean;
}

export interface AcademicHistoryMomentGradeInput {
  enrollmentId: string;
  curriculumSubjectId: string;
  momentNumber: number;
  finalNumeric: number | null;
  finalLiteral: string | null;
  isLocked: boolean;
}

export interface AcademicHistoryPendingAttemptInput {
  id: string;
  curriculumSubjectId: string;
  subjectCode: string;
  subjectName: string;
  attemptNumber: number;
  examDate: string;
  finalNumeric: number;
  passed: boolean;
}

const PASSING_LITERALS = new Set(["A", "B", "C", "D"]);

export function formatEnrollmentStatusLabel(
  enrollmentStatus: string,
  isCurrent: boolean
): string {
  if (isCurrent) return "Actual";
  switch (enrollmentStatus) {
    case "promoted":
      return "Promovido";
    case "graduated":
      return "Egresado";
    case "repeating":
      return "Repitiente";
    case "withdrawn":
      return "Retirado";
    case "active":
      return "Cursado";
    default:
      return "Finalizado";
  }
}

export function getHistorySubjectStatusLabel(
  status: AcademicHistorySubjectStatus
): string {
  switch (status) {
    case "approved":
      return "Aprobada";
    case "in_progress":
      return "En curso";
    case "needs_improvement":
      return "Por mejorar";
    case "pending_recovery":
      return "Pendiente";
    default:
      return "Sin notas";
  }
}

export function formatPromedioDisplay(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return value.toFixed(2);
}

function roundAverage(values: number[]): number | null {
  if (values.length === 0) return null;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Math.round((mean + Number.EPSILON) * 100) / 100;
}

/**
 * Construye el historial académico real y el promedio general acumulado del estudiante
 * sin inventar notas ni duplicar áreas entre períodos.
 */
export function buildStudentAcademicHistory(params: {
  enrollments: AcademicHistoryEnrollmentInput[];
  curriculumSubjects: AcademicHistoryCurriculumSubjectInput[];
  momentGrades: AcademicHistoryMomentGradeInput[];
  pendingAttempts: AcademicHistoryPendingAttemptInput[];
}): StudentAcademicHistorySummary {
  const curriculumById = new Map<string, AcademicHistoryCurriculumSubjectInput>();
  for (const cs of params.curriculumSubjects) {
    curriculumById.set(cs.curriculumSubjectId, cs);
  }

  // Indexar notas por enrollmentId -> curriculumSubjectId -> momentNumber
  const gradesByEnrollmentSubject = new Map<
    string,
    Map<number, AcademicHistoryMomentValue>
  >();
  const gradedSubjectIdsByEnrollment = new Map<string, Set<string>>();

  for (const g of params.momentGrades) {
    const key = `${g.enrollmentId}:${g.curriculumSubjectId}`;
    let momMap = gradesByEnrollmentSubject.get(key);
    if (!momMap) {
      momMap = new Map<number, AcademicHistoryMomentValue>();
      gradesByEnrollmentSubject.set(key, momMap);
    }
    momMap.set(g.momentNumber, {
      numeric:
        g.finalNumeric !== null && g.finalNumeric !== undefined
          ? Number(g.finalNumeric)
          : null,
      literal: g.finalLiteral ?? null,
      isLocked: Boolean(g.isLocked),
    });

    let subjectSet = gradedSubjectIdsByEnrollment.get(g.enrollmentId);
    if (!subjectSet) {
      subjectSet = new Set<string>();
      gradedSubjectIdsByEnrollment.set(g.enrollmentId, subjectSet);
    }
    subjectSet.add(g.curriculumSubjectId);
  }

  // Indexar intentos de materias pendientes por curriculumSubjectId
  const passedPendingBySubjectId = new Map<string, number>();
  const activePendingSubjectIds = new Set<string>();

  for (const att of params.pendingAttempts) {
    if (att.passed) {
      const existing = passedPendingBySubjectId.get(att.curriculumSubjectId);
      if (existing === undefined || att.finalNumeric > existing) {
        passedPendingBySubjectId.set(att.curriculumSubjectId, att.finalNumeric);
      }
    }
  }
  for (const att of params.pendingAttempts) {
    if (!att.passed && !passedPendingBySubjectId.has(att.curriculumSubjectId)) {
      activePendingSubjectIds.add(att.curriculumSubjectId);
    }
  }

  const sortedEnrollments = [...params.enrollments].sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    if (a.startDate && b.startDate && a.startDate !== b.startDate) {
      return b.startDate.localeCompare(a.startDate);
    }
    if (a.schoolYearCode !== b.schoolYearCode) {
      return b.schoolYearCode.localeCompare(a.schoolYearCode);
    }
    return b.gradeYear - a.gradeYear;
  });

  const allCumulativeNumerics: number[] = [];
  let totalApprovedSubjectsCount = 0;
  let totalTrackedSubjectsCount = 0;

  const periods: AcademicHistoryPeriod[] = sortedEnrollments.map((enrollment) => {
    const periodCurriculum = params.curriculumSubjects.filter(
      (cs) =>
        cs.mencionId === enrollment.mencionId &&
        cs.gradeYear === enrollment.gradeYear
    );

    const includedIds = new Set(
      periodCurriculum.map((cs) => cs.curriculumSubjectId)
    );
    const extraGradedIds = gradedSubjectIdsByEnrollment.get(
      enrollment.enrollmentId
    );
    if (extraGradedIds) {
      for (const extraId of extraGradedIds) {
        if (!includedIds.has(extraId)) {
          const found = curriculumById.get(extraId);
          if (found) {
            periodCurriculum.push(found);
            includedIds.add(extraId);
          }
        }
      }
    }

    periodCurriculum.sort((a, b) => {
      if (a.displayOrder !== b.displayOrder) {
        return a.displayOrder - b.displayOrder;
      }
      return a.subjectName.localeCompare(b.subjectName, "es");
    });

    const periodNumerics: number[] = [];
    let passedCount = 0;

    const subjects: AcademicHistorySubjectRow[] = periodCurriculum.map((cs) => {
      const momMap = gradesByEnrollmentSubject.get(
        `${enrollment.enrollmentId}:${cs.curriculumSubjectId}`
      );
      const moment1 = momMap?.get(1) ?? null;
      const moment2 = momMap?.get(2) ?? null;
      const moment3 = momMap?.get(3) ?? null;
      const moments = [moment1, moment2, moment3];

      const numericValues = moments
        .map((m) => m?.numeric)
        .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      const literalValues = moments
        .map((m) => m?.literal)
        .filter((v): v is string => typeof v === "string" && v.length > 0);

      const gradedMomentsCount = moments.filter(
        (m) => m !== null && (m.numeric !== null || m.literal !== null)
      ).length;

      let definitiveNumeric: number | null = null;
      let definitiveLiteral: string | null = null;

      if (cs.gradingScale === "LITERAL_A_E") {
        definitiveLiteral =
          literalValues.length > 0
            ? (literalValues[literalValues.length - 1] ?? null)
            : null;
      } else if (numericValues.length > 0) {
        const rawMean =
          numericValues.reduce((sum, v) => sum + v, 0) / numericValues.length;
        definitiveNumeric = computeMppeFinalNumeric(rawMean);
      }

      const recoveryScore = passedPendingBySubjectId.get(
        cs.curriculumSubjectId
      );
      const isPendingActive = activePendingSubjectIds.has(
        cs.curriculumSubjectId
      );

      let recoveredViaPending = false;
      let effectiveNumeric = definitiveNumeric;

      if (
        recoveryScore !== undefined &&
        (definitiveNumeric === null || definitiveNumeric < cs.passingThreshold)
      ) {
        recoveredViaPending = true;
        effectiveNumeric = recoveryScore;
      }

      const isClosedPeriod =
        !enrollment.isCurrent ||
        enrollment.enrollmentStatus === "promoted" ||
        enrollment.enrollmentStatus === "graduated";
      const isDefinitiveFinal =
        isClosedPeriod || gradedMomentsCount >= 3 || recoveredViaPending;

      const isPassing =
        cs.gradingScale === "LITERAL_A_E"
          ? definitiveLiteral !== null &&
            PASSING_LITERALS.has(definitiveLiteral.toUpperCase())
          : effectiveNumeric !== null && effectiveNumeric >= cs.passingThreshold;

      let status: AcademicHistorySubjectStatus;
      if (isPendingActive) {
        status = "pending_recovery";
      } else if (recoveredViaPending) {
        status = "approved";
      } else if (isClosedPeriod) {
        if (gradedMomentsCount === 0) {
          status = "ungraded";
        } else if (isPassing) {
          status = "approved";
        } else {
          status = "needs_improvement";
        }
      } else {
        // Período en curso
        if (gradedMomentsCount === 0) {
          status = "in_progress";
        } else if (gradedMomentsCount >= 3) {
          status = isPassing ? "approved" : "needs_improvement";
        } else {
          status = isPassing ? "in_progress" : "needs_improvement";
        }
      }

      if (effectiveNumeric !== null && cs.gradingScale === "NUMERIC_1_20") {
        periodNumerics.push(effectiveNumeric);
        allCumulativeNumerics.push(effectiveNumeric);
      }

      if (isPassing) {
        passedCount += 1;
        totalApprovedSubjectsCount += 1;
      }
      totalTrackedSubjectsCount += 1;

      return {
        curriculumSubjectId: cs.curriculumSubjectId,
        subjectCode: cs.subjectCode,
        subjectName: cs.subjectName,
        weeklyHours: cs.weeklyHours,
        annualHours: cs.annualHours,
        displayOrder: cs.displayOrder,
        gradingScale: cs.gradingScale,
        passingThreshold: cs.passingThreshold,
        isTechnicalCore: cs.isTechnicalCore,
        moment1,
        moment2,
        moment3,
        gradedMomentsCount,
        definitiveNumeric: effectiveNumeric,
        definitiveLiteral,
        isDefinitiveFinal,
        recoveredViaPending,
        recoveryNumeric: recoveryScore ?? null,
        isPassing,
        status,
      };
    });

    return {
      enrollmentId: enrollment.enrollmentId,
      schoolYearId: enrollment.schoolYearId,
      schoolYearCode: enrollment.schoolYearCode,
      schoolYearName: enrollment.schoolYearName,
      startDate: enrollment.startDate,
      isCurrent: enrollment.isCurrent,
      gradeYear: enrollment.gradeYear,
      sectionLetter: enrollment.sectionLetter,
      mencionCode: enrollment.mencionCode,
      mencionName: enrollment.mencionName,
      mencionSpecialty: enrollment.mencionSpecialty,
      enrollmentStatus: enrollment.enrollmentStatus,
      enrollmentStatusLabel: formatEnrollmentStatusLabel(
        enrollment.enrollmentStatus,
        enrollment.isCurrent
      ),
      periodAverage: roundAverage(periodNumerics),
      gradedNumericSubjectsCount: periodNumerics.length,
      passedCount,
      totalSubjects: subjects.length,
      subjects,
    };
  });

  const currentPeriod = periods.find((p) => p.isCurrent) ?? periods[0] ?? null;

  const pendingAttemptsSummary: PendingSubjectAttemptSummary[] =
    params.pendingAttempts.map((att) => ({
      id: att.id,
      subjectCode: att.subjectCode,
      subjectName: att.subjectName,
      attemptNumber: att.attemptNumber,
      examDate: att.examDate,
      finalNumeric: att.finalNumeric,
      passed: att.passed,
    }));

  return {
    overallCumulativeAverage: roundAverage(allCumulativeNumerics),
    overallEvaluatedNumericCount: allCumulativeNumerics.length,
    currentYearAverage: currentPeriod?.periodAverage ?? null,
    currentYearLabel: currentPeriod
      ? `${currentPeriod.gradeYear}.º Año · ${currentPeriod.schoolYearName}`
      : null,
    totalApprovedSubjectsCount,
    totalTrackedSubjectsCount,
    pendingRecoveryCount: activePendingSubjectIds.size,
    periods,
    pendingAttempts: pendingAttemptsSummary,
  };
}

const MPPE_GRADE_WORDS: Record<number, string> = {
  1: "UNO",
  2: "DOS",
  3: "TRES",
  4: "CUATRO",
  5: "CINCO",
  6: "SEIS",
  7: "SIETE",
  8: "OCHO",
  9: "NUEVE",
  10: "DIEZ",
  11: "ONCE",
  12: "DOCE",
  13: "TRECE",
  14: "CATORCE",
  15: "QUINCE",
  16: "DIECISÉIS",
  17: "DIECISIETE",
  18: "DIECIOCHO",
  19: "DIECINUEVE",
  20: "VEINTE",
};

export function formatMppeGradeInWords(
  numeric: number | null,
  literal: string | null,
  status: AcademicHistorySubjectStatus = "ungraded"
): string {
  if (numeric !== null && Number.isFinite(numeric)) {
    const rounded = Math.round(numeric);
    if (MPPE_GRADE_WORDS[rounded]) return MPPE_GRADE_WORDS[rounded];
    return String(rounded);
  }
  if (literal && literal.trim().length > 0) {
    return `LITERAL ${literal.trim().toUpperCase()}`;
  }
  switch (status) {
    case "pending_recovery":
      return "PENDIENTE";
    case "in_progress":
      return "EN CURSO";
    default:
      return "SIN NOTA";
  }
}

export function computeEfficiencyIndex(
  approvedCount: number,
  takenCount: number
): number | null {
  if (takenCount <= 0) return null;
  const ratio = Math.max(0, Math.min(1, approvedCount / takenCount));
  return Math.round((ratio + Number.EPSILON) * 100) / 100;
}

export function computeTechnicalCoreAverage(
  periods: AcademicHistoryPeriod[]
): number | null {
  const values: number[] = [];
  for (const period of periods) {
    for (const sub of period.subjects) {
      if (
        sub.isTechnicalCore &&
        sub.gradingScale === "NUMERIC_1_20" &&
        sub.definitiveNumeric !== null &&
        Number.isFinite(sub.definitiveNumeric)
      ) {
        values.push(sub.definitiveNumeric);
      }
    }
  }
  return roundAverage(values);
}

export function formatStudentExpedienteCode(
  internalUserId: string,
  firstSchoolYearCode?: string | null
): string {
  const yearMatch = firstSchoolYearCode?.match(/(20\d{2})/);
  const yearPart = yearMatch ? yearMatch[1] : "SIGA";
  const hexSuffix = internalUserId
    .replace(/[^a-fA-F0-9]/g, "")
    .slice(0, 6)
    .toUpperCase();
  return `AB-${yearPart}-${hexSuffix || "000000"}`;
}

export interface FichaAcademicaRow {
  key: string;
  subjectCode: string;
  subjectName: string;
  workloadLabel: string;
  gradeInWords: string;
  gradeNumberLabel: string;
  isPassing: boolean;
}

export interface FichaAcademicaSection {
  key: string;
  periodLabel: string;
  gradeYearLabel: string;
  isRecoveryBlock: boolean;
  approvedCount: number;
  totalCount: number;
  periodAverage: number | null;
  rows: FichaAcademicaRow[];
}

export interface FichaAcademicaSummary {
  sections: FichaAcademicaSection[];
  totalTakenCount: number;
  totalApprovedCount: number;
  overallAverage: number | null;
  technicalCoreAverage: number | null;
  efficiencyIndex: number | null;
}

function sortPeriodsChronologically(
  periods: AcademicHistoryPeriod[]
): AcademicHistoryPeriod[] {
  return [...periods].sort((a, b) => {
    if (a.startDate && b.startDate && a.startDate !== b.startDate) {
      return a.startDate.localeCompare(b.startDate);
    }
    if (a.schoolYearCode !== b.schoolYearCode) {
      return a.schoolYearCode.localeCompare(b.schoolYearCode);
    }
    return a.gradeYear - b.gradeYear;
  });
}

function formatWorkloadCompact(
  weeklyHours: number,
  annualHours: number | null
): string {
  if (annualHours && annualHours > 0 && weeklyHours <= 0) {
    return `${annualHours} h/año`;
  }
  return `${weeklyHours} h`;
}

/**
 * Construye la Ficha Académica cronológica (estilo consulta de récord personal):
 * incluye únicamente áreas con calificación registrada (materias ya vistas) más
 * bloques separados de recuperación si el estudiante presentó pruebas pendientes.
 */
export function buildFichaAcademicaData(
  history: StudentAcademicHistorySummary
): FichaAcademicaSummary {
  const chronological = sortPeriodsChronologically(history.periods);
  const sections: FichaAcademicaSection[] = [];
  let totalTakenCount = 0;
  let totalApprovedCount = 0;

  for (const period of chronological) {
    const gradedSubjects = period.subjects.filter(
      (sub) =>
        sub.gradedMomentsCount > 0 ||
        sub.definitiveNumeric !== null ||
        sub.definitiveLiteral !== null ||
        sub.recoveredViaPending
    );

    if (gradedSubjects.length === 0) continue;

    const rows: FichaAcademicaRow[] = gradedSubjects.map((sub) => {
      const numLabel =
        sub.definitiveNumeric !== null
          ? String(sub.definitiveNumeric)
          : sub.definitiveLiteral
            ? sub.definitiveLiteral.toUpperCase()
            : "—";

      return {
        key: `${period.enrollmentId}:${sub.curriculumSubjectId}`,
        subjectCode: sub.subjectCode,
        subjectName: sub.subjectName,
        workloadLabel: formatWorkloadCompact(sub.weeklyHours, sub.annualHours),
        gradeInWords: formatMppeGradeInWords(
          sub.definitiveNumeric,
          sub.definitiveLiteral,
          sub.status
        ),
        gradeNumberLabel: numLabel,
        isPassing: sub.isPassing,
      };
    });

    const approvedInPeriod = gradedSubjects.filter((s) => s.isPassing).length;
    totalTakenCount += gradedSubjects.length;
    totalApprovedCount += approvedInPeriod;

    sections.push({
      key: period.enrollmentId,
      periodLabel: period.schoolYearName,
      gradeYearLabel: `${period.gradeYear}.º Año`,
      isRecoveryBlock: false,
      approvedCount: approvedInPeriod,
      totalCount: gradedSubjects.length,
      periodAverage: period.periodAverage,
      rows,
    });
  }

  // Bloques cronológicos de recuperación (pruebas de materia pendiente)
  if (history.pendingAttempts.length > 0) {
    const attemptsByYear = new Map<string, PendingSubjectAttemptSummary[]>();
    const sortedAttempts = [...history.pendingAttempts].sort((a, b) =>
      a.examDate.localeCompare(b.examDate)
    );

    for (const att of sortedAttempts) {
      const year = att.examDate.slice(0, 4) || "RECUP";
      const list = attemptsByYear.get(year) ?? [];
      list.push(att);
      attemptsByYear.set(year, list);
    }

    for (const [year, attempts] of attemptsByYear.entries()) {
      const rows: FichaAcademicaRow[] = attempts.map((att) => ({
        key: `recup:${att.id}`,
        subjectCode: att.subjectCode,
        subjectName: `${att.subjectName} (Intento #${att.attemptNumber})`,
        workloadLabel: "Recup.",
        gradeInWords: formatMppeGradeInWords(
          att.finalNumeric,
          null,
          att.passed ? "approved" : "pending_recovery"
        ),
        gradeNumberLabel: String(att.finalNumeric),
        isPassing: att.passed,
      }));

      sections.push({
        key: `recup-${year}`,
        periodLabel: `RECUP. ${year}`,
        gradeYearLabel: "Materia Pendiente",
        isRecoveryBlock: true,
        approvedCount: attempts.filter((a) => a.passed).length,
        totalCount: attempts.length,
        periodAverage: roundAverage(attempts.map((a) => a.finalNumeric)),
        rows,
      });
    }
  }

  return {
    sections,
    totalTakenCount,
    totalApprovedCount,
    overallAverage: history.overallCumulativeAverage,
    technicalCoreAverage: computeTechnicalCoreAverage(history.periods),
    efficiencyIndex: computeEfficiencyIndex(totalApprovedCount, totalTakenCount),
  };
}

export interface RemainingCurriculumRow {
  curriculumSubjectId: string;
  subjectCode: string;
  subjectName: string;
  gradeYear: number;
  weeklyHours: number;
  annualHours: number | null;
  workloadLabel: string;
  isTechnicalCore: boolean;
  isPendingRecovery: boolean;
  observation: string;
  observationTone: "ready" | "locked" | "recovery";
}

export function buildRemainingCurriculumRows(params: {
  mencionId: string | null;
  currentGradeYear: number | null;
  curriculumSubjects: AcademicHistoryCurriculumSubjectInput[];
  periods: AcademicHistoryPeriod[];
  activePendingSubjectIds: Set<string>;
}): RemainingCurriculumRow[] {
  if (!params.mencionId) return [];

  const approvedIds = new Set<string>();
  const currentlyEnrolledIds = new Set<string>();

  for (const period of params.periods) {
    for (const sub of period.subjects) {
      if (sub.isPassing) approvedIds.add(sub.curriculumSubjectId);
      if (period.isCurrent) currentlyEnrolledIds.add(sub.curriculumSubjectId);
    }
  }

  const mencionCurriculum = params.curriculumSubjects.filter(
    (cs) => cs.mencionId === params.mencionId
  );

  const rows: RemainingCurriculumRow[] = [];

  for (const cs of mencionCurriculum) {
    const isPendingRecovery = params.activePendingSubjectIds.has(
      cs.curriculumSubjectId
    );

    if (!isPendingRecovery) {
      if (approvedIds.has(cs.curriculumSubjectId)) continue;
      if (currentlyEnrolledIds.has(cs.curriculumSubjectId)) continue;
      // Si el alumno inició en SIGA en un año superior sin carga histórica previa, no marcar años anteriores como pendientes.
      if (
        params.currentGradeYear !== null &&
        cs.gradeYear < params.currentGradeYear
      ) {
        continue;
      }
    }

    let observation: string;
    let observationTone: RemainingCurriculumRow["observationTone"];

    if (isPendingRecovery) {
      observation = "En recuperación por materia pendiente";
      observationTone = "recovery";
    } else if (cs.gradeYear === 6 || cs.subjectCode.toUpperCase() === "PPRO") {
      observation =
        "Requiere aprobar 1.º a 5.º Año (Práctica Profesional · 1440 h)";
      observationTone =
        params.currentGradeYear !== null && params.currentGradeYear >= 5
          ? "ready"
          : "locked";
    } else if (
      params.currentGradeYear !== null &&
      cs.gradeYear === params.currentGradeYear + 1
    ) {
      observation = `Habilitada al promover a ${cs.gradeYear}.º Año`;
      observationTone = "ready";
    } else if (
      params.currentGradeYear !== null &&
      cs.gradeYear > params.currentGradeYear + 1
    ) {
      observation = `Requiere aprobar años previos (corresponde a ${cs.gradeYear}.º Año)`;
      observationTone = "locked";
    } else {
      observation = `Disponible en ${cs.gradeYear}.º Año del pensum oficial`;
      observationTone = "ready";
    }

    rows.push({
      curriculumSubjectId: cs.curriculumSubjectId,
      subjectCode: cs.subjectCode,
      subjectName: cs.subjectName,
      gradeYear: cs.gradeYear,
      weeklyHours: cs.weeklyHours,
      annualHours: cs.annualHours,
      workloadLabel: formatWorkloadCompact(cs.weeklyHours, cs.annualHours),
      isTechnicalCore: cs.isTechnicalCore,
      isPendingRecovery,
      observation,
      observationTone,
    });
  }

  return rows.sort((a, b) => {
    if (a.isPendingRecovery !== b.isPendingRecovery) {
      return a.isPendingRecovery ? -1 : 1;
    }
    if (a.gradeYear !== b.gradeYear) return a.gradeYear - b.gradeYear;
    return a.subjectName.localeCompare(b.subjectName, "es");
  });
}

export interface MultianualTrendPoint {
  key: string;
  label: string;
  shortLabel: string;
  subtitle: string;
  average: number;
  evaluatedCount: number;
  deltaFromPrevious: number | null;
}

export interface MultianualTrendSeries {
  byPeriod: MultianualTrendPoint[];
  byMoment: MultianualTrendPoint[];
}

export function buildMultianualTrendSeries(
  periods: AcademicHistoryPeriod[]
): MultianualTrendSeries {
  const chronological = sortPeriodsChronologically(periods);

  const byPeriod: MultianualTrendPoint[] = [];
  for (const period of chronological) {
    if (period.periodAverage === null) continue;
    const prev = byPeriod[byPeriod.length - 1];
    byPeriod.push({
      key: period.enrollmentId,
      label: `${period.gradeYear}.º Año · ${period.schoolYearName}`,
      shortLabel: `${period.gradeYear}.º Año`,
      subtitle: `${period.schoolYearName} · ${period.passedCount}/${period.totalSubjects} aprobadas`,
      average: period.periodAverage,
      evaluatedCount: period.gradedNumericSubjectsCount,
      deltaFromPrevious: prev
        ? Math.round((period.periodAverage - prev.average + Number.EPSILON) * 100) /
          100
        : null,
    });
  }

  const byMoment: MultianualTrendPoint[] = [];
  const momentRoman = ["I", "II", "III"] as const;

  for (const period of chronological) {
    ([1, 2, 3] as const).forEach((mNum, idx) => {
      const vals: number[] = [];
      for (const sub of period.subjects) {
        if (sub.gradingScale !== "NUMERIC_1_20") continue;
        const mVal =
          mNum === 1 ? sub.moment1 : mNum === 2 ? sub.moment2 : sub.moment3;
        if (mVal?.numeric !== null && mVal?.numeric !== undefined) {
          vals.push(mVal.numeric);
        }
      }
      const avg = roundAverage(vals);
      if (avg === null) return;
      const prev = byMoment[byMoment.length - 1];
      byMoment.push({
        key: `${period.enrollmentId}:m${mNum}`,
        label: `${period.gradeYear}.º Año · ${momentRoman[idx]} Momento`,
        shortLabel: `${period.gradeYear}.º M${mNum}`,
        subtitle: `${period.schoolYearName} · ${vals.length} área(s) evaluada(s)`,
        average: avg,
        evaluatedCount: vals.length,
        deltaFromPrevious: prev
          ? Math.round((avg - prev.average + Number.EPSILON) * 100) / 100
          : null,
      });
    });
  }

  return { byPeriod, byMoment };
}
