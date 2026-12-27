import assert from "node:assert/strict";
import test from "node:test";
import {
  calculatePlanTotalWeight,
  isEvaluationPlanWeightValidForPublish,
  mapSafeScoreErrorMessage,
  registerScoresBatchSchema,
  reportTeacherAbsenceSchema,
  reserveAudiovisualSchema,
  saveAttendanceSchema,
  saveClassDiarySchema,
  saveEvaluationPlanSchema,
  scoreMutationItemSchema,
  verifyCarnetQrSchema,
} from "../docente-schemas";

const VALID_UUID_1 = "11111111-1111-4111-8111-111111111111";
const VALID_UUID_2 = "22222222-2222-4222-8222-222222222222";
const VALID_UUID_3 = "33333333-3333-4333-8333-333333333333";

test("Plan de evaluación ponderado: borrador flexible y publicación exacta al 100 %", () => {
  const draftPlan = saveEvaluationPlanSchema.safeParse({
    teacherAssignmentId: VALID_UUID_1,
    momentoId: VALID_UUID_2,
    title: "Plan I Momento · Telemática",
    status: "draft",
    items: [
      {
        title: "Taller práctico de redes",
        evaluationType: "lab_mention",
        weightPercent: 30,
        maxPoints: 20,
        scheduledDate: "2026-10-15",
      },
    ],
  });
  assert.equal(draftPlan.success, true);
  if (draftPlan.success) {
    assert.equal(calculatePlanTotalWeight(draftPlan.data.items), 30);
    assert.equal(isEvaluationPlanWeightValidForPublish(draftPlan.data.items), false);
  }

  // Decimales exactos que suman 100 %
  assert.equal(
    isEvaluationPlanWeightValidForPublish([
      { weightPercent: 33.33 },
      { weightPercent: 33.33 },
      { weightPercent: 33.34 },
    ]),
    true
  );
  assert.equal(
    isEvaluationPlanWeightValidForPublish([
      { weightPercent: 49.5 },
      { weightPercent: 50 },
    ]),
    false
  );
  assert.equal(
    isEvaluationPlanWeightValidForPublish([
      { weightPercent: 60 },
      { weightPercent: 41 },
    ]),
    false
  );

  // Rechaza 0 actividades o más de 25
  const emptyItems = saveEvaluationPlanSchema.safeParse({
    teacherAssignmentId: VALID_UUID_1,
    momentoId: VALID_UUID_2,
    title: "Plan vacío",
    status: "draft",
    items: [],
  });
  assert.equal(emptyItems.success, false);

  const tooManyItems = saveEvaluationPlanSchema.safeParse({
    teacherAssignmentId: VALID_UUID_1,
    momentoId: VALID_UUID_2,
    title: "Plan excedido",
    status: "draft",
    items: Array.from({ length: 26 }, (_, idx) => ({
      title: `Actividad ${idx + 1}`,
      evaluationType: "classroom_activity" as const,
      weightPercent: 1,
      maxPoints: 20,
    })),
  });
  assert.equal(tooManyItems.success, false);
});

test("Escalas de calificación MPPE (1–20 / A–E) y límites de lote", () => {
  assert.equal(
    scoreMutationItemSchema.safeParse({
      enrollmentId: VALID_UUID_1,
      evaluationItemId: VALID_UUID_2,
      numericScore: 17.5,
      literalGrade: null,
    }).success,
    true
  );

  assert.equal(
    scoreMutationItemSchema.safeParse({
      enrollmentId: VALID_UUID_1,
      evaluationItemId: VALID_UUID_2,
      numericScore: null,
      literalGrade: "B",
    }).success,
    true
  );

  // Rechaza celda sin nota numérica ni literal
  assert.equal(
    scoreMutationItemSchema.safeParse({
      enrollmentId: VALID_UUID_1,
      evaluationItemId: VALID_UUID_2,
      numericScore: null,
      literalGrade: null,
    }).success,
    false
  );

  // Rechaza puntajes fuera de escala MPPE 1–20
  assert.equal(
    scoreMutationItemSchema.safeParse({
      enrollmentId: VALID_UUID_1,
      evaluationItemId: VALID_UUID_2,
      numericScore: 0,
      literalGrade: null,
    }).success,
    false
  );
  assert.equal(
    scoreMutationItemSchema.safeParse({
      enrollmentId: VALID_UUID_1,
      evaluationItemId: VALID_UUID_2,
      numericScore: 21,
      literalGrade: null,
    }).success,
    false
  );

  // Rechaza lote vacío
  assert.equal(
    registerScoresBatchSchema.safeParse({
      teacherAssignmentId: VALID_UUID_1,
      momentoId: VALID_UUID_2,
      scores: [],
    }).success,
    false
  );
});

