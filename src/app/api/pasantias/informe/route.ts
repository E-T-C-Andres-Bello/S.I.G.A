import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { isAuthConfigured } from "@/lib/auth/server";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { uploadInternshipReportPdfToNeonStorage } from "@/lib/storage/neon-storage";
import {
  isValidPdfHeader,
  MAX_INTERNSHIP_PDF_BYTES,
} from "@/lib/validators/pasantias";

export const runtime = "nodejs";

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
    profile.primaryRole !== "estudiante" ||
    profile.accessTier !== "verified_workspace"
  ) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Necesitas una cuenta estudiantil institucional activa para cargar borradores del informe.",
      },
      { status: 403 }
    );
  }

  const rate = await enforceRateLimit({
    namespace: "internship_report_upload",
    clientKey: profile.internalUserId,
    limit: 8,
    windowMs: 15 * 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Has alcanzado el límite temporal de cargas de informe. Intenta nuevamente en unos minutos.",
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

  const file = formData.get("file");
  const placementId = String(formData.get("placementId") ?? "").trim();
  const submitForReview = String(formData.get("submitForReview") ?? "") === "true";

  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, message: "Adjunta un archivo PDF válido del informe." },
      { status: 400 }
    );
  }

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      placementId
    )
  ) {
    return NextResponse.json(
      { ok: false, message: "Asignación de pasantía inválida." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_INTERNSHIP_PDF_BYTES) {
    return NextResponse.json(
      {
        ok: false,
        message: "El borrador PDF no debe superar los 25 MB.",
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
          "El archivo seleccionado no es un PDF válido. Exporta tu informe a PDF e intenta nuevamente.",
      },
      { status: 400 }
    );
  }

  // Verificar pertenencia de 6.º año y obtener versión sugerida antes de subir a Object Storage
  const check = await withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    async (client) =>
      querySingleRow<{
        placement_id: string;
        next_version: number;
      }>(
        client,
        `SELECT ip.id AS placement_id,
                (COALESCE((SELECT max(ir.version_number) FROM public.internship_reports ir WHERE ir.placement_id = ip.id), 0) + 1)::int AS next_version
           FROM public.internship_placements ip
           JOIN public.enrollments e ON e.id = ip.enrollment_id
          WHERE ip.id = $1::uuid
            AND e.student_user_id = $2::uuid
            AND e.grade_year = 6
            AND e.deleted_at IS NULL
            AND ip.status IN ('active', 'completed')
          LIMIT 1`,
        [placementId, profile.internalUserId]
      )
  );

  if (!check) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Solo los pasantes de 6.º año con asignación activa pueden cargar borradores del informe final.",
      },
      { status: 403 }
    );
  }

  const uploaded = await uploadInternshipReportPdfToNeonStorage({
    placementId: check.placement_id,
    versionHint: check.next_version,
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
          academic_status?: string;
        }>(client, "siga_registrar_borrador_informe_pasantia", {
          p_placement_id: check.placement_id,
          p_file_storage_key: uploaded.storageKey,
          p_submit_for_review: submitForReview,
        })
    );

    if (!registered?.ok || !registered.report_id) {
      return NextResponse.json(
        { ok: false, message: "No se pudo registrar la nueva versión del informe." },
        { status: 500 }
      );
    }

    revalidatePath("/pasantias");
    return NextResponse.json({
      ok: true,
      report: {
        id: registered.report_id,
        versionNumber: Number(registered.version_number ?? check.next_version),
        academicStatus: registered.academic_status ?? "draft",
        fileStorageKey: uploaded.storageKey,
      },
    });
  } catch (error) {
    console.error("[pasantias/informe] Error registrando borrador:", error);
    return NextResponse.json(
      { ok: false, message: "No se pudo registrar el borrador del informe." },
      { status: 500 }
    );
  }
}
