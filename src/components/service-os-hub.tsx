"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ARK_MARKETS, arkApiReady, formatCents, type MarketId } from "@/lib/ark-api";
import type { Locale } from "@/lib/locale";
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
  saveMemoryPrefs,
  upsertOperation,
} from "@/lib/service-os/store";
import {
  PIPELINE_STAGES,
  type ContentDraft,
  type PipelineStage,
  type ServiceOsProposal,
  type UserMemoryPrefs,
  type WorkflowKind,
} from "@/lib/service-os/types";
import { IconChevron, IconSparkle } from "./icons";
import { useToast } from "./toast";

type Copy = {
  eyebrow: string;
  title: string;
  sub: string;
  marketLabel: string;
  memoryOn: string;
  memoryOff: string;
  activityBtn: string;
  placeholder: string;
  runBtn: string;
  running: string;
  scenariosTitle: string;
  scenarios: { kind: WorkflowKind; title: string; desc: string; prompt: string }[];
  stages: Record<PipelineStage, string>;
  planTitle: string;
  toolsTitle: string;
  proposalTitle: string;
  marginLabel: string;
  baseCost: string;
  margin: string;
  clientTotal: string;
  deliverable: string;
  owner: string;
  slot: string;
  contentTitle: string;
  hookLabel: string;
  captionLabel: string;
  collabLabel: string;
  approvePiece: string;
  rejectPiece: string;
  approvedPiece: string;
  rejectedPiece: string;
  trustNoticeDemo: string;
  trustNoticeLive: string;
  approveBtn: string;
  cancelBtn: string;
  viewActivity: string;
  newIntent: string;
  liveBadge: string;
  demoBadge: string;
  firstProposal: string;
  estCost: string;
  ecosystemTitle: string;
  ecosystem: { href: string; label: string; sub: string }[];
  toastApproved: string;
  toastCancelled: string;
  statusLabels: Record<ServiceOsProposal["status"], string>;
};

