"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { defaultEntry, getItem } from "@/lib/catalog";
import { day } from "@/lib/day-store";
import { dict } from "@/lib/dict";
import type { Locale } from "@/lib/locale";
import { FOLLOWING, formatCount, formatPrice, getProfile, posts, profiles, type Post } from "@/lib/mock-data";
import { LEVEL_COLOR, type Level, type Side } from "@/lib/mode";
import { savePref } from "@/lib/prefs";
import { taste, useTaste } from "@/lib/taste";
import { IconArrow, IconBookmark, IconChevron, IconComment, IconCrown, IconDots, IconHeart, IconPeople, IconPlay, IconPlus, IconShare, IconSparkle } from "./icons";
import { NextStep } from "./next-step";
import { Photo } from "./photo";
import { SidePill } from "./side-switch";
import { useToast } from "./toast";

type Tab = "forYou" | "following";
type FeedSurface = "home" | "itakaark";
export type StoryPerson = { handle: string; name: string; photo: string | null };
type ClientReasonKind = "lead" | "money" | "nearby" | "response";
type Ranked = { post: Post; explore: boolean; reason: ClientReasonKind };

function reasonLabel(kind: ClientReasonKind, area: string, locale: Locale): string {
  const es = locale === "es";
  if (kind === "lead") return es ? "Lead · Oportunidad comercial" : "Lead · Commercial opportunity";
  if (kind === "money") return es ? "Ingreso · Servicio vendible en bundle" : "Revenue · Bundle-ready service";
  if (kind === "nearby") return es ? `Evento / talento cercano · ${area}` : `Nearby event / talent · ${area}`;
  return es ? "Respuesta rápida · Alta intención" : "Fast response · High intent";
}

// Ranking orientado al cliente: prioriza leads, dinero/servicios vendibles, eventos cercanos y respuestas (no likes).
function rankForClient(list: Post[], scores: Partial<Record<Post["topic"], number>>, home: Post["exp"]): Ranked[] {
  const scored = list.map((post, i) => {
    const author = getProfile(post.author);
    const hasService = Boolean(post.service);
    const isBusiness = post.exp === "business";
    const isNearby = Boolean(author?.near);
    const hasCta = Boolean(post.cta);

    const leadWeight = isBusiness ? 40 : 0;
    const moneyWeight = hasService ? 35 : 0;
    const nearbyWeight = isNearby ? 25 : 0;
    const responseWeight = hasCta ? 20 : 10;

    let reason: ClientReasonKind = "response";
    if (leadWeight >= moneyWeight && leadWeight > 0) reason = "lead";
    else if (moneyWeight > 0) reason = "money";
    else if (nearbyWeight > 0) reason = "nearby";

    const score =
      leadWeight +
      moneyWeight +
      nearbyWeight +
      responseWeight +
      (scores[post.topic] ?? 0) * 2 +
      (list.length - i) * 0.2 -
      (post.exp === home ? 0 : 8);

    return { post, score, reason };
  });
  scored.sort((a, b) => b.score - a.score);
  const out: Ranked[] = [];
  const pool = [...scored];
  while (pool.length) {
    const explore = out.length % 6 === 5 && pool.length > 1;
    const pick = explore ? pool.splice(pool.length - 1, 1)[0] : pool.shift()!;
    out.push({ post: pick.post, explore, reason: pick.reason });
  }
  return out;
}

