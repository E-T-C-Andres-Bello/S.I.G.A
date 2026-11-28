import { createHash, timingSafeEqual } from "node:crypto";

export interface WorkflowInvocationAuthResult {
  authorized: boolean;
  mode: "webhook_secret" | "run_token_required" | "rejected";
}

function sha256Buffer(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function timingSafeEqualSecret(expected: string, provided: string): boolean {
  const expectedDigest = sha256Buffer(expected);
  const providedDigest = sha256Buffer(provided);
  return timingSafeEqual(expectedDigest, providedDigest);
}

/**
 * Valida la autenticidad de invocaciones internas hacia la Neon Function.
 * Fail-closed: exige `WORKFLOW_WEBHOOK_SECRET` configurado y coincidencia en
 * tiempo constante contra el header `x-siga-workflow-secret`.
 */
export function verifyWorkflowInvocationAuth(
  req: Request
): WorkflowInvocationAuthResult {
  const expectedWebhookSecret = process.env.WORKFLOW_WEBHOOK_SECRET?.trim();
  if (!expectedWebhookSecret) {
    return { authorized: false, mode: "rejected" };
  }

  const providedWebhookSecret = req.headers
    .get("x-siga-workflow-secret")
    ?.trim();
  if (!providedWebhookSecret) {
    return { authorized: false, mode: "rejected" };
  }

  if (timingSafeEqualSecret(expectedWebhookSecret, providedWebhookSecret)) {
    return { authorized: true, mode: "webhook_secret" };
  }

  return { authorized: false, mode: "rejected" };
}
