"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/lib/locale";
import type { Level, Side } from "@/lib/mode";

type Labels = { label: string; profile: string; home: string; panel: string; discover: string; talent: string; academy: string; ai: string };
type PillTab = "chat" | "feed" | "calendar" | "goals" | "portals";

function IconChat({ active }: { active: boolean }) {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3l1.9 5.3L19.5 10l-5.6 1.7L12 17l-1.9-5.3L4.5 10l5.6-1.7L12 3Z" />
      <path d="M5 19.5h14" />
    </svg>
  );
}

function IconFeed({ active }: { active: boolean }) {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="3.8" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function IconCalendar({ active }: { active: boolean }) {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3.5" y="5" width="17" height="15" rx="3" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
    </svg>
  );
}

function IconGoals({ active }: { active: boolean }) {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function IconPortals({ active }: { active: boolean }) {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.1 : 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </svg>
  );
}

// ARK305 floating pill shell nav: Chat · Feed · Calendario/Calendar · Metas/Goals · Portales/Portals.
export function BottomNav({
  labels,
  locale = "es",
}: {
  labels: Labels;
  locale?: Locale;
  avatar: string | null;
  name: string;
  handle: string | null;
  side: Side;
  level: Level;
}) {
  const path = usePathname();
  const first = path.split("/")[1];
  const es = locale === "es";

  const active: PillTab =
    first === "comunidad"
      ? "feed"
      : first === "calendario"
        ? "calendar"
        : first === "goals"
          ? "goals"
          : first === "portales" || first === "panel" || first === "servicios" || first === "descubrir" || first === "perfil" || first === "actividad"
            ? "portals"
            : "chat";

  const items: { id: PillTab; href: string; label: string; icon: (on: boolean) => React.ReactNode }[] = [
    { id: "chat", href: "/?view=chat", label: "Chat", icon: (on) => <IconChat active={on} /> },
    { id: "feed", href: "/comunidad", label: "Feed", icon: (on) => <IconFeed active={on} /> },
    { id: "calendar", href: "/calendario", label: es ? "Calendario" : "Calendar", icon: (on) => <IconCalendar active={on} /> },
    { id: "goals", href: "/goals", label: es ? "Metas" : "Goals", icon: (on) => <IconGoals active={on} /> },
    { id: "portals", href: "/portales", label: es ? "Portales" : "Portals", icon: (on) => <IconPortals active={on} /> },
  ];

  return (
    <nav
      aria-label={labels.label}
      className="fixed inset-x-0 z-40 mx-auto grid h-[64px] w-[min(calc(100%-24px),412px)] grid-cols-5 items-center rounded-full border border-white/14 bg-[#0B0C0E]/94 px-1.5 shadow-[0_18px_48px_-12px_rgb(0_0_0/0.88)] backdrop-blur-xl"
      style={{ bottom: "calc(16px + env(safe-area-inset-bottom))" }}
    >
      {items.map((item) => {
        const on = active === item.id;
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-label={item.label}
            aria-current={on ? "page" : undefined}
            className={`flex h-[50px] flex-col items-center justify-center gap-0.5 rounded-full px-1 transition-colors ${
              on
                ? "border border-[#c9a24b]/40 bg-[#c9a24b]/14 text-[#c9a24b]"
                : "text-white/55 hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            {item.icon(on)}
            <span className="max-w-full truncate text-[10px] leading-none font-semibold tracking-[-0.01em]">
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
