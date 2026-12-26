"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Level, Side } from "@/lib/mode";

type Labels = { label: string; profile: string; home: string; panel: string; discover: string; talent: string; academy: string; ai: string };
type PillTab = "chat" | "activity" | "ideas" | "goals" | "portals";

function IconChat({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 12a8.5 8.5 0 0 1-12.5 7.5L3 21l1.5-5.5A8.5 8.5 0 1 1 21 12Z" />
    </svg>
  );
}

function IconActivity({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polyline points="22 12 18 12 15 20 9 4 6 12 2 12" />
    </svg>
  );
}

function IconIdeas({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V18h6v-1.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2Z" />
    </svg>
  );
}

function IconGoals({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </svg>
  );
}

function IconPortals({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="7" height="7" rx="2" />
      <rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" />
      <rect x="14" y="14" width="7" height="7" rx="2" />
    </svg>
  );
}

// Muse-style minimal floating pill bottom nav: 5 icons only — Chat, Activity, Ideas, Goals, Portals.
export function BottomNav({
  labels,
}: {
  labels: Labels;
  avatar: string | null;
  name: string;
  handle: string | null;
  side: Side;
  level: Level;
}) {
  const path = usePathname();
  const first = path.split("/")[1];

  const active: PillTab =
    first === "actividad"
      ? "activity"
      : first === "ideas"
        ? "ideas"
        : first === "goals"
          ? "goals"
          : first === "portales" || first === "servicios" || first === "panel" || first === "comunidad" || first === "descubrir" || first === "perfil"
            ? "portals"
            : "chat";

  const items: { id: PillTab; href: string; label: string; icon: (on: boolean) => React.ReactNode }[] = [
    { id: "chat", href: "/", label: "Chat", icon: (on) => <IconChat active={on} /> },
    { id: "activity", href: "/actividad", label: "Activity", icon: (on) => <IconActivity active={on} /> },
    { id: "ideas", href: "/ideas", label: "Ideas", icon: (on) => <IconIdeas active={on} /> },
    { id: "goals", href: "/goals", label: "Goals", icon: (on) => <IconGoals active={on} /> },
    { id: "portals", href: "/portales", label: "Portals", icon: (on) => <IconPortals active={on} /> },
  ];

  return (
    <nav
      aria-label={labels.label}
      className="fixed inset-x-0 z-40 mx-auto flex h-[58px] w-fit max-w-[calc(100%-32px)] items-center gap-1.5 rounded-full border border-white/14 bg-[#0D0E10]/92 px-2 shadow-[0_18px_48px_-12px_rgb(0_0_0/0.85)] backdrop-blur-xl"
      style={{ bottom: "calc(18px + env(safe-area-inset-bottom))" }}
    >
      {items.map((item) => {
        const on = active === item.id;
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-label={item.label}
            aria-current={on ? "page" : undefined}
            className={`flex size-11 items-center justify-center rounded-full transition-colors ${
              on ? "bg-white text-black" : "text-white/55 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            {item.icon(on)}
          </Link>
        );
      })}
    </nav>
  );
}
