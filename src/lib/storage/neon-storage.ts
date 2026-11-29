import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";
import { INTERNSHIP_REPORT_KEY_REGEX } from "@/lib/validators/pasantias";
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
