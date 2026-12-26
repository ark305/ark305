import { Feed } from "@/components/feed";
import { getContext } from "@/lib/i18n";
import { getLevel } from "@/lib/levels";
import { CURRENT_HANDLE, getProfile } from "@/lib/mock-data";
import { getViewer, recentProfiles } from "@/lib/profiles-db";
import { supabaseReady } from "@/lib/supabase/config";

// Social: comunidad, perfiles, contenido y descubrimiento de oportunidades.
export default async function CommunityPage() {
  const { locale, t, level, side } = await getContext();
  const [viewer, real] = await Promise.all([getViewer(), recentProfiles(12)]);
  const me = supabaseReady ? viewer.profile : getProfile(CURRENT_HANDLE)!;
  const pick = (p: { handle: string; name: string; photo: string | null }) => ({ handle: p.handle, name: p.name, photo: p.photo });
  const s = side ?? "personal";
  return (
    <Feed
      locale={locale}
      level={level}
      levelName={getLevel(level).name[locale]}
      me={me ? pick(me) : null}
      people={real.map(pick)}
      side={s}
      labels={{ other: s === "business" ? t.side.personal : t.side.business, tag: s === "business" ? t.side.businessTag : t.side.personalTag }}
      initialTaste={viewer.row?.taste ?? null}
      signedIn={!!viewer.userId}
    />
  );
}
