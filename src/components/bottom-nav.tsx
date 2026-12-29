"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/lib/locale";
import type { Level, Side } from "@/lib/mode";

type Labels = { label: string; profile: string; home: string; panel: string; discover: string; talent: string; academy: string; ai: string };
type PillTab = "chat" | "feed" | "calendar" | "goals" | "portals";

function IconChat() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1 1 21 11.5Z" />
    </svg>
  );
}

function IconFeed() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden>
      <rect x="4" y="3" width="16" height="18" rx="3" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </svg>
  );
}

function IconCalendar() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="6" width="16" height="14" rx="2.5" />
      <path d="M4 10.5h16M8.5 4v4M15.5 4v4" />
    </svg>
  );
}

function IconGoals() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function IconPortals() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </svg>
  );
}

// Exact ARK305 MVP navigation: floating pill on mobile, 228px left sidebar on desktop (lg:).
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

  const items: { id: PillTab; href: string; label: string; icon: React.ReactNode }[] = [
    { id: "chat", href: "/?view=chat", label: "Chat", icon: <IconChat /> },
    { id: "feed", href: "/comunidad", label: "Feed", icon: <IconFeed /> },
    { id: "calendar", href: "/calendario", label: es ? "Calendario" : "Calendar", icon: <IconCalendar /> },
    { id: "goals", href: "/goals", label: es ? "Metas" : "Goals", icon: <IconGoals /> },
    { id: "portals", href: "/portales", label: es ? "Portales" : "Portals", icon: <IconPortals /> },
  ];

  return (
    <nav
      aria-label={labels.label}
      className="fixed bottom-[calc(14px+env(safe-area-inset-bottom))] left-1/2 z-40 flex w-[min(520px,calc(100%-24px))] -translate-x-1/2 gap-0.5 rounded-full border border-[#33333a] bg-[#18181c]/88 p-1.5 shadow-[0_16px_44px_rgba(0,0,0,0.6)] backdrop-blur-xl transition-transform duration-150 max-lg:[[data-keyboard-open='true']_&]:pointer-events-none max-lg:[[data-keyboard-open='true']_&]:translate-y-[140%] lg:top-0 lg:right-auto lg:bottom-0 lg:left-0 lg:w-[228px] lg:translate-x-0 lg:flex-col lg:items-stretch lg:gap-1.5 lg:rounded-none lg:border-0 lg:border-r lg:border-[#26262b] lg:bg-[#0d0d0f]/96 lg:px-3.5 lg:pt-[88px] lg:pb-5 lg:shadow-none"
    >
      {items.map((item) => {
        const on = active === item.id;
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-label={item.label}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 py-1.5 text-[10.5px] font-semibold transition-colors lg:min-h-[52px] lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:rounded-[14px] lg:px-4 lg:text-[15px] ${
              on
                ? "bg-white text-[#050505]"
                : "text-[#a7a7ad] hover:bg-[#1b1b1f] hover:text-[#f5f5f2]"
            }`}
          >
            <span className="shrink-0">{item.icon}</span>
            <span className="max-w-full truncate leading-none">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
