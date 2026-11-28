import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { getServerAuthSession, isAuthConfigured } from "@/lib/auth/server";
import {
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import {
  downloadTramiteReceiptFromNeonStorage,
  uploadTramiteReceiptToNeonStorage,
} from "@/lib/storage/neon-storage";
import { MAX_TRAMITE_RECEIPT_BYTES } from "@/lib/validators/tramites-aranceles";

export const runtime = "nodejs";

function isValidWebpBuffer(bytes: Buffer): boolean {
  if (bytes.length < 12) return false;
  const riff = bytes.subarray(0, 4).toString("ascii");
  const webp = bytes.subarray(8, 12).toString("ascii");
  return riff === "RIFF" && webp === "WEBP";
}

/**
 * Sube una captura privada (.webp <= 512 KB) de comprobante de Pago Móvil o
 * Transferencia al bucket privado `uploads` para asociarla a una solicitud.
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
            : "Necesitas una cuenta estudiantil institucional activa para adjuntar comprobantes de pago.",
      },
      { status: resolved.reason === "no_session" ? 401 : 403 }
    );
  }

  const { profile } = resolved;
  if (profile.primaryRole !== "estudiante") {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Necesitas una cuenta estudiantil institucional activa para adjuntar comprobantes de pago.",
      },
      { status: 403 }
    );
  }

  if (profile.accessTier !== "verified_workspace") {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Activa primero tu cuenta institucional @etcandresbello.org para adjuntar comprobantes de pago.",
      },
      { status: 403 }
    );
  }

  const rate = await enforceRateLimit({
    namespace: "tramite_receipt_upload",
    clientKey: profile.internalUserId,
    limit: 10,
    windowMs: 10 * 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Has alcanzado el límite temporal de carga de comprobantes. Intenta nuevamente en unos minutos.",
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Formato de archivo inválido." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, message: "Adjunta una captura de comprobante válida." },
      { status: 400 }
    );
  }

  if (file.type !== "image/webp") {
    return NextResponse.json(
      {
        ok: false,
        message: "El comprobante optimizado debe enviarse en formato WebP.",
      },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_TRAMITE_RECEIPT_BYTES) {
    return NextResponse.json(
      {
        ok: false,
        message: "El comprobante no puede superar los 512 KB.",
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

  const receiptId = crypto.randomUUID();
  const uploadResult = await uploadTramiteReceiptToNeonStorage({
    internalUserId: profile.internalUserId,
    receiptId,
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
    receiptKey: uploadResult.receiptKey,
  });
}

/**
 * Entrega de forma privada la captura del comprobante de pago de una solicitud.
 * La consulta SQL se ejecuta bajo RLS del actor autenticado (solo el estudiante
 * propietario, Control de Estudios o Dirección tienen visibilidad).
 */
export async function GET(request: Request): Promise<NextResponse> {
  if (!isAuthConfigured() || !isNeonDatabaseConfigured()) {
    return NextResponse.json(
      { ok: false, message: "El servicio no está disponible temporalmente." },
      { status: 503 }
    );
  }

  const session = await getServerAuthSession();
  if (!session) {
    return NextResponse.json(
      { ok: false, message: "Tu sesión institucional expiró." },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const requestIdParam = searchParams.get("requestId") ?? "";
  const idCheck = z.string().uuid().safeParse(requestIdParam);
  if (!idCheck.success) {
    return NextResponse.json(
      { ok: false, message: "Identificador de solicitud inválido." },
      { status: 400 }
    );
  }

  try {
    const row = await withUserDb(
      { authUserId: session.authUserId, email: session.email },
      (client) =>
        querySingleRow<{ payment_receipt_key: string | null }>(
          client,
          `SELECT sr.payment_receipt_key
             FROM public.student_requests sr
            WHERE sr.id = $1::uuid
            LIMIT 1`,
          [idCheck.data]
        )
    );

    if (!row || !row.payment_receipt_key) {
      return NextResponse.json(
        {
          ok: false,
          message: "No se encontró un comprobante disponible para esta solicitud.",
        },
        { status: 404 }
      );
    }

    const downloadResult = await downloadTramiteReceiptFromNeonStorage(
      row.payment_receipt_key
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
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        message: "No se pudo consultar el comprobante en este momento.",
      },
      { status: 500 }
    );
  }
}
