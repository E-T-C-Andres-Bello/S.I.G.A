import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { isAuthConfigured } from "@/lib/auth/server";
import { callNeonRpcScalar, withUserDb } from "@/lib/db/neon";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import {
  deleteStudentAvatarFromNeonStorage,
  uploadStudentAvatarToNeonStorage,
} from "@/lib/storage/neon-storage";

export const runtime = "nodejs";

const MAX_AVATAR_BYTES = 512 * 1024;

function isValidWebpBuffer(bytes: Buffer): boolean {
  if (bytes.length < 12) return false;
  return (
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  );
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { ok: false, message: "El servicio no está disponible temporalmente." },
      { status: 503 }
    );
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return NextResponse.json(
      { ok: false, message: "Tu sesión institucional expiró o no se encuentra activa." },
      { status: resolved.reason === "no_session" ? 401 : 403 }
    );
  }
  const { profile } = resolved;
  if (profile.accessTier === "suspended") {
    return NextResponse.json(
      { ok: false, message: "Tu cuenta institucional se encuentra suspendida." },
      { status: 403 }
    );
  }

  const rate = await enforceRateLimit({
    namespace: "student_avatar_upload",
    clientKey: profile.internalUserId,
    limit: 10,
    windowMs: 10 * 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, message: "Demasiados intentos de cambio de foto. Espera unos minutos." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Formato de imagen inválido." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, message: "Debes adjuntar una fotografía en formato WebP." },
      { status: 400 }
    );
  }

  if (file.type !== "image/webp") {
    return NextResponse.json(
      { ok: false, message: "La fotografía optimizada debe estar en formato WebP." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_AVATAR_BYTES) {
    return NextResponse.json(
      { ok: false, message: "La fotografía no puede superar los 512 KB." },
      { status: 400 }
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!isValidWebpBuffer(bytes)) {
    return NextResponse.json(
      { ok: false, message: "El archivo no corresponde a una imagen WebP válida." },
      { status: 400 }
    );
  }

  const uploadResult = await uploadStudentAvatarToNeonStorage({
    authUserId: profile.authUserId,
    bytes,
    contentType: "image/webp",
  });

  if (!uploadResult.ok) {
    return NextResponse.json(
      { ok: false, message: uploadResult.message },
      { status: 503 }
    );
  }

  try {
    await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_actualizar_avatar_estudiante", {
          p_avatar_webp_url: uploadResult.publicUrl,
        })
    );

    revalidatePath("/estudiante/perfil");
    revalidatePath("/estudiante/carnet");
    revalidatePath("/estudiante");

    return NextResponse.json({
      ok: true,
      avatarWebpUrl: uploadResult.publicUrl,
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        message: "No se pudo registrar la nueva fotografía en tu ficha escolar.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(): Promise<NextResponse> {
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { ok: false, message: "El servicio no está disponible temporalmente." },
      { status: 503 }
    );
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return NextResponse.json(
      { ok: false, message: "Tu sesión institucional expiró o no se encuentra activa." },
      { status: resolved.reason === "no_session" ? 401 : 403 }
    );
  }
  const { profile } = resolved;
  if (profile.accessTier === "suspended") {
    return NextResponse.json(
      { ok: false, message: "Tu cuenta institucional se encuentra suspendida." },
      { status: 403 }
    );
  }

  try {
    await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_actualizar_avatar_estudiante", {
          p_avatar_webp_url: null,
        })
    );

    await deleteStudentAvatarFromNeonStorage(profile.authUserId);

    revalidatePath("/estudiante/perfil");
    revalidatePath("/estudiante/carnet");
    revalidatePath("/estudiante");

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        message: "No se pudo retirar la fotografía de perfil en este momento.",
      },
      { status: 500 }
    );
  }
}
