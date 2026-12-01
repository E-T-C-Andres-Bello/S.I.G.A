import type * as SentryType from "@sentry/nextjs";

const shouldLoadSentry =
  process.env.NODE_ENV === "production" ||
  process.env.NEXT_PUBLIC_SENTRY_DEV_ENABLED === "1";

export async function register() {
  if (!shouldLoadSentry) return;

  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("../sentry.server.config");
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("../sentry.edge.config");
  }
}

export async function onRequestError(
  ...args: Parameters<typeof SentryType.captureRequestError>
) {
  if (!shouldLoadSentry) return;
  const Sentry = await import("@sentry/nextjs");
  return Sentry.captureRequestError(...args);
}
