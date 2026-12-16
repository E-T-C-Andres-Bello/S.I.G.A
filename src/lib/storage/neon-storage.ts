import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";
import { INTERNSHIP_REPORT_KEY_REGEX } from "@/lib/validators/pasantias";
import {
  PEST_EVIDENCE_KEY_REGEX,
  PEST_REPORT_KEY_REGEX,
} from "@/lib/validators/proyectos";
import { TRAMITE_RECEIPT_KEY_REGEX } from "@/lib/validators/tramites-aranceles";

if (typeof window !== "undefined") {
  throw new Error("neon-storage.ts solo puede ejecutarse en el servidor.");
}

export interface NeonStorageConfig {
  endpoint: string;
  region: string;
  bucket: string;
  publicBaseUrl: string;
}

export function getNeonStorageConfig(
  bucketOverride?: string
): NeonStorageConfig | null {
  const endpoint =
    process.env.AWS_ENDPOINT_URL_S3?.trim() ||
    process.env.NEON_STORAGE_ENDPOINT?.trim();
  const accessKeyId =
    process.env.AWS_ACCESS_KEY_ID?.trim() ||
    process.env.NEON_STORAGE_ACCESS_KEY_ID?.trim();
  const secretAccessKey =
    process.env.AWS_SECRET_ACCESS_KEY?.trim() ||
    process.env.NEON_STORAGE_SECRET_ACCESS_KEY?.trim();
  const region =
    process.env.AWS_REGION?.trim() ||
    process.env.NEON_STORAGE_REGION?.trim() ||
    "us-east-2";
  const bucket =
    bucketOverride ||
    process.env.NEON_STORAGE_BUCKET?.trim() ||
    "student-avatars";

  if (!endpoint || !accessKeyId || !secretAccessKey) {
    return null;
  }

  const publicBaseUrl = (
    process.env.NEON_STORAGE_PUBLIC_BASE_URL?.trim() ||
    `${endpoint.replace(/\/+$/, "")}/${bucket}`
  ).replace(/\/+$/, "");

  return {
    endpoint: endpoint.replace(/\/+$/, ""),
    region,
    bucket,
    publicBaseUrl,
  };
}

/**
 * Crea un cliente Files SDK conectado al bucket de Neon Object Storage indicado
 * (`uploads`, `assets`, `student-avatars` o `school-announcements`).
 */
export function createNeonBucketFiles(
  bucket: "uploads" | "assets" | "student-avatars" | "school-announcements"
): Files {
  return new Files({
    adapter: neon({ bucket }),
  });
}

/**
 * Sube una fotografía de perfil `.webp` al bucket `student-avatars` (public_read)
 * de Neon Object Storage bajo la ruta `<authUserId>/avatar.webp`.
 */
export async function uploadStudentAvatarToNeonStorage(params: {
  authUserId: string;
  bytes: Buffer;
  contentType: string;
}): Promise<{ ok: true; publicUrl: string } | { ok: false; message: string }> {
  const config = getNeonStorageConfig("student-avatars");
  if (!config) {
    return {
      ok: false,
      message:
        "El servicio de almacenamiento de fotografías aún no está habilitado en este entorno.",
    };
  }

  const key = `${params.authUserId}/avatar.webp`;
  const files = createNeonBucketFiles("student-avatars");

  try {
    await files.upload(key, params.bytes, {
      contentType: params.contentType,
    });

    const versionedUrl = `${config.publicBaseUrl}/${key}?v=${Date.now()}`;
    return { ok: true, publicUrl: versionedUrl };
  } catch (error) {
    console.error("[neon-storage] Error subiendo avatar:", error);
    return {
      ok: false,
      message: "No se pudo guardar la fotografía de perfil en este momento.",
    };
  }
}

/**
 * Elimina la fotografía de perfil del usuario en Neon Object Storage.
 */