test("Reservas audiovisuales validan formato HH:MM y orden horario", () => {
  assert.equal(
    reserveAudiovisualSchema.safeParse({
      resourceId: VALID_UUID_3,
      reservedDate: "2026-12-28",
      blockStart: "08:00",
      blockEnd: "09:30",
      purpose: "Exposición de proyectos técnicos de 4.º año A",
    }).success,
    true
  );

  // Rango invertido o igual
  assert.equal(
    reserveAudiovisualSchema.safeParse({
      resourceId: VALID_UUID_3,
      reservedDate: "2026-12-28",
      blockStart: "10:00",
      blockEnd: "09:30",
      purpose: "Exposición de proyectos técnicos",
    }).success,
    false
  );
  assert.equal(
    reserveAudiovisualSchema.safeParse({
      resourceId: VALID_UUID_3,
      reservedDate: "2026-12-28",
      blockStart: "10:00",
      blockEnd: "10:00",
      purpose: "Exposición de proyectos técnicos",
    }).success,
    false
  );

  // Hora inválida
  assert.equal(
    reserveAudiovisualSchema.safeParse({
      resourceId: VALID_UUID_3,
      reservedDate: "2026-12-28",
      blockStart: "25:00",
      blockEnd: "26:00",
      purpose: "Actividad de prueba",
    }).success,
    false
  );
});

test("Asistencia, diario con derivación a Orientación, inasistencia docente y token QR", () => {
  assert.equal(
    saveAttendanceSchema.safeParse({
      teacherAssignmentId: VALID_UUID_1,
      momentoId: VALID_UUID_2,
      sessionDate: "2026-12-27",
      blockLabel: "Bloque 1–2",
      recordedMode: "qr_scan",
      records: [
        { enrollmentId: VALID_UUID_3, status: "present" },
      ],
    }).success,
    true
  );

  assert.equal(
    saveClassDiarySchema.safeParse({
      teacherAssignmentId: VALID_UUID_1,
      entryDate: "2026-12-27",
      topicCovered: "Protocolo TCP/IP y direccionamiento básico",
      classroomIncidents: "Estudiante solicita acompañamiento psicopedagógico",
      deriveToOrientation: true,
    }).success,
    true
  );

  assert.equal(
    reportTeacherAbsenceSchema.safeParse({
      absenceDate: "2026-12-28",
      reasonCategory: "medical",
      affectedBlocks: ["07:00–08:30"],
    }).success,
    true
  );

  assert.equal(
    verifyCarnetQrSchema.safeParse({
      teacherAssignmentId: VALID_UUID_1,
      token: "corto",
    }).success,
    false
  );
  assert.equal(
    verifyCarnetQrSchema.safeParse({
      teacherAssignmentId: VALID_UUID_1,
      token: "siga_carnet_token_valido_123456",
    }).success,
    true
  );
});

test("mapSafeScoreErrorMessage traduce errores sin exponer jerga técnica ni tablas SQL", () => {
  assert.match(
    mapSafeScoreErrorMessage(new Error("La ventana de carga de notas está cerrada")),
    /ventana de carga de notas/i
  );
  assert.match(
    mapSafeScoreErrorMessage(new Error("Calificación fuera de rango")),
    /1–20/
  );

  const sanitized = mapSafeScoreErrorMessage(
    new Error(
      'ERROR: permission denied for relation student_scores; SELECT * FROM pg_catalog RLS policy failed'
    )
  );
  assert.doesNotMatch(sanitized, /student_scores|SELECT|pg_catalog|RLS|ERROR:/i);
  assert.match(sanitized, /No se pudieron guardar las calificaciones/i);
});
