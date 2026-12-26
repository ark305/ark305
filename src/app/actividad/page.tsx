import { ActivityCenter } from "@/components/activity-center";
import { getContext } from "@/lib/i18n";
import { getViewer } from "@/lib/profiles-db";

export default async function ActivityPage() {
  const { locale } = await getContext();
  const viewer = await getViewer();
  return <ActivityCenter locale={locale} viewerScope={viewer.userId ?? "guest"} />;
}
