import { NextResponse } from "next/server";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { isAuthConfigured } from "@/lib/auth/server";
import {
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import { downloadPestReportPdfFromNeonStorage } from "@/lib/storage/neon-storage";

export const runtime = "nodejs";

/**
 * Entrega de forma privada un PDF (Anteproyecto o Informe Final) de PEST
 * previa verificación de permisos bajo RLS en PostgreSQL.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ reportId: string }> }
): Promise<NextResponse> {
  if (!isAuthConfigured() || !isNeonDatabaseConfigured()) {
    return NextResponse.json(
      { ok: false, message: "El servicio no está disponible temporalmente." },
      { status: 503 }
    );
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok || resolved.profile.accessTier !== "verified_workspace") {
    return NextResponse.json(
      { ok: false, message: "Se requiere una sesión institucional verificada." },
      { status: !resolved.ok && resolved.reason === "no_session" ? 401 : 403 }
    );
  }

  const { reportId } = await context.params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      reportId
    )
  ) {
    return NextResponse.json(
      { ok: false, message: "Identificador de entrega inválido." },
      { status: 400 }
    );
  }

  const { profile } = resolved;
  const row = await withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    (client) =>
      querySingleRow<{
        id: string;
        document_kind: string;
        version_number: number;
        storage_key: string;
      }>(
        client,
        `SELECT r.id, r.document_kind, r.version_number, r.storage_key
           FROM public.socioproductive_project_reports r
          WHERE r.id = $1::uuid
            AND r.deleted_at IS NULL
          LIMIT 1`,
        [reportId]
      )
  );

  if (!row) {
    return NextResponse.json(
      { ok: false, message: "No tienes acceso al documento solicitado." },
      { status: 404 }
    );
  }

  const downloaded = await downloadPestReportPdfFromNeonStorage(
    row.storage_key
  );
  if (!downloaded.ok) {
    return NextResponse.json(
      { ok: false, message: downloaded.message },
      { status: downloaded.status }
    );
  }

  const prefix =
    row.document_kind === "anteproyecto"
      ? "Anteproyecto-PEST"
      : "Informe-Final-PEST";

  return new NextResponse(new Uint8Array(downloaded.bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${prefix}-v${row.version_number}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
