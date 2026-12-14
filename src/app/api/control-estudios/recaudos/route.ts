import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import {
  DOSSIER_DOCUMENT_TYPES,
  DOSSIER_FILE_KEY_REGEX,
  MAX_DOSSIER_FILE_BYTES,
  deleteStudentDossierFileFromNeonStorage,
  downloadStudentDossierFileFromNeonStorage,
  uploadStudentDossierFileToNeonStorage,
} from "@/lib/storage/neon-storage";

const uploadMetaSchema = z.object({
  studentUserId: z.string().uuid("Estudiante inválido."),
  documentType: z.enum(DOSSIER_DOCUMENT_TYPES),
});

const uuidSchema = z.string().uuid("Identificador inválido.");

export async function GET(request: Request) {
  const ctx = await resolveDashboardUserContextOrNull();
  if (!ctx.ok) {
    return NextResponse.json(
      { error: "Sesión institucional requerida." },
      { status: 401 }
    );
  }
  if (
    ctx.profile.accessTier !== "verified_workspace" &&
    ctx.profile.primaryRole !== "estudiante"
  ) {
    return NextResponse.json({ error: "Acceso restringido." }, { status: 403 });
  }

  if (!isNeonDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Servicio de datos no disponible." },
      { status: 503 }
    );
  }

  const url = new URL(request.url);
  const docIdParam = url.searchParams.get("docId");
  const parsedId = uuidSchema.safeParse(docIdParam);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Identificador de recaudo inválido." },
      { status: 400 }
    );
  }

  const row = await withUserDb(
    { authUserId: ctx.profile.authUserId, email: ctx.profile.authEmail },
    (client) =>
      querySingleRow<{
        id: string;
        student_user_id: string;
        document_type: string;
        storage_path: string;
      }>(
        client,
        `SELECT id, student_user_id, document_type, storage_path
           FROM public.student_dossier_documents
          WHERE id = $1::uuid
          LIMIT 1`,
        [parsedId.data]
      )
  );

  if (!row) {
    return NextResponse.json(
      { error: "El recaudo solicitado no existe o no tienes acceso." },
      { status: 404 }
    );
  }

  if (!DOSSIER_FILE_KEY_REGEX.test(row.storage_path)) {
    return NextResponse.json(
      {
        error:
          "Este recaudo fue verificado físicamente en taquilla y no posee archivo adjunto.",
      },
      { status: 404 }
    );
  }

  const downloaded = await downloadStudentDossierFileFromNeonStorage(
    row.storage_path
  );
  if (!downloaded.ok) {
    return NextResponse.json(
      { error: downloaded.message },
      { status: downloaded.status }
    );
  }

  const ext = row.storage_path.split(".").pop() ?? "bin";
  return new NextResponse(new Uint8Array(downloaded.bytes), {
    status: 200,
    headers: {
      "Content-Type": downloaded.contentType,
      "Content-Disposition": `inline; filename="recaudo-${row.document_type}.${ext}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}

export async function POST(request: Request) {
  const ctx = await resolveDashboardUserContextOrNull();
  if (!ctx.ok) {
    return NextResponse.json(
      { error: "Sesión institucional requerida." },
      { status: 401 }
    );
  }

  const auth = assertAuthorizedRole(
    ctx.profile,
    ["control_estudios", "direccion"],
    { requireVerifiedWorkspace: true }
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: 403 });
  }

  if (!isNeonDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Servicio de datos no disponible." },
      { status: 503 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Solicitud multipart inválida." },
      { status: 400 }
    );
  }

  const parsedMeta = uploadMetaSchema.safeParse({
    studentUserId: formData.get("studentUserId"),
    documentType: formData.get("documentType"),
  });
  if (!parsedMeta.success) {
    return NextResponse.json(
      {
        error:
          parsedMeta.error.issues[0]?.message ??
          "Datos de recaudo inválidos.",
      },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Adjunta un archivo JPG, PNG, WebP o PDF." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_DOSSIER_FILE_BYTES) {
    return NextResponse.json(
      { error: "El archivo debe pesar máximo 5 MB." },
      { status: 400 }
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const uploaded = await uploadStudentDossierFileToNeonStorage({
    studentUserId: parsedMeta.data.studentUserId,
    documentType: parsedMeta.data.documentType,
    fileUuid: randomUUID(),
    bytes,
  });

  if (!uploaded.ok) {
    return NextResponse.json({ error: uploaded.message }, { status: 400 });
  }

  try {
    const rpcRes = await withUserDb(
      { authUserId: ctx.profile.authUserId, email: ctx.profile.authEmail },
      (client) =>
        callNeonRpcScalar<{
          documentId: string;
          storagePath: string;
          previousStoragePath: string | null;
          verifiedCoreCount: number;
        }>(client, "siga_gestionar_recaudo_estudiante", {
          p_student_user_id: parsedMeta.data.studentUserId,
          p_document_type: parsedMeta.data.documentType,
          p_storage_path: uploaded.storageKey,
          p_verified: true,
          p_delete: false,
        })
    );

    if (
      rpcRes?.previousStoragePath &&
      rpcRes.previousStoragePath !== uploaded.storageKey
    ) {
      await deleteStudentDossierFileFromNeonStorage(rpcRes.previousStoragePath);
    }

    revalidatePath("/control-estudios/gestion");
    revalidatePath("/control-estudios/inscripciones");
    revalidatePath("/estudiante");
    revalidatePath("/estudiante/tramites");

    return NextResponse.json({
      ok: true,
      documentId: rpcRes?.documentId ?? null,
      storagePath: uploaded.storageKey,
      verifiedCoreCount: rpcRes?.verifiedCoreCount ?? 0,
    });
  } catch {
    await deleteStudentDossierFileFromNeonStorage(uploaded.storageKey);
    return NextResponse.json(
      { error: "No fue posible registrar el recaudo en el expediente." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const ctx = await resolveDashboardUserContextOrNull();
  if (!ctx.ok) {
    return NextResponse.json(
      { error: "Sesión institucional requerida." },
      { status: 401 }
    );
  }

  const auth = assertAuthorizedRole(
    ctx.profile,
    ["control_estudios", "direccion"],
    { requireVerifiedWorkspace: true }
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: 403 });
  }

  const url = new URL(request.url);
  const parsedId = uuidSchema.safeParse(url.searchParams.get("docId"));
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Identificador de recaudo inválido." },
      { status: 400 }
    );
  }

  try {
    const deletedRow = await withUserDb(
      { authUserId: ctx.profile.authUserId, email: ctx.profile.authEmail },
      (client) =>
        querySingleRow<{ storage_path: string }>(
          client,
          `DELETE FROM public.student_dossier_documents
            WHERE id = $1::uuid
           RETURNING storage_path`,
          [parsedId.data]
        )
    );

    if (!deletedRow) {
      return NextResponse.json(
        { error: "El recaudo indicado ya no existe." },
        { status: 404 }
      );
    }

    await deleteStudentDossierFileFromNeonStorage(deletedRow.storage_path);
    revalidatePath("/control-estudios/gestion");
    revalidatePath("/control-estudios/inscripciones");

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "No fue posible eliminar el recaudo." },
      { status: 500 }
    );
  }
}
