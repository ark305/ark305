"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  arkApiReady,
  formatCents,
  getAccessToken,
  getDemoGhlCalendars,
  getDemoGhlSlots,
  getDemoProviderServices,
  getGhlFreeSlots,
  listGhlCalendars,
  searchServices,
  SERVICE_CATEGORIES,
  type GhlCalendar,
  type ProviderService,
  type ServiceCategory,
} from "@/lib/ark-api";
import { dict } from "@/lib/dict";
import type { Locale } from "@/lib/locale";
import { IconChevron, IconClose, IconSearch } from "./icons";

function nextFiveDaysWindow() {
  const start = new Date();
  const end = new Date(start.getTime() + 5 * 24 * 60 * 60 * 1000);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  return { startDate: start.toISOString(), endDate: end.toISOString(), timezone };
}

const PAGE_SIZE = 50;
type Mode = "demo" | "live" | "error";

export function ServicesBrowser({ locale }: { locale: Locale }) {
  const t = dict(locale);
  const s = t.api.services;
  const cats = t.api.categories;

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ServiceCategory | "all">("all");
  const [items, setItems] = useState<ProviderService[]>(() => getDemoProviderServices(locale));
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [mode, setMode] = useState<Mode>("demo");
  const [error, setError] = useState<string | null>(null);
  const [errorSource, setErrorSource] = useState<"search" | "more" | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [loading, setLoading] = useState(false);

  const [selected, setSelected] = useState<ProviderService | null>(null);
  const [calendars, setCalendars] = useState<GhlCalendar[]>([]);
  const [activeCal, setActiveCal] = useState<string | null>(null);
  const [slots, setSlots] = useState<Record<string, string[]>>({});
  const [calLoading, setCalLoading] = useState(false);
  const [calError, setCalError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => {
      void (async () => {
        const token = arkApiReady ? await getAccessToken() : null;
        if (!active) return;
        if (!arkApiReady || !token) {
          setMode("demo");
          setError(null);
          setErrorSource(null);
          setHasMore(false);
          const norm = query.trim().toLowerCase();
          setItems(
            getDemoProviderServices(locale).filter(
              (item) =>
                item.active &&
                (category === "all" || item.category === category) &&
                (!norm || item.name.toLowerCase().includes(norm) || item.description.toLowerCase().includes(norm)),
            ),
          );
          return;
        }
        setLoading(true);
        setError(null);
        setErrorSource(null);
        try {
          const res = await searchServices(
            {
              q: query.trim() || undefined,
              category: category === "all" ? undefined : category,
              limit: PAGE_SIZE,
              offset: 0,
            },
            controller.signal,
          );
          if (!active) return;
          setItems(res.items);
          setHasMore(res.items.length === PAGE_SIZE);
          setMode("live");
        } catch (err) {
          if (!active || (err instanceof DOMException && err.name === "AbortError")) return;
          setMode("error");
          setItems([]);
          setHasMore(false);
          setError(t.api.errorLoad);
          setErrorSource("search");
        } finally {
          if (active) setLoading(false);
        }
      })();
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, category, locale, reloadTick, t.api.errorLoad]);

  const retrySearch = useCallback(() => setReloadTick((v) => v + 1), []);

  const loadMoreServices = async () => {
    if (mode !== "live" || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    setErrorSource(null);
    try {
      const res = await searchServices({
        q: query.trim() || undefined,
        category: category === "all" ? undefined : category,
        limit: PAGE_SIZE,
        offset: items.length,
      });
      setItems((prev) => [...prev, ...res.items]);
      setHasMore(res.items.length === PAGE_SIZE);
    } catch {
      setError(t.api.errorLoad);
      setErrorSource("more");
    } finally {
      setLoadingMore(false);
    }
  };

  const openAvailability = async (svc: ProviderService) => {
    setSelected(svc);
    setCalendars([]);
    setActiveCal(null);
    setSlots({});
    setCalError(null);
    setCalLoading(true);

    const token = arkApiReady ? await getAccessToken() : null;
    if (!arkApiReady || !token) {
      const demoCals = getDemoGhlCalendars(locale);
      setCalendars(demoCals);
      setActiveCal(demoCals[0]?.id ?? null);
      setSlots(getDemoGhlSlots());
      setCalLoading(false);
      return;
    }

    try {
      const res = await listGhlCalendars(svc.providerId);
      setCalendars(res.items);
      const first = res.items[0];
      if (first) {
        setActiveCal(first.id);
        const avail = await getGhlFreeSlots(first.id, { ...nextFiveDaysWindow(), providerId: svc.providerId });
        setSlots(avail.slots ?? {});
      }
    } catch {
      setCalendars([]);
      setSlots({});
      setCalError(t.api.errorLoad);
    } finally {
      setCalLoading(false);
    }
  };

  const selectCalendar = async (calId: string) => {
    if (!selected) return;
    setActiveCal(calId);
    setCalError(null);
    const token = arkApiReady ? await getAccessToken() : null;
    if (!arkApiReady || !token) {
      setSlots(getDemoGhlSlots());
      return;
    }
    setCalLoading(true);
    try {
      const avail = await getGhlFreeSlots(calId, { ...nextFiveDaysWindow(), providerId: selected.providerId });
      setSlots(avail.slots ?? {});
    } catch {
      setSlots({});
      setCalError(t.api.errorLoad);
    } finally {
      setCalLoading(false);
    }
  };

  const slotDays = Object.entries(slots).filter(([, times]) => times.length > 0);

  return (
    <div className="flex flex-col gap-4 px-4 pt-6 pb-10">
      <header className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Link href="/descubrir" className="text-[13px] font-semibold text-mute">
            ← {t.nav.discover}
          </Link>
          {mode !== "error" && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                mode === "live" ? "bg-teal/15 text-teal" : "border border-gold/30 bg-gold/10 text-gold-soft"
              }`}
            >
              {mode === "live" ? t.api.liveBadge : t.api.demoBadge}
            </span>
          )}
        </div>
        <h1 className="font-display text-[32px] leading-tight font-semibold text-white">{s.title}</h1>
        <p className="text-sm text-mute">{s.sub}</p>
      </header>

      <label className="glass flex h-[50px] items-center gap-3 rounded-full px-4">
        <IconSearch size={20} stroke="#EFE6D8" weight={2} />
        <input
          type="search"
          aria-label={s.searchPh}
          placeholder={s.searchPh}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-w-0 grow bg-transparent text-[15px] text-cream outline-none placeholder:text-mute"
        />
      </label>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {(["all", ...SERVICE_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            aria-pressed={category === cat}
            onClick={() => setCategory(cat)}
            className={`h-9 shrink-0 rounded-full px-4 text-[13px] font-semibold transition-colors ${
              category === cat ? "bg-cream text-ink" : "border border-white/10 bg-white/[0.04] text-cream"
            }`}
          >
            {cats[cat]}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-[18px] border border-[#E07A8F]/35 bg-[#E07A8F]/10 px-4 py-3 text-xs text-[#E07A8F]">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => (errorSource === "more" ? void loadMoreServices() : retrySearch())}
            className="shrink-0 rounded-full border border-[#E07A8F]/50 px-3 py-1 font-bold text-white"
          >
            {t.api.retry}
          </button>
        </div>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-mute">{s.loading}</p>
      ) : !error && items.length === 0 ? (
        <p className="py-10 text-center text-sm text-mute">{s.empty}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((svc) => (
            <button
              key={svc.id}
              type="button"
              onClick={() => void openAvailability(svc)}
              className="flex flex-col gap-2 rounded-[22px] border border-white/10 bg-white/[0.035] p-4 text-left transition-colors hover:border-white/20"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-block rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-gold-soft uppercase">
                    {cats[svc.category]}
                  </span>
                  <h2 className="mt-1.5 text-[16px] font-bold text-white">{svc.name}</h2>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[17px] font-extrabold text-cream tabular-nums">{formatCents(svc.priceCents, svc.currency, locale)}</p>
                  <p className="text-[11px] text-mute">{s.minutes(svc.durationMinutes)}</p>
                </div>
              </div>
              {svc.description && <p className="line-clamp-2 text-[13px] text-mute">{svc.description}</p>}
              <div className="flex items-center justify-between pt-1 text-[12px] font-semibold text-gold-soft">
                <span>{s.checkAvailability}</span>
                <IconChevron size={16} stroke="currentColor" />
              </div>
            </button>
          ))}
          {hasMore && (
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void loadMoreServices()}
              className="h-11 rounded-full border border-white/15 bg-white/[0.04] text-sm font-semibold text-cream disabled:opacity-60"
            >
              {loadingMore ? s.loading : s.loadMore}
            </button>
          )}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70" onClick={() => setSelected(null)}>
          <div
            role="dialog"
            aria-label={selected.name}
            className="flex max-h-[82dvh] w-full max-w-[430px] flex-col gap-4 overflow-y-auto rounded-t-[28px] border-t border-line bg-card px-5 pt-5"
            style={{ paddingBottom: "calc(28px + env(safe-area-inset-bottom))" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold tracking-wide text-gold-soft uppercase">{cats[selected.category]}</span>
                <h2 className="mt-0.5 font-display text-2xl font-semibold text-white">{selected.name}</h2>
                <p className="mt-0.5 text-sm font-bold text-cream tabular-nums">
                  {formatCents(selected.priceCents, selected.currency, locale)} · {s.minutes(selected.durationMinutes)}
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label={s.close} className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10">
                <IconClose size={18} stroke="#EFE6D8" />
              </button>
            </div>

            {selected.description && <p className="text-sm leading-relaxed text-mute">{selected.description}</p>}

            <div className="flex flex-col gap-2.5 rounded-[20px] border border-white/10 bg-white/[0.03] p-4">
              <p className="text-[13px] font-bold text-white">{s.calendars}</p>
              {calLoading ? (
                <p className="text-xs text-mute">{s.loading}</p>
              ) : calError ? (
                <div role="alert" className="flex items-center justify-between gap-2 text-xs text-[#E07A8F]">
                  <span>{calError}</span>
                  <button
                    type="button"
                    onClick={() => void (activeCal && calendars.length > 0 ? selectCalendar(activeCal) : openAvailability(selected))}
                    className="shrink-0 rounded-full border border-[#E07A8F]/50 px-3 py-1 font-bold text-white"
                  >
                    {t.api.retry}
                  </button>
                </div>
              ) : calendars.length === 0 ? (
                <p className="text-xs text-mute">{s.noCalendars}</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {calendars.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => void selectCalendar(c.id)}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                          activeCal === c.id ? "gold-grad text-ink" : "border border-white/10 bg-white/[0.05] text-cream"
                        }`}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[12px] font-semibold text-mute">{s.freeSlots}</p>
                  {slotDays.length === 0 ? (
                    <p className="text-xs text-mute">{s.noSlots}</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {slotDays.slice(0, 3).map(([day, times]) => (
                        <div key={day} className="flex flex-col gap-1">
                          <span className="text-[11px] font-semibold text-cream/80">{day}</span>
                          <div className="flex flex-wrap gap-1.5">
                            {times.slice(0, 6).map((slot) => (
                              <span key={slot} className="rounded-full border border-teal/30 bg-teal/10 px-2.5 py-1 text-[11px] font-semibold text-teal tabular-nums">
                                {slot.length > 5 && slot.includes("T") ? slot.slice(11, 16) : slot}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
