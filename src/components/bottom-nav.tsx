"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { Level, Side } from "@/lib/mode";

type Labels = { label: string; profile: string; home: string; panel: string; discover: string; talent: string; academy: string; ai: string };
type PillTab = "home" | "social" | "ai" | "bundles" | "profile";

function IconHome({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20h14V9.5" />
    </svg>
  );
}

function IconSocial({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function IconArkAi() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3Z" />
    </svg>
  );
}

function IconBundles({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 2 3 7l9 5 9-5-9-5Z" />
      <path d="M3 12l9 5 9-5" />
      <path d="M3 17l9 5 9-5" />
    </svg>
  );
}

function IconProfile({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20a8 8 0 0 1 16 0" />
    </svg>
  );
}

// Muse-style minimal floating pill bottom nav: Home, Social, ARK AI (central action), Bundles, Profile.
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
  const searchParams = useSearchParams();
  const first = path.split("/")[1];
  const isChatForced = path === "/" && (searchParams.get("view") === "chat" || Boolean(searchParams.get("q")));

  const active: PillTab =
    isChatForced
      ? "ai"
      : first === "comunidad"
        ? "social"
        : first === "servicios" || first === "descubrir" || first === "talento"
          ? "bundles"
          : first === "perfil" || first === "portales" || first === "panel" || first === "actividad"
            ? "profile"
            : "home";

  const items: { id: PillTab; href: string; label: string; center?: boolean; icon: (on: boolean) => React.ReactNode }[] = [
    { id: "home", href: "/", label: "Home", icon: (on) => <IconHome active={on} /> },
    { id: "social", href: "/comunidad", label: "Social", icon: (on) => <IconSocial active={on} /> },
    { id: "ai", href: "/?view=chat", label: "ARK AI", center: true, icon: () => <IconArkAi /> },
    { id: "bundles", href: "/servicios", label: "Bundles", icon: (on) => <IconBundles active={on} /> },
    { id: "profile", href: "/perfil", label: "Profile", icon: (on) => <IconProfile active={on} /> },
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
              item.center
                ? on
                  ? "bg-white text-black ring-2 ring-white/40"
                  : "bg-white text-black hover:opacity-90"
                : on
                  ? "bg-white/18 text-white"
                  : "text-white/55 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            {item.icon(on)}
          </Link>
        );
      })}
    </nav>
  );
}