const COPY: Record<Locale, Copy> = {
  es: {
    eyebrow: "ARK305 · SERVICE OPERATING SYSTEM",
    title: "De tu intención a ejecución verificada.",
    sub: "ARK AI planifica, consulta catálogo, disponibilidad y talento, y te pide aprobación antes de ejecutar.",
    marketLabel: "Mercado",
    memoryOn: "Memoria autorizada: ON",
    memoryOff: "Memoria autorizada: OFF",
    activityBtn: "Activity",
    placeholder: "Describe qué necesitas (ej. organizar mi día, armar un paquete comercial o estrategia de contenido)…",
    runBtn: "Orquestar",
    running: "Orquestando…",
    scenariosTitle: "3 experiencias validadas (1 toque)",
    scenarios: [
      {
        kind: "personal_day",
        title: "Organizar un día personal",
        desc: "Chofer + sesión editorial + chef privado con horarios libres verificados.",
        prompt: "Organiza mi día personal con SUV ejecutiva, sesión de contenido y cena con chef privado.",
      },
      {
        kind: "commercial_bundle",
        title: "Construir un paquete comercial",
        desc: "Website + CRM GoHighLevel + audiovisual + campañas con costos, margen y responsables.",
        prompt: "Necesito un paquete comercial completo para generar más clientes: website, CRM GoHighLevel, audiovisual y campañas.",
      },
      {
        kind: "content_strategy",
        title: "Preparar estrategia de contenido",
        desc: "3 piezas editables (Reels, LinkedIn, Carrusel) + colaboraciones para aprobar.",
        prompt: "Prepara una estrategia de contenido semanal con publicaciones editables y colaboraciones locales.",
      },
    ],
    stages: {
      intent: "Intent",
      plan: "Plan",
      tools: "Tools",
      approval: "Approval",
      execution: "Execution",
      verification: "Verification",
    },
    planTitle: "Plan operativo",
    toolsTitle: "Herramientas modulares ejecutadas",
    proposalTitle: "Propuesta editable",
    marginLabel: "Margen comercial",
    baseCost: "Costo proveedores",
    margin: "Margen",
    clientTotal: "Total cliente",
    deliverable: "Entregable",
    owner: "Responsable",
    slot: "Ventana",
    contentTitle: "Piezas de contenido (supervisar y editar)",
    hookLabel: "Hook",
    captionLabel: "Copy",
    collabLabel: "Colaboración",
    approvePiece: "Aprobar",
    rejectPiece: "Descartar",
    approvedPiece: "Aprobada",
    rejectedPiece: "Descartada",
    trustNoticeDemo:
      "Modo sandbox (demo): aprobar guarda la solicitud en Activity para revisión; nunca simula un pago ni una reserva real completada.",
    trustNoticeLive:
      "Confirmación real requerida: ningún proveedor ni cobro se ejecuta sin tu aprobación explícita.",
    approveBtn: "Confirmar y aprobar",
    cancelBtn: "Cancelar",
    viewActivity: "Abrir Activity",
    newIntent: "Nueva intención",
    liveBadge: "API en vivo",
    demoBadge: "Sandbox demo",
    firstProposal: "1ra propuesta",
    estCost: "Costo flujo",
    ecosystemTitle: "Capacidades reutilizables del ecosistema",
    ecosystem: [
      { href: "/servicios", label: "Marketplace", sub: "Catálogo activo y calendarios GHL" },
      { href: "/descubrir", label: "Cerca ahora", sub: "GPS en vivo y centros por ciudad" },
      { href: "/comunidad", label: "Social", sub: "Feed, perfiles y descubrimiento" },
      { href: "/panel", label: "Proveedores", sub: "CRUD catálogo, GHL y GPS en turno" },
    ],
    toastApproved: "Propuesta aprobada y registrada en Activity",
    toastCancelled: "Operación cancelada",
    statusLabels: {
      awaiting_approval: "Requiere aprobación",
      sandbox_approved: "Aprobada (sandbox demo)",
      queued_live: "En cola de ejecución",
      verified: "Verificada",
      blocked: "Bloqueada",
      cancelled: "Cancelada",
    },
  },
  en: {
    eyebrow: "ARK305 · SERVICE OPERATING SYSTEM",
    title: "From intent to verified execution.",
    sub: "ARK AI plans, queries catalog, availability, and talent, and waits for your approval before executing.",
    marketLabel: "Market",
    memoryOn: "Authorized memory: ON",
    memoryOff: "Authorized memory: OFF",
    activityBtn: "Activity",
    placeholder: "Describe what you need (e.g. organize my day, build a commercial bundle, or content strategy)…",
    runBtn: "Orchestrate",
    running: "Orchestrating…",
    scenariosTitle: "3 validated prototype experiences (1 tap)",
    scenarios: [
      {
        kind: "personal_day",
        title: "Organize a personal day",
        desc: "Executive SUV + editorial shoot + private chef with verified open slots.",
        prompt: "Organize my personal day with executive SUV, content shoot, and private chef dinner.",
      },
      {
        kind: "commercial_bundle",
        title: "Build a commercial bundle",
        desc: "Website + GoHighLevel CRM + audiovisual + campaigns with cost, margin, and owners.",
        prompt: "Build a complete commercial bundle to generate more clients: website, GoHighLevel CRM, audiovisual, and campaigns.",
      },
      {
        kind: "content_strategy",
        title: "Prepare a content strategy",
        desc: "3 editable pieces (Reels, LinkedIn, Carousel) + local collaborations to approve.",
        prompt: "Prepare a weekly content strategy with editable posts and local creator collaborations.",
      },
    ],
    stages: {
      intent: "Intent",
      plan: "Plan",
      tools: "Tools",
      approval: "Approval",
      execution: "Execution",
      verification: "Verification",
    },
    planTitle: "Operational plan",
    toolsTitle: "Modular tools executed",
    proposalTitle: "Editable proposal",
    marginLabel: "Commercial margin",
    baseCost: "Provider cost",
    margin: "Margin",
    clientTotal: "Client total",
    deliverable: "Deliverable",
    owner: "Owner",
    slot: "Window",
    contentTitle: "Content drafts (supervise & edit)",
    hookLabel: "Hook",
    captionLabel: "Caption",
    collabLabel: "Collaboration",
    approvePiece: "Approve",
    rejectPiece: "Reject",
    approvedPiece: "Approved",
    rejectedPiece: "Rejected",
    trustNoticeDemo:
      "Sandbox mode (demo): approving logs the request in Activity for review; it never simulates a completed payment or real booking.",
    trustNoticeLive:
      "Real confirmation required: no provider action or charge runs without your explicit approval.",
    approveBtn: "Confirm & approve",
    cancelBtn: "Cancel",
    viewActivity: "Open Activity",
    newIntent: "New intent",
    liveBadge: "Live API",
    demoBadge: "Demo sandbox",
    firstProposal: "1st proposal",
    estCost: "Flow cost",
    ecosystemTitle: "Reusable ecosystem capabilities",
    ecosystem: [
      { href: "/servicios", label: "Marketplace", sub: "Active catalog & GHL calendars" },
      { href: "/descubrir", label: "Nearby live", sub: "Live GPS & manual city centers" },
      { href: "/comunidad", label: "Social", sub: "Feed, profiles & discovery" },
      { href: "/panel", label: "Providers", sub: "Catalog CRUD, GHL & on-duty GPS" },
    ],
    toastApproved: "Proposal approved and logged in Activity",
    toastCancelled: "Operation cancelled",
    statusLabels: {
      awaiting_approval: "Needs approval",
      sandbox_approved: "Approved (demo sandbox)",
      queued_live: "Queued for execution",
      verified: "Verified",
      blocked: "Blocked",
      cancelled: "Cancelled",
    },
  },
};

