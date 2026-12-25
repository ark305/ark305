"use client";

import { useEffect, useState } from "react";
import {
  arkApiReady,
  DEMO_NEARBY_PROVIDERS,
  getAccessToken,
  getNearbyProviders,
  type NearbyProvider,
} from "@/lib/ark-api";
import { dict } from "@/lib/dict";
import type { Locale } from "@/lib/locale";

const BRICKELL = { latitude: 25.7617, longitude: -80.1918 };
const RADII = [2, 5, 15, 50] as const;

type DisplayProvider = NearbyProvider & { label?: string };

export function NearbyLive({ locale }: { locale: Locale }) {
  const t = dict(locale);
  const n = t.api.nearby;

  const [radiusKm, setRadiusKm] = useState<number>(5);
  const [origin, setOrigin] = useState(BRICKELL);
  const [usingGps, setUsingGps] = useState(false);
  const [locating, setLocating] = useState(false);
  const [live, setLive] = useState(false);
  const [items, setItems] = useState<DisplayProvider[]>(DEMO_NEARBY_PROVIDERS);

  useEffect(() => {
    let active = true;
    (async () => {
      const token = arkApiReady ? await getAccessToken() : null;
      if (!active) return;
      if (!arkApiReady || !token) {
        setLive(false);
        setItems(DEMO_NEARBY_PROVIDERS.filter((p) => p.distanceKm <= radiusKm));
        return;
      }
      try {
        const res = await getNearbyProviders({ ...origin, radiusKm });
        if (!active) return;
        setItems(res.items);
        setLive(true);
      } catch {
        if (!active) return;
        setLive(false);
        setItems(DEMO_NEARBY_PROVIDERS.filter((p) => p.distanceKm <= radiusKm));
      }
    })();
    return () => {
      active = false;
    };
  }, [origin, radiusKm]);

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
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
            live ? "bg-teal/15 text-teal" : "border border-gold/30 bg-gold/10 text-gold-soft"
          }`}
        >
          {live ? t.api.liveBadge : t.api.demoBadge}
        </span>
      </div>

      {/* Radar / coordinate map preview */}
      <div className="relative flex h-40 items-center justify-center overflow-hidden rounded-[18px] border border-teal/20 bg-gradient-to-b from-teal-deep/40 to-ink-2">
        <div className="absolute size-36 rounded-full border border-teal/20" />
        <div className="absolute size-24 rounded-full border border-teal/25" />
        <div className="absolute size-12 rounded-full border border-teal/35" />
        <span className="relative z-10 size-3 rounded-full bg-teal shadow-[0_0_16px_4px_rgba(127,194,183,0.7)]" />
        {items.slice(0, 8).map((p, idx) => {
          const ratio = Math.min(0.88, Math.max(0.22, p.distanceKm / Math.max(radiusKm, 1)));
          const angle = ((idx * 137.5) % 360) * (Math.PI / 180);
          const x = Math.cos(angle) * ratio * 66;
          const y = Math.sin(angle) * ratio * 58;
          return (
            <span
              key={p.providerId}
              title={`${p.label ?? p.providerId} · ${n.away(p.distanceKm)}`}
              className="absolute z-10 flex size-3.5 items-center justify-center rounded-full bg-gold shadow-[0_0_12px_2px_rgba(216,177,112,0.6)]"
              style={{ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` }}
            />
          );
        })}
        <span className="absolute bottom-2 left-3 text-[10px] font-semibold text-cream/70">
          {usingGps ? n.originGps : n.originBrickell}
        </span>
        <span className="absolute right-3 bottom-2 text-[10px] font-semibold text-teal tabular-nums">
          {origin.latitude.toFixed(3)}, {origin.longitude.toFixed(3)}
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

      {items.length === 0 ? (
        <p className="py-3 text-center text-xs text-mute">{n.empty}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((p) => (
            <div key={p.providerId} className="flex items-center justify-between gap-3 rounded-[16px] border border-white/10 bg-white/[0.03] px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-bold text-white">{p.label ?? `Provider ${p.providerId.slice(0, 8)}`}</p>
                <p className="text-[11px] text-mute">
                  {formatAge(p.ageSeconds)}
                  {p.latitude !== undefined && p.longitude !== undefined ? ` · ${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}` : ""}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-gold/15 px-2.5 py-1 text-[11px] font-bold text-gold-soft tabular-nums">
                {n.away(p.distanceKm)}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
