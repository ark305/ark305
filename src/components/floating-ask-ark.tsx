"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { Locale } from "@/lib/locale";

export function FloatingAskArk({
  locale,
  homeStart = "ai",
}: {
  locale: Locale;
  homeStart?: "ai" | "feed";
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const onChatSurface =
    pathname === "/" &&
    (homeStart !== "feed" ||
      searchParams.get("view") === "chat" ||
      Boolean(searchParams.get("op")) ||
      Boolean(searchParams.get("thread")) ||
      Boolean(searchParams.get("post")) ||
      Boolean(searchParams.get("q")));

  if (onChatSurface) return null;

  const es = locale === "es";

  return (
    <Link
      href="/?view=chat"
      aria-label={es ? "Abrir Ask ARK y continuar conversación" : "Open Ask ARK and continue conversation"}
      className="fixed right-4 bottom-[calc(88px+env(safe-area-inset-bottom))] z-30 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#c9a24b]/55 bg-[#0b0b0d]/92 px-4 py-2 text-[13px] font-bold tracking-[-0.01em] text-[#f5f5f2] shadow-[0_12px_32px_rgba(0,0,0,0.65)] backdrop-blur-xl transition-transform hover:scale-[1.02] hover:border-[#c9a24b] active:scale-[0.98] lg:right-6 lg:bottom-6"
    >
      <span
        aria-hidden
        className="grid size-6 place-items-center rounded-full text-[11px] font-black text-[#050505]"
        style={{ background: "radial-gradient(circle at 30% 30%, #ffffff, #d9bc75 68%, #8f6f2a)" }}
      >
        ✦
      </span>
      <span>Ask ARK</span>
    </Link>
  );
}
