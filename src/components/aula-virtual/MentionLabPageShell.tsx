import { redirect } from "next/navigation";
import { MentionLabWorkspaceView } from "@/components/aula-virtual/MentionLabWorkspaceView";
import { ROLE_HOME_PATH } from "@/components/dashboard/DashboardSidebar";
import {
  getMentionLabWorkspaceData,
  type MentionSlug,
} from "@/features/aula-virtual/mention-labs-service";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { canRoleAccessDashboardPath } from "@/lib/auth/rbac";

export async function renderMentionLabPage(slug: MentionSlug) {
  const profile = await getAuthenticatedDashboardContext();
  if (!canRoleAccessDashboardPath(profile.primaryRole, "/aula-virtual")) {
    redirect(ROLE_HOME_PATH[profile.primaryRole] ?? "/");
  }

  if (
    profile.primaryRole === "estudiante" &&
    profile.accessTier !== "verified_workspace"
  ) {
    redirect("/estudiante");
  }

  const data = await getMentionLabWorkspaceData(profile, slug);

  return <MentionLabWorkspaceView data={data} primaryRole={profile.primaryRole} />;
}
