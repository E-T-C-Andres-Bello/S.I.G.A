import type { Metadata } from "next";
import { MagicLinkEvaluationView } from "@/components/pasantias/MagicLinkEvaluationView";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  withAnonDb,
} from "@/lib/db/neon";

export const metadata: Metadata = {
  title: 'Evaluación de Pasantía · E.T.C. "Andrés Bello"',
};

export default async function EvaluarPasantiaMagicLinkPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  let validation: {
    valid: boolean;
    status: string;
    company_name?: string;
    student_display_name?: string;
    mencion_name?: string;
    expires_at?: string;
  } = { valid: false, status: "not_found" };

  if (isNeonDatabaseConfigured() && token) {
    try {
      const res = await withAnonDb((client) =>
        callNeonRpcScalar<typeof validation>(
          client,
          "siga_public_validar_magic_link_pasantia",
          { p_raw_token: token }
        )
      );
      if (res) validation = res;
    } catch {
      validation = { valid: false, status: "not_found" };
    }
  }

  return (
    <MagicLinkEvaluationView rawToken={token} validation={validation} />
  );
}

