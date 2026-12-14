import { Suspense } from "react";
import {
  DashboardShell,
  type ShellUserProfile,
} from "@/components/dashboard/DashboardShell";
import {
  getQaStudentSandboxState,
  isQaStudentToolbarEnabled,
} from "@/features/estudiante/dev-sandbox";
import {
  getAuthenticatedDashboardContext,
  type DashboardUserProfile,
} from "@/lib/auth/dashboard-session";

/**
 * Carga la barra QA en streaming (`Suspense`) para no bloquear el renderizado
 * inicial de ninguna página del dashboard durante `npm run dev`.
 */
async function StreamedQaDevToolbar({
  profile,
}: {
  profile: DashboardUserProfile;
}) {
  const qaSandboxState = await getQaStudentSandboxState(profile);
  if (!qaSandboxState) return null;

  const { StudentDevToolbar } = await import(
    "@/components/dev/StudentDevToolbar"
  );
  return <StudentDevToolbar initialState={qaSandboxState} />;
}

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const profile = await getAuthenticatedDashboardContext();

  const shellProfile: ShellUserProfile = {
    internalUserId: profile.internalUserId,
    firstName: profile.firstName,
    lastName: profile.lastName,
    cedula: profile.cedula,
    institutionalEmail: profile.institutionalEmail,
    avatarWebpUrl: profile.avatarWebpUrl,
    primaryRole: profile.primaryRole,
    activeRoles: profile.activeRoles,
    accessTier: profile.accessTier,
    unreadNotificationsCount: profile.unreadNotificationsCount,
    currentGradeYear: profile.currentGradeYear,
  };

  const devToolbarNode = isQaStudentToolbarEnabled(profile, profile.authEmail) ? (
    <Suspense fallback={null}>
      <StreamedQaDevToolbar profile={profile} />
    </Suspense>
  ) : null;

  return (
    <DashboardShell profile={shellProfile} devToolbar={devToolbarNode}>
      {children}
    </DashboardShell>
  );
}
