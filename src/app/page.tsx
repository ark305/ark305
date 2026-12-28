import { Feed } from "@/components/feed";
import { MinimalHome } from "@/components/minimal-home";
import { getContext } from "@/lib/i18n";
import { getLevel } from "@/lib/levels";
import { CURRENT_HANDLE, getProfile } from "@/lib/mock-data";
import { getViewer, recentProfiles } from "@/lib/profiles-db";
import { supabaseReady } from "@/lib/supabase/config";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    view?: string;
    tab?: string;
    op?: string;
    thread?: string;
    post?: string;
  }>;
}) {
  const [{ locale, t, level, side, homeStart }, viewer, params] = await Promise.all([
    getContext(),
    getViewer(),
    searchParams,
  ]);
  const initialPrompt = typeof params.q === "string" ? params.q.slice(0, 300) : "";
  const initialTab = params.tab === "inbox" ? "inbox" : "ark";
  const initialOpId = typeof params.op === "string" ? params.op.slice(0, 80) : "";
  const initialThreadId = typeof params.thread === "string" ? params.thread.slice(0, 80) : "";
  const initialPostId = typeof params.post === "string" ? params.post.slice(0, 80) : "";
  const forceChat =
    params.view === "chat" ||
    initialPrompt.length > 0 ||
    initialOpId.length > 0 ||
    initialThreadId.length > 0 ||
    initialPostId.length > 0;

  if (homeStart === "feed" && !forceChat) {
    const real = await recentProfiles(12);
    const me = supabaseReady ? viewer.profile : getProfile(CURRENT_HANDLE)!;
    const pick = (p: { handle: string; name: string; photo: string | null }) => ({
      handle: p.handle,
      name: p.name,
      photo: p.photo,
    });
    const s = side ?? "personal";
    return (
      <Feed
        locale={locale}
        level={level}
        levelName={getLevel(level).name[locale]}
        me={me ? pick(me) : null}
        people={real.map(pick)}
        side={s}
        labels={{
          other: s === "business" ? t.side.personal : t.side.business,
          tag: s === "business" ? t.side.businessTag : t.side.personalTag,
        }}
        initialTaste={viewer.row?.taste ?? null}
        signedIn={!!viewer.userId}
      />
    );
  }

  return (
    <MinimalHome
      locale={locale}
      viewerScope={viewer.userId ?? "guest"}
      homeStart={homeStart}
      initialPrompt={initialPrompt}
      initialTab={initialTab}
      initialOpId={initialOpId}
      initialThreadId={initialThreadId}
      initialPostId={initialPostId}
    />
  );
}
