import { NotificationsInboxView } from "@/components/shared/NotificationsInboxView";
import { getNotificationsInboxData } from "@/features/notificaciones/notifications-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function NotificacionesPage() {
  const profile = await getAuthenticatedDashboardContext();
  const initialData = await getNotificationsInboxData(profile);

  return <NotificationsInboxView initialData={initialData} />;
}
