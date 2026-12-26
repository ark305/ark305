import { MinimalHome } from "@/components/minimal-home";
import { getContext } from "@/lib/i18n";
import { getViewer } from "@/lib/profiles-db";

export default async function HomePage() {
  const { locale } = await getContext();
  const viewer = await getViewer();
  return <MinimalHome locale={locale} viewerScope={viewer.userId ?? "guest"} />;
}