export async function deleteStudentAvatarFromNeonStorage(
  authUserId: string
): Promise<void> {
  const config = getNeonStorageConfig("student-avatars");
  if (!config) return;

  const files = createNeonBucketFiles("student-avatars");
  try {
    await files.delete(`${authUserId}/avatar.webp`);
  } catch {
    // Si el objeto ya no existe, continuar limpiamente
  }
}

/**
 * Sube una portada `.webp` para un anuncio de La Cartelera Bellista al bucket
 * público `school-announcements` en Neon Object Storage.
 */
export async function uploadAnnouncementCoverToNeonStorage(params: {
  objectKey: string;
  bytes: Buffer;
  contentType: string;
}): Promise<{ ok: true; publicUrl: string } | { ok: false; message: string }> {
  const config = getNeonStorageConfig("school-announcements");
  if (!config) {
    return {
      ok: false,
      message:
        "El servicio de almacenamiento de imágenes no está disponible en este entorno. Puedes publicar el anuncio igualmente sin portada.",
    };
  }

  const key = `covers/${params.objectKey}.webp`;
  const files = createNeonBucketFiles("school-announcements");

  try {
    await files.upload(key, params.bytes, {
      contentType: params.contentType,
    });

    const versionedUrl = `${config.publicBaseUrl}/${key}?v=${Date.now()}`;
    return { ok: true, publicUrl: versionedUrl };
  } catch (error) {
    console.error("[neon-storage] Error subiendo portada de cartelera:", error);
    return {
      ok: false,
      message: "No se pudo guardar la imagen de portada en este momento.",
    };
  }
}

/**
 * Sube una captura privada `.webp` de comprobante de pago al bucket privado
 * `uploads` de Neon Object Storage bajo `tramites-receipts/<internalUserId>/<receiptId>.webp`.
 */
export async function uploadTramiteReceiptToNeonStorage(params: {
  internalUserId: string;
  receiptId: string;
  bytes: Buffer;
  contentType: string;
}): Promise<{ ok: true; receiptKey: string } | { ok: false; message: string }> {
  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      message:
        "El servicio de carga de comprobantes no está habilitado en este entorno. Puedes enviar tu solicitud indicando el banco, referencia y fecha de pago.",
    };
  }

  const key = `tramites-receipts/${params.internalUserId}/${params.receiptId}.webp`;
  if (!TRAMITE_RECEIPT_KEY_REGEX.test(key)) {
    return {
      ok: false,
      message: "No se pudo generar un identificador válido para el comprobante.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    await files.upload(key, params.bytes, {
      contentType: params.contentType,
    });
    return { ok: true, receiptKey: key };
  } catch (error) {
    console.error("[neon-storage] Error subiendo comprobante de trámite:", error);
    return {
      ok: false,
      message:
        "No se pudo guardar el comprobante en este momento. Puedes continuar registrando el número de referencia bancaria.",
    };
  }
}

/**
 * Descarga los bytes de un comprobante de pago privado desde el bucket `uploads`.
 * Debe invocarse únicamente después de verificar la autorización del usuario vía RLS.
 */
export async function downloadTramiteReceiptFromNeonStorage(
  receiptKey: string
): Promise<
  | { ok: true; bytes: Buffer; contentType: string }
  | { ok: false; status: number; message: string }
> {
  if (!TRAMITE_RECEIPT_KEY_REGEX.test(receiptKey)) {
    return {
      ok: false,
      status: 400,
      message: "Identificador de comprobante inválido.",
    };
  }

  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      status: 503,
      message: "El servicio de comprobantes no está disponible temporalmente.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    const stored = await files.download(receiptKey);
    const arrayBuffer = await stored.arrayBuffer();
    return {
      ok: true,
      bytes: Buffer.from(arrayBuffer),
      contentType: stored.contentType || "image/webp",
    };
  } catch (error) {
    console.error("[neon-storage] Error descargando comprobante:", error);
    return {
      ok: false,
      status: 404,
      message: "No se encontró el archivo del comprobante solicitado.",
    };
  }
}

