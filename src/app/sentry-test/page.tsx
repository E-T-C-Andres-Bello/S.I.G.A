import { notFound } from "next/navigation";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { SentryTestClientPanel } from "./SentryTestClientPanel";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const dynamic = "force-dynamic";

export default async function SentryTestPage() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_SENTRY_TEST !== "true"
  ) {
    notFound();
  }

  const ctx = await resolveDashboardUserContextOrNull();
  if (
    !ctx.ok ||
    ctx.profile.accessTier === "suspended" ||
    ctx.profile.primaryRole !== "direccion"
  ) {
    notFound();
  }

  return <SentryTestClientPanel />;
}
