/**
 * Resuelve y valida la URL HTTPS de una Neon Function desplegada en la rama activa.
 * Solo permite `http://localhost` o `http://127.0.0.1` fuera de producción.
 */
export function resolveNeonFunctionUrl(
  slug: string,
  overrideEnvVar?: string
): string | null {
  if (!/^[a-z0-9-]{1,32}$/.test(slug)) {
    return null;
  }

  const override = overrideEnvVar ? process.env[overrideEnvVar]?.trim() : undefined;
  if (override) {
    try {
      const parsed = new URL(override);
      const isLocal =
        parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
      const allowLocalHttp =
        process.env.NODE_ENV !== "production" && isLocal && parsed.protocol === "http:";
      if (parsed.protocol === "https:" || allowLocalHttp) {
        return parsed.toString().replace(/\/+$/, "");
      }
      return null;
    } catch {
      return null;
    }
  }

  const branchId = process.env.NEON_BRANCH_ID?.trim();
  const hostSuffix = process.env.NEON_FUNCTION_HOST_SUFFIX?.trim();
  if (!hostSuffix) {
    return null;
  }

  const normalizedSuffix = hostSuffix.startsWith(".")
    ? hostSuffix
    : `.${hostSuffix}`;

  const candidate = branchId
    ? `https://${branchId}-${slug}${normalizedSuffix}`
    : `https://${slug}${normalizedSuffix}`;

  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "https:" ? parsed.toString().replace(/\/+$/, "") : null;
  } catch {
    return null;
  }
}
