import assert from "node:assert/strict";
import test from "node:test";
import {
  companyProposalSchema,
  computeInternshipHoursSummary,
  computeTutorRubricAverage,
  INTERNSHIP_REPORT_KEY_REGEX,
  INTERNSHIP_TARGET_HOURS,
  internshipNormativeReviewSchema,
  isValidPdfHeader,
  normalizeVenezuelanRif,
  resolveStudentInternshipAccessMode,
  tutorEvaluationSchema,
  tutorReviewReportSchema,
  tutorReviewWeeklyLogSchema,
  weeklyLogCreateSchema,
} from "@/lib/validators/pasantias";

test("resolveStudentInternshipAccessMode restringe 1.º–4.º, habilita preparación en 5.º y operativo en 6.º", () => {
  assert.equal(resolveStudentInternshipAccessMode(null), "blocked");
  assert.equal(resolveStudentInternshipAccessMode(1), "blocked");
  assert.equal(resolveStudentInternshipAccessMode(2), "blocked");
  assert.equal(resolveStudentInternshipAccessMode(3), "blocked");
  assert.equal(resolveStudentInternshipAccessMode(4), "blocked");
  assert.equal(resolveStudentInternshipAccessMode(5), "preparacion");
  assert.equal(resolveStudentInternshipAccessMode(6), "operativo");
});

test("computeInternshipHoursSummary separa horas validadas y pendientes sobre meta de 1440 h", () => {
  const summary = computeInternshipHoursSummary([
    { hoursLogged: 40, tutorApproved: true },
    { hoursLogged: 38.5, tutorApproved: true },
    { hoursLogged: 40, tutorApproved: false },
    { hoursLogged: -5, tutorApproved: true },
  ]);

  assert.equal(summary.targetHours, INTERNSHIP_TARGET_HOURS);
  assert.equal(summary.approvedHours, 78.5);
  assert.equal(summary.pendingHours, 40);
  assert.equal(summary.totalLoggedHours, 118.5);
  assert.equal(summary.remainingHours, 1361.5);
  assert.equal(summary.approvedPercent, 5.5);
  assert.equal(summary.estimatedWeeksRemaining, 35);
});

test("computeInternshipHoursSummary limita el porcentaje al 100 % al superar 1440 h", () => {
  const logs = Array.from({ length: 38 }, () => ({
    hoursLogged: 40,
    tutorApproved: true,
  }));
  const summary = computeInternshipHoursSummary(logs);

  assert.equal(summary.approvedHours, 1520);
  assert.equal(summary.remainingHours, 0);
  assert.equal(summary.approvedPercent, 100);
  assert.equal(summary.estimatedWeeksRemaining, 0);
});

test("weeklyLogCreateSchema acepta semanas 1..45 y rechaza rangos inválidos", () => {
  const valid = weeklyLogCreateSchema.safeParse({
    placementId: "11111111-1111-4111-8111-111111111111",
    weekNumber: 36,
    hoursLogged: 40,
    activitiesSummary:
      "Se ejecutó el mantenimiento preventivo de la red LAN y la documentación técnica de puertos.",
  });
  assert.equal(valid.success, true);

  const tooManyWeeks = weeklyLogCreateSchema.safeParse({
    placementId: "11111111-1111-4111-8111-111111111111",
    weekNumber: 46,
    hoursLogged: 40,
    activitiesSummary:
      "Se ejecutó el mantenimiento preventivo de la red LAN y la documentación técnica.",
  });
  assert.equal(tooManyWeeks.success, false);

  const tooManyHours = weeklyLogCreateSchema.safeParse({
    placementId: "11111111-1111-4111-8111-111111111111",
    weekNumber: 12,
    hoursLogged: 50,
    activitiesSummary:
      "Se ejecutó el mantenimiento preventivo de la red LAN y la documentación técnica.",
  });
  assert.equal(tooManyHours.success, false);

  const tooShortSummary = weeklyLogCreateSchema.safeParse({
    placementId: "11111111-1111-4111-8111-111111111111",
    weekNumber: 2,
    hoursLogged: 35,
    activitiesSummary: "Mantenimiento",
  });
  assert.equal(tooShortSummary.success, false);
});

test("isValidPdfHeader y INTERNSHIP_REPORT_KEY_REGEX validan firmas y claves seguras", () => {
  assert.equal(isValidPdfHeader(Buffer.from("%PDF-1.7\n...")), true);
  assert.equal(isValidPdfHeader(Buffer.from("<html>no pdf</html>")), false);
  assert.equal(isValidPdfHeader(Buffer.from("%PD")), false);

  assert.equal(
    INTERNSHIP_REPORT_KEY_REGEX.test(
      "pasantias/11111111-1111-4111-8111-111111111111/v3-22222222-2222-4222-8222-222222222222.pdf"
    ),
    true
  );
  assert.equal(
    INTERNSHIP_REPORT_KEY_REGEX.test("pasantias/../etc/passwd.pdf"),
    false
  );
});

