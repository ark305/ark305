"use client";

import { useCallback, useEffect, useState } from "react";
import {
  arkApiReady,
  getAccessToken,
  getDemoNearbyProviders,
  getNearbyProviders,
  type NearbyProvider,
} from "@/lib/ark-api";
import { dict } from "@/lib/dict";
import type { Locale } from "@/lib/locale";

const BRICKELL = { latitude: 25.7617, longitude: -80.1918 };
const RADII = [2, 5, 15, 50] as const;

type DisplayProvider = NearbyProvider & { label?: string; area?: string };
type Mode = "demo" | "live" | "error";

export type ProviderDirectory = Record<string, { name: string; area: string }>;

function bearingRadians(from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }) {
  const lat1 = (from.latitude * Math.PI) / 180;
  const lat2 = (to.latitude * Math.PI) / 180;
  const dLon = ((to.longitude - from.longitude) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return Math.atan2(y, x) - Math.PI / 2;
}

export function NearbyLive({ locale, providerDirectory = {} }: { locale: Locale; providerDirectory?: ProviderDirectory }) {
  const t = dict(locale);
  const n = t.api.nearby;

  const [radiusKm, setRadiusKm] = useState<number>(5);
  const [origin, setOrigin] = useState(BRICKELL);
  const [usingGps, setUsingGps] = useState(false);
  const [locating, setLocating] = useState(false);
  const [mode, setMode] = useState<Mode>("demo");
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [items, setItems] = useState<DisplayProvider[]>(() => getDemoNearbyProviders(locale));

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    (async () => {
      const token = arkApiReady ? await getAccessToken() : null;
      if (!active) return;
      if (!arkApiReady || !token) {
        setMode("demo");
        setError(null);
        setItems(getDemoNearbyProviders(locale).filter((p) => p.distanceKm <= radiusKm));
        return;
      }
      setError(null);
      try {
        const res = await getNearbyProviders({ ...origin, radiusKm }, controller.signal);
        if (!active) return;
        setItems(res.items);
        setMode("live");
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) return;
        setMode("error");
        setItems([]);
        setError(t.api.errorLoad);
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [origin, radiusKm, locale, reloadTick, t.api.errorLoad]);

  const retry = useCallback(() => setReloadTick((v) => v + 1), []);

  const requestGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setUsingGps(true);
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const formatAge = (ageSeconds: number) => {
    if (ageSeconds < 60) return n.agoSec(Math.max(1, Math.round(ageSeconds)));
    return n.agoMin(Math.max(1, Math.round(ageSeconds / 60)));
  };

  return (
    <section className="mx-3.5 mt-3.5 flex flex-col gap-3 rounded-[24px] border border-white/10 bg-white/[0.035] p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-extrabold text-white">{n.title}</h2>
          <p className="text-[12px] text-mute">{n.sub}</p>
        </div>
        {mode !== "error" && (
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
              mode === "live" ? "bg-teal/15 text-teal" : "border border-gold/30 bg-gold/10 text-gold-soft"
            }`}
          >
            {mode === "live" ? t.api.liveBadge : t.api.demoBadge}
          </span>
        )}
      </div>

      {/* Distance radar (clearly labeled as approximate range, not a map) */}
      <div className="relative flex h-40 items-center justify-center overflow-hidden rounded-[18px] border border-teal/20 bg-gradient-to-b from-teal-deep/40 to-ink-2">
        <div className="absolute size-36 rounded-full border border-teal/20" />
        <div className="absolute size-24 rounded-full border border-teal/25" />
        <div className="absolute size-12 rounded-full border border-teal/35" />
        <span className="relative z-10 size-3 rounded-full bg-teal shadow-[0_0_16px_4px_rgba(127,194,183,0.7)]" />
        {items.slice(0, 8).map((p, idx) => {
          const ratio = Math.min(0.88, Math.max(0.22, p.distanceKm / Math.max(radiusKm, 1)));
          const angle =
            p.latitude !== undefined && p.longitude !== undefined
              ? bearingRadians(origin, { latitude: p.latitude, longitude: p.longitude })
              : ((idx * 137.5) % 360) * (Math.PI / 180);
          const x = Math.cos(angle) * ratio * 66;
          const y = Math.sin(angle) * ratio * 58;
          const dir = providerDirectory[p.providerId];
          const displayName = p.label ?? dir?.name ?? n.verifiedProvider;
          return (
            <span
              key={p.providerId}
              title={`${displayName} · ${n.away(p.distanceKm)}`}
              className="absolute z-10 flex size-3.5 items-center justify-center rounded-full bg-gold shadow-[0_0_12px_2px_rgba(216,177,112,0.6)]"
              style={{ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` }}
            />
          );
        })}
        <span className="absolute top-2 left-3 text-[10px] font-semibold text-cream/70">{n.radarNote}</span>
        <span className="absolute bottom-2 left-3 text-[10px] font-semibold text-cream/70">
          {usingGps ? n.originGps : n.originBrickell}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-semibold text-mute">{n.radius}:</span>
          {RADII.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRadiusKm(r)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                radiusKm === r ? "bg-cream text-ink" : "border border-white/10 bg-white/[0.04] text-cream"
              }`}
            >
              {r} km
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={requestGps}
          disabled={locating}
          className="rounded-full border border-teal/40 bg-teal/15 px-3 py-1 text-[11px] font-bold text-teal disabled:opacity-60"
        >
          {locating ? n.locating : n.useGps}
        </button>
      </div>

      {error ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-[16px] border border-[#E07A8F]/35 bg-[#E07A8F]/10 px-3.5 py-2.5 text-xs text-[#E07A8F]">
          <span>{error}</span>
          <button type="button" onClick={retry} className="shrink-0 rounded-full border border-[#E07A8F]/50 px-3 py-1 font-bold text-white">
            {t.api.retry}
          </button>
        </div>
      ) : items.length === 0 ? (
        <p className="py-3 text-center text-xs text-mute">{n.empty}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((p) => {
            const dir = providerDirectory[p.providerId];
            const displayName = p.label ?? dir?.name ?? n.verifiedProvider;
            const approxArea = p.area || dir?.area || n.approxArea;
            return (
              <div key={p.providerId} className="flex items-center justify-between gap-3 rounded-[16px] border border-white/10 bg-white/[0.03] px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-bold text-white">{displayName}</p>
                  <p className="text-[11px] text-mute">
                    {approxArea} · {formatAge(p.ageSeconds)}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-gold/15 px-2.5 py-1 text-[11px] font-bold text-gold-soft tabular-nums">
                  {n.away(p.distanceKm)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
