import { NextResponse, type NextRequest } from "next/server";
import {
  ocrDocumentRequestSchema,
  ocrExtractedResultSchema,
} from "@/features/control-estudios/core-schemas";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import { getGeminiServerApiKey } from "@/lib/auth/server-secrets";
import {
  enforceRateLimit,
  resolveRequestClientIp,
} from "@/lib/security/rate-limit";

export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ip = resolveRequestClientIp(request);
  const rate = await enforceRateLimit({
    namespace: "ai_control_estudios_ocr",
    clientKey: ip,
    limit: 20,
    windowMs: 60_000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Demasiadas solicitudes de escaneo. Espera unos segundos." },
      { status: 429 }
    );
  }

  const ctx = await resolveDashboardUserContextOrNull();
  if (!ctx.ok) {
    return NextResponse.json(
      { error: "Sesión institucional requerida." },
      { status: 401 }
    );
  }

  const authCheck = assertAuthorizedRole(
    ctx.profile,
    ["control_estudios", "direccion"],
    { requireVerifiedWorkspace: true }
  );
  if (!authCheck.ok) {
    return NextResponse.json({ error: authCheck.message }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const parsed = ocrDocumentRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Imagen inválida." },
      { status: 400 }
    );
  }

  const geminiApiKey = getGeminiServerApiKey();
  if (!geminiApiKey) {
    return NextResponse.json(
      {
        error:
          "El servicio de lectura automática de documentos no está configurado en este entorno.",
      },
      { status: 503 }
    );
  }

  const cleanBase64 = parsed.data.imageBase64.replace(
    /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
    ""
  );

  const prompt = `Eres un asistente administrativo de Control de Estudios en Venezuela.
Analiza la imagen del documento (${parsed.data.documentKind}) y extrae ÚNICAMENTE los datos claramente visibles.
Si la imagen está borrosa, ilegible o no corresponde a un documento estudiantil, responde readable=false y todos los campos en null.
NUNCA inventes ni adivines datos.
Formato de respuesta JSON estricto:
{
  "readable": boolean,
  "firstName": string | null,
  "lastName": string | null,
  "cedula": string | null (normalizada sin guiones, ej. "V12345678"),
  "birthDate": string | null (formato ISO YYYY-MM-DD),
  "previousGradeYear": number | null (entero entre 1 y 6),
  "notesSummary": string | null (resumen breve si es boletín)
}`;

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: parsed.data.mimeType,
                    data: cleanBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (!geminiRes.ok) {
      return NextResponse.json(
        { error: "No fue posible procesar el documento en este momento." },
        { status: 502 }
      );
    }

    const geminiJson = (await geminiRes.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText =
      geminiJson.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const parsedOcr = ocrExtractedResultSchema.safeParse(JSON.parse(rawText));

    if (!parsedOcr.success) {
      return NextResponse.json(
        { error: "No se pudo interpretar el documento con claridad." },
        { status: 422 }
      );
    }

    if (!parsedOcr.data.readable) {
      return NextResponse.json(
        {
          error:
            "La imagen no es legible o no corresponde a un recaudo válido. Intenta con una foto más nítida.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({ ok: true, extracted: parsedOcr.data });
  } catch {
    return NextResponse.json(
      { error: "Error al analizar la imagen del recaudo." },
      { status: 500 }
    );
  }
}