// Inicio en modo Buscar: la red social de ARK305, según tu experiencia.
export function Feed({
  locale,
  level,
  levelName,
  me,
  people,
  side,
  labels,
  initialTaste,
  signedIn,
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
  const t = dict(locale);
  const es = locale === "es";
  const router = useRouter();
  const [surface, setSurface] = useState<FeedSurface>("home");
  const [tab, setTab] = useState<Tab>("forYou");
  const state = useTaste();
  const vip = level === "vip";
  const business = side === "business";
  const home: Post["exp"] = business ? "business" : "lifestyle";

  const switchLocale = (next: Locale) => {
    if (next === locale) return;
    savePref("lang", next);
    router.refresh();
  };

  useEffect(() => {
    taste.init(initialTaste, signedIn);
  }, [initialTaste, signedIn]);

  // Ranking orientado al cliente: leads, ingresos/servicios, eventos cercanos y respuestas (no likes).
  const ranked = useMemo(() => {
    const base = posts.filter((p) => !state.hidden.includes(p.id) && getProfile(p.author));
    const mine = base.filter((p) => p.exp === home);
    if (tab === "following") {
      return rankForClient(
        mine.filter((p) => FOLLOWING.includes(p.author)),
        state.taste,
        home,
      );
    }
    const others = base.filter((p) => p.exp !== home).slice(0, Math.ceil(mine.length / 4));
    return rankForClient([...mine, ...others], state.taste, home);
  }, [home, state.hidden, state.taste, tab]);

  const stories = [...people, ...profiles.filter((p) => !p.private)]
    .filter((p, i, all) => p.handle !== me?.handle && all.findIndex((x) => x.handle === p.handle) === i)
    .slice(0, 14);

  const itakaPosts = useMemo(
    () => [
      {
        id: "itaka-1",
        time: es ? "Hace 2h · DEMO" : "2h ago · DEMO",
        reason: es ? "Evento cercano · San Jose" : "Nearby event · San Jose",
        text: es
          ? "Encuentro Itaka IRL este jueves en San Jose: founders, creadores y operadores locales cerrando bundles reales."
          : "Itaka IRL meetup this Thursday in San Jose: local founders, creators, and operators closing real bundles.",
        prompt: es
          ? "Organiza mi asistencia y networking para el encuentro Itaka IRL en San Jose este jueves"
          : "Organize my attendance and networking plan for the Itaka IRL meetup in San Jose this Thursday",
      },
      {
        id: "itaka-2",
        time: es ? "Hace 6h · DEMO" : "6h ago · DEMO",
        reason: es ? "Lead · Oportunidad comercial" : "Lead · Commercial opportunity",
        text: es
          ? "3 negocios locales pidieron paquete Website + GoHighLevel CRM + producción audiovisual esta semana. ¿Quién tiene capacidad?"
          : "3 local businesses requested a Website + GoHighLevel CRM + video production bundle this week. Who has capacity?",
        prompt: es
          ? "Construye una propuesta comercial de Website + GoHighLevel CRM + video para estos 3 leads DEMO"
          : "Build a commercial bundle proposal with Website + GoHighLevel CRM + video for these 3 DEMO leads",
      },
      {
        id: "itaka-3",
        time: es ? "Ayer · DEMO" : "Yesterday · DEMO",
        reason: es ? "Respuesta rápida · Alta intención" : "Fast response · High intent",
        text: es
          ? "Sprint editorial de 7 días: Reels + LinkedIn + carruseles listos para aprobar desde ARK AI en menos de 10 minutos."
          : "7-day editorial sprint: Reels + LinkedIn + carousels ready to approve in ARK AI in under 10 minutes.",
        prompt: es
          ? "Prepara un sprint de contenido de 7 días estilo @itakaark con Reels, LinkedIn y carruseles"
          : "Prepare a 7-day @itakaark-style content sprint with Reels, LinkedIn, and carousels",
      },
    ],
    [es],
  );

  return (
    <div className="flex flex-col gap-5 pt-5 pb-10">
      <header className="flex flex-col gap-3 px-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-[28px] leading-none font-semibold tracking-[-0.02em] text-white">
              Feed
            </h1>
            <span className="rounded-full border border-[#c9a24b]/40 bg-[#c9a24b]/12 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#c9a24b] uppercase">
              DEMO
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <SidePill side={side} label={labels.other} />
            <div className="flex items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.03] p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => switchLocale("es")}
                aria-pressed={locale === "es"}
                className={`rounded-full px-2 py-1 transition-colors ${locale === "es" ? "bg-white text-black" : "text-mute"}`}
              >
                ES
              </button>
              <button
                type="button"
                onClick={() => switchLocale("en")}
                aria-pressed={locale === "en"}
                className={`rounded-full px-2 py-1 transition-colors ${locale === "en" ? "bg-white text-black" : "text-mute"}`}
              >
                EN
              </button>
            </div>
            <Link href="/niveles" className="glass hidden h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-cream sm:flex">
              {vip ? <IconCrown size={13} stroke="#D8B170" weight={2} /> : <span className="size-2 rounded-full" style={{ background: LEVEL_COLOR[level] }} />}
              {levelName}
            </Link>
          </div>
        </div>

        {/* Switch interno: Inicio | Perfil @itakaark */}
        <div
          className="grid grid-cols-2 gap-1 rounded-full border border-white/12 bg-white/[0.03] p-1 text-xs font-semibold"
          role="tablist"
          aria-label={es ? "Sección del Feed" : "Feed section"}
        >
          <button
            type="button"
            role="tab"
            aria-selected={surface === "home"}
            onClick={() => setSurface("home")}
            className={`h-8 rounded-full transition-colors ${surface === "home" ? "bg-white text-black" : "text-mute hover:text-white"}`}
          >
            {es ? "Inicio" : "Home"}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={surface === "itakaark"}
            onClick={() => setSurface("itakaark")}
            className={`h-8 rounded-full transition-colors ${surface === "itakaark" ? "bg-[#c9a24b] text-black" : "text-mute hover:text-white"}`}
          >
            {es ? "Perfil @itakaark" : "Profile @itakaark"}
          </button>
        </div>

        <div className="rounded-2xl border border-[#c9a24b]/25 bg-[#c9a24b]/[0.06] px-3.5 py-2 text-[12px] text-cream">
          <strong className="mr-1.5 text-[#c9a24b]">DEMO</strong>
          {es
            ? "Timeline rankeado hacia el cliente: leads, ingresos, eventos cercanos y respuestas (no likes)."
            : "Client-first ranking: leads, revenue, nearby events, and fast responses (not likes)."}
        </div>
      </header>

      {surface === "itakaark" ? (
        <section className="flex flex-col gap-4 px-4">
          <div className="flex flex-col gap-3 rounded-[24px] border border-[#c9a24b]/35 bg-white/[0.03] p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-full border border-[#c9a24b]/50 bg-[#c9a24b]/15 font-display text-lg font-bold text-[#c9a24b]">
                  IA
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Itaka · ARK305</h2>
                  <p className="text-xs text-[#c9a24b]">@itakaark · DEMO</p>
                </div>
              </div>
              <Link
                href={`/?view=chat&q=${encodeURIComponent(
                  es
                    ? "Muéstrame cómo colaborar o crear un bundle con @itakaark esta semana"
                    : "Show me how to collaborate or build a bundle with @itakaark this week",
                )}`}
                className="rounded-full bg-[#c9a24b] px-3.5 py-2 text-xs font-bold text-black"
              >
                {es ? "Preguntar a ARK" : "Ask ARK"}
              </Link>
            </div>
            <p className="text-[13px] leading-relaxed text-cream/85">
              {es
                ? "Comunidad IRL, oportunidades comerciales y ejecución real en San Jose y 8 mercados. Perfil de demostración."
                : "IRL community, commercial opportunities, and real execution across San Jose and 8 markets. Demo profile."}
            </p>
          </div>

          <div className="flex flex-col gap-3">
            {itakaPosts.map((item) => (
              <article
                key={item.id}
                className="flex flex-col gap-3 rounded-[22px] border border-white/12 bg-white/[0.025] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full border border-[#c9a24b]/35 bg-[#c9a24b]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#c9a24b]">
                    {es ? "Por qué este post:" : "Why this post:"} {item.reason}
                  </span>
                  <span className="text-[11px] text-mute">{item.time}</span>
                </div>
                <p className="text-[14px] leading-relaxed text-cream">{item.text}</p>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-mute">@itakaark</span>
                  <Link
                    href={`/?view=chat&q=${encodeURIComponent(item.prompt)}`}
                    className="flex h-8 items-center gap-1.5 rounded-full border border-[#c9a24b]/40 bg-[#c9a24b]/12 px-3 text-xs font-semibold text-[#c9a24b] hover:bg-[#c9a24b]/20"
                  >
                    <IconSparkle size={13} stroke="#c9a24b" weight={2} />
                    {es ? "Preguntar a ARK" : "Ask ARK"}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : (
        <>
          <NextStep locale={locale} />

      {/* Historias */}
      <div className="no-scrollbar flex gap-3.5 overflow-x-auto px-4">
        <Link href={me ? "/perfil/editar" : "/entrar"} className="flex w-[70px] shrink-0 flex-col items-center gap-1.5">
          <span className="relative size-[66px] rounded-full border border-white/15 p-[3px]">
            <span className="relative block size-full overflow-hidden rounded-full">
              <Photo src={me?.photo} name={me?.name ?? ""} sizes="66px" />
            </span>
            <span className="absolute -right-0.5 -bottom-0.5 flex size-[22px] items-center justify-center rounded-full bg-cream ring-2 ring-ink">
              <IconPlus size={13} stroke="#08090B" weight={2.6} />
            </span>
          </span>
          <span className="w-full truncate text-center text-[11px] text-mute">{t.feed.yourStory}</span>
        </Link>
        {stories.map((p) => (
          <Link key={p.handle} href={`/@${p.handle}`} className="flex w-[70px] shrink-0 flex-col items-center gap-1.5">
            <span className="gold-grad size-[66px] rounded-full p-[2.5px]">
              <span className="block size-full rounded-full bg-ink p-[2px]">
                <span className="relative block size-full overflow-hidden rounded-full">
                  <Photo src={p.photo} name={p.name} sizes="60px" />
                </span>
              </span>
            </span>
            <span className="w-full truncate text-center text-[11px] text-cream/85">{p.name}</span>
          </Link>
        ))}
      </div>

      {/* ARK IA: un toque para volver a la conversación sin perder contexto */}
      <Link
        href="/?view=chat"
        className="mx-4 flex flex-col gap-3 rounded-[26px] border p-4"
        style={
          business
            ? { borderColor: "#8FB0D040", background: "radial-gradient(120% 100% at 0% 0%, #8FB0D033 0%, #8FB0D00d 55%, #0b0c0f 100%)" }
            : { borderColor: "#7FC2B740", background: "radial-gradient(120% 100% at 0% 0%, #7FC2B733 0%, #7FC2B70d 55%, #0b0c0f 100%)" }
        }
      >
        <span className={`flex items-center gap-2 text-[15px] font-bold ${business ? "text-gold" : "text-teal"}`}>
          {business ? <IconPeople size={18} weight={1.9} /> : <IconSparkle size={18} stroke="#7FC2B7" weight={1.9} />} {business ? t.feed.teamTitle : t.feed.aiTitle}
        </span>
        <span className="flex h-12 items-center justify-between gap-2 rounded-full border border-white/10 bg-ink/60 pr-1.5 pl-4 text-[15px] text-mute">
          <span className="truncate">{business ? t.feed.teamPrompt : t.feed.aiPrompt}</span>
          <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${business ? "bg-gold" : "bg-teal"}`}>
            <IconArrow size={18} stroke="#08090B" weight={2} />
          </span>
        </span>
      </Link>

      {vip && !business && (
        <Link href="/private" className="relative mx-4 flex h-[150px] flex-col justify-end overflow-hidden rounded-[26px] border border-[#D8B170]/40 p-4">
          <Image src="https://images.unsplash.com/photo-1774423864869-702b21c2490a" alt="" fill sizes="400px" className="object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
          <span className="relative flex items-center gap-2 font-display text-2xl font-semibold text-[#EBD3A0]">
            <IconCrown size={20} stroke="#EBD3A0" weight={1.8} /> {t.feed.privateTitle}
          </span>
          <span className="relative text-sm text-cream/80">{t.feed.privateSub}</span>
        </Link>
      )}

      {/* Pestañas: Para ti / Siguiendo */}
      <div role="tablist" className="mx-4 grid grid-cols-2 border-b border-white/10">
        {(["forYou", "following"] as const).map((k) => (
          <button
            key={k}
            role="tab"
            type="button"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`-mb-px h-11 border-b-2 text-[14px] font-semibold transition-colors ${tab === k ? "border-[#c9a24b] text-white" : "border-transparent text-mute"}`}
          >
            {t.feed.tabs[k]}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-6">
        {ranked.length === 0 && <p className="px-6 py-10 text-center text-mute">{t.feed.empty}</p>}
        {ranked.map(({ post, explore, reason }, i) => (
          <Fragment key={post.id}>
            <PostCard post={post} locale={locale} explore={explore} reason={reason} saved={state.saved.includes(post.id)} expName={post.exp === "business" ? t.side.business : t.side.personal} score={state.taste[post.topic] ?? 0} />
            {i === 2 && !vip && (
              <Link href="/niveles" className="mx-4 flex items-center gap-3.5 rounded-[24px] border border-[#D8B170]/35 bg-gradient-to-br from-[#241e15] via-[#141210] to-ink p-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#f3dba6] via-[#d8b170] to-[#b48746]">
                  <IconCrown size={24} stroke="#08090B" weight={1.9} />
                </span>
                <span className="flex grow flex-col">
                  <span className="font-display text-xl font-semibold text-[#EBD3A0]">{t.feed.vipTitle}</span>
                  <span className="text-[13px] leading-snug text-cream/75">{t.feed.vipSub}</span>
                </span>
                <IconChevron size={20} stroke="#D8B170" />
              </Link>
            )}
          </Fragment>
        ))}
        {ranked.length > 0 && <p className="px-6 text-center text-[12px] text-mute">{t.feed.learned}</p>}
      </div>
        </>
      )}
    </div>
  );
}

function Caption({ text }: { text: string }) {
  return (
    <>
      {text.split(/(#[\p{L}\d_]+)/u).map((part, i) =>
        part.startsWith("#") ? (
          <span key={i} className="text-gold-soft">
            {part}
          </span>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

function PostCard({ post, locale, explore, reason, saved, expName, score }: { post: Post; locale: Locale; explore: boolean; reason: ClientReasonKind; saved: boolean; expName: string; score: number }) {
  const t = dict(locale);
  const { show } = useToast();
  const [liked, setLiked] = useState(false);
  const [menu, setMenu] = useState(false);
  const [arkSheet, setArkSheet] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const author = getProfile(post.author)!;
  const service = post.service ? getItem(post.service) : undefined;
  const tag = post.exp === "business" ? "#D8B170" : "#7FC2B7";
  const es = locale === "es";
  const serviceTitle = service ? service.name[locale] : author.role[locale];
  const arkActions = es
    ? [
        {
          label: "Analizar publicación",
          prompt: `Analiza la publicación de ${author.name} (@${author.handle}) sobre "${serviceTitle}" en ${author.area}`,
        },
        {
          label: "Preparar contenido similar",
          prompt: `Prepara una estrategia de contenido con Reels, LinkedIn y carrusel inspirada en ${author.name} (@${author.handle}): ${serviceTitle}`,
        },
        {
          label: "Encontrar proveedor / talento",
          prompt: `Organiza mi día personal con un proveedor como ${author.name} (${serviceTitle}) en ${author.area}`,
        },
        {
          label: "Crear bundle con estos servicios",
          prompt: `Construye un paquete comercial con servicios como ${serviceTitle} (${author.name}) más website, CRM GoHighLevel y campañas`,
        },
      ]
    : [
        {
          label: "Analyze post",
          prompt: `Analyze the post by ${author.name} (@${author.handle}) featuring "${serviceTitle}" in ${author.area}`,
        },
        {
          label: "Prepare similar content",
          prompt: `Prepare a content strategy with editable Reels, LinkedIn, and carousel drafts inspired by ${author.name} (@${author.handle}): ${serviceTitle}`,
        },
        {
          label: "Find provider / talent",
          prompt: `Organize my personal day with a provider like ${author.name} (${serviceTitle}) in ${author.area}`,
        },
        {
          label: "Build bundle from this",
          prompt: `Build a commercial growth bundle combining services like ${serviceTitle} (${author.name}) with website, GoHighLevel CRM, and paid campaigns`,
        },
      ];

  // Si te quedas mirando el post un rato, cuenta como interés (una vez por post).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(
      ([e]) => {
        clearTimeout(timer);
        if (e.isIntersecting) timer = setTimeout(() => taste.seen(post.id, post.topic), 2500);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      clearTimeout(timer);
      io.disconnect();
    };
  }, [post.id, post.topic]);

  async function share() {
    try {
      await navigator.clipboard.writeText(`${location.origin}/@${author.handle}`);
      show(t.common.copied);
    } catch {
      show(t.common.copyFailed);
    }
  }

  const why = explore ? t.feed.whyNew : score >= 4 ? t.feed.whyTopic(t.feed.topics[post.topic]) : t.feed.whyExp(expName);
  const clientWhy = reasonLabel(reason, author.area, locale);

  return (
    <article ref={ref} className="mx-3 flex flex-col gap-3 rounded-[24px] border border-white/10 bg-white/[0.02] py-3.5">
      <div className="px-4">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c9a24b]/35 bg-[#c9a24b]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#c9a24b]">
          <span>{es ? "Por qué este post:" : "Why this post:"}</span>
          <span className="text-cream">{clientWhy}</span>
        </span>
      </div>
      <div className="flex items-center gap-3 px-4">
        <Link href={`/@${author.handle}`} className="flex min-w-0 grow items-center gap-3">
          <span className="relative size-10 shrink-0 overflow-hidden rounded-full ring-1 ring-white/15">
            <Photo src={author.photo} name={author.name} sizes="40px" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="flex items-center gap-2 text-[15px] font-bold text-white">
              <span className="truncate">{author.name}</span>
              <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide text-ink" style={{ background: tag }}>
                {expName}
              </span>
            </span>
            <span className="truncate text-[12px] text-mute">
              {t.kinds[author.kind]} · {author.role[locale]} · {author.area}
            </span>
          </span>
        </Link>
        <button type="button" aria-label={t.feed.more} onClick={() => setMenu(true)} className="flex size-9 shrink-0 items-center justify-center rounded-full">
          <IconDots size={22} stroke="#EFE6D8" weight={2.4} />
        </button>
      </div>

      <div className="relative mx-2 aspect-[4/5] overflow-hidden rounded-[24px] bg-raised">
        <Image src={post.photo} alt="" fill sizes="(max-width: 430px) 100vw, 414px" className="object-cover" />
        {post.kind === "reel" && (
          <span className="glass absolute top-3 right-3 flex size-9 items-center justify-center rounded-full">
            <IconPlay size={16} stroke="#FFFFFF" weight={1} />
          </span>
        )}
        {service && (
          <div className="glass absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-[18px] p-2 pl-3">
            <span className="flex min-w-0 grow flex-col">
              <span className="truncate text-[14px] font-bold text-white">{service.name[locale]}</span>
              <span className="text-[12px] text-cream/75">
                DEMO · {formatPrice(service.price, locale)}
                {service.unit === "h" ? " / h" : service.unit === "p" ? (locale === "es" ? " / persona" : " / person") : ""}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                day.add([defaultEntry(service.id)]);
                taste.bump(post.topic, "book");
                show(t.feed.added);
              }}
              className="gold-grad h-10 shrink-0 rounded-full px-4 text-[13px] font-bold text-ink"
            >
              {t.feed.addToDay}
            </button>
          </div>
        )}
        {post.cta && (
          <Link
            href={post.cta.href}
            onClick={() => taste.bump(post.topic, "book")}
            className="glass absolute inset-x-3 bottom-3 flex h-12 items-center justify-between rounded-[18px] pr-2 pl-4 text-[14px] font-bold text-white"
          >
            {t.feed.cta[post.cta.label]}
            <span className="gold-grad flex size-8 items-center justify-center rounded-full">
              <IconArrow size={16} stroke="#08090B" weight={2.2} />
            </span>
          </Link>
        )}
      </div>

      <div className="flex items-center gap-4 px-4">
        <button
          type="button"
          aria-label={t.feed.like}
          aria-pressed={liked}
          onClick={() => {
            if (!liked) taste.bump(post.topic, "like");
            setLiked((l) => !l);
          }}
          className="transition-transform active:scale-90"
        >
          <IconHeart size={26} stroke={liked ? "#E07A8F" : "#EFE6D8"} filled={liked} weight={1.8} />
        </button>
        <Link href={`/@${author.handle}`} aria-label={t.feed.comment}>
          <IconComment size={25} stroke="#EFE6D8" weight={1.8} />
        </Link>
        <button type="button" aria-label={t.feed.share} onClick={share}>
          <IconShare size={24} stroke="#EFE6D8" weight={1.8} />
        </button>
        <button
          type="button"
          onClick={() => setArkSheet(true)}
          className="flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-white transition-colors hover:border-white/35 hover:bg-white/12"
        >
          <IconSparkle size={13} stroke="#FFFFFF" weight={2} />
          {es ? "Preguntar a ARK" : "Ask ARK"}
        </button>
        <button
          type="button"
          aria-label={saved ? t.feed.saved : t.feed.save}
          aria-pressed={saved}
          onClick={() => {
            taste.toggleSave(post.id, post.topic);
            if (!saved) show(t.feed.saved);
          }}
          className={`ml-auto transition-transform active:scale-90 ${saved ? "text-gold" : "text-cream"}`}
        >
          <IconBookmark size={25} weight={1.8} filled={saved} />
        </button>
      </div>
      <div className="flex flex-col gap-1 px-4 text-[14px] leading-snug">
        <span className="font-bold text-white">{t.feed.likes(formatCount(post.likes + (liked ? 1 : 0), locale))}</span>
        <p className="text-cream/90">
          <span className="font-bold text-white">{author.name}</span> <Caption text={post.text[locale]} />
        </p>
      </div>

      {arkSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={() => setArkSheet(false)}>
          <div
            role="dialog"
            aria-label={es ? "Preguntar a ARK" : "Ask ARK"}
            className="flex w-full max-w-[430px] flex-col gap-2.5 rounded-t-[28px] border-t border-line bg-card px-5 pt-5"
            style={{ paddingBottom: "calc(28px + env(safe-area-inset-bottom))" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col gap-0.5 pb-1">
              <p className="text-xs font-semibold tracking-wider text-mute uppercase">ARK AI</p>
              <p className="text-sm font-semibold text-white">
                {author.name} · {serviceTitle}
              </p>
            </div>
            {arkActions.map((act) => (
              <Link
                key={act.label}
                href={`/?view=chat&q=${encodeURIComponent(act.prompt)}`}
                onClick={() => setArkSheet(false)}
                className="flex h-12 items-center justify-between rounded-[16px] border border-white/10 bg-white/[0.04] px-4 text-sm font-semibold text-white transition-colors hover:border-white/25"
              >
                <span>{act.label}</span>
                <IconArrow size={16} stroke="#FFFFFF" weight={2} />
              </Link>
            ))}
            <button type="button" onClick={() => setArkSheet(false)} className="mt-1 h-10 text-sm font-semibold text-mute">
              {t.common.close}
            </button>
          </div>
        </div>
      )}

      {menu && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={() => setMenu(false)}>
          <div
            role="dialog"
            aria-label={t.feed.more}
            className="flex w-full max-w-[430px] flex-col gap-3 rounded-t-[28px] border-t border-line bg-card px-5 pt-5"
            style={{ paddingBottom: "calc(28px + env(safe-area-inset-bottom))" }}
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-semibold text-mute">{t.feed.why}</p>
            <p className="rounded-[18px] bg-white/[0.05] px-4 py-3 text-[15px] text-cream">{why}</p>
            <button
              type="button"
              onClick={() => {
                taste.hide(post.id, post.topic);
                setMenu(false);
                show(t.feed.hiddenToast);
              }}
              className="h-12 rounded-full border border-white/10 text-[15px] font-semibold text-[#E07A8F]"
            >
              {t.feed.notInterested}
            </button>
            <button type="button" onClick={() => setMenu(false)} className="h-11 text-sm font-semibold text-mute">
              {t.common.close}
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
