"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { defaultEntry, getItem } from "@/lib/catalog";
import { day } from "@/lib/day-store";
import type { Locale } from "@/lib/locale";
import { FOLLOWING, formatCount, formatPrice, getProfile, posts as seedPosts, type Post } from "@/lib/mock-data";
import type { Level, Side } from "@/lib/mode";
import { taste, useTaste } from "@/lib/taste";
import { savePendingPostContext } from "@/lib/service-os/conversations";
import { useToast } from "./toast";

type Tab = "forYou" | "following";
type FeedSurface = "home" | "profile";
type ProfileTab = "grid" | "reels" | "reposts" | "tagged";
export type StoryPerson = { handle: string; name: string; photo: string | null };
type ClientReasonKind = "lead" | "money" | "nearby" | "response";

type TimelinePost = {
  id: string;
  authorHandle: string;
  authorName: string;
  area: string;
  time: string;
  caption: string;
  photo?: string;
  isReel?: boolean;
  likes: number;
  reposts: number;
  views: string;
  serviceId?: string;
  serviceLabel?: string;
  cta?: Post["cta"];
  topic: Post["topic"];
  reason: ClientReasonKind;
  own?: boolean;
  replies: { id: string; author: string; text: string }[];
};

const SESSION_POSTS_KEY = "ark305:demo:feed-custom-posts";

const STORIES = [
  { id: "you", label: null, face: "FA", own: true },
  { id: "ark305", label: "ark305", face: "A3", own: false },
  { id: "ark305realty", label: "ark305realty", face: "AR", own: false },
  { id: "arkproservices", label: "arkproservices", face: "AP", own: false },
  { id: "ark305university", label: "ark305university", face: "AU", own: false },
];

function reasonLabel(kind: ClientReasonKind, area: string, locale: Locale): string {
  const es = locale === "es";
  if (kind === "lead") return es ? "Lead · Oportunidad comercial" : "Lead · Commercial opportunity";
  if (kind === "money") return es ? "Ingreso · Servicio vendible en bundle" : "Revenue · Bundle-ready service";
  if (kind === "nearby") return es ? `Evento / talento cercano · ${area}` : `Nearby event / talent · ${area}`;
  return es ? "Respuesta rápida · Alta intención" : "Fast response · High intent";
}

function buildInitialPosts(locale: Locale, home: Post["exp"]): TimelinePost[] {
  const scored = seedPosts.map((post, idx) => {
    const author = getProfile(post.author);
    const hasService = Boolean(post.service);
    const isBusiness = post.exp === "business";
    const isNearby = Boolean(author?.near);
    const hasCta = Boolean(post.cta);

    const leadWeight = isBusiness ? 40 : 0;
    const moneyWeight = hasService ? 35 : 0;
    const nearbyWeight = isNearby ? 25 : 0;
    const responseWeight = hasCta ? 20 : 10;
    const expBoost = post.exp === home ? 5 : 0;

    let reason: ClientReasonKind = "response";
    if (leadWeight >= moneyWeight && leadWeight >= nearbyWeight && isBusiness) reason = "lead";
    else if (moneyWeight >= nearbyWeight && hasService) reason = "money";
    else if (isNearby) reason = "nearby";

    const item = post.service ? getItem(post.service) : undefined;
    const itemEntry = item ? defaultEntry(item.id) : undefined;
    return {
      score: leadWeight + moneyWeight + nearbyWeight + responseWeight + expBoost,
      idx,
      item: {
        id: post.id,
        authorHandle: post.author,
        authorName: author?.name ?? post.author,
        area: author?.area ?? "Miami",
        time: `${(idx % 9) + 1}h`,
        caption: post.text[locale],
        photo: post.photo,
        isReel: post.kind === "reel",
        likes: post.likes,
        reposts: Math.max(2, Math.round(post.likes / 14)),
        views: `${(Math.max(12, post.likes) / 10).toFixed(1)}K`,
        serviceId: post.service,
        serviceLabel:
          item && itemEntry
            ? `${item.name[locale]} · DEMO ${formatPrice(item.price * itemEntry.qty, locale)}`
            : undefined,
        cta: post.cta,
        topic: post.topic,
        reason,
        replies: [],
      } satisfies TimelinePost,
    };
  });

  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const featuredRealEstate: TimelinePost = {
    id: "re-brickell-penthouse",
    authorHandle: "ark305realty",
    authorName: "ARK305 Realty",
    area: "Brickell · Miami, FL",
    time: "1h",
    caption:
      locale === "es"
        ? "Nuevo listado Real Estate en Brickell: 3 hab · vista directa a la bahía · $1,450,000 (DEMO). Buscando fotografía editorial, 3 Reels y tour para compradores esta semana."
        : "New Brickell Real Estate listing: 3BR · direct bay view · $1,450,000 (DEMO). Open for editorial photography, 3 Reels, and buyer walkthroughs this week.",
    photo: seedPosts[0]?.photo,
    likes: 184,
    reposts: 19,
    views: "14.2K",
    serviceLabel: locale === "es" ? "Listado $1,450,000 · DEMO" : "Listing $1,450,000 · DEMO",
    topic: "home",
    reason: "lead",
    replies: [],
  };
  return [featuredRealEstate, ...scored.map((s) => s.item)];
}