/**
 * Sube un borrador PDF del Informe Final de Pasantías al bucket privado `uploads`.
 */
export async function uploadInternshipReportPdfToNeonStorage(params: {
  placementId: string;
  versionHint: number;
  fileUuid: string;
  bytes: Buffer;
}): Promise<{ ok: true; storageKey: string } | { ok: false; message: string }> {
  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      message:
        "El servicio de almacenamiento de informes aún no está habilitado en este entorno.",
    };
  }

  const key = `pasantias/${params.placementId}/v${params.versionHint}-${params.fileUuid}.pdf`;
  if (!INTERNSHIP_REPORT_KEY_REGEX.test(key)) {
    return {
      ok: false,
      message: "No se pudo generar un identificador válido para el informe PDF.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    await files.upload(key, params.bytes, {
      contentType: "application/pdf",
    });
    return { ok: true, storageKey: key };
  } catch (error) {
    console.error("[neon-storage] Error subiendo informe de pasantías:", error);
    return {
      ok: false,
      message: "No se pudo guardar el borrador PDF en este momento.",
    };
  }
}

/**
 * Descarga un borrador PDF privado del Informe Final de Pasantías desde `uploads`.
 * Debe invocarse únicamente después de validar autorización vía RLS.
 */
export async function downloadInternshipReportPdfFromNeonStorage(
  storageKey: string
): Promise<
  | { ok: true; bytes: Buffer; contentType: string }
  | { ok: false; status: number; message: string }
> {
  if (!INTERNSHIP_REPORT_KEY_REGEX.test(storageKey)) {
    return {
      ok: false,
      status: 400,
      message: "Identificador de documento inválido.",
    };
  }

  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      status: 503,
      message: "El servicio de descarga de informes no está disponible temporalmente.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    const stored = await files.download(storageKey);
    const arrayBuffer = await stored.arrayBuffer();
    return {
      ok: true,
      bytes: Buffer.from(arrayBuffer),
      contentType: stored.contentType || "application/pdf",
    };
  } catch (error) {
    console.error("[neon-storage] Error descargando informe de pasantías:", error);
    return {
      ok: false,
      status: 404,
      message: "No se encontró el archivo PDF del informe solicitado.",
    };
  }
}

/**
 * Sube una fotografía de evidencia `.webp` de Proyecto Socioproductivo (PEST)
 * al bucket privado `uploads` bajo `pest-evidence/<projectId>/<evidenceId>.webp`.
 */
export async function uploadPestEvidenceToNeonStorage(params: {
  projectId: string;
  evidenceId: string;
  bytes: Buffer;
  contentType: string;
}): Promise<{ ok: true; storageKey: string } | { ok: false; message: string }> {
  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      message:
        "El servicio de almacenamiento de evidencias no está habilitado en este entorno.",
    };
  }

  const key = `pest-evidence/${params.projectId}/${params.evidenceId}.webp`;
  if (!PEST_EVIDENCE_KEY_REGEX.test(key)) {
    return {
      ok: false,
      message: "No se pudo generar un identificador válido para la evidencia.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    await files.upload(key, params.bytes, {
      contentType: params.contentType,
    });
    return { ok: true, storageKey: key };
  } catch (error) {
    console.error("[neon-storage] Error subiendo evidencia PEST:", error);
    return {
      ok: false,
      message: "No se pudo guardar la fotografía de evidencia en este momento.",
    };
  }
}

/**
 * Descarga una fotografía privada `.webp` de evidencia PEST desde `uploads`.
 * Debe invocarse únicamente después de verificar autorización vía RLS.
 */
export async function downloadPestEvidenceFromNeonStorage(
  storageKey: string
): Promise<
  | { ok: true; bytes: Buffer; contentType: string }
  | { ok: false; status: number; message: string }
