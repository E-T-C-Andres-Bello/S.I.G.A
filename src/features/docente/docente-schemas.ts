import { z } from "zod";

export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const isoDateSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "La fecha debe tener formato AAAA-MM-DD.");

export const evaluationItemSchema = z.object({
  id: z.string().uuid().optional(),
  title: z
    .string()
    .trim()
    .min(3, "El título de la actividad debe tener al menos 3 caracteres")
    .max(180, "El título de la actividad no puede superar 180 caracteres"),
  evaluationType: z.enum([
    "exam_online",
    "assignment_lms",
    "lab_mention",
    "classroom_activity",
    "project",
  ]),
  weightPercent: z
    .number()
    .min(1, "El porcentaje mínimo es 1 %")
    .max(100, "El porcentaje máximo es 100 %"),
  maxPoints: z.number().min(1).max(20).default(20),
  scheduledDate: isoDateSchema.nullable().optional(),
});

export const saveEvaluationPlanSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
  title: z
    .string()
    .trim()
    .min(3, "El título del plan es requerido")
    .max(180, "El título del plan no puede superar 180 caracteres"),
  status: z.enum(["draft", "published"]).default("draft"),
  planningAiNotes: z.string().trim().max(4000).nullable().optional(),
  items: z
    .array(evaluationItemSchema)
    .min(1, "Debe incluir al menos una actividad evaluativa")
    .max(25, "No puedes incluir más de 25 actividades en un mismo momento"),
});

export type SaveEvaluationPlanInput = z.infer<typeof saveEvaluationPlanSchema>;

export const getEvaluationPlanArgsSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
});

export const saveAttendanceSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
  sessionDate: isoDateSchema,
  blockLabel: z.string().trim().min(1).max(80).default("Bloque Regular"),
  recordedMode: z.enum(["online", "offline_pwa", "qr_scan"]).default("online"),
  records: z
    .array(
      z.object({
        enrollmentId: z.string().uuid(),
        status: z.enum(["present", "absent", "late", "justified"]),
        note: z.string().trim().max(300).nullable().optional(),
      })
    )
    .min(1, "Incluye al menos un estudiante en el pase de asistencia.")
    .max(200, "El lote de asistencia supera el límite máximo permitido."),
});

export type SaveAttendanceInput = z.infer<typeof saveAttendanceSchema>;

export const saveClassDiarySchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  entryDate: isoDateSchema,
  topicCovered: z
    .string()
    .trim()
    .min(3, "El tema dictado es obligatorio")
    .max(500, "El tema dictado no puede superar 500 caracteres"),
  classroomIncidents: z.string().trim().max(1500).nullable().optional(),
  deriveToOrientation: z.boolean().default(false),
});

export type SaveClassDiaryInput = z.infer<typeof saveClassDiarySchema>;

export const getSectionAttendanceArgsSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
});

export const verifyCarnetQrSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  token: z
    .string()
    .trim()
    .min(10, "Código QR inválido o incompleto.")
    .max(1200),
});

export const reportTeacherAbsenceSchema = z.object({
  absenceDate: isoDateSchema,
  reasonCategory: z.enum(["medical", "personal", "institutional"]),
  observation: z.string().trim().max(1000).nullable().optional(),
  affectedBlocks: z
    .array(z.string().trim().min(1).max(60))
    .min(1, "Indica al menos un bloque horario afectado")
    .max(12, "Máximo 12 bloques horarios afectados"),
});

export type ReportTeacherAbsenceInput = z.infer<
  typeof reportTeacherAbsenceSchema
>;

export const reserveAudiovisualSchema = z
  .object({
    resourceId: z.string().uuid("Selecciona un equipo audiovisual válido."),
    reservedDate: isoDateSchema,
    blockStart: z
      .string()
      .trim()
      .regex(TIME_HHMM_REGEX, "Hora de inicio inválida."),
    blockEnd: z.string().trim().regex(TIME_HHMM_REGEX, "Hora de fin inválida."),
    purpose: z
      .string()
      .trim()
      .min(5, "Describe brevemente la actividad o sección para la reserva.")
      .max(300, "El propósito no puede superar 300 caracteres."),
  })
  .refine((data) => data.blockEnd > data.blockStart, {
    message: "La hora de finalización debe ser posterior a la hora de inicio.",
    path: ["blockEnd"],
  });

export type ReserveAudiovisualInput = z.infer<typeof reserveAudiovisualSchema>;

export const cancelReservationSchema = z.object({
  reservationId: z.string().uuid(),
});

export const getGradebookArgsSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
});

export const scoreMutationItemSchema = z
  .object({
    enrollmentId: z.string().uuid(),
    evaluationItemId: z.string().uuid(),
    numericScore: z.number().min(1).max(20).nullable(),
    literalGrade: z.enum(["A", "B", "C", "D", "E"]).nullable(),
    reason: z.string().trim().max(240).nullable().optional(),
  })
  .refine(
    (item) => item.numericScore !== null || item.literalGrade !== null,
    "Cada calificación debe indicar un puntaje numérico (1–20) o literal (A–E)."
  );

export const registerScoresBatchSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
  scores: z
    .array(scoreMutationItemSchema)
    .min(1, "No hay calificaciones modificadas para guardar.")
    .max(300, "El lote supera el límite permitido por guardado."),
});

export type RegisterScoresBatchInput = z.infer<typeof registerScoresBatchSchema>;

export const observationItemSchema = z.object({
  enrollmentId: z.string().uuid(),
  qualitativeObservation: z
    .string()
    .trim()
    .min(5, "Cada observación debe tener al menos 5 caracteres.")
    .max(1200, "La observación no puede superar 1.200 caracteres."),
});

export const saveQualitativeObservationsSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
  observations: z.array(observationItemSchema).min(1).max(120),
});

export type SaveQualitativeObservationsInput = z.infer<
  typeof saveQualitativeObservationsSchema
>;

export const lockMomentSchema = z.object({
  teacherAssignmentId: z.string().uuid(),
  momentoId: z.string().uuid(),
});

/**
 * Calcula el peso porcentual total acumulado de un plan de evaluación.
 */
export function calculatePlanTotalWeight(
  items: ReadonlyArray<{ weightPercent: number }>
): number {
  return items.reduce((acc, item) => acc + item.weightPercent, 0);
}

/**
 * Un plan oficial solo puede publicarse cuando sus actividades suman exactamente 100 %.
 */
export function isEvaluationPlanWeightValidForPublish(
  items: ReadonlyArray<{ weightPercent: number }>
): boolean {
  return Math.round(calculatePlanTotalWeight(items) * 100) === 10000;
}

/**
 * Traduce errores de persistencia de calificaciones a mensajes seguros en español
 * institucional sin filtrar detalles internos de base de datos.
 */
export function mapSafeScoreErrorMessage(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    const raw = String((err as { message?: unknown }).message ?? "");
    if (raw.includes("ventana de carga de notas")) {
      return "La ventana de carga de notas para este momento pedagógico está cerrada.";
    }
    if (raw.includes("Calificación fuera de rango")) {
      return "Una calificación está fuera de la escala reglamentaria MPPE (1–20).";
    }
    if (raw.includes("Literal fuera de rango")) {
      return "Un literal está fuera de la escala reglamentaria (A–E).";
    }
    if (raw.includes("No autorizado")) {
      return "No cuentas con autorización para calificar esta sección.";
    }
    if (raw.includes("matrícula indicada no pertenece")) {
      return "Uno de los estudiantes no pertenece a la sección seleccionada.";
    }
  }
  return "No se pudieron guardar las calificaciones. Verifica que el lapso esté abierto e intenta nuevamente.";
}
