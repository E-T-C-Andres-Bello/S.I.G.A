import {
  DashboardShell,
  type ShellUserProfile,
} from "@/components/dashboard/DashboardShell";
import { getQaStudentSandboxState } from "@/features/estudiante/dev-sandbox";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const profile = await getAuthenticatedDashboardContext();
  const qaSandboxState = await getQaStudentSandboxState(profile);

  const shellProfile: ShellUserProfile = {
    internalUserId: profile.internalUserId,
    firstName: profile.firstName,
    lastName: profile.lastName,
    cedula: profile.cedula,
    institutionalEmail: profile.institutionalEmail,
    avatarWebpUrl: profile.avatarWebpUrl,
    primaryRole: profile.primaryRole,
    accessTier: profile.accessTier,
    unreadNotificationsCount: profile.unreadNotificationsCount,
  };

  let devToolbarNode: React.ReactNode = null;
  if (qaSandboxState) {
    const { StudentDevToolbar } = await import(
      "@/components/dev/StudentDevToolbar"
    );
    devToolbarNode = <StudentDevToolbar initialState={qaSandboxState} />;
  }

  return (
    <DashboardShell profile={shellProfile} devToolbar={devToolbarNode}>
      {children}
    </DashboardShell>
  );
}