> {
  if (!PEST_EVIDENCE_KEY_REGEX.test(storageKey)) {
    return {
      ok: false,
      status: 400,
      message: "Identificador de evidencia inválido.",
    };
  }

  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      status: 503,
      message: "El servicio de evidencias no está disponible temporalmente.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    const stored = await files.download(storageKey);
    const arrayBuffer = await stored.arrayBuffer();
    return {
      ok: true,
      bytes: Buffer.from(arrayBuffer),
      contentType: stored.contentType || "image/webp",
    };
  } catch (error) {
    console.error("[neon-storage] Error descargando evidencia PEST:", error);
    return {
      ok: false,
      status: 404,
      message: "No se encontró la evidencia fotográfica solicitada.",
    };
  }
}

/**
 * Sube una versión PDF (Anteproyecto o Informe Final) de Proyecto Socioproductivo
 * al bucket privado `uploads` bajo `pest-reports/<projectId>/v<version>-<uuid>.pdf`.
 */
export async function uploadPestReportPdfToNeonStorage(params: {
  projectId: string;
  versionHint: number;
  fileUuid: string;
  bytes: Buffer;
}): Promise<{ ok: true; storageKey: string } | { ok: false; message: string }> {
  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      message:
        "El servicio de almacenamiento de entregas PDF aún no está habilitado en este entorno.",
    };
  }

  const key = `pest-reports/${params.projectId}/v${params.versionHint}-${params.fileUuid}.pdf`;
  if (!PEST_REPORT_KEY_REGEX.test(key)) {
    return {
      ok: false,
      message: "No se pudo generar un identificador válido para el informe PDF.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    await files.upload(key, params.bytes, {
      contentType: "application/pdf",
    });
    return { ok: true, storageKey: key };
  } catch (error) {
    console.error("[neon-storage] Error subiendo informe PDF PEST:", error);
    return {
      ok: false,
      message: "No se pudo guardar el archivo PDF del proyecto en este momento.",
    };
  }
}

/**
 * Descarga un archivo PDF privado (Anteproyecto / Informe Final) de PEST desde `uploads`.
 * Debe invocarse únicamente después de verificar permisos vía RLS.
 */
export async function downloadPestReportPdfFromNeonStorage(
  storageKey: string
): Promise<
  | { ok: true; bytes: Buffer; contentType: string }
  | { ok: false; status: number; message: string }
> {
  if (!PEST_REPORT_KEY_REGEX.test(storageKey)) {
    return {
      ok: false,
      status: 400,
      message: "Identificador de entrega PDF inválido.",
    };
  }

  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      status: 503,
      message: "El servicio de descarga de entregas PDF no está disponible temporalmente.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    const stored = await files.download(storageKey);
    const arrayBuffer = await stored.arrayBuffer();
    return {
      ok: true,
      bytes: Buffer.from(arrayBuffer),
      contentType: stored.contentType || "application/pdf",
    };
  } catch (error) {
    console.error("[neon-storage] Error descargando informe PDF PEST:", error);
    return {
      ok: false,
      status: 404,
      message: "No se encontró el documento PDF solicitado.",
    };
  }
}

export const DOSSIER_DOCUMENT_TYPES = [
  "cedula",
  "birth_certificate",
  "grade_certification",
  "photo",
  "medical_note",
  "other",
] as const;

export type DossierDocumentType = (typeof DOSSIER_DOCUMENT_TYPES)[number];

export const DOSSIER_FILE_KEY_REGEX =
  /^dossiers\/[0-9a-f-]{36}\/(cedula|birth_certificate|grade_certification|photo|medical_note|other)-[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/i;

export const MAX_DOSSIER_FILE_BYTES = 5 * 1024 * 1024;

export function detectSafeDossierMime(
  bytes: Buffer
): { ext: "jpg" | "png" | "webp" | "pdf"; mime: string } | null {
  if (bytes.length < 8 || bytes.length > MAX_DOSSIER_FILE_BYTES) {
    return null;
  }

  // PDF: %PDF
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return { ext: "pdf", mime: "application/pdf" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ext: "png", mime: "image/png" };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mime: "image/webp" };
  }

  return null;
}

