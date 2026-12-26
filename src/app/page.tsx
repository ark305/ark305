import { MinimalHome } from "@/components/minimal-home";
import { getContext } from "@/lib/i18n";
import { getViewer } from "@/lib/profiles-db";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const [{ locale }, viewer, params] = await Promise.all([getContext(), getViewer(), searchParams]);
  const initialPrompt = typeof params.q === "string" ? params.q.slice(0, 300) : "";
  return <MinimalHome locale={locale} viewerScope={viewer.userId ?? "guest"} initialPrompt={initialPrompt} />;
}
