import { redirect } from "next/navigation";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function EstudianteCarnetPage() {
  const profile = await getAuthenticatedDashboardContext();

  if (
    profile.primaryRole !== "estudiante" ||
    profile.accessTier !== "verified_workspace"
  ) {
    redirect("/estudiante");
  }

  redirect("/estudiante?tab=carnet");
}