export async function uploadStudentDossierFileToNeonStorage(params: {
  studentUserId: string;
  documentType: DossierDocumentType;
  fileUuid: string;
  bytes: Buffer;
}): Promise<{ ok: true; storageKey: string; mime: string } | { ok: false; message: string }> {
  const detected = detectSafeDossierMime(params.bytes);
  if (!detected) {
    return {
      ok: false,
      message:
        "Archivo no permitido. Sube únicamente PDF, JPG, PNG o WebP de hasta 5 MB.",
    };
  }

  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      message:
        "El servicio de almacenamiento de recaudos aún no está habilitado en este entorno.",
    };
  }

  const key = `dossiers/${params.studentUserId}/${params.documentType}-${params.fileUuid}.${detected.ext}`;
  if (!DOSSIER_FILE_KEY_REGEX.test(key)) {
    return {
      ok: false,
      message: "No se pudo generar una ruta segura para el recaudo.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    await files.upload(key, params.bytes, {
      contentType: detected.mime,
    });
    return { ok: true, storageKey: key, mime: detected.mime };
  } catch (error) {
    console.error("[neon-storage] Error subiendo recaudo estudiantil:", error);
    return {
      ok: false,
      message: "No se pudo guardar el archivo del recaudo en este momento.",
    };
  }
}

export async function downloadStudentDossierFileFromNeonStorage(
  storageKey: string
): Promise<
  | { ok: true; bytes: Buffer; contentType: string }
  | { ok: false; status: number; message: string }
> {
  if (!DOSSIER_FILE_KEY_REGEX.test(storageKey)) {
    return {
      ok: false,
      status: 400,
      message: "Identificador de recaudo inválido.",
    };
  }

  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      status: 503,
      message: "El servicio de descarga de recaudos no está disponible temporalmente.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    const stored = await files.download(storageKey);
    const arrayBuffer = await stored.arrayBuffer();
    const bytes = Buffer.from(arrayBuffer);
    const detected = detectSafeDossierMime(bytes);
    return {
      ok: true,
      bytes,
      contentType:
        detected?.mime || stored.contentType || "application/octet-stream",
    };
  } catch (error) {
    console.error("[neon-storage] Error descargando recaudo:", error);
    return {
      ok: false,
      status: 404,
      message: "No se encontró el archivo del recaudo solicitado.",
    };
  }
}

export async function deleteStudentDossierFileFromNeonStorage(
  storageKey: string
): Promise<void> {
  if (!DOSSIER_FILE_KEY_REGEX.test(storageKey)) return;
  const config = getNeonStorageConfig("uploads");
  if (!config) return;
  const files = createNeonBucketFiles("uploads");
  try {
    await files.delete(storageKey);
  } catch {
    // Limpieza best-effort en storage privado
  }
}

export const LMS_BANNER_MAX_BYTES = 3 * 1024 * 1024;
export const LMS_FILE_MAX_BYTES = 10 * 1024 * 1024;

export const LMS_MATERIAL_KEY_REGEX =
  /^lms-materials\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|png|jpg|webp|docx|pptx|xlsx)$/i;

export const LMS_SUBMISSION_KEY_REGEX =
  /^lms-submissions\/[0-9a-f-]{36}\/[0-9a-f-]{36}-[0-9a-f-]{36}\.(pdf|png|jpg|webp|docx|pptx|xlsx)$/i;

export type LmsSafeExt =
  | "pdf"
  | "png"
  | "jpg"
  | "webp"
  | "docx"
  | "pptx"
  | "xlsx";

