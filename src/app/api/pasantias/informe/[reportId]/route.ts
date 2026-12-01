import { NextResponse } from "next/server";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { isAuthConfigured } from "@/lib/auth/server";
import {
  isNeonDatabaseConfigured,
  querySingleRow,
  withUserDb,
} from "@/lib/db/neon";
import { downloadInternshipReportPdfFromNeonStorage } from "@/lib/storage/neon-storage";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ reportId: string }> }
): Promise<NextResponse> {
  if (!isAuthConfigured() || !isNeonDatabaseConfigured()) {
    return NextResponse.json(
      { ok: false, message: "Servicio no disponible temporalmente." },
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

  const { reportId } = await context.params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      reportId
    )
  ) {
    return NextResponse.json(
      { ok: false, message: "Identificador de informe inválido." },
      { status: 400 }
    );
  }

  const { profile } = resolved;
  const row = await withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    (client) =>
      querySingleRow<{
        id: string;
        version_number: number;
        file_path_or_drive_id: string;
      }>(
        client,
        `SELECT ir.id, ir.version_number, ir.file_path_or_drive_id
           FROM public.internship_reports ir
          WHERE ir.id = $1::uuid
          LIMIT 1`,
        [reportId]
      )
  );

  if (!row) {
    return NextResponse.json(
      { ok: false, message: "No tienes acceso al borrador solicitado." },
      { status: 404 }
    );
  }

  const downloaded = await downloadInternshipReportPdfFromNeonStorage(
    row.file_path_or_drive_id
  );
  if (!downloaded.ok) {
    return NextResponse.json(
      { ok: false, message: downloaded.message },
      { status: downloaded.status }
    );
  }

  return new NextResponse(new Uint8Array(downloaded.bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Informe-Pasantias-v${row.version_number}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
