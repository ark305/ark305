import { MetasDemo } from "@/components/metas-demo";
import { getContext } from "@/lib/i18n";
import { getViewer } from "@/lib/profiles-db";

export default async function GoalsPage() {
  const [{ locale }, viewer] = await Promise.all([getContext(), getViewer()]);
  return <MetasDemo locale={locale} viewerScope={viewer.userId ?? "guest"} />;
}
