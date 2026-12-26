import { ServiceOsHub } from "@/components/service-os-hub";
import { getContext } from "@/lib/i18n";
import { CURRENT_HANDLE, getProfile } from "@/lib/mock-data";
import { getViewer } from "@/lib/profiles-db";
import { supabaseReady } from "@/lib/supabase/config";

// Universal entry point: ARK AI Service Operating System.
export default async function HomePage() {
  const { locale } = await getContext();
  const viewer = await getViewer();
  const me = supabaseReady ? viewer.profile : getProfile(CURRENT_HANDLE)!;
  return <ServiceOsHub locale={locale} viewerName={me?.name ?? null} viewerScope={viewer.userId ?? "guest"} />;
}