const OFFICE_EXT_TO_MIME: Record<"docx" | "pptx" | "xlsx", string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export function detectSafeLmsFileMime(
  bytes: Buffer,
  declaredName?: string
): { ext: LmsSafeExt; mime: string } | null {
  if (bytes.length < 4 || bytes.length > LMS_FILE_MAX_BYTES) {
    return null;
  }

  // PDF: %PDF
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return { ext: "pdf", mime: "application/pdf" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ext: "png", mime: "image/png" };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mime: "image/webp" };
  }

  // Office Open XML (ZIP container PK 03 04)
  if (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  ) {
    const extMatch = (declaredName ?? "").toLowerCase().match(/\.(docx|pptx|xlsx)$/);
    const ext = extMatch?.[1] as "docx" | "pptx" | "xlsx" | undefined;
    if (ext) {
      return { ext, mime: OFFICE_EXT_TO_MIME[ext] };
    }
  }

  return null;
}

export async function uploadLmsBannerToNeonStorage(params: {
  courseId: string;
  bytes: Buffer;
  contentType: string;
}): Promise<{ ok: true; publicUrl: string } | { ok: false; message: string }> {
  const detected = detectSafeLmsFileMime(params.bytes);
  if (
    !detected ||
    !["png", "jpg", "webp"].includes(detected.ext) ||
    params.bytes.length > LMS_BANNER_MAX_BYTES
  ) {
    return {
      ok: false,
      message: "La portada debe ser una imagen PNG, JPG o WebP de hasta 3 MB.",
    };
  }

  const config = getNeonStorageConfig("school-announcements");
  if (!config) {
    return {
      ok: false,
      message:
        "El servicio de almacenamiento de imágenes no está habilitado en este entorno.",
    };
  }

  const key = `lms-banners/${params.courseId}.${detected.ext}`;
  const files = createNeonBucketFiles("school-announcements");
  try {
    await files.upload(key, params.bytes, {
      contentType: params.contentType || detected.mime,
    });
    return {
      ok: true,
      publicUrl: `${config.publicBaseUrl}/${key}?v=${Date.now()}`,
    };
  } catch (error) {
    console.error("[neon-storage] Error subiendo portada LMS:", error);
    return {
      ok: false,
      message: "No se pudo guardar la imagen de portada en este momento.",
    };
  }
}

export async function uploadLmsMaterialFileToNeonStorage(params: {
  courseId: string;
  fileUuid: string;
  originalName: string;
  bytes: Buffer;
}): Promise<
  | { ok: true; storageKey: string; mime: string; ext: LmsSafeExt }
  | { ok: false; message: string }
> {
  const detected = detectSafeLmsFileMime(params.bytes, params.originalName);
  if (!detected) {
    return {
      ok: false,
      message:
        "Formato no permitido. Sube PDF, PNG, JPG, WebP, Word (.docx), PowerPoint (.pptx) o Excel (.xlsx) de hasta 10 MB.",
    };
  }

  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      message:
        "El servicio de carga de archivos no está habilitado en este entorno. Puedes compartir el recurso mediante un enlace externo.",
    };
  }

  const key = `lms-materials/${params.courseId}/${params.fileUuid}.${detected.ext}`;
  if (!LMS_MATERIAL_KEY_REGEX.test(key)) {
    return {
      ok: false,
      message: "No se pudo generar un identificador válido para el archivo.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    await files.upload(key, params.bytes, { contentType: detected.mime });
    return { ok: true, storageKey: key, mime: detected.mime, ext: detected.ext };
  } catch (error) {
    console.error("[neon-storage] Error subiendo material LMS:", error);
    return {
      ok: false,
      message: "No se pudo guardar el archivo del material en este momento.",
    };
  }
}

export async function downloadLmsMaterialFileFromNeonStorage(
  storageKey: string
): Promise<
  | { ok: true; bytes: Buffer; contentType: string }
  | { ok: false; status: number; message: string }
