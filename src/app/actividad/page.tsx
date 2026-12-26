import { ActivityCenter } from "@/components/activity-center";
import { getContext } from "@/lib/i18n";

export default async function ActivityPage() {
  const { locale } = await getContext();
  return <ActivityCenter locale={locale} />;
}