export function Feed({
  locale,
  side,
}: {
  locale: Locale;
  level: Level;
  levelName: string;
  me: StoryPerson | null;
  people: StoryPerson[];
  side: Side;
  labels: { other: string; tag: string };
  initialTaste: Record<string, number> | null;
  signedIn: boolean;
}) {
  const es = locale === "es";
  const router = useRouter();
  const { show } = useToast();
  const tasteState = useTaste();
  const home: Post["exp"] = side === "business" ? "business" : "lifestyle";

  const [tab, setTab] = useState<Tab>("forYou");
  const [surface, setSurface] = useState<FeedSurface>("home");
  const [profileTab, setProfileTab] = useState<ProfileTab>("grid");

  const [storiesSeen, setStoriesSeen] = useState<Record<string, boolean>>({});
  const [composeText, setComposeText] = useState("");
  const [customPosts, setCustomPosts] = useState<TimelinePost[]>([]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const raw = window.sessionStorage.getItem(SESSION_POSTS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as TimelinePost[];
          if (Array.isArray(parsed)) setCustomPosts(parsed);
        }
      } catch {
        /* ignore sessionStorage errors */
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [reposted, setReposted] = useState<Record<string, boolean>>({});
  const [followed, setFollowed] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const h of FOLLOWING) map[h] = true;
    return map;
  });
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [extraReplies, setExtraReplies] = useState<Record<string, { id: string; author: string; text: string }[]>>({});

  const basePosts = useMemo(() => buildInitialPosts(locale, home), [locale, home]);
  const allPosts = useMemo(
    () => [...customPosts, ...basePosts].filter((p) => !tasteState.hidden.includes(p.id)),
    [customPosts, basePosts, tasteState.hidden],
  );

  const visiblePosts = useMemo(() => {
    if (tab === "forYou") return allPosts;
    return allPosts.filter((p) => p.own || followed[p.authorHandle]);
  }, [allPosts, tab, followed]);

  const repostedPosts = useMemo(() => allPosts.filter((p) => reposted[p.id]), [allPosts, reposted]);

  const switchLocale = (next: Locale) => {
    if (next === locale) return;
    document.cookie = `lang=${next}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = composeText.trim();
    if (!clean || clean.length > 280) return;
    const created: TimelinePost = {
      id: `local-${Date.now()}`,
      authorHandle: "itakaark",
      authorName: "Felipe Ark Lorck",
      area: "San José",
      time: es ? "ahora" : "now",
      caption: clean,
      likes: 1,
      reposts: 0,
      views: "1",
      reason: "response",
      topic: "content",
      own: true,
      replies: [],
    };
    setCustomPosts((prev) => {
      const next = [created, ...prev];
      try {
        window.sessionStorage.setItem(SESSION_POSTS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
    setComposeText("");
    show(es ? "Publicado en tu feed DEMO (solo esta sesión)." : "Posted to your DEMO feed (this session only).");
  };

  const handleReply = (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    const text = (replyDrafts[postId] ?? "").trim();
    if (!text) return;
    setExtraReplies((prev) => ({
      ...prev,
      [postId]: [...(prev[postId] ?? []), { id: `r-${Date.now()}`, author: "@itakaark", text }],
    }));
    setReplyDrafts((prev) => ({ ...prev, [postId]: "" }));
  };

  return (
    <div className="mx-auto min-h-dvh w-full max-w-[620px] md:border-x md:border-[#2f3336]">
      {/* Quiet top bar */}
      <div className="flex items-center justify-between px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#33333a] px-3 py-1 text-[11.5px] text-[#a7a7ad]">
          <i className="block size-[7px] rounded-full bg-[#3ddc84]" aria-hidden />
          <span>{es ? "Feed DEMO · no en vivo" : "DEMO Feed · not live"}</span>
        </div>
        <div className="flex items-center rounded-full border border-[#33333a] p-[2px] text-[12px] font-semibold">
          <button
            type="button"
            onClick={() => switchLocale("en")}
            aria-pressed={locale === "en"}
            className={`rounded-full px-2.5 py-1 ${locale === "en" ? "bg-white text-[#050505]" : "text-[#a7a7ad]"}`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => switchLocale("es")}
            aria-pressed={locale === "es"}
            className={`rounded-full px-2.5 py-1 ${locale === "es" ? "bg-white text-[#050505]" : "text-[#a7a7ad]"}`}
          >
            ES
          </button>
        </div>
      </div>

      {/* Level 1 sticky X tabs: For you / Following */}
      <div
        role="tablist"
        aria-label="Feed"
        className="sticky top-0 z-10 flex border-b border-[#2f3336] bg-black/75 backdrop-blur-md"
      >
        {(
          [
            { id: "forYou", label: es ? "Para ti" : "For you" },
            { id: "following", label: es ? "Siguiendo" : "Following" },
          ] as const
        ).map((t) => {
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => {
                setTab(t.id);
                setSurface("home");
              }}
              className={`relative min-h-[52px] flex-1 text-[15px] transition-colors hover:bg-white/[0.05] ${
                on ? "font-extrabold text-[#e7e9ea]" : "font-medium text-[#71767b]"
              }`}
            >
              {t.label}
              {on && (
                <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Level 2 pill switcher: Inicio / Perfil · @itakaark */}
      <div className="mx-4 mt-3 mb-2 flex gap-1 rounded-full border border-[#26262b] bg-[#111113] p-1" role="tablist" aria-label="Surface">
        <button
          type="button"
          role="tab"
          aria-selected={surface === "home"}
          onClick={() => setSurface("home")}
          className={`flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-full text-[13.5px] font-bold transition-colors ${
            surface === "home" ? "bg-white text-[#050505]" : "text-[#a7a7ad] hover:text-white"
          }`}
        >
          <span>{es ? "Inicio" : "Home"}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={surface === "profile"}
          onClick={() => setSurface("profile")}
          className={`flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-full text-[13.5px] font-bold transition-colors ${
            surface === "profile" ? "bg-white text-[#050505]" : "text-[#a7a7ad] hover:text-white"
          }`}
        >
          <span>{es ? "Perfil · @itakaark" : "Profile · @itakaark"}</span>
        </button>
      </div>

      {/* HOME TIMELINE (kept mounted to preserve local state across surface switches) */}
      <div className={surface === "home" ? "block" : "hidden"}>
        {/* Stories row */}
        <div className="no-scrollbar flex gap-3.5 overflow-x-auto border-b border-[#2f3336] px-4 py-3" aria-label="Stories">
          {STORIES.map((s) => {
            const seen = Boolean(storiesSeen[s.id]);
            const label = s.own ? (es ? "Tu historia" : "Your story") : s.label ?? "";
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.own) {
                    show(es ? "Agregar historia DEMO — se conecta en el piloto." : "Add to story DEMO — connects in the pilot.");
                    return;
                  }
                  setStoriesSeen((prev) => ({ ...prev, [s.id]: true }));
                  show(es ? `Historia de ${label} vista (DEMO).` : `Viewed ${label}'s story (DEMO).`);
                }}
                className="flex shrink-0 flex-col items-center gap-1.5"
              >
                <span
                  className={`grid size-[62px] place-items-center rounded-full p-[2.5px] ${
                    seen
                      ? "bg-[#33333a]"
                      : "bg-gradient-to-tr from-[#f9ce34] via-[#ee2a7b] to-[#6228d7]"
                  }`}
                >
                  <span className="relative grid size-full place-items-center rounded-full border-2 border-[#050505] bg-[#17171a] text-[13px] font-extrabold text-[#f5f5f2]">
                    {s.face}
                    {s.own && (
                      <span className="absolute right-0 bottom-0 grid size-5 place-items-center rounded-full border-2 border-[#050505] bg-[#1d9bf0] text-[12px] font-black text-white">
                        +
                      </span>
                    )}
                  </span>
                </span>
                <small className="max-w-[68px] truncate text-[11px] text-[#a7a7ad]">{label}</small>
              </button>
            );
          })}
        </div>

        {/* Inline X Compose box */}
        <form onSubmit={handlePublish} className="flex gap-3 border-b border-[#2f3336] px-4 pt-3.5 pb-2.5">
          <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#eff3f4] text-[12px] font-extrabold text-[#0f1419]" aria-hidden>
            FA
          </div>
          <div className="min-w-0 flex-1">
            <input
              value={composeText}
              onChange={(e) => setComposeText(e.target.value)}
              maxLength={280}
              placeholder={es ? "¿Qué trabajo terminado compartes?" : "What finished work are you sharing?"}
              aria-label={es ? "Compartir trabajo terminado" : "Share finished work"}
              className="min-h-[44px] w-full bg-transparent text-[18px] text-[#e7e9ea] placeholder:text-[#71767b] outline-none"
            />
            <div className="mt-2 flex items-center gap-2 border-t border-[#2f3336] pt-2">
              <Link
                href={`/?view=chat&q=${encodeURIComponent(composeText.trim() || (es ? "Prepara 3 piezas de contenido listas para publicar" : "Prepare 3 ready-to-publish content pieces"))}`}
                className="inline-flex min-h-[34px] items-center rounded-full border border-[#536471] px-3 text-[12.5px] font-bold text-[#e7e9ea] hover:bg-white/[0.08]"
              >
                Ask ARK
              </Link>
              <span className={`ml-auto text-[12.5px] ${composeText.length > 260 ? "font-bold text-[#f4212e]" : "text-[#71767b]"}`}>
                {composeText.length > 0 ? `${280 - composeText.length}` : ""}
              </span>
              <button
                type="submit"
                disabled={!composeText.trim()}
                className="min-h-[36px] rounded-full bg-[#eff3f4] px-5 text-[14px] font-extrabold text-[#0f1419] disabled:opacity-45"
              >
                {es ? "Publicar" : "Post"}
              </button>
            </div>
          </div>
        </form>

        {/* Timeline Posts */}
        <div>
          {visiblePosts.length === 0 ? (
            <div className="px-6 py-10 text-center text-[15px] text-[#71767b]">
              <b className="mb-1 block text-[22px] text-[#e7e9ea]">
                {es ? "Aún no sigues a nadie" : "Not following anyone yet"}
              </b>
              {es
                ? "Pulsa Seguir en cualquier publicación de Para ti y aparecerá aquí."
                : "Tap Follow on a post in For you and it lands here."}
            </div>
          ) : (
            visiblePosts.map((post) => {
              const isLiked = Boolean(liked[post.id]);
              const isReposted = Boolean(reposted[post.id]);
              const isSaved = tasteState.saved.includes(post.id);
              const isFollowing = Boolean(followed[post.authorHandle]);
              const replies = [...post.replies, ...(extraReplies[post.id] ?? [])];
              const commentsOpen = Boolean(openComments[post.id]);

              return (
                <article key={post.id} className="flex gap-3 border-b border-[#2f3336] px-4 py-3 hover:bg-white/[0.02]">
                  <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#eff3f4] text-[12px] font-extrabold text-[#0f1419]">
                    {post.authorName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    {/* Why this post (client-value ranking reason chip) */}
                    <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] bg-[#111113] px-2.5 py-0.5 text-[11px] font-semibold text-[#a7a7ad]">
                      <span className="size-1.5 rounded-full bg-[#1d9bf0]" />
                      <span>{reasonLabel(post.reason, post.area, locale)}</span>
                    </div>

                    <div className="flex items-center gap-1.5 text-[15px]">
                      <b className="truncate font-extrabold text-[#e7e9ea]">{post.authorName}</b>
                      <span className="truncate text-[#71767b]">@{post.authorHandle}</span>
                      <span className="shrink-0 text-[#71767b]">· {post.time}</span>
                      {!post.own && (
                        <button
                          type="button"
                          aria-pressed={isFollowing}
                          onClick={() =>
                            setFollowed((prev) => ({ ...prev, [post.authorHandle]: !prev[post.authorHandle] }))
                          }
                          className={`ml-auto min-h-[30px] shrink-0 rounded-full px-3.5 text-[12.5px] font-extrabold ${
                            isFollowing
                              ? "border border-[#536471] text-[#e7e9ea]"
                              : "bg-[#eff3f4] text-[#0f1419]"
                          }`}
                        >
                          {isFollowing ? (es ? "Siguiendo" : "Following") : es ? "Seguir" : "Follow"}
                        </button>
                      )}
                    </div>

                    <p className="mt-1 text-[15px] leading-[1.42] whitespace-pre-line break-words text-[#e7e9ea]">
                      {post.caption}
                    </p>

                    {(post.serviceLabel || post.cta) && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {post.serviceLabel && post.serviceId && (
                          <button
                            type="button"
                            onClick={() => {
                              const item = getItem(post.serviceId!);
                              if (item) {
                                day.add([defaultEntry(item.id)]);
                                show(es ? `Agregado a Mi día: ${item.name.es}` : `Added to My Day: ${item.name.en}`);
                              }
                            }}
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#3ddc84]/40 bg-[#3ddc84]/10 px-3 text-[12px] font-bold text-[#3ddc84] hover:bg-[#3ddc84]/20"
                          >
                            <span>+ {post.serviceLabel}</span>
                          </button>
                        )}
                        {post.cta && (
                          <Link
                            href={post.cta.href}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#c9a24b]/45 bg-[#c9a24b]/10 px-3 text-[12px] font-bold text-[#c9a24b] hover:bg-[#c9a24b]/20"
                          >
                            <span>
                              {post.cta.label === "talent"
                                ? es
                                  ? "Ver talento →"
                                  : "View talent →"
                                : post.cta.label === "team"
                                  ? es
                                    ? "Ver equipo →"
                                    : "View team →"
                                  : es
                                    ? "Revender →"
                                    : "Resell →"}
                            </span>
                          </Link>
                        )}
                      </div>
                    )}

                    {post.photo && (
                      <div className="relative mt-2.5 overflow-hidden rounded-[16px] border border-[#2f3336] bg-black">
                        <Image
                          src={post.photo}
                          alt={post.authorName}
                          width={600}
                          height={375}
                          className={`w-full object-cover ${post.isReel ? "aspect-[4/5] max-h-[460px]" : "aspect-[16/10]"}`}
                        />
                        {post.isReel && (
                          <span className="absolute bottom-2.5 left-2.5 rounded bg-black/75 px-2 py-0.5 text-[11px] font-bold text-white">
                            Reel · DEMO
                          </span>
                        )}
                      </div>
                    )}

                    {/* X action bar: reply / repost / like / views / save */}
                    <div className="mt-2.5 flex max-w-[440px] items-center justify-between text-[13px] text-[#71767b]">
                      <button
                        type="button"
                        onClick={() => setOpenComments((p) => ({ ...p, [post.id]: !p[post.id] }))}
                        className="flex min-h-[36px] items-center gap-1.5 hover:text-[#1d9bf0]"
                      >
                        <span>💬</span>
                        <span>{replies.length}</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={isReposted}
                        onClick={() => setReposted((p) => ({ ...p, [post.id]: !p[post.id] }))}
                        className={`flex min-h-[36px] items-center gap-1.5 ${isReposted ? "font-bold text-[#00ba7c]" : "hover:text-[#00ba7c]"}`}
                      >
                        <span>↻</span>
                        <span>{formatCount(post.reposts + (isReposted ? 1 : 0), locale)}</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={isLiked}
                        onClick={() => setLiked((p) => ({ ...p, [post.id]: !p[post.id] }))}
                        className={`flex min-h-[36px] items-center gap-1.5 ${isLiked ? "font-bold text-[#f91880]" : "hover:text-[#f91880]"}`}
                      >
                        <span>{isLiked ? "♥" : "♡"}</span>
                        <span>{formatCount(post.likes + (isLiked ? 1 : 0), locale)}</span>
                      </button>
                      <span className="text-[12.5px]">{post.views}</span>
                      <button
                        type="button"
                        aria-pressed={isSaved}
                        onClick={() => {
                          taste.toggleSave(post.id, post.topic);
                          show(isSaved ? (es ? "Quitado de guardados" : "Removed from saved") : es ? "Guardado (DEMO)" : "Saved (DEMO)");
                        }}
                        className={`min-h-[36px] ${isSaved ? "text-[#1d9bf0]" : "hover:text-[#1d9bf0]"}`}
                        aria-label={es ? "Guardar" : "Save"}
                      >
                        {isSaved ? "★" : "☆"}
                      </button>
                    </div>

                    {/* Ask ARK contextual trigger (opens thread with authorized post context) */}
                    <button
                      type="button"
                      onClick={() => {
                        savePendingPostContext({
                          postId: post.id,
                          authorHandle: post.authorHandle,
                          authorName: post.authorName,
                          caption: post.caption,
                          location: post.area,
                          priceLabel: post.serviceLabel,
                          serviceId: post.serviceId,
                          category: post.topic,
                        });
                        router.push(`/?view=chat&post=${encodeURIComponent(post.id)}`);
                      }}
                      className="mt-2 flex min-h-[42px] w-full items-center justify-between gap-2 rounded-full border border-[#c9a24b]/45 bg-[#111113] px-4 py-2 text-left text-[13.5px] font-extrabold text-[#f5f5f2] transition-colors hover:border-[#c9a24b] hover:bg-white/[0.06]"
                    >
                      <span>
                        <span className="text-[#c9a24b]">✦ </span>
                        {es ? "Preguntar a ARK sobre este post" : "Ask ARK about this post"}
                        <small className="block text-[12px] font-normal text-[#a7a7ad]">
                          {es
                            ? "Abre hilo con contexto autorizado · pregunta lo que quieras"
                            : "Opens thread with authorized context · ask anything"}
                        </small>
                      </span>
                      <span aria-hidden className="text-[#c9a24b]">→</span>
                    </button>

                    {/* Expandable replies */}
                    {commentsOpen && (
                      <div className="mt-2.5 border-t border-[#2f3336] pt-2.5">
                        {replies.map((r) => (
                          <div key={r.id} className="mb-2 text-[13.5px] text-[#e7e9ea]">
                            <b className="mr-1.5 text-[#a7a7ad]">{r.author}</b>
                            {r.text}
                          </div>
                        ))}
                        <form onSubmit={(e) => handleReply(post.id, e)} className="flex items-center gap-2">
                          <input
                            value={replyDrafts[post.id] ?? ""}
                            onChange={(e) => setReplyDrafts((p) => ({ ...p, [post.id]: e.target.value }))}
                            placeholder={es ? "Publica tu respuesta…" : "Post your reply…"}
                            className="min-h-[40px] min-w-0 flex-1 bg-transparent text-[15px] text-[#e7e9ea] placeholder:text-[#71767b] outline-none"
                          />
                          <button
                            type="submit"
                            className="min-h-[34px] rounded-full bg-[#1d9bf0] px-4 text-[13px] font-extrabold text-white"
                          >
                            {es ? "Responder" : "Reply"}
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>

      {/* PROFILE @itakaark (exact ark305-chat.html replication) */}
      <div className={surface === "profile" ? "flex flex-col gap-4 px-4 pt-3 pb-10" : "hidden"}>
        <div className="flex items-center gap-4">
          <div className="grid size-[74px] shrink-0 place-items-center rounded-full border-2 border-[#33333a] bg-[#17171a] text-xl font-extrabold text-white">
            FA
          </div>
          <div>
            <b className="block text-[20px] text-[#f5f5f2]">Felipe Ark Lorck</b>
            <small className="text-[13.5px] text-[#a7a7ad]">@itakaark · ARK305 · DEMO</small>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-[18px] border border-[#26262b] bg-[#111113] p-3 text-center">
          {[
            { n: String(23 + customPosts.length), l: es ? "posts (DEMO)" : "posts (DEMO)" },
            { n: "1,775", l: es ? "seguidores" : "followers" },
            { n: "8,395", l: es ? "siguiendo" : "following" },
          ].map((st) => (
            <div key={st.l}>
              <b className="block text-[17px] text-white tabular-nums">{st.n}</b>
              <small className="text-[11.5px] text-[#a7a7ad]">{st.l}</small>
            </div>
          ))}
        </div>

        <p className="flex flex-wrap items-center gap-2 text-[14px] text-[#a7a7ad]">
          <span>{es ? "Emprendedor" : "Entrepreneur"}</span>
          <span>·</span>
          <span>SaaS</span>
          <span>·</span>
          <a href="https://ark305.com" target="_blank" rel="noopener noreferrer" className="text-[#1d9bf0] underline">
            ark305.com
          </a>
        </p>

        <button
          type="button"
          onClick={() => show(es ? "Panel profesional DEMO — 4.4K vistas en 30 días." : "DEMO dashboard — 4.4K views in the last 30 days.")}
          className="w-full rounded-[16px] border border-[#26262b] bg-[#111113] p-3.5 text-left hover:border-[#33333a]"
        >
          <b className="block text-[14.5px] text-white">{es ? "Tu panel profesional (DEMO)" : "Your dashboard (DEMO)"}</b>
          <small className="text-[12.5px] text-[#a7a7ad]">
            {es ? "4.4K vistas en los últimos 30 días (DEMO)." : "4.4K views in the last 30 days (DEMO)."}
          </small>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => show(es ? "Perfil DEMO — la edición se conecta en el piloto." : "Demo profile — editing connects in the pilot.")}
            className="min-h-[40px] rounded-[12px] border border-[#33333a] bg-[#17171a] text-[13.5px] font-bold text-white"
          >
            {es ? "Editar perfil" : "Edit profile"}
          </button>
          <button
            type="button"
            onClick={() => {
              const handleText = "@itakaark · ark305.com";
              if (navigator.clipboard?.writeText) {
                void navigator.clipboard.writeText(handleText).then(
                  () => show(es ? `${handleText} copiado al portapapeles.` : `${handleText} copied to clipboard.`),
                  () => show(handleText),
                );
              } else {
                show(handleText);
              }
            }}
            className="min-h-[40px] rounded-[12px] border border-[#33333a] bg-[#17171a] text-[13.5px] font-bold text-white"
          >
            {es ? "Compartir perfil" : "Share profile"}
          </button>
        </div>

        {/* Highlights */}
        <div className="no-scrollbar flex gap-3 overflow-x-auto py-1">
          {[
            { face: "+", label: es ? "Nuevo" : "New" },
            { face: "A3", label: "ARK" },
            { face: "305", label: "Miami" },
            { face: "▶", label: "Shoot" },
            { face: "FA", label: "Llanero" },
          ].map((h) => (
            <button
              key={h.label}
              type="button"
              onClick={() => show(es ? `Destacado ${h.label} (DEMO).` : `Highlight ${h.label} (DEMO).`)}
              className="flex shrink-0 flex-col items-center gap-1"
            >
              <span className="grid size-14 place-items-center rounded-full border border-[#33333a] bg-[#17171a] text-sm font-extrabold text-white">
                {h.face}
              </span>
              <small className="text-[11px] text-[#a7a7ad]">{h.label}</small>
            </button>
          ))}
        </div>

        {/* 4 Profile Tabs */}
        <div className="grid grid-cols-4 border-b border-[#2f3336] text-[13px] font-bold">
          {(
            [
              { id: "grid", label: "Posts" },
              { id: "reels", label: "Reels" },
              { id: "reposts", label: "Reposts" },
              { id: "tagged", label: es ? "Etiquetado" : "Tagged" },
            ] as const
          ).map((pt) => (
            <button
              key={pt.id}
              type="button"
              onClick={() => setProfileTab(pt.id)}
              className={`min-h-[42px] border-b-2 ${
                profileTab === pt.id ? "border-white text-white" : "border-transparent text-[#71767b]"
              }`}
            >
              {pt.label}
            </button>
          ))}
        </div>

        {(() => {
          const tabPosts =
            profileTab === "reposts"
              ? repostedPosts
              : profileTab === "reels"
                ? allPosts.filter((p) => p.isReel)
                : profileTab === "tagged"
                  ? allPosts.filter((p) => p.authorHandle === "ark305" || /ark|305/i.test(p.caption))
                  : customPosts;
          if (tabPosts.length === 0) {
            return (
              <div className="rounded-[18px] border border-dashed border-[#33333a] p-6 text-center text-sm text-[#a7a7ad]">
                <b className="mb-1 block text-white">
                  {profileTab === "reposts"
                    ? es
                      ? "Aún sin reposts"
                      : "No reposts yet"
                    : es
                      ? "Sin elementos en esta pestaña"
                      : "Nothing in this tab yet"}
                </b>
                {profileTab === "reposts"
                  ? es
                    ? "Haz repost en Para ti y aparecerá aquí."
                    : "Repost a post in For you and it lands here."
                  : es
                    ? "Publica desde el inicio del feed para verlo aquí."
                    : "Publish from the feed composer to see it here."}
              </div>
            );
          }
          return (
            <div className="grid grid-cols-3 gap-1">
              {tabPosts.slice(0, 9).map((p) => (
                <div key={p.id} className="relative aspect-square overflow-hidden bg-[#17171a]">
                  {p.photo ? (
                    <Image src={p.photo} alt={p.authorName} fill className="object-cover" />
                  ) : (
                    <div className="grid size-full place-items-center p-2 text-center text-[11px] leading-snug text-[#f5f5f2]">
                      {p.caption.slice(0, 72)}
                    </div>
                  )}
                  {profileTab === "reels" && (
                    <span className="absolute right-1.5 bottom-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-bold text-white">
                      ▶
                    </span>
                  )}
                  {profileTab === "tagged" && (
                    <span className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-bold text-white">
                      @{p.authorHandle}
                    </span>
                  )}
                </div>
              ))}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