> {
  if (!LMS_MATERIAL_KEY_REGEX.test(storageKey)) {
    return { ok: false, status: 400, message: "Identificador de recurso inválido." };
  }
  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      status: 503,
      message: "El servicio de descarga de archivos no está disponible temporalmente.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    const stored = await files.download(storageKey);
    const bytes = Buffer.from(await stored.arrayBuffer());
    const ext = storageKey.split(".").pop()?.toLowerCase() ?? "";
    const detected = detectSafeLmsFileMime(bytes, `file.${ext}`);
    return {
      ok: true,
      bytes,
      contentType:
        detected?.mime || stored.contentType || "application/octet-stream",
    };
  } catch (error) {
    console.error("[neon-storage] Error descargando material LMS:", error);
    return {
      ok: false,
      status: 404,
      message: "No se encontró el archivo solicitado.",
    };
  }
}

export async function deleteLmsMaterialFileFromNeonStorage(
  storageKey: string
): Promise<void> {
  if (!LMS_MATERIAL_KEY_REGEX.test(storageKey)) return;
  const config = getNeonStorageConfig("uploads");
  if (!config) return;
  const files = createNeonBucketFiles("uploads");
  try {
    await files.delete(storageKey);
  } catch {
    // Limpieza best-effort
  }
}

export async function uploadLmsSubmissionFileToNeonStorage(params: {
  assignmentId: string;
  enrollmentId: string;
  fileUuid: string;
  originalName: string;
  bytes: Buffer;
}): Promise<
  | { ok: true; storageKey: string; mime: string }
  | { ok: false; message: string }
> {
  const detected = detectSafeLmsFileMime(params.bytes, params.originalName);
  if (!detected) {
    return {
      ok: false,
      message:
        "Formato no permitido. Adjunta PDF, PNG, JPG, WebP, Word (.docx), PowerPoint (.pptx) o Excel (.xlsx) de hasta 10 MB.",
    };
  }

  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      message:
        "La carga directa de archivos no está habilitada en este entorno. Puedes entregar tu respuesta escrita o mediante un enlace.",
    };
  }

  const key = `lms-submissions/${params.assignmentId}/${params.enrollmentId}-${params.fileUuid}.${detected.ext}`;
  if (!LMS_SUBMISSION_KEY_REGEX.test(key)) {
    return {
      ok: false,
      message: "No se pudo generar un identificador válido para el archivo adjunto.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    await files.upload(key, params.bytes, { contentType: detected.mime });
    return { ok: true, storageKey: key, mime: detected.mime };
  } catch (error) {
    console.error("[neon-storage] Error subiendo entrega LMS:", error);
    return {
      ok: false,
      message: "No se pudo guardar el archivo adjunto en este momento.",
    };
  }
}

export async function downloadLmsSubmissionFileFromNeonStorage(
  storageKey: string
): Promise<
  | { ok: true; bytes: Buffer; contentType: string }
  | { ok: false; status: number; message: string }
> {
  if (!LMS_SUBMISSION_KEY_REGEX.test(storageKey)) {
    return { ok: false, status: 400, message: "Identificador de entrega inválido." };
  }
  const config = getNeonStorageConfig("uploads");
  if (!config) {
    return {
      ok: false,
      status: 503,
      message: "El servicio de descarga de entregas no está disponible temporalmente.",
    };
  }

  const files = createNeonBucketFiles("uploads");
  try {
    const stored = await files.download(storageKey);
    const bytes = Buffer.from(await stored.arrayBuffer());
    const ext = storageKey.split(".").pop()?.toLowerCase() ?? "";
    const detected = detectSafeLmsFileMime(bytes, `file.${ext}`);
    return {
      ok: true,
      bytes,
      contentType:
        detected?.mime || stored.contentType || "application/octet-stream",
    };
  } catch (error) {
    console.error("[neon-storage] Error descargando entrega LMS:", error);
    return {
      ok: false,
      status: 404,
      message: "No se encontró el archivo adjunto de esta entrega.",
    };
  }
}
