import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { isAuthConfigured } from "@/lib/auth/server";
import {
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import {
  downloadPestEvidenceFromNeonStorage,
  uploadPestEvidenceToNeonStorage,
} from "@/lib/storage/neon-storage";
import {
  MAX_PEST_EVIDENCE_BYTES,
  PEST_EVIDENCE_KEY_REGEX,
} from "@/lib/validators/proyectos";

export const runtime = "nodejs";

function isValidWebpBuffer(bytes: Buffer): boolean {
  if (bytes.length < 12) return false;
  const riff = bytes.subarray(0, 4).toString("ascii");
  const webp = bytes.subarray(8, 12).toString("ascii");
  return riff === "RIFF" && webp === "WEBP";
}

/**
 * Sube una evidencia fotográfica (.webp <= 512 KB) para la bitácora semanal
 * de un Proyecto Socioproductivo (Área PEST) al bucket privado `uploads`.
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
            : "Necesitas una cuenta institucional activa para adjuntar evidencias.",
      },
      { status: resolved.reason === "no_session" ? 401 : 403 }
    );
  }

  const { profile } = resolved;
  if (profile.accessTier !== "verified_workspace") {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Activa primero tu cuenta institucional @etcandresbello.org para subir evidencias.",
      },
      { status: 403 }
    );
  }

  if (
    !["estudiante", "docente", "coordinador_mencion", "direccion"].includes(
      profile.primaryRole
    )
  ) {
    return NextResponse.json(
      {
        ok: false,
        message: "Tu perfil no tiene permisos para adjuntar evidencias en proyectos.",
      },
      { status: 403 }
    );
  }

  const rate = await enforceRateLimit({
    namespace: "pest_evidence_upload",
    clientKey: profile.internalUserId,
    limit: 15,
    windowMs: 10 * 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Has alcanzado el límite temporal de carga de evidencias. Intenta nuevamente en unos minutos.",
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

  const projectIdRaw = formData.get("projectId");
  const projectIdCheck = z.string().uuid().safeParse(projectIdRaw);
  if (!projectIdCheck.success) {
    return NextResponse.json(
      { ok: false, message: "Identificador de proyecto inválido." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, message: "Adjunta una fotografía de evidencia válida." },
      { status: 400 }
    );
  }

  if (file.type !== "image/webp") {
    return NextResponse.json(
      {
        ok: false,
        message: "La fotografía de evidencia debe enviarse optimizada en formato WebP.",
      },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_PEST_EVIDENCE_BYTES) {
    return NextResponse.json(
      {
        ok: false,
        message: "La fotografía no puede superar los 512 KB.",
      },
      { status: 400 }
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!isValidWebpBuffer(bytes)) {
    return NextResponse.json(
      {
        ok: false,
        message: "El archivo no corresponde a una imagen WebP válida.",
      },
      { status: 400 }
    );
  }

  try {
    const canUpload = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        querySingleRow<{ id: string }>(
          client,
          `SELECT sp.id
             FROM public.socioproductive_projects sp
            WHERE sp.id = $1::uuid
              AND sp.deleted_at IS NULL
              AND (
                (SELECT siga_internal.is_pest_member(sp.id))
                OR (SELECT siga_internal.is_pest_tutor(sp.id))
                OR (SELECT siga_internal.is_coord_of_mencion(sp.mencion_id))
                OR (SELECT siga_internal.has_any_role(ARRAY['direccion']))
              )
            LIMIT 1`,
          [projectIdCheck.data]
        )
    );

    if (!canUpload) {
      return NextResponse.json(
        {
          ok: false,
          message: "No tienes acceso para adjuntar evidencias en este proyecto.",
        },
        { status: 403 }
      );
    }
  } catch {
    return NextResponse.json(
      {
        ok: false,
        message: "No se pudo validar el acceso al proyecto en este momento.",
      },
      { status: 500 }
    );
  }

  const evidenceId = crypto.randomUUID();
  const uploadResult = await uploadPestEvidenceToNeonStorage({
    projectId: projectIdCheck.data,
    evidenceId,
    bytes,
    contentType: "image/webp",
  });

  if (!uploadResult.ok) {
    return NextResponse.json(
      { ok: false, message: uploadResult.message },
      { status: 503 }
    );
  }

  return NextResponse.json({
    ok: true,
    storageKey: uploadResult.storageKey,
  });
}

/**
 * Entrega de forma privada una fotografía `.webp` de evidencia PEST previa
 * verificación de lectura bajo RLS en PostgreSQL.
 */
export async function GET(request: Request): Promise<NextResponse> {
  if (!isAuthConfigured() || !isNeonDatabaseConfigured()) {
    return NextResponse.json(
      { ok: false, message: "El servicio no está disponible temporalmente." },
      { status: 503 }
    );
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok || resolved.profile.accessTier !== "verified_workspace") {
    return NextResponse.json(
      { ok: false, message: "Tu sesión institucional expiró o no está verificada." },
      { status: 401 }
    );
  }

  const { profile } = resolved;
  const { searchParams } = new URL(request.url);
  const projectIdParam = searchParams.get("projectId") ?? "";
  const keyParam = searchParams.get("key") ?? "";

  const projectIdCheck = z.string().uuid().safeParse(projectIdParam);
  if (!projectIdCheck.success || !PEST_EVIDENCE_KEY_REGEX.test(keyParam)) {
    return NextResponse.json(
      { ok: false, message: "Parámetros de evidencia inválidos." },
      { status: 400 }
    );
  }

  try {
    const row = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        querySingleRow<{ evidence_storage_key: string | null }>(
          client,
          `SELECT pl.evidence_storage_key
             FROM public.socioproductive_project_logs pl
            WHERE pl.project_id = $1::uuid
              AND pl.evidence_storage_key = $2
              AND pl.deleted_at IS NULL
            LIMIT 1`,
          [projectIdCheck.data, keyParam]
        )
    );

    if (!row?.evidence_storage_key) {
      return NextResponse.json(
        {
          ok: false,
          message: "No se encontró la evidencia solicitada o no tienes acceso.",
        },
        { status: 404 }
      );
    }

    const downloadResult = await downloadPestEvidenceFromNeonStorage(
      row.evidence_storage_key
    );
    if (!downloadResult.ok) {
      return NextResponse.json(
        { ok: false, message: downloadResult.message },
        { status: downloadResult.status }
      );
    }

    return new NextResponse(new Uint8Array(downloadResult.bytes), {
      status: 200,
      headers: {
        "Content-Type": downloadResult.contentType || "image/webp",
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        message: "No se pudo consultar la evidencia fotográfica en este momento.",
      },
      { status: 500 }
    );
  }
}
