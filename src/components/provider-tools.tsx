"use client";

import { useCallback, useEffect, useState } from "react";
import {
  applyAsProvider,
  ArkApiError,
  arkApiReady,
  connectGhlAccount,
  createProviderService,
  deactivateProviderService,
  decideProviderApplication,
  disconnectGhlAccount,
  formatCents,
  getAccessToken,
  getDemoProviderServices,
  getMyGhlAccount,
  getMyProviderApplication,
  listMyServices,
  listProviderApplications,
  SERVICE_CATEGORIES,
  setOffDuty,
  shareLocation,
  updateProviderService,
  type GhlAccountStatus,
  type ProviderApplication,
  type ProviderService,
  type ServiceCategory,
  type StoredLocation,
} from "@/lib/ark-api";
import { dict } from "@/lib/dict";
import type { Locale } from "@/lib/locale";
import { useToast } from "./toast";

type Tab = "approval" | "catalog" | "ghl" | "gps";
type Mode = "loading" | "demo" | "live" | "error";

const INPUT = "h-11 w-full rounded-[14px] border border-white/15 bg-white/[0.04] px-3.5 text-sm text-white outline-none focus:border-gold";

export function ProviderTools({ locale, initialKind }: { locale: Locale; initialKind?: string }) {
  const t = dict(locale);
  const p = t.api.provider;
  const cats = t.api.categories;
  const { show } = useToast();

  const [tab, setTab] = useState<Tab>("catalog");
  const [mode, setMode] = useState<Mode>(() => (arkApiReady ? "loading" : "demo"));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Approval state — operator queue starts hidden until backend confirms operator.
  const [profileKind, setProfileKind] = useState(initialKind ?? "provider");
  const [application, setApplication] = useState<ProviderApplication | null>(null);
  const [queue, setQueue] = useState<ProviderApplication[]>([]);
  const [isOperator, setIsOperator] = useState(false);
  const [busy, setBusy] = useState(false);

  // Catalog state
  const [myServices, setMyServices] = useState<ProviderService[]>(() => (arkApiReady ? [] : getDemoProviderServices(locale).slice(0, 2)));
  const [hasMoreServices, setHasMoreServices] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [svcName, setSvcName] = useState("");
  const [svcDesc, setSvcDesc] = useState("");
  const [svcPrice, setSvcPrice] = useState("250");
  const [svcDuration, setSvcDuration] = useState("60");
  const [svcCategory, setSvcCategory] = useState<ServiceCategory>("content");

  // GHL state
  const [ghl, setGhl] = useState<GhlAccountStatus>({
    providerId: "demo",
    connected: false,
    locationId: null,
    pipelineId: null,
    pipelineStageId: null,
    connectedAt: null,
    updatedAt: null,
  });
  const [locationId, setLocationId] = useState("");
  const [ghlToken, setGhlToken] = useState("");
  const [pipelineId, setPipelineId] = useState("");
  const [stageId, setStageId] = useState("");

  // GPS state
  const [onDuty, setOnDuty] = useState(false);
  const [lastFix, setLastFix] = useState<StoredLocation | null>(null);

  const live = mode === "live";

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    (async () => {
      const token = arkApiReady ? await getAccessToken() : null;
      if (!active) return;
      if (!arkApiReady || !token) {
        setMode("demo");
        setLoadError(null);
        setIsOperator(false);
        setQueue([]);
        setMyServices(getDemoProviderServices(locale).slice(0, 2));
        setHasMoreServices(false);
        return;
      }

      setMode("loading");
      setLoadError(null);
      setIsOperator(false);
      setQueue([]);

      const [appRes, svcRes, ghlRes, queueRes] = await Promise.allSettled([
        getMyProviderApplication(controller.signal),
        listMyServices({ limit: 50 }, controller.signal),
        getMyGhlAccount(controller.signal),
        listProviderApplications("pending", controller.signal),
      ]);
      if (!active) return;

      const anyCoreOk = appRes.status === "fulfilled" || svcRes.status === "fulfilled" || ghlRes.status === "fulfilled";
      if (!anyCoreOk) {
        setMode("error");
        setMyServices([]);
        setHasMoreServices(false);
        setLoadError(t.api.errorLoad);
        return;
      }

      setMode("live");
      setLoadError(null);

      if (appRes.status === "fulfilled") setApplication(appRes.value.application);
      if (svcRes.status === "fulfilled") {
        setMyServices(svcRes.value.items);
        setHasMoreServices(svcRes.value.items.length === 50);
      } else {
        setMyServices([]);
        setHasMoreServices(false);
      }
      if (ghlRes.status === "fulfilled") {
        setGhl(ghlRes.value);
        setLocationId(ghlRes.value.locationId ?? "");
        setPipelineId(ghlRes.value.pipelineId ?? "");
        setStageId(ghlRes.value.pipelineStageId ?? "");
      }
      if (queueRes.status === "fulfilled") {
        setQueue(queueRes.value.items);
        setIsOperator(true);
      } else {
        setQueue([]);
        setIsOperator(false);
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [locale, reloadTick, t.api.errorLoad]);

  const retryLoad = useCallback(() => setReloadTick((n) => n + 1), []);

  const handleApply = async () => {
    if (mode === "loading") return;
    setBusy(true);
    try {
      if (mode === "demo") {
        setApplication({ userId: "demo-user", status: "pending", requestedAt: new Date().toISOString(), decidedAt: null });
        show(p.approval.applied);
        return;
      }
      const res = await applyAsProvider();
      setApplication(res.application);
      show(p.approval.applied);
    } catch (err) {
      show(err instanceof ArkApiError ? err.message : p.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  const handleDecide = async (userId: string, decision: "approve" | "reject") => {
    setBusy(true);
    try {
      await decideProviderApplication(userId, decision);
      setQueue((prev) => prev.filter((item) => item.userId !== userId));
      show(p.approval.decided);
    } catch (err) {
      show(err instanceof ArkApiError ? err.message : p.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  const openCreateForm = () => {
    setEditingId(null);
    setSvcName("");
    setSvcDesc("");
    setSvcPrice("250");
    setSvcDuration("60");
    setSvcCategory("content");
    setFormOpen(true);
  };

  const openEditForm = (svc: ProviderService) => {
    setEditingId(svc.id);
    setSvcName(svc.name);
    setSvcDesc(svc.description);
    setSvcPrice((svc.priceCents / 100).toFixed(svc.priceCents % 100 === 0 ? 0 : 2));
    setSvcDuration(String(svc.durationMinutes));
    setSvcCategory(svc.category);
    setFormOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "loading") return;
    const priceCents = Math.max(0, Math.round(Number(svcPrice) * 100));
    const durationMinutes = Math.max(1, Math.round(Number(svcDuration)));
    if (!svcName.trim() || !Number.isFinite(priceCents) || !Number.isFinite(durationMinutes)) return;

    setBusy(true);
    try {
      const baseFields = {
        name: svcName.trim(),
        description: svcDesc.trim(),
        priceCents,
        currency: "USD",
        durationMinutes,
        category: svcCategory,
      };
      if (mode === "demo") {
        const now = new Date().toISOString();
        if (editingId) {
          setMyServices((prev) => prev.map((item) => (item.id === editingId ? { ...item, ...baseFields, updatedAt: now } : item)));
        } else {
          setMyServices((prev) => [{ id: `demo-${Date.now()}`, providerId: "demo-self", ...baseFields, active: true, createdAt: now, updatedAt: now }, ...prev]);
        }
        setFormOpen(false);
        show(p.catalog.saved);
        return;
      }
      if (editingId) {
        const updated = await updateProviderService(editingId, baseFields);
        setMyServices((prev) => prev.map((item) => (item.id === editingId ? updated : item)));
      } else {
        const created = await createProviderService({ ...baseFields, active: true });
        setMyServices((prev) => [created, ...prev]);
      }
      setFormOpen(false);
      show(p.catalog.saved);
    } catch (err) {
      show(err instanceof ArkApiError && err.status === 403 ? p.errorProviderOnly : p.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  const handleLoadMoreServices = async () => {
    if (!live || busy) return;
    setBusy(true);
    try {
      const res = await listMyServices({ limit: 50, offset: myServices.length });
      setMyServices((prev) => [...prev, ...res.items]);
      setHasMoreServices(res.items.length === 50);
    } catch {
      show(t.api.errorLoad);
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivate = async (id: string) => {
    if (mode === "loading") return;
    setBusy(true);
    try {
      if (mode === "demo") {
        setMyServices((prev) => prev.map((item) => (item.id === id ? { ...item, active: false } : item)));
        show(p.catalog.deactivated);
        return;
      }
      const updated = await deactivateProviderService(id);
      setMyServices((prev) => prev.map((item) => (item.id === id ? updated : item)));
      show(p.catalog.deactivated);
    } catch {
      show(p.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  const handleConnectGhl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "loading") return;
    const loc = locationId.trim();
    const tokenValue = ghlToken.trim();
    if (!loc || !tokenValue) return;
    setBusy(true);
    try {
      if (mode === "demo") {
        const now = new Date().toISOString();
        setGhl({
          providerId: "demo-self",
          connected: true,
          locationId: loc,
          pipelineId: pipelineId.trim() || null,
          pipelineStageId: stageId.trim() || null,
          connectedAt: now,
          updatedAt: now,
        });
        show(p.ghl.saved);
        return;
      }
      const status = await connectGhlAccount({
        locationId: loc,
        token: tokenValue,
        pipelineId: pipelineId.trim() || null,
        pipelineStageId: stageId.trim() || null,
      });
      setGhl(status);
      show(p.ghl.saved);
    } catch (err) {
      if (err instanceof ArkApiError && err.code === "ghl_invalid_credentials") {
        show(p.ghl.invalidCreds);
      } else if (err instanceof ArkApiError && err.status === 403) {
        show(p.errorProviderOnly);
      } else {
        show(p.errorGeneric);
      }
    } finally {
      setGhlToken("");
      setBusy(false);
    }
  };

  const handleDisconnectGhl = async () => {
    if (mode === "loading") return;
    setBusy(true);
    try {
      if (mode === "demo") {
        setGhl({ providerId: "demo-self", connected: false, locationId: null, pipelineId: null, pipelineStageId: null, connectedAt: null, updatedAt: null });
        show(p.ghl.removed);
        return;
      }
      const status = await disconnectGhlAccount();
      setGhl(status);
      show(p.ghl.removed);
    } catch {
      show(p.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  const goOnDuty = () => {
    if (mode === "loading") return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      show(p.gps.unavailable);
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const latitude = pos.coords.latitude;
        const longitude = pos.coords.longitude;
        const accuracy = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null;
        void (async () => {
          try {
            if (mode === "demo") {
              setOnDuty(true);
              setLastFix({ providerId: "demo-self", latitude, longitude, accuracyM: accuracy, onDuty: true, recordedAt: new Date().toISOString() });
              show(p.gps.shared);
              return;
            }
            const saved = await shareLocation({ latitude, longitude, accuracy, onDuty: true });
            setOnDuty(saved.onDuty);
            setLastFix(saved);
            show(p.gps.shared);
          } catch (err) {
            show(err instanceof ArkApiError && err.status === 403 ? p.errorProviderOnly : p.errorGeneric);
          } finally {
            setBusy(false);
          }
        })();
      },
      () => {
        setBusy(false);
        show(p.gps.unavailable);
      },
      { enableHighAccuracy: true, timeout: 6000 },
    );
  };

  const goOffDuty = async () => {
    if (mode === "loading") return;
    if (mode === "demo") {
      setOnDuty(false);
      show(p.gps.offDutySaved);
      return;
    }
    setBusy(true);
    try {
      await setOffDuty();
      setOnDuty(false);
      show(p.gps.offDutySaved);
    } catch (err) {
      show(err instanceof ArkApiError && err.status === 403 ? p.errorProviderOnly : p.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  const statusLabel =
    profileKind === "provider" || application?.status === "approved"
      ? p.approval.statusApproved
      : application?.status === "pending"
        ? p.approval.statusPending
        : application?.status === "rejected"
          ? p.approval.statusRejected
          : p.approval.statusMember;

  return (
    <section className="flex flex-col gap-3 rounded-[24px] border border-white/10 bg-white/[0.035] p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-semibold text-white">{p.hubTitle}</h2>
          <p className="text-[12px] text-mute">{p.hubSub}</p>
        </div>
        {(mode === "live" || mode === "demo") && (
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
              live ? "bg-teal/15 text-teal" : "border border-gold/30 bg-gold/10 text-gold-soft"
            }`}
          >
            {live ? t.api.liveBadge : t.api.demoBadge}
          </span>
        )}
      </div>

      {loadError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-[16px] border border-[#E07A8F]/35 bg-[#E07A8F]/10 px-3.5 py-2.5 text-xs text-[#E07A8F]">
          <span>{loadError}</span>
          <button type="button" onClick={retryLoad} className="shrink-0 rounded-full border border-[#E07A8F]/50 px-3 py-1 font-bold text-white">
            {t.api.retry}
          </button>
        </div>
      )}

      <div className="grid grid-cols-4 gap-1.5 rounded-full bg-white/[0.04] p-1">
        {(["catalog", "ghl", "gps", "approval"] as Tab[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-full px-2 py-2 text-[11px] font-bold transition-colors ${
              tab === key ? "gold-grad text-ink" : "text-mute hover:text-cream"
            }`}
          >
            {p.tabs[key]}
          </button>
        ))}
      </div>

      {/* TAB: MY SERVICES CATALOG */}
      {tab === "catalog" && (
        <div className="flex flex-col gap-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-white">{p.catalog.title}</p>
              <p className="text-[12px] text-mute">{p.catalog.sub}</p>
            </div>
            {!formOpen && (
              <button type="button" onClick={openCreateForm} className="gold-grad shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold text-ink">
                + {p.catalog.add}
              </button>
            )}
          </div>

          {formOpen && (
            <form onSubmit={(e) => void handleSaveService(e)} className="flex flex-col gap-2.5 rounded-[18px] border border-white/10 bg-ink-2 p-3.5">
              <input value={svcName} onChange={(e) => setSvcName(e.target.value)} required maxLength={120} placeholder={p.catalog.namePh} className={INPUT} />
              <textarea
                value={svcDesc}
                onChange={(e) => setSvcDesc(e.target.value)}
                rows={2}
                maxLength={2000}
                placeholder={p.catalog.descriptionPh}
                className="w-full rounded-[14px] border border-white/15 bg-white/[0.04] p-3 text-sm text-white outline-none focus:border-gold"
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-[11px] text-mute">
                  {p.catalog.priceUsd}
                  <input type="number" min={0} step="0.01" value={svcPrice} onChange={(e) => setSvcPrice(e.target.value)} required className={INPUT} />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-mute">
                  {p.catalog.durationMin}
                  <input type="number" min={1} max={43200} value={svcDuration} onChange={(e) => setSvcDuration(e.target.value)} required className={INPUT} />
                </label>
              </div>
              <label className="flex flex-col gap-1 text-[11px] text-mute">
                {p.catalog.category}
                <select value={svcCategory} onChange={(e) => setSvcCategory(e.target.value as ServiceCategory)} className={INPUT}>
                  {SERVICE_CATEGORIES.map((c) => (
                    <option key={c} value={c} className="bg-ink text-white">
                      {cats[c]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={busy} className="gold-grad h-10 grow rounded-full text-xs font-bold text-ink disabled:opacity-60">
                  {p.catalog.save}
                </button>
                <button type="button" onClick={() => setFormOpen(false)} className="h-10 rounded-full border border-white/15 px-4 text-xs font-semibold text-cream">
                  {p.catalog.cancel}
                </button>
              </div>
            </form>
          )}

          {myServices.length === 0 ? (
            <p className="py-4 text-center text-xs text-mute">{p.catalog.empty}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {myServices.map((svc) => (
                <div key={svc.id} className="flex items-center justify-between gap-2 rounded-[16px] border border-white/10 bg-white/[0.025] p-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[13px] font-bold text-white">{svc.name}</p>
                      <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${svc.active ? "bg-teal/15 text-teal" : "bg-white/10 text-mute"}`}>
                        {svc.active ? p.catalog.active : p.catalog.inactive}
                      </span>
                    </div>
                    <p className="text-[11px] text-mute tabular-nums">
                      {cats[svc.category]} · {formatCents(svc.priceCents, svc.currency, locale)} · {svc.durationMinutes} min
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button type="button" onClick={() => openEditForm(svc)} className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-cream">
                      {p.catalog.edit}
                    </button>
                    {svc.active && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeactivate(svc.id)}
                        className="rounded-full border border-[#E07A8F]/40 px-2.5 py-1 text-[11px] font-semibold text-[#E07A8F]"
                      >
                        {p.catalog.deactivate}
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {hasMoreServices && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleLoadMoreServices()}
                  className="h-9 rounded-full border border-white/15 bg-white/[0.04] text-xs font-semibold text-cream disabled:opacity-60"
                >
                  {t.api.services.loadMore}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB: GOHIGHLEVEL SUB-ACCOUNT */}
      {tab === "ghl" && (
        <div className="flex flex-col gap-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-white">{p.ghl.title}</p>
              <p className="text-[12px] text-mute">{p.ghl.sub}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${ghl.connected ? "bg-teal/15 text-teal" : "bg-white/10 text-mute"}`}>
              {ghl.connected ? p.ghl.connected : p.ghl.disconnected}
            </span>
          </div>

          {ghl.connected && ghl.locationId && (
            <div className="rounded-[16px] border border-teal/25 bg-teal/10 p-3 text-xs text-cream">
              <p className="font-semibold text-teal">Location: {ghl.locationId}</p>
              {ghl.pipelineId && <p className="mt-0.5 text-cream/80">Pipeline: {ghl.pipelineId}</p>}
            </div>
          )}

          <form onSubmit={(e) => void handleConnectGhl(e)} className="flex flex-col gap-2.5">
            <label className="flex flex-col gap-1 text-[11px] text-mute">
              {p.ghl.locationId}
              <input value={locationId} onChange={(e) => setLocationId(e.target.value)} required placeholder={p.ghl.locationPh} className={INPUT} />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-mute">
              {p.ghl.token}
              <input
                type="password"
                autoComplete="off"
                value={ghlToken}
                onChange={(e) => setGhlToken(e.target.value)}
                required
                placeholder={p.ghl.tokenPh}
                className={INPUT}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-[11px] text-mute">
                {p.ghl.pipelineId}
                <input value={pipelineId} onChange={(e) => setPipelineId(e.target.value)} placeholder={p.ghl.pipelinePh} className={INPUT} />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-mute">
                {p.ghl.stageId}
                <input value={stageId} onChange={(e) => setStageId(e.target.value)} placeholder={p.ghl.stagePh} className={INPUT} />
              </label>
            </div>
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={busy} className="gold-grad h-10 grow rounded-full text-xs font-bold text-ink disabled:opacity-60">
                {busy ? p.ghl.connecting : p.ghl.connect}
              </button>
              {ghl.connected && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDisconnectGhl()}
                  className="h-10 rounded-full border border-[#E07A8F]/40 px-4 text-xs font-semibold text-[#E07A8F]"
                >
                  {p.ghl.disconnect}
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* TAB: LIVE GPS ON-DUTY */}
      {tab === "gps" && (
        <div className="flex flex-col gap-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-white">{p.gps.title}</p>
              <p className="text-[12px] text-mute">{p.gps.sub}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${onDuty ? "bg-teal/15 text-teal" : "bg-white/10 text-mute"}`}>
              {onDuty ? p.gps.onDuty : p.gps.offDuty}
            </span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={goOnDuty}
              className="gold-grad h-10 grow rounded-full text-xs font-bold text-ink disabled:opacity-60"
            >
              {busy ? p.gps.sharing : p.gps.shareNow}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void goOffDuty()}
              className="h-10 rounded-full border border-white/15 px-4 text-xs font-semibold text-cream disabled:opacity-60"
            >
              {p.gps.offDuty}
            </button>
          </div>

          {lastFix && (
            <div className="rounded-[16px] border border-white/10 bg-white/[0.025] p-3 text-xs text-mute tabular-nums">
              <p className="font-semibold text-cream">{p.gps.lastFix}</p>
              <p className="mt-0.5">
                {lastFix.latitude.toFixed(5)}, {lastFix.longitude.toFixed(5)}
                {lastFix.accuracyM !== null ? ` (±${Math.round(lastFix.accuracyM)}m)` : ""}
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB: PROVIDER APPROVAL & OPERATOR QUEUE */}
      {tab === "approval" && (
        <div className="flex flex-col gap-3 pt-1">
          <div>
            <p className="text-sm font-bold text-white">{p.approval.title}</p>
            <p className="text-[12px] text-mute">{p.approval.sub}</p>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-[16px] border border-white/10 bg-white/[0.025] p-3">
            <span className="text-xs font-bold text-cream">{statusLabel}</span>
            {profileKind !== "provider" && application?.status !== "pending" && application?.status !== "approved" && (
              <button type="button" disabled={busy} onClick={() => void handleApply()} className="gold-grad rounded-full px-3.5 py-1.5 text-xs font-bold text-ink">
                {busy ? p.approval.applying : p.approval.apply}
              </button>
            )}
            {mode === "demo" && profileKind === "provider" && (
              <button
                type="button"
                onClick={() => setProfileKind("member")}
                className="rounded-full border border-white/15 px-2.5 py-1 text-[10px] font-semibold text-mute"
              >
                Demo: member
              </button>
            )}
          </div>

          {isOperator && (
            <div className="flex flex-col gap-2 pt-1">
              <p className="text-xs font-bold tracking-wide text-gold-soft uppercase">{p.approval.operatorQueue}</p>
              {queue.length === 0 ? (
                <p className="text-xs text-mute">{p.approval.noPending}</p>
              ) : (
                queue.map((item) => (
                  <div key={item.userId} className="flex items-center justify-between gap-2 rounded-[16px] border border-white/10 bg-white/[0.025] p-3">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold text-white">{item.profile?.name ?? p.approval.title}</p>
                      <p className="truncate text-[11px] text-mute">@{item.profile?.handle ?? "user"}</p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDecide(item.userId, "approve")}
                        className="rounded-full bg-teal/20 px-3 py-1 text-[11px] font-bold text-teal"
                      >
                        {p.approval.approve}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDecide(item.userId, "reject")}
                        className="rounded-full border border-[#E07A8F]/40 px-3 py-1 text-[11px] font-bold text-[#E07A8F]"
                      >
                        {p.approval.reject}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
