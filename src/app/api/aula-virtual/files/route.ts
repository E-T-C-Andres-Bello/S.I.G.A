import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import { isAuthConfigured } from "@/lib/auth/server";
import { isNeonDatabaseConfigured, querySingleRow, withUserDb } from "@/lib/db/neon";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import {
  detectSafeLmsFileMime,
  downloadLmsMaterialFileFromNeonStorage,
  downloadLmsSubmissionFileFromNeonStorage,
  LMS_BANNER_MAX_BYTES,
  LMS_FILE_MAX_BYTES,
  uploadLmsBannerToNeonStorage,
  uploadLmsMaterialFileToNeonStorage,
  uploadLmsSubmissionFileToNeonStorage,
} from "@/lib/storage/neon-storage";

export const runtime = "nodejs";

const STAFF_ROLES = [
  "docente",
  "coordinador_mencion",
  "subdirector_academico",
  "subdirector_tecnico",
  "direccion",
] as const;

const DOWNLOAD_ALLOWED_ROLES = [
  "estudiante",
  "docente",
  "coordinador_mencion",
  "coordinador_formacion_cientifica",
  "coordinador_formacion_general",
  "control_estudios",
  "subdirector_academico",
  "subdirector_tecnico",
  "direccion",
] as const;

function sanitizeDownloadFilename(raw: string, fallbackExt: string): string {
  const cleaned = raw
    .replace(/[\r\n"\\/:*?<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const base = cleaned.length >= 2 ? cleaned : `archivo.${fallbackExt}`;
  return base.slice(0, 160);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isAuthConfigured() || !isNeonDatabaseConfigured()) {
    return NextResponse.json(
      { ok: false, message: "El servicio de archivos no está disponible temporalmente." },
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
  const rate = await enforceRateLimit({
    namespace: "aula_virtual_files_upload",
    clientKey: profile.internalUserId,
    limit: 25,
    windowMs: 10 * 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Has subido varios archivos seguidos. Espera unos minutos antes de continuar.",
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

  const scopeCheck = z
    .enum(["banner", "material", "submission"])
    .safeParse(formData.get("scope"));
  const file = formData.get("file");

  if (!scopeCheck.success || !(file instanceof File)) {
    return NextResponse.json(
      { ok: false, message: "Selecciona un archivo válido para subir." },
      { status: 400 }
    );
  }

  const scope = scopeCheck.data;
  const maxBytes = scope === "banner" ? LMS_BANNER_MAX_BYTES : LMS_FILE_MAX_BYTES;
  if (file.size <= 0 || file.size > maxBytes) {
    return NextResponse.json(
      {
        ok: false,
        message:
          scope === "banner"
            ? "La imagen de portada no debe superar los 3 MB."
            : "El archivo no debe superar los 10 MB.",
      },
      { status: 400 }
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const detected = detectSafeLmsFileMime(bytes, file.name);
  if (!detected) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Tipo de archivo no permitido. Usa PDF, imagen (PNG, JPG, WebP) o documento Office (.docx, .pptx, .xlsx).",
      },
      { status: 400 }
    );
  }

  if (scope === "banner" || scope === "material") {
    const staffCheck = assertAuthorizedRole(profile, [...STAFF_ROLES], {
      requireVerifiedWorkspace: true,
    });
    if (!staffCheck.ok) {
      return NextResponse.json(
        { ok: false, message: "Solo el personal docente autorizado puede subir archivos al curso." },
        { status: 403 }
      );
    }

    const courseIdCheck = z.string().uuid().safeParse(formData.get("courseId"));
    if (!courseIdCheck.success) {
      return NextResponse.json(
        { ok: false, message: "Guarda primero la configuración inicial del curso antes de subir archivos." },
        { status: 400 }
      );
    }

    const isTeacherOwn = profile.primaryRole === "docente";
    const canManage = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        querySingleRow<{ allowed: boolean }>(
          client,
          `SELECT (
             (SELECT siga_internal.can_manage_virtual_course($1::uuid))
             AND (
               NOT $2::boolean
               OR EXISTS (
                 SELECT 1
                   FROM public.virtual_courses vc
                   JOIN public.teacher_assignments ta ON ta.id = vc.teacher_assignment_id
                   JOIN public.school_years sy ON sy.id = ta.school_year_id AND sy.is_current = true
                  WHERE vc.id = $1::uuid
                    AND ta.teacher_user_id = $3::uuid
                    AND ta.is_active = true
               )
             )
           ) AS allowed`,
          [courseIdCheck.data, isTeacherOwn, profile.internalUserId]
        )
    );

    if (!canManage?.allowed) {
      return NextResponse.json(
        { ok: false, message: "No tienes permisos para modificar los archivos de este curso." },
        { status: 403 }
      );
    }

    if (scope === "banner") {
      if (!["png", "jpg", "webp"].includes(detected.ext)) {
        return NextResponse.json(
          { ok: false, message: "La portada debe ser una imagen PNG, JPG o WebP." },
          { status: 400 }
        );
      }
      const uploaded = await uploadLmsBannerToNeonStorage({
        courseId: courseIdCheck.data,
        bytes,
        contentType: detected.mime,
      });
      if (!uploaded.ok) {
        return NextResponse.json(
          { ok: false, message: uploaded.message },
          { status: 503 }
        );
      }
      return NextResponse.json({
        ok: true,
        publicUrl: uploaded.publicUrl,
        fileName: sanitizeDownloadFilename(file.name, detected.ext),
        mimeType: detected.mime,
        sizeBytes: file.size,
      });
    }

    const uploadedMat = await uploadLmsMaterialFileToNeonStorage({
      courseId: courseIdCheck.data,
      fileUuid: crypto.randomUUID(),
      originalName: file.name,
      bytes,
    });
    if (!uploadedMat.ok) {
      return NextResponse.json(
        { ok: false, message: uploadedMat.message },
        { status: 503 }
      );
    }
    return NextResponse.json({
      ok: true,
      storageKey: uploadedMat.storageKey,
      fileName: sanitizeDownloadFilename(file.name, uploadedMat.ext),
      mimeType: uploadedMat.mime,
      sizeBytes: file.size,
    });
  }

  // scope === "submission"
  const studentCheck = assertAuthorizedRole(profile, ["estudiante"], {
    requireVerifiedWorkspace: true,
  });
  if (!studentCheck.ok) {
    return NextResponse.json(
      { ok: false, message: "Requiere matrícula estudiantil verificada para adjuntar entregas." },
      { status: 403 }
    );
  }

  const assignmentIdCheck = z
    .string()
    .uuid()
    .safeParse(formData.get("assignmentId"));
  if (!assignmentIdCheck.success) {
    return NextResponse.json(
      { ok: false, message: "Identificador de actividad inválido." },
      { status: 400 }
    );
  }

  const enrCheck = await withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    (client) =>
      querySingleRow<{
        enrollment_id: string;
        due_at: string | null;
        allow_late: boolean;
      }>(
        client,
        `SELECT e.id AS enrollment_id,
                a.due_at,
                a.allow_late
           FROM public.assignments a
           JOIN public.course_modules cm ON cm.id = a.course_module_id
           JOIN public.virtual_courses vc ON vc.id = cm.virtual_course_id
           JOIN public.teacher_assignments ta ON ta.id = vc.teacher_assignment_id
           JOIN public.enrollments e
             ON e.section_id = ta.section_id
            AND e.school_year_id = ta.school_year_id
          WHERE a.id = $1::uuid
            AND vc.is_published = true
            AND cm.is_visible = true
            AND a.is_visible = true
            AND e.student_user_id = $2::uuid
            AND e.deleted_at IS NULL
          LIMIT 1`,
        [assignmentIdCheck.data, profile.internalUserId]
      )
  );

  if (!enrCheck) {
    return NextResponse.json(
      { ok: false, message: "No tienes acceso a esta actividad o aún no está disponible." },
      { status: 403 }
    );
  }

  if (
    enrCheck.due_at &&
    Date.now() > Date.parse(enrCheck.due_at) &&
    !enrCheck.allow_late
  ) {
    return NextResponse.json(
      { ok: false, message: "El plazo de entrega de esta actividad ya cerró." },
      { status: 400 }
    );
  }

  const uploadedSub = await uploadLmsSubmissionFileToNeonStorage({
    assignmentId: assignmentIdCheck.data,
    enrollmentId: enrCheck.enrollment_id,
    fileUuid: crypto.randomUUID(),
    originalName: file.name,
    bytes,
  });

  if (!uploadedSub.ok) {
    return NextResponse.json(
      { ok: false, message: uploadedSub.message },
      { status: 503 }
    );
  }

  return NextResponse.json({
    ok: true,
    storageKey: uploadedSub.storageKey,
    fileName: sanitizeDownloadFilename(file.name, detected.ext),
    mimeType: uploadedSub.mime,
    sizeBytes: file.size,
  });
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  if (!isAuthConfigured() || !isNeonDatabaseConfigured()) {
    return NextResponse.json(
      { ok: false, message: "El servicio de descarga no está disponible temporalmente." },
      { status: 503 }
    );
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return NextResponse.json(
      { ok: false, message: "Sesión institucional requerida." },
      { status: resolved.reason === "no_session" ? 401 : 403 }
    );
  }

  const roleCheck = assertAuthorizedRole(
    resolved.profile,
    [...DOWNLOAD_ALLOWED_ROLES],
    { requireVerifiedWorkspace: true }
  );
  if (!roleCheck.ok) {
    return NextResponse.json(
      { ok: false, message: "No tienes autorización para descargar archivos del Aula Virtual." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const scopeCheck = z
    .enum(["material", "submission"])
    .safeParse(searchParams.get("scope"));
  const idCheck = z.string().uuid().safeParse(searchParams.get("id"));

  if (!scopeCheck.success || !idCheck.success) {
    return NextResponse.json(
      { ok: false, message: "Solicitud de archivo inválida." },
      { status: 400 }
    );
  }

  const { profile } = resolved;
  const isTeacherOwn = profile.primaryRole === "docente";

  if (scopeCheck.data === "material") {
    const row = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        querySingleRow<{
          file_storage_key: string | null;
          file_name: string | null;
          file_mime_type: string | null;
          title: string;
        }>(
          client,
          `SELECT m.file_storage_key, m.file_name, m.file_mime_type, m.title
             FROM public.course_materials m
             JOIN public.course_modules cm ON cm.id = m.course_module_id
             JOIN public.virtual_courses vc ON vc.id = cm.virtual_course_id
             JOIN public.teacher_assignments ta ON ta.id = vc.teacher_assignment_id
             JOIN public.school_years sy ON sy.id = ta.school_year_id
            WHERE m.id = $1::uuid
              AND (
                NOT $2::boolean
                OR (
                  ta.teacher_user_id = $3::uuid
                  AND ta.is_active = true
                  AND sy.is_current = true
                )
              )
            LIMIT 1`,
          [idCheck.data, isTeacherOwn, profile.internalUserId]
        )
    );

    if (!row?.file_storage_key) {
      return NextResponse.json(
        { ok: false, message: "El recurso solicitado no existe o no tiene permiso de acceso." },
        { status: 404 }
      );
    }

    const downloaded = await downloadLmsMaterialFileFromNeonStorage(
      row.file_storage_key
    );
    if (!downloaded.ok) {
      return NextResponse.json(
        { ok: false, message: downloaded.message },
        { status: downloaded.status }
      );
    }

    const ext = row.file_storage_key.split(".").pop() ?? "pdf";
    const filename = sanitizeDownloadFilename(row.file_name ?? row.title, ext);
    const isInline =
      downloaded.contentType === "application/pdf" ||
      downloaded.contentType.startsWith("image/");

    return new NextResponse(new Uint8Array(downloaded.bytes), {
      status: 200,
      headers: {
        "Content-Type": row.file_mime_type || downloaded.contentType,
        "Content-Disposition": `${isInline ? "inline" : "attachment"}; filename="${filename}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  }

  // scope === "submission"
  const subRow = await withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    (client) =>
      querySingleRow<{
        file_storage_key: string | null;
        file_name: string | null;
        file_mime_type: string | null;
      }>(
        client,
        `SELECT s.file_storage_key, s.file_name, s.file_mime_type
           FROM public.assignment_submissions s
           JOIN public.assignments a ON a.id = s.assignment_id
           JOIN public.course_modules cm ON cm.id = a.course_module_id
           JOIN public.virtual_courses vc ON vc.id = cm.virtual_course_id
           JOIN public.teacher_assignments ta ON ta.id = vc.teacher_assignment_id
           JOIN public.school_years sy ON sy.id = ta.school_year_id
          WHERE s.id = $1::uuid
            AND (
              NOT $2::boolean
              OR (
                ta.teacher_user_id = $3::uuid
                AND ta.is_active = true
                AND sy.is_current = true
              )
            )
          LIMIT 1`,
        [idCheck.data, isTeacherOwn, profile.internalUserId]
      )
  );

  if (!subRow?.file_storage_key) {
    return NextResponse.json(
      { ok: false, message: "El archivo de entrega no existe o no tienes acceso autorizado." },
      { status: 404 }
    );
  }

  const downloaded = await downloadLmsSubmissionFileFromNeonStorage(
    subRow.file_storage_key
  );
  if (!downloaded.ok) {
    return NextResponse.json(
      { ok: false, message: downloaded.message },
      { status: downloaded.status }
    );
  }

  const ext = subRow.file_storage_key.split(".").pop() ?? "pdf";
  const filename = sanitizeDownloadFilename(subRow.file_name ?? "entrega", ext);
  const isInline =
    downloaded.contentType === "application/pdf" ||
    downloaded.contentType.startsWith("image/");

  return new NextResponse(new Uint8Array(downloaded.bytes), {
    status: 200,
    headers: {
      "Content-Type": subRow.file_mime_type || downloaded.contentType,
      "Content-Disposition": `${isInline ? "inline" : "attachment"}; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
