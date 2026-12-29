"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Locale } from "@/lib/locale";
import { savePref } from "@/lib/prefs";

export function HomeStartSwitch({
  initial,
  locale,
}: {
  initial: "ai" | "feed";
  locale: Locale;
}) {
  const es = locale === "es";
  const router = useRouter();
  const [choice, setChoice] = useState<"ai" | "feed">(initial);

  const select = (next: "ai" | "feed") => {
    setChoice(next);
    savePref("home", next);
    router.refresh();
  };

  return (
    <section className="flex flex-col gap-3 rounded-[22px] border border-white/10 bg-white/[0.025] p-4">
      <div className="flex flex-col gap-0.5">
        <p className="text-[11px] font-semibold tracking-[0.12em] text-mute uppercase">
          {es ? "Inicio: Chat / Feed" : "Default home: Chat / Feed"}
        </p>
        <p className="text-xs text-mute">
          {es
            ? "Elige si prefieres abrir primero Chat (ARK AI) o el Feed."
            : "Choose whether ARK opens to Chat (ARK AI) or the Feed first."}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1.5 rounded-full border border-white/10 bg-white/[0.03] p-1">
        <button
          type="button"
          aria-pressed={choice === "ai"}
          onClick={() => select("ai")}
          className={`h-9 rounded-full text-xs font-semibold transition-colors ${
            choice === "ai" ? "bg-white text-black" : "text-mute hover:text-white"
          }`}
        >
          Chat
        </button>
        <button
          type="button"
          aria-pressed={choice === "feed"}
          onClick={() => select("feed")}
          className={`h-9 rounded-full text-xs font-semibold transition-colors ${
            choice === "feed" ? "bg-white text-black" : "text-mute hover:text-white"
          }`}
        >
          Feed
        </button>
      </div>

      <div className="flex items-center gap-2 border-t border-white/8 pt-3">
        <Link
          href="/actividad"
          className="flex h-9 flex-1 items-center justify-center rounded-full border border-white/12 text-xs font-semibold text-white transition-colors hover:border-white/30"
        >
          Activity
        </Link>
        <Link
          href="/portales"
          className="flex h-9 flex-1 items-center justify-center rounded-full border border-white/12 text-xs font-semibold text-white transition-colors hover:border-white/30"
        >
          {es ? "Portales" : "Portals"}
        </Link>
      </div>
    </section>
  );
}
