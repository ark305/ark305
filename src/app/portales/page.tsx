import { PortalsHub } from "@/components/portals-hub";
import { getContext } from "@/lib/i18n";
import { getViewer } from "@/lib/profiles-db";

export default async function PortalsPage() {
  const { locale } = await getContext();
  const viewer = await getViewer();
  return <PortalsHub locale={locale} viewerScope={viewer.userId ?? "guest"} />;
}
