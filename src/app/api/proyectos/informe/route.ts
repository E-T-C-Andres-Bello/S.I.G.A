import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { isAuthConfigured } from "@/lib/auth/server";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { uploadPestReportPdfToNeonStorage } from "@/lib/storage/neon-storage";
import { isValidPdfHeader } from "@/lib/validators/pasantias";
import {
  MAX_PEST_REPORT_BYTES,
  PEST_REPORT_KINDS,
} from "@/lib/validators/proyectos";

export const runtime = "nodejs";

function sanitizePdfFilename(rawName: string, fallbackKind: string): string {
  const base = rawName
    .replace(/[\r\n"\\/:*?<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const ensured = base.length >= 3 ? base : `${fallbackKind}-pest.pdf`;
  return ensured.toLowerCase().endsWith(".pdf")
    ? ensured.slice(0, 180)
    : `${ensured.slice(0, 176)}.pdf`;
}

/**
 * Sube una versión PDF del Anteproyecto o Informe Final de Proyecto Socioproductivo
 * al bucket privado `uploads` y registra su metadata bajo RLS.
 */
export async function POST(request: Request): Promise<NextResponse> {
  if (!isAuthConfigured() || !isNeonDatabaseConfigured()) {
    return NextResponse.json(
      { ok: false, message: "El servicio no está disponible temporalmente." },
      { status: 503 }
    );
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return NextResponse.json(
      {
        ok: false,
        message:
          resolved.reason === "no_session"
            ? "Tu sesión institucional expiró."
            : "Acceso no autorizado.",
      },
      { status: resolved.reason === "no_session" ? 401 : 403 }
    );
  }

  const { profile } = resolved;
  if (
    profile.accessTier !== "verified_workspace" ||
    !["estudiante", "docente", "coordinador_mencion", "direccion"].includes(
      profile.primaryRole
    )
  ) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Necesitas una cuenta institucional verificada para subir informes de proyecto.",
      },
      { status: 403 }
    );
  }

  const rate = await enforceRateLimit({
    namespace: "pest_report_upload",
    clientKey: profile.internalUserId,
    limit: 10,
    windowMs: 15 * 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Has alcanzado el límite temporal de carga de informes. Intenta nuevamente en unos minutos.",
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Formato de envío inválido." },
      { status: 400 }
    );
  }

  const projectIdCheck = z
    .string()
    .uuid()
    .safeParse(formData.get("projectId"));
  const kindCheck = z
    .enum(PEST_REPORT_KINDS)
    .safeParse(formData.get("documentKind"));
  const studentNotes = String(formData.get("studentNotes") ?? "")
    .trim()
    .slice(0, 600);
  const submitForReview =
    String(formData.get("submitForReview") ?? "true") !== "false";
  const file = formData.get("file");

  if (!projectIdCheck.success || !kindCheck.success) {
    return NextResponse.json(
      { ok: false, message: "Parámetros de entrega inválidos." },
      { status: 400 }
    );
  }

  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, message: "Adjunta un archivo PDF válido." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_PEST_REPORT_BYTES) {
    return NextResponse.json(
      {
        ok: false,
        message: "El documento PDF no debe superar los 20 MB.",
      },
      { status: 400 }
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!isValidPdfHeader(bytes)) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "El archivo seleccionado no es un PDF válido. Exporta tu documento a PDF e intenta de nuevo.",
      },
      { status: 400 }
    );
  }

  const safeFileName = sanitizePdfFilename(file.name, kindCheck.data);

  let checkRow: { project_id: string; next_version: number } | null = null;
  try {
    checkRow = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        querySingleRow<{ project_id: string; next_version: number }>(
          client,
          `SELECT sp.id AS project_id,
                  (COALESCE((
                    SELECT max(r.version_number)
                      FROM public.socioproductive_project_reports r
                     WHERE r.project_id = sp.id
                       AND r.document_kind = $2
                       AND r.deleted_at IS NULL
                  ), 0) + 1)::int AS next_version
             FROM public.socioproductive_projects sp
            WHERE sp.id = $1::uuid
              AND sp.deleted_at IS NULL
              AND sp.approval_status <> 'archived'
              AND (
                (SELECT siga_internal.is_pest_member(sp.id))
                OR (SELECT siga_internal.is_pest_tutor(sp.id))
                OR (SELECT siga_internal.is_coord_of_mencion(sp.mencion_id))
                OR (SELECT siga_internal.has_any_role(ARRAY['direccion']))
              )
            LIMIT 1`,
          [projectIdCheck.data, kindCheck.data]
        )
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        message: "No se pudo verificar el acceso al proyecto en este momento.",
      },
      { status: 500 }
    );
  }

  if (!checkRow) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "No tienes permiso para subir entregas en este proyecto o ya fue archivado.",
      },
      { status: 403 }
    );
  }

  const uploaded = await uploadPestReportPdfToNeonStorage({
    projectId: checkRow.project_id,
    versionHint: checkRow.next_version,
    fileUuid: crypto.randomUUID(),
    bytes,
  });

  if (!uploaded.ok) {
    return NextResponse.json(
      { ok: false, message: uploaded.message },
      { status: 503 }
    );
  }

  try {
    const registered = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        callNeonRpcScalar<{
          ok?: boolean;
          report_id?: string;
          version_number?: number;
          review_status?: string;
        }>(client, "siga_pest_registrar_informe", {
          p_project_id: checkRow.project_id,
          p_document_kind: kindCheck.data,
          p_file_name: safeFileName,
          p_storage_key: uploaded.storageKey,
          p_file_size_bytes: file.size,
          p_student_notes: studentNotes,
          p_submit_for_review: submitForReview,
        })
    );

    if (!registered?.ok || !registered.report_id) {
      return NextResponse.json(
        { ok: false, message: "No se pudo registrar la nueva versión PDF." },
        { status: 500 }
      );
    }

    revalidatePath("/estudiante/proyectos");
    revalidatePath("/docente/proyectos");
    revalidatePath("/proyectos/coordinacion");

    return NextResponse.json({
      ok: true,
      report: {
        id: registered.report_id,
        documentKind: kindCheck.data,
        versionNumber: Number(
          registered.version_number ?? checkRow.next_version
        ),
        reviewStatus: registered.review_status ?? "submitted",
        fileName: safeFileName,
        fileSizeBytes: file.size,
      },
    });
  } catch (error) {
    console.error("[proyectos/informe] Error registrando PDF:", error);
    return NextResponse.json(
      { ok: false, message: "No se pudo registrar el documento PDF." },
      { status: 500 }
    );
  }
}