export function ServiceOsHub({
  locale,
  viewerName,
  viewerScope,
}: {
  locale: Locale;
  viewerName: string | null;
  viewerScope: string;
}) {
  const c = COPY[locale];
  const { show } = useToast();

  const [prefs, setPrefs] = useState<UserMemoryPrefs>(DEFAULT_PREFS);
  const prefsRef = useRef<UserMemoryPrefs>(DEFAULT_PREFS);
  const [prompt, setPrompt] = useState("");
  const [running, setRunning] = useState(false);
  const [proposal, setProposal] = useState<ServiceOsProposal | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [toolsExpanded, setToolsExpanded] = useState(true);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    const syncFromStorage = () => {
      if (!active) return;
      const ops = loadOperations(viewerScope);
      setPendingCount(ops.filter((o) => o.status === "awaiting_approval").length);
      setProposal((prev) => {
        if (!prev) return prev;
        const latest = ops.find((o) => o.id === prev.id);
        return latest && latest.updatedAt !== prev.updatedAt ? latest : prev;
      });
    };
    queueMicrotask(() => {
      if (!active) return;
      const loaded = loadMemoryPrefs(viewerScope);
      prefsRef.current = loaded;
      setPrefs(loaded);
      syncFromStorage();
    });
    window.addEventListener("storage", syncFromStorage);
    return () => {
      active = false;
      window.removeEventListener("storage", syncFromStorage);
    };
  }, [viewerScope]);

  const updatePrefs = (patch: Partial<UserMemoryPrefs>) => {
    const next = { ...prefsRef.current, ...patch };
    prefsRef.current = next;
    saveMemoryPrefs(next, viewerScope);
    setPrefs(next);
  };

  const executeIntent = async (text: string, explicitWorkflow?: WorkflowKind) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setPrompt(trimmed);
    try {
      const result = await runOrchestration({
        prompt: trimmed,
        workflow: explicitWorkflow,
        marketId: prefs.marketId,
        locale,
        marginPct: prefs.defaultMarginPct,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setProposal(result);
      const updatedOps = upsertOperation(result, viewerScope);
      setPendingCount(updatedOps.filter((o) => o.status === "awaiting_approval").length);
      if (prefsRef.current.enabled) {
        updatePrefs({
          recentIntents: [trimmed, ...prefsRef.current.recentIntents.filter((x) => x !== trimmed)].slice(0, 5),
        });
      }
    } finally {
      if (!controller.signal.aborted) setRunning(false);
    }
  };

  const mutateProposal = (updater: (current: ServiceOsProposal) => ServiceOsProposal) => {
    if (!proposal) return;
    const stored = findOperation(proposal.id, viewerScope);
    // If another tab already decided this proposal, sync to the recorded decision instead of overwriting it.
    if (stored && stored.status !== "awaiting_approval") {
      const ops = loadOperations(viewerScope);
      setPendingCount(ops.filter((o) => o.status === "awaiting_approval").length);
      setProposal(stored);
      return;
    }
    const next = updater(stored ?? proposal);
    const ops = upsertOperation(next, viewerScope);
    setPendingCount(ops.filter((o) => o.status === "awaiting_approval").length);
    setProposal(next);
  };

  const toggleItem = (itemId: string) => {
    mutateProposal((cur) => ({
      ...cur,
      items: cur.items.map((item) => (item.id === itemId ? { ...item, included: !item.included } : item)),
    }));
  };

  const updateMargin = (marginPct: number) => {
    const clamped = Math.max(0, Math.min(60, marginPct));
    mutateProposal((cur) => ({ ...cur, marginPct: clamped }));
    if (prefs.enabled) updatePrefs({ defaultMarginPct: clamped });
  };

  const updateDraft = (draftId: string, patch: Partial<ContentDraft>) => {
    mutateProposal((cur) => ({
      ...cur,
      contentDrafts: cur.contentDrafts.map((d) => (d.id === draftId ? { ...d, ...patch } : d)),
    }));
  };

  const handleApprove = () => {
    if (!proposal || proposal.status !== "awaiting_approval" || !hasApprovableWork(proposal)) return;
    mutateProposal((cur) => approveProposal(cur));
    show(c.toastApproved);
  };

  const handleCancel = () => {
    if (!proposal || proposal.status === "cancelled") return;
    mutateProposal((cur) => cancelProposal(cur));
    show(c.toastCancelled);
  };

  const activeStageIndex = proposal ? PIPELINE_STAGES.indexOf(proposal.stage) : -1;
  const totals = proposal ? calculateProposalTotals(proposal) : null;

  return (
    <div className="flex flex-col gap-4 px-4 pt-5 pb-10">
      {/* Top Bar: Brand + Market + Activity Control Center */}
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="gold-grad flex size-8 items-center justify-center rounded-[10px]">
              <IconSparkle size={18} stroke="#08090B" weight={2.1} />
            </span>
            <span className="text-[11px] font-bold tracking-[0.14em] text-gold-soft uppercase">{c.eyebrow}</span>
            {!arkApiReady && (
              <span className="rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-mute">
                {c.demoBadge}
              </span>
            )}
          </div>
          <Link
            href="/actividad"
            className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3 py-1.5 text-[11px] font-bold text-cream"
          >
            <span>{c.activityBtn}</span>
            {pendingCount > 0 && (
              <span className="flex size-4 items-center justify-center rounded-full bg-gold text-[10px] font-extrabold text-ink">
                {pendingCount}
              </span>
            )}
          </Link>
        </div>

        <div>
          <h1 className="font-display text-[30px] leading-[1.08] font-semibold text-white">
            {viewerName ? `${viewerName.split(" ")[0]} — ` : ""}
            {c.title}
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-mute">{c.sub}</p>
        </div>

        {/* Market selector + Authorized Memory toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[11px] text-mute">
            <span className="font-semibold">{c.marketLabel}:</span>
            <select
              aria-label={c.marketLabel}
              value={prefs.marketId}
              onChange={(e) => updatePrefs({ marketId: e.target.value as MarketId })}
              className="bg-transparent font-bold text-cream outline-none"
            >
              {ARK_MARKETS.map((m) => (
                <option key={m.id} value={m.id} className="bg-ink text-white">
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            aria-pressed={prefs.enabled}
            onClick={() => updatePrefs({ enabled: !prefs.enabled })}
            className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              prefs.enabled
                ? "border border-teal/35 bg-teal/15 text-teal"
                : "border border-white/12 bg-white/[0.04] text-mute"
            }`}
          >
            {prefs.enabled ? c.memoryOn : c.memoryOff}
          </button>
        </div>
      </header>

      {/* Universal Intent Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void executeIntent(prompt);
        }}
        className="flex flex-col gap-2.5 rounded-[24px] border border-gold/25 bg-white/[0.04] p-3.5"
      >
        <textarea
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={c.placeholder}
          aria-label={c.placeholder}
          className="w-full resize-none bg-transparent text-[14px] leading-snug text-white outline-none placeholder:text-mute"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-mute">Intent → Plan → Tools → Approval → Execution → Verification</span>
          <button
            type="submit"
            disabled={running || !prompt.trim()}
            className="gold-grad h-9 shrink-0 rounded-full px-4 text-xs font-extrabold text-ink disabled:opacity-50"
          >
            {running ? c.running : c.runBtn}
          </button>
        </div>
      </form>

      {/* 3 Validated Prototype Experiences */}
      <section className="flex flex-col gap-2">
        <p className="text-[11px] font-bold tracking-wider text-mute uppercase">{c.scenariosTitle}</p>
        <div className="flex flex-col gap-2">
          {c.scenarios.map((sc) => (
            <button
              key={sc.kind}
              type="button"
              disabled={running}
              onClick={() => void executeIntent(sc.prompt, sc.kind)}
              className={`flex items-center justify-between gap-3 rounded-[20px] border p-3.5 text-left transition-colors ${
                proposal?.workflow === sc.kind
                  ? "border-gold/50 bg-gold/10"
                  : "border-white/10 bg-white/[0.03] hover:border-white/20"
              }`}
            >
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-white">{sc.title}</p>
                <p className="mt-0.5 text-[12px] text-mute">{sc.desc}</p>
              </div>
              <IconChevron size={16} stroke="#D8B170" />
            </button>
          ))}
        </div>
      </section>

      {/* Active Orchestration Pipeline & Proposal */}
      {proposal && totals && (
        <section className="flex flex-col gap-3.5 rounded-[24px] border border-white/12 bg-white/[0.035] p-4">
          {/* Status + Mode + Latency metrics */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                proposal.status === "awaiting_approval"
                  ? "border border-gold/40 bg-gold/15 text-gold-soft"
                  : proposal.status === "cancelled" || proposal.status === "blocked"
                    ? "border border-[#E07A8F]/40 bg-[#E07A8F]/15 text-[#E07A8F]"
                    : "bg-teal/15 text-teal"
              }`}
            >
              {c.statusLabels[proposal.status]}
            </span>
            <div className="flex items-center gap-2 text-[10px] font-semibold text-mute tabular-nums">
              <span className="rounded-full border border-white/10 px-2 py-0.5 text-cream">
                {proposal.mode === "live" ? c.liveBadge : c.demoBadge}
              </span>
              <span>
                {c.firstProposal}: {proposal.firstProposalMs} ms
              </span>
              <span>
                {c.estCost}: ${proposal.estimatedCostUsd.toFixed(4)}
              </span>
            </div>
          </div>

          {/* 6-Stage Pipeline Bar */}
          <div className="grid grid-cols-3 gap-x-2 gap-y-2">
            {PIPELINE_STAGES.map((st, idx) => {
              const reached = idx <= activeStageIndex;
              const current = idx === activeStageIndex;
              return (
                <div key={st} className="flex flex-col gap-1">
                  <div
                    className={`h-1.5 rounded-full ${
                      proposal.status === "cancelled"
                        ? "bg-white/15"
                        : current
                          ? "gold-grad"
                          : reached
                            ? "bg-teal"
                            : "bg-white/10"
                    }`}
                  />
                  <span className={`text-[10px] font-bold ${current ? "text-gold-soft" : reached ? "text-cream" : "text-mute"}`}>
                    {c.stages[st]}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Plan Steps */}
          <div className="flex flex-col gap-1.5 rounded-[16px] border border-white/8 bg-white/[0.025] p-3">
            <p className="text-[11px] font-bold tracking-wide text-gold-soft uppercase">{c.planTitle}</p>
            <ol className="flex flex-col gap-1 text-[12px] text-cream/90">
              {proposal.planSteps.map((step, i) => (
                <li key={step} className="flex gap-2">
                  <span className="font-bold text-gold-soft tabular-nums">{i + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* Modular Tools Trace */}
          <div className="flex flex-col gap-2 rounded-[16px] border border-white/8 bg-white/[0.025] p-3">
            <button
              type="button"
              onClick={() => setToolsExpanded((v) => !v)}
              className="flex items-center justify-between text-left"
            >
              <span className="text-[11px] font-bold tracking-wide text-teal uppercase">
                {c.toolsTitle} ({proposal.toolTrace.length})
              </span>
              <span className="text-[11px] font-semibold text-mute">{toolsExpanded ? "−" : "+"}</span>
            </button>
            {toolsExpanded && (
              <div className="flex flex-col gap-1.5">
                {proposal.toolTrace.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-cream">{inv.toolId}</span>{" "}
                      <span className="text-mute">({inv.permission})</span>
                      <p className="truncate text-mute">{inv.summary}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-teal tabular-nums">{inv.durationMs}ms</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Editable Execution Items / Commercial Bundle */}
          {proposal.items.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-bold text-white">{c.proposalTitle}</p>
                <span className="text-[11px] font-semibold text-mute">{proposal.marketLabel}</span>
              </div>

              {proposal.items.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-col gap-1.5 rounded-[16px] border p-3 transition-opacity ${
                    item.included ? "border-white/12 bg-white/[0.03]" : "border-white/8 bg-white/[0.015] opacity-55"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        checked={item.included}
                        disabled={proposal.status !== "awaiting_approval"}
                        onChange={() => toggleItem(item.id)}
                        className="mt-1 accent-[#D8B170]"
                      />
                      <span className="text-[13px] font-bold text-white">{item.name}</span>
                    </label>
                    <span className="shrink-0 text-[13px] font-extrabold text-cream tabular-nums">
                      {formatCents(item.costCents, "USD", locale)}
                    </span>
                  </div>
                  <p className="pl-5 text-[11px] text-mute">
                    {c.deliverable}: {item.deliverable}
                  </p>
                  <div className="flex flex-wrap gap-3 pl-5 text-[11px] text-cream/75">
                    <span>
                      {c.owner}: {item.providerName} ({item.owner})
                    </span>
                    <span>
                      {c.slot}: {item.slot}
                    </span>
                  </div>
                </div>
              ))}

              {/* Commercial Bundle Margin & Economics */}
              {proposal.workflow === "commercial_bundle" && (
                <div className="flex flex-col gap-2 rounded-[16px] border border-gold/25 bg-gold/5 p-3 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="bundle-margin" className="font-semibold text-cream">
                      {c.marginLabel}: {proposal.marginPct}%
                    </label>
                    <input
                      id="bundle-margin"
                      type="range"
                      min={0}
                      max={50}
                      step={1}
                      disabled={proposal.status !== "awaiting_approval"}
                      value={proposal.marginPct}
                      onChange={(e) => updateMargin(Number(e.target.value))}
                      className="w-32 accent-[#D8B170]"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 tabular-nums">
                    <div>
                      <p className="text-[10px] text-mute">{c.baseCost}</p>
                      <p className="font-bold text-cream">{formatCents(totals.baseCostCents, "USD", locale)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-mute">{c.margin}</p>
                      <p className="font-bold text-teal">{formatCents(totals.marginCents, "USD", locale)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-mute">{c.clientTotal}</p>
                      <p className="font-extrabold text-gold-soft">{formatCents(totals.clientTotalCents, "USD", locale)}</p>
                    </div>
                  </div>
                </div>
              )}

              {proposal.workflow !== "commercial_bundle" && (
                <div className="flex items-center justify-between rounded-[14px] border border-white/10 bg-white/[0.025] px-3 py-2 text-xs tabular-nums">
                  <span className="font-semibold text-mute">{c.clientTotal}</span>
                  <span className="font-extrabold text-gold-soft">{formatCents(totals.clientTotalCents, "USD", locale)}</span>
                </div>
              )}
            </div>
          )}

          {/* Editable Content Strategy Pieces */}
          {proposal.contentDrafts.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <p className="text-[12px] font-bold text-white">{c.contentTitle}</p>
              {proposal.contentDrafts.map((draft) => (
                <div key={draft.id} className="flex flex-col gap-2 rounded-[16px] border border-white/12 bg-white/[0.03] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-gold-soft">
                      {draft.channel} · {draft.format}
                    </span>
                    <span className="text-[10px] text-mute">{draft.scheduledSlot}</span>
                  </div>
                  <label className="flex flex-col gap-1 text-[10px] text-mute">
                    {c.hookLabel}
                    <input
                      value={draft.hook}
                      disabled={proposal.status !== "awaiting_approval"}
                      onChange={(e) => updateDraft(draft.id, { hook: e.target.value })}
                      className="rounded-[10px] border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs font-semibold text-white outline-none focus:border-gold"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-mute">
                    {c.captionLabel}
                    <textarea
                      rows={2}
                      value={draft.caption}
                      disabled={proposal.status !== "awaiting_approval"}
                      onChange={(e) => updateDraft(draft.id, { caption: e.target.value })}
                      className="resize-none rounded-[10px] border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-cream outline-none focus:border-gold"
                    />
                  </label>
                  <p className="text-[11px] text-teal">
                    {c.collabLabel}: {draft.collabSuggestion}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={proposal.status !== "awaiting_approval"}
                      onClick={() => updateDraft(draft.id, { status: "approved" })}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                        draft.status === "approved"
                          ? "bg-teal/20 text-teal"
                          : "border border-white/15 bg-white/[0.04] text-cream"
                      }`}
                    >
                      {draft.status === "approved" ? c.approvedPiece : c.approvePiece}
                    </button>
                    <button
                      type="button"
                      disabled={proposal.status !== "awaiting_approval"}
                      onClick={() => updateDraft(draft.id, { status: "rejected" })}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                        draft.status === "rejected"
                          ? "bg-[#E07A8F]/20 text-[#E07A8F]"
                          : "border border-white/15 bg-white/[0.04] text-mute"
                      }`}
                    >
                      {draft.status === "rejected" ? c.rejectedPiece : c.rejectPiece}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Verification / Trust Notice */}
          <p className="rounded-[14px] border border-white/10 bg-white/[0.02] px-3 py-2 text-[11px] leading-relaxed text-mute">
            {proposal.verificationNote ?? (proposal.mode === "live" ? c.trustNoticeLive : c.trustNoticeDemo)}
          </p>

          {/* Approval / Cancel / Activity actions */}
          <div className="flex flex-wrap gap-2">
            {proposal.status === "awaiting_approval" ? (
              <>
                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={!hasApprovableWork(proposal)}
                  className="gold-grad h-10 grow rounded-full text-xs font-extrabold text-ink disabled:opacity-50"
                >
                  {c.approveBtn}
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="h-10 rounded-full border border-[#E07A8F]/40 px-4 text-xs font-bold text-[#E07A8F]"
                >
                  {c.cancelBtn}
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/actividad"
                  className="gold-grad flex h-10 grow items-center justify-center rounded-full text-xs font-extrabold text-ink"
                >
                  {c.viewActivity}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setProposal(null);
                    setPrompt("");
                  }}
                  className="h-10 rounded-full border border-white/15 px-4 text-xs font-semibold text-cream"
                >
                  {c.newIntent}
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {/* Reusable Ecosystem Modules */}
      <section className="flex flex-col gap-2 pt-1">
        <p className="text-[11px] font-bold tracking-wider text-mute uppercase">{c.ecosystemTitle}</p>
        <div className="grid grid-cols-2 gap-2.5">
          {c.ecosystem.map((mod) => (
            <Link
              key={mod.href}
              href={mod.href}
              className="flex flex-col gap-1 rounded-[18px] border border-white/10 bg-white/[0.03] p-3.5 transition-colors hover:border-white/20"
            >
              <span className="text-[13px] font-bold text-white">{mod.label}</span>
              <span className="text-[11px] leading-snug text-mute">{mod.sub}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
