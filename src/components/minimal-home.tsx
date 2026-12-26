"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { arkApiReady, formatCents, getAccessToken } from "@/lib/ark-api";
import type { Locale } from "@/lib/locale";
import { savePref } from "@/lib/prefs";
import {
  approveProposal,
  calculateProposalTotals,
  cancelProposal,
  hasApprovableWork,
  runOrchestration,
} from "@/lib/service-os/orchestrator";
import {
  DEFAULT_PREFS,
  findOperation,
  loadMemoryPrefs,
  loadOperations,
  upsertOperation,
} from "@/lib/service-os/store";
import type { ContentDraft, ServiceOsProposal, WorkflowKind } from "@/lib/service-os/types";
import { useToast } from "./toast";

const RAW_WHATSAPP = (process.env.NEXT_PUBLIC_ARK_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
const whatsappReady = RAW_WHATSAPP.length >= 8;

type PackageTier = {
  workflow: WorkflowKind;
  name: string;
  priceCents: number;
  summary: string;
  prompt: string;
};

const COPY: Record<
  Locale,
  {
    headline: string;
    inputPlaceholder: string;
    submitAria: string;
    whatsappCta: string;
    whatsappDemoToast: string;
    whatsappDefaultMsg: string;
    demoBadge: string;
    liveBadge: string;
    packagesLabel: string;
    packages: PackageTier[];
    thinking: string;
    total: string;
    marginLabel: string;
    approveBtn: string;
    cancelBtn: string;
    viewActivity: string;
    clearBtn: string;
    trustDemo: string;
    trustLive: string;
    toastApprovedDemo: string;
    toastApprovedLive: string;
    toastCancelled: string;
    liveQuoteLabel: string;
    portalsLink: string;
    hookLabel: string;
    captionLabel: string;
    approvePiece: string;
    rejectPiece: string;
    approvedPiece: string;
    rejectedPiece: string;
    statusLabels: Record<ServiceOsProposal["status"], string>;
  }
> = {
  en: {
    headline: "Ask ARK. Get finished work.",
    inputPlaceholder: "What do you need done?",
    submitAria: "Plan request",
    whatsappCta: "Continue on WhatsApp",
    whatsappDemoToast: "Demo mode: configure NEXT_PUBLIC_ARK_WHATSAPP_NUMBER to open live WhatsApp.",
    whatsappDefaultMsg: "Hi ARK, I need help getting something done.",
    demoBadge: "Demo",
    liveBadge: "Live",
    packagesLabel: "Packages",
    packages: [
      {
        workflow: "personal_day",
        name: "Personal Day",
        priceCents: 101000,
        summary: "Executive SUV, editorial shoot, and private chef coordinated end to end.",
        prompt: "Organize my day: executive transport, editorial content shoot, and private chef dinner.",
      },
      {
        workflow: "commercial_bundle",
        name: "Growth Bundle",
        priceCents: 430000,
        summary: "Landing page, GoHighLevel CRM, 6 audiovisual assets, and paid campaigns.",
        prompt: "Build a commercial growth bundle with website, GoHighLevel CRM, audiovisual production, and paid campaigns.",
      },
      {
        workflow: "content_strategy",
        name: "Content Sprint",
        priceCents: 32000,
        summary: "3 ready-to-publish pieces (Reels, LinkedIn, Carousel) plus a local shoot.",
        prompt: "Prepare a weekly content strategy with editable Reels, LinkedIn, and carousel drafts plus a local shoot.",
      },
    ],
    thinking: "Planning…",
    total: "Total",
    marginLabel: "Margin",
    approveBtn: "Approve plan",
    cancelBtn: "Cancel",
    viewActivity: "Open Activity",
    clearBtn: "Clear",
    trustDemo: "Demo mode — no real booking or payment is executed.",
    trustLive: "Live mode — requires your confirmation before dispatching to providers.",
    toastApprovedDemo: "Approved in sandbox preview (demo).",
    toastApprovedLive: "Saved locally — pending real backend dispatch.",
    toastCancelled: "Cancelled. No external action taken.",
    liveQuoteLabel: "Live quote",
    portalsLink: "Portals & vertical packs",
    hookLabel: "Hook",
    captionLabel: "Caption",
    approvePiece: "Approve",
    rejectPiece: "Reject",
    approvedPiece: "Approved",
    rejectedPiece: "Rejected",
    statusLabels: {
      awaiting_approval: "Awaiting approval",
      sandbox_approved: "Approved (demo)",
      saved_locally: "Saved locally",
      verified: "Verified (backend)",
      blocked: "Blocked",
      cancelled: "Cancelled",
    },
  },
  es: {
    headline: "Pídele a ARK. Recibe trabajo terminado.",
    inputPlaceholder: "¿Qué necesitas resolver?",
    submitAria: "Planificar solicitud",
    whatsappCta: "Continuar por WhatsApp",
    whatsappDemoToast: "Modo demo: configura NEXT_PUBLIC_ARK_WHATSAPP_NUMBER para abrir WhatsApp en vivo.",
    whatsappDefaultMsg: "Hola ARK, necesito resolver un proyecto.",
    demoBadge: "Demo",
    liveBadge: "En vivo",
    packagesLabel: "Paquetes",
    packages: [
      {
        workflow: "personal_day",
        name: "Día personal",
        priceCents: 101000,
        summary: "SUV ejecutiva, sesión editorial y chef privado coordinados de principio a fin.",
        prompt: "Organiza mi día: transporte ejecutivo, sesión de contenido editorial y cena con chef privado.",
      },
      {
        workflow: "commercial_bundle",
        name: "Paquete comercial",
        priceCents: 430000,
        summary: "Website, CRM GoHighLevel, 6 piezas audiovisuales y campañas pagas.",
        prompt: "Construye un paquete comercial con website, CRM GoHighLevel, producción audiovisual y campañas pagas.",
      },
      {
        workflow: "content_strategy",
        name: "Sprint de contenido",
        priceCents: 32000,
        summary: "3 piezas listas para publicar (Reels, LinkedIn, carrusel) más grabación local.",
        prompt: "Prepara una estrategia de contenido semanal con piezas editables y sprint de grabación local.",
      },
    ],
    thinking: "Planificando…",
    total: "Total",
    marginLabel: "Margen",
    approveBtn: "Aprobar plan",
    cancelBtn: "Cancelar",
    viewActivity: "Ver Activity",
    clearBtn: "Limpiar",
    trustDemo: "Modo demo — no se ejecuta ninguna reserva ni cobro real.",
    trustLive: "Modo en vivo — requiere tu confirmación antes de enviar a proveedores.",
    toastApprovedDemo: "Aprobado en sandbox (demo).",
    toastApprovedLive: "Guardado localmente — pendiente de envío real al backend.",
    toastCancelled: "Cancelado. Sin acción externa.",
    liveQuoteLabel: "Cotización en vivo",
    portalsLink: "Portales y paquetes verticales",
    hookLabel: "Gancho",
    captionLabel: "Texto",
    approvePiece: "Aprobar",
    rejectPiece: "Rechazar",
    approvedPiece: "Aprobada",
    rejectedPiece: "Rechazada",
    statusLabels: {
      awaiting_approval: "Pendiente de aprobación",
      sandbox_approved: "Aprobado (demo)",
      saved_locally: "Guardado localmente",
      verified: "Verificado (backend)",
      blocked: "Bloqueado",
      cancelled: "Cancelado",
    },
  },
};

export function MinimalHome({
  locale,
  viewerScope,
  initialPrompt = "",
}: {
  locale: Locale;
  viewerScope: string;
  initialPrompt?: string;
}) {
  const c = COPY[locale];
  const router = useRouter();
  const { show } = useToast();

  const [prompt, setPrompt] = useState(initialPrompt);
  const [running, setRunning] = useState(false);
  const [proposal, setProposal] = useState<ServiceOsProposal | null>(null);
  const [hasLiveSession, setHasLiveSession] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const targetPrompt = initialPrompt.trim();
      const pending = loadOperations(viewerScope).find(
        (o) => o.status === "awaiting_approval" && (!targetPrompt || o.prompt.trim() === targetPrompt),
      );
      if (pending) {
        setProposal((prev) => prev ?? pending);
      }
    });
    // Live mode requires BOTH configured API and a real authenticated session — never env alone.
    if (arkApiReady) {
      void getAccessToken().then((token) => {
        if (active) setHasLiveSession(Boolean(token));
      });
    }
    const syncFromStorage = () => {
      if (!active) return;
      const ops = loadOperations(viewerScope);
      setProposal((prev) => {
        if (!prev) return prev;
        const latest = ops.find((o) => o.id === prev.id);
        return latest && latest.updatedAt !== prev.updatedAt ? latest : prev;
      });
    };
    window.addEventListener("storage", syncFromStorage);
    return () => {
      active = false;
      window.removeEventListener("storage", syncFromStorage);
    };
  }, [viewerScope, initialPrompt]);

  const switchLocale = (next: Locale) => {
    if (next === locale) return;
    savePref("lang", next);
    router.refresh();
  };

  const runIntent = async (text: string, explicitWorkflow?: WorkflowKind) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setPrompt(trimmed);
    try {
      const prefs = loadMemoryPrefs(viewerScope) ?? DEFAULT_PREFS;
      const result = await runOrchestration({
        prompt: trimmed,
        workflow: explicitWorkflow,
        marketId: prefs.marketId,
        locale,
        marginPct: explicitWorkflow === "commercial_bundle" ? 0 : prefs.defaultMarginPct,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      upsertOperation(result, viewerScope);
      setProposal(result);
    } finally {
      if (!controller.signal.aborted) setRunning(false);
    }
  };

  const mutateProposal = (updater: (current: ServiceOsProposal) => ServiceOsProposal) => {
    if (!proposal) return;
    const stored = findOperation(proposal.id, viewerScope);
    if (stored && stored.status !== "awaiting_approval") {
      setProposal(stored);
      return;
    }
    const next = updater(stored ?? proposal);
    upsertOperation(next, viewerScope);
    setProposal(next);
  };

  const handleWhatsApp = () => {
    if (!whatsappReady) {
      show(c.whatsappDemoToast);
      return;
    }
    const text = prompt.trim() || c.whatsappDefaultMsg;
    const url = `https://wa.me/${RAW_WHATSAPP}?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const totals = proposal ? calculateProposalTotals(proposal) : null;
  // Never label Live until real API calls succeed; clearly label Demo when unconfigured or in demo mode.
  // Live badge ONLY after an actual live API response (never from env var alone).
  const isLive = proposal?.mode === "live";
  const livePricingActive = hasLiveSession && arkApiReady;

  return (
    <div className="flex min-h-[calc(100dvh-124px)] flex-col justify-between gap-12 px-5 pt-7 pb-10">
      {/* Quiet Top Bar: Wordmark + Honest Mode Pill + ES/EN */}
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-[17px] font-semibold tracking-[-0.02em] text-white">ARK305</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${
              isLive ? "bg-teal/15 text-teal" : "border border-white/12 bg-white/[0.03] text-mute"
            }`}
          >
            {isLive ? c.liveBadge : c.demoBadge}
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => switchLocale("es")}
            aria-pressed={locale === "es"}
            className={`rounded-full px-2.5 py-1 transition-colors ${
              locale === "es" ? "bg-white text-ink" : "text-mute"
            }`}
          >
            ES
          </button>
          <button
            type="button"
            onClick={() => switchLocale("en")}
            aria-pressed={locale === "en"}
            className={`rounded-full px-2.5 py-1 transition-colors ${
              locale === "en" ? "bg-white text-ink" : "text-mute"
            }`}
          >
            EN
          </button>
        </div>
      </header>

      {/* Hero: Generous breathing room, one headline, one input, one WhatsApp CTA */}
      <section className="flex flex-col gap-6 pt-4">
        <h1 className="font-display text-[40px] leading-[1.04] font-semibold tracking-[-0.03em] text-white">
          {c.headline}
        </h1>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runIntent(prompt);
          }}
          className="flex flex-col gap-3"
        >
          <div className="flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] py-1.5 pr-1.5 pl-5 transition-colors focus-within:border-white/35">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={c.inputPlaceholder}
              aria-label={c.inputPlaceholder}
              className="h-10 min-w-0 grow bg-transparent text-[15px] text-white placeholder:text-mute outline-none"
            />
            <button
              type="submit"
              disabled={running || !prompt.trim()}
              aria-label={c.submitAria}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-ink transition-opacity disabled:opacity-30"
            >
              {running ? "…" : "→"}
            </button>
          </div>

          <button
            type="button"
            onClick={handleWhatsApp}
            className="flex h-12 w-full items-center justify-center rounded-full bg-white text-[14px] font-semibold tracking-[-0.01em] text-ink transition-opacity hover:opacity-90 active:opacity-80"
          >
            {c.whatsappCta}
          </button>
        </form>
      </section>

      {/* Active Proposal (only rendered after an intent or package tap) */}
      {proposal && totals && (
        <section className="flex flex-col gap-4 rounded-[24px] border border-white/12 bg-white/[0.03] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white">{c.statusLabels[proposal.status]}</span>
            <span className="rounded-full border border-white/12 px-2 py-0.5 text-[10px] font-semibold text-mute">
              {proposal.mode === "live" ? c.liveBadge : c.demoBadge}
            </span>
          </div>

          {proposal.items.length > 0 && (
            <div className="flex flex-col divide-y divide-white/8">
              {proposal.items.map((item) => (
                <label key={item.id} className="flex cursor-pointer items-start justify-between gap-3 py-2.5">
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={item.included}
                      disabled={proposal.status !== "awaiting_approval"}
                      onChange={() =>
                        mutateProposal((cur) => ({
                          ...cur,
                          items: cur.items.map((x) => (x.id === item.id ? { ...x, included: !x.included } : x)),
                        }))
                      }
                      className="mt-0.5 size-4 accent-white"
                    />
                    <div className="flex flex-col gap-0.5">
                      <span className={`text-[13px] font-medium ${item.included ? "text-white" : "text-mute line-through"}`}>
                        {item.name}
                      </span>
                      <span className="text-[11px] text-mute">
                        {item.providerName} · {item.slot}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 text-[13px] font-semibold text-cream tabular-nums">
                    {formatCents(item.costCents, "USD", locale)}
                  </span>
                </label>
              ))}
            </div>
          )}

          {proposal.workflow === "commercial_bundle" && (
            <label className="flex flex-col gap-1.5 text-xs text-mute">
              <div className="flex justify-between">
                <span>{c.marginLabel}</span>
                <span className="font-semibold text-white tabular-nums">{proposal.marginPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={45}
                value={proposal.marginPct}
                disabled={proposal.status !== "awaiting_approval"}
                onChange={(e) => {
                  const pct = Math.max(0, Math.min(45, Number(e.target.value)));
                  mutateProposal((cur) => ({ ...cur, marginPct: pct }));
                }}
                className="accent-white"
              />
            </label>
          )}

          {proposal.contentDrafts.length > 0 && (
            <div className="flex flex-col gap-2.5">
              {proposal.contentDrafts.map((draft: ContentDraft) => (
                <div key={draft.id} className="flex flex-col gap-2 rounded-[16px] border border-white/10 bg-white/[0.02] p-3">
                  <div className="flex items-center justify-between text-[11px] text-mute">
                    <span className="font-semibold text-cream">{draft.channel}</span>
                    <span>{draft.scheduledSlot}</span>
                  </div>
                  <label className="flex flex-col gap-1 text-[10px] text-mute">
                    {c.hookLabel}
                    <input
                      value={draft.hook}
                      disabled={proposal.status !== "awaiting_approval"}
                      onChange={(e) =>
                        mutateProposal((cur) => ({
                          ...cur,
                          contentDrafts: cur.contentDrafts.map((d) =>
                            d.id === draft.id ? { ...d, hook: e.target.value } : d,
                          ),
                        }))
                      }
                      className="rounded-[10px] border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-white outline-none focus:border-white/30"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-mute">
                    {c.captionLabel}
                    <textarea
                      rows={2}
                      value={draft.caption}
                      disabled={proposal.status !== "awaiting_approval"}
                      onChange={(e) =>
                        mutateProposal((cur) => ({
                          ...cur,
                          contentDrafts: cur.contentDrafts.map((d) =>
                            d.id === draft.id ? { ...d, caption: e.target.value } : d,
                          ),
                        }))
                      }
                      className="resize-none rounded-[10px] border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-cream outline-none focus:border-white/30"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={proposal.status !== "awaiting_approval"}
                      onClick={() =>
                        mutateProposal((cur) => ({
                          ...cur,
                          contentDrafts: cur.contentDrafts.map((d) =>
                            d.id === draft.id ? { ...d, status: "approved" } : d,
                          ),
                        }))
                      }
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                        draft.status === "approved" ? "bg-teal/20 text-teal" : "border border-white/12 text-cream"
                      }`}
                    >
                      {draft.status === "approved" ? c.approvedPiece : c.approvePiece}
                    </button>
                    <button
                      type="button"
                      disabled={proposal.status !== "awaiting_approval"}
                      onClick={() =>
                        mutateProposal((cur) => ({
                          ...cur,
                          contentDrafts: cur.contentDrafts.map((d) =>
                            d.id === draft.id ? { ...d, status: "rejected" } : d,
                          ),
                        }))
                      }
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                        draft.status === "rejected" ? "bg-[#E07A8F]/20 text-[#E07A8F]" : "border border-white/12 text-mute"
                      }`}
                    >
                      {draft.status === "rejected" ? c.rejectedPiece : c.rejectPiece}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-white/10 pt-3 text-sm tabular-nums">
            <span className="text-mute">{c.total}</span>
            <span className="font-semibold text-white">{formatCents(totals.clientTotalCents, "USD", locale)}</span>
          </div>

          <p className="text-[11px] leading-relaxed text-mute">
            {proposal.verificationNote ?? (proposal.mode === "live" ? c.trustLive : c.trustDemo)}
          </p>

          <div className="flex gap-2">
            {proposal.status === "awaiting_approval" ? (
              <>
                <button
                  type="button"
                  disabled={!hasApprovableWork(proposal)}
                  onClick={() => {
                    if (!hasApprovableWork(proposal)) return;
                    const mode = proposal.mode;
                    mutateProposal((cur) => approveProposal(cur));
                    show(mode === "live" ? c.toastApprovedLive : c.toastApprovedDemo);
                  }}
                  className="h-10 grow rounded-full bg-white text-xs font-semibold text-ink disabled:opacity-40"
                >
                  {c.approveBtn}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    mutateProposal((cur) => cancelProposal(cur));
                    show(c.toastCancelled);
                  }}
                  className="h-10 rounded-full border border-white/15 px-4 text-xs font-semibold text-mute"
                >
                  {c.cancelBtn}
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/actividad"
                  className="flex h-10 grow items-center justify-center rounded-full bg-white text-xs font-semibold text-ink"
                >
                  {c.viewActivity}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setProposal(null);
                    setPrompt("");
                  }}
                  className="h-10 rounded-full border border-white/15 px-4 text-xs font-semibold text-mute"
                >
                  {c.clearBtn}
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {/* Below: Only 3 packages with clear prices */}
      <section className="flex flex-col gap-3.5 pb-4">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-mute uppercase">{c.packagesLabel}</p>
          <Link href="/portales" className="text-[11px] font-semibold text-mute transition-colors hover:text-white">
            {c.portalsLink} →
          </Link>
        </div>
        <div className="flex flex-col gap-3">
          {c.packages.map((pkg) => (
            <button
              key={pkg.workflow}
              type="button"
              disabled={running}
              onClick={() => void runIntent(pkg.prompt, pkg.workflow)}
              className="flex flex-col gap-1.5 rounded-[20px] border border-white/10 bg-white/[0.025] p-5 text-left transition-colors hover:border-white/25 hover:bg-white/[0.04] disabled:opacity-60"
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[16px] font-semibold tracking-[-0.01em] text-white">{pkg.name}</span>
                <span className="shrink-0 text-[15px] font-semibold text-white tabular-nums">
                  {livePricingActive ? c.liveQuoteLabel : formatCents(pkg.priceCents, "USD", locale)}
                </span>
              </div>
              <p className="text-[13px] leading-relaxed text-mute">{pkg.summary}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
