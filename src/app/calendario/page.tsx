import { CalendarioDemo } from "@/components/calendario-demo";
import { toIsoDate } from "@/lib/calendar-demo";
import { getContext } from "@/lib/i18n";
import { getViewer } from "@/lib/profiles-db";

export default async function CalendarioPage() {
  const [{ locale }, viewer] = await Promise.all([getContext(), getViewer()]);
  const initialDateIso = toIsoDate(new Date());

  return (
    <CalendarioDemo
      locale={locale}
      viewerScope={viewer.userId ?? "guest"}
      initialDateIso={initialDateIso}
    />
  );
}