test("internshipNormativeReviewSchema valida respuesta estructurada del Revisor IA", () => {
  const valid = internshipNormativeReviewSchema.safeParse({
    overallScore: 86,
    summary:
      "El borrador cumple con la estructura de tres capítulos, con ajustes menores en tercera persona.",
    strengths: ["Capítulos I, II y III presentes y coherentes."],
    findings: [
      {
        category: "tercera_persona",
        severity: "alta",
        title: "Uso de primera persona en Capítulo II",
        excerpt: "Yo configuré el switch principal.",
        recommendation:
          "Redacte en tercera persona impersonal: 'Se configuró el switch principal'.",
      },
    ],
    chaptersChecklist: [
      {
        section: "Capítulo I: Estructura Organizativa",
        detected: true,
        note: "Incluye reseña histórica y organigrama.",
      },
    ],
  });
  assert.equal(valid.success, true);

  const invalidCategory = internshipNormativeReviewSchema.safeParse({
    overallScore: 120,
    summary: "Puntaje fuera de rango",
    findings: [
      {
        category: "categoria_invalida",
        severity: "alta",
        title: "Error",
        recommendation: "Corregir",
      },
    ],
  });
  assert.equal(invalidCategory.success, false);
});

test("normalizeVenezuelanRif y companyProposalSchema validan empresas nuevas y del directorio", () => {
  assert.equal(normalizeVenezuelanRif("j-30456789-0"), "J304567890");
  assert.equal(normalizeVenezuelanRif(" g 200012345 "), "G200012345");

  const validCustom = companyProposalSchema.safeParse({
    mode: "custom",
    companyBusinessName: "Soluciones Guayana C.A.",
    companyRif: "J-304567890",
    companySector: "telematica",
    companyParishZone: "Unare II",
    companyAddress: "Av. Atlántico, Edificio Guayana, Piso 2, Puerto Ordaz",
    companyContactName: "Ing. Carlos Pérez",
    companyContactEmail: "rrhh@solucionesguayana.com",
    companyContactPhone: "0286-9510000",
    departmentName: "Soporte Técnico y Redes",
    companyTutorName: "Ing. María González",
    companyTutorRole: "Jefe de Tecnología",
    companyTutorEmail: "mgonzalez@solucionesguayana.com",
    companyTutorPhone: "0414-8880000",
    proposedStartDate: "2026-10-01",
    proposedEndDate: "2027-06-15",
    studentNotes: "Carta de aceptación emitida por RRHH.",
  });
  assert.equal(validCustom.success, true);

  const validDirectory = companyProposalSchema.safeParse({
    mode: "directory",
    existingCompanyId: "11111111-1111-4111-8111-111111111111",
    departmentName: "Operaciones Aduaneras",
    companyTutorName: "Lic. José Martínez",
    proposedStartDate: "2026-10-01",
    proposedEndDate: "2027-06-15",
  });
  assert.equal(validDirectory.success, true);

  const invertedDates = companyProposalSchema.safeParse({
    mode: "directory",
    existingCompanyId: "11111111-1111-4111-8111-111111111111",
    departmentName: "TI",
    companyTutorName: "Ing. Ana Ruiz",
    proposedStartDate: "2027-06-15",
    proposedEndDate: "2026-10-01",
  });
  assert.equal(invertedDates.success, false);

  const invalidRif = companyProposalSchema.safeParse({
    mode: "custom",
    companyBusinessName: "Empresa X",
    companyRif: "Z-123",
    companySector: "turismo",
    companyParishZone: "Alta Vista",
    companyAddress: "Av. Guayana, Puerto Ordaz",
    companyContactName: "Pedro Silva",
    departmentName: "Recepción",
    companyTutorName: "Ana López",
    proposedStartDate: "2026-10-01",
    proposedEndDate: "2027-06-15",
  });
  assert.equal(invalidRif.success, false);
});

test("Módulo 2.6: validadores de tutoría docente (bitácoras, informes y rúbrica MPPE 1–20)", () => {
  const validLog = tutorReviewWeeklyLogSchema.safeParse({
    logId: "11111111-1111-4111-8111-111111111111",
    approved: true,
    tutorComment: "Excelente documentación de la topología de red.",
  });
  assert.equal(validLog.success, true);

  const missingFeedbackForChanges = tutorReviewReportSchema.safeParse({
    reportId: "11111111-1111-4111-8111-111111111111",
    academicStatus: "changes_requested",
    tutorFeedback: "Corto",
  });
  assert.equal(missingFeedbackForChanges.success, false);

  const validApprovedReport = tutorReviewReportSchema.safeParse({
    reportId: "11111111-1111-4111-8111-111111111111",
    academicStatus: "approved",
    tutorFeedback: "",
  });
  assert.equal(validApprovedReport.success, true);

  const scores = {
    responsabilidad_puntualidad: 20,
    dominio_tecnico: 19,
    iniciativa_equipo: 18,
    informe_normas: 17,
    defensa_exposicion: 19,
  };
  const validEval = tutorEvaluationSchema.safeParse({
    placementId: "11111111-1111-4111-8111-111111111111",
    rubricScores: scores,
    observations: "Desempeño sobresaliente en las 1440 h.",
  });
  assert.equal(validEval.success, true);
  assert.equal(computeTutorRubricAverage(scores), 18.6);

  const outOfRangeEval = tutorEvaluationSchema.safeParse({
    placementId: "11111111-1111-4111-8111-111111111111",
    rubricScores: { ...scores, informe_normas: 22 },
  });
  assert.equal(outOfRangeEval.success, false);
});
