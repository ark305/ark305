"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { arkApiReady, formatCents, getAccessToken } from "@/lib/ark-api";
import type { Locale } from "@/lib/locale";
import { savePref } from "@/lib/prefs";
import {
  classifyTaskRoute,
  getAiRoutes,
  type AiRouteDecision,
  type AiRouteId,
} from "@/lib/service-os/ai-router";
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
  loadChatDraft,
  loadMemoryPrefs,
  loadOperations,
  saveChatDraft,
  upsertOperation,
} from "@/lib/service-os/store";
import type { ContentDraft, ServiceOsProposal, WorkflowKind } from "@/lib/service-os/types";
import { TeamInboxDemo } from "./team-inbox-demo";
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
    attachAria: string;
    voiceAria: string;
    voiceListening: string;
    voiceUnsupported: string;
    attachmentLocalNote: string;
    quickOptions: { label: string; prompt: string; workflow?: WorkflowKind }[];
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
    attachAria: "Attach photo or file",
    voiceAria: "Voice input",
    voiceListening: "Listening…",
    voiceUnsupported: "Voice input is not available in this browser.",
    attachmentLocalNote: "Attached locally as context",
    quickOptions: [
      { label: "Try in Austin", prompt: "Organize my personal day in Austin with transport, content shoot, and private chef", workflow: "personal_day" },
      { label: "Growth bundle", prompt: "Build a commercial growth bundle with website, GoHighLevel CRM, audiovisual, and paid campaigns", workflow: "commercial_bundle" },
      { label: "Content drafts", prompt: "Prepare a content strategy with editable Reels, LinkedIn, and carousel drafts", workflow: "content_strategy" },
    ],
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
    attachAria: "Adjuntar foto o archivo",
    voiceAria: "Entrada por voz",
    voiceListening: "Escuchando…",
    voiceUnsupported: "La entrada por voz no está disponible en este navegador.",
    attachmentLocalNote: "Adjunto localmente como contexto",
    quickOptions: [
      { label: "Probar en Austin", prompt: "Organiza mi día personal en Austin con transporte, sesión de contenido y chef privado", workflow: "personal_day" },
      { label: "Paquete comercial", prompt: "Construye un paquete comercial con website, CRM GoHighLevel, producción audiovisual y campañas", workflow: "commercial_bundle" },
      { label: "Borradores de contenido", prompt: "Prepara una estrategia de contenido con Reels, LinkedIn y carrusel editables", workflow: "content_strategy" },
    ],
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

type AttachedFile = {
  name: string;
  sizeLabel: string;
  previewUrl: string | null;
};

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function MinimalHome({
  locale,
  viewerScope,
  initialPrompt = "",
  initialTab = "ark",
}: {
  locale: Locale;
  viewerScope: string;
  initialPrompt?: string;
  initialTab?: "ark" | "inbox";
}) {
  const c = COPY[locale];
  const router = useRouter();
  const { show } = useToast();

  const [chatTab, setChatTab] = useState<"ark" | "inbox">(initialTab);
  const [inboxUnread, setInboxUnread] = useState(10);
  const [prompt, setPrompt] = useState(initialPrompt);
  const [running, setRunning] = useState(false);
  const [pendingRoute, setPendingRoute] = useState<AiRouteDecision | null>(null);
  const [proposal, setProposal] = useState<ServiceOsProposal | null>(null);
  const [hasLiveSession, setHasLiveSession] = useState(false);
  const [streamedReply, setStreamedReply] = useState("");
  const [listening, setListening] = useState(false);
  const [attachment, setAttachment] = useState<AttachedFile | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const streamTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setChatTab(initialTab);
    });
    return () => {
      active = false;
    };
  }, [initialTab]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const targetPrompt = initialPrompt.trim();
      if (targetPrompt) {
        saveChatDraft(targetPrompt, viewerScope);
      } else {
        const savedDraft = loadChatDraft(viewerScope);
        if (savedDraft) setPrompt((prev) => prev || savedDraft);
      }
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
      if (streamTimerRef.current) clearInterval(streamTimerRef.current);
      recognitionRef.current?.stop();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, [viewerScope, initialPrompt]);

  const startStreamReply = (fullText: string) => {
    if (streamTimerRef.current) clearInterval(streamTimerRef.current);
    const words = fullText.split(" ");
    let idx = 0;
    setStreamedReply("");
    streamTimerRef.current = setInterval(() => {
      idx += 2;
      if (idx >= words.length) {
        setStreamedReply(fullText);
        if (streamTimerRef.current) clearInterval(streamTimerRef.current);
        streamTimerRef.current = null;
      } else {
        setStreamedReply(words.slice(0, idx).join(" "));
      }
    }, 28);
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
    previewUrlRef.current = previewUrl;
    const kb = Math.max(1, Math.round(file.size / 1024));
    setAttachment({
      name: file.name,
      sizeLabel: kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`,
      previewUrl,
    });
  };

  const clearAttachment = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setAttachment(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const toggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      show(c.voiceUnsupported);
      return;
    }
    const rec = new Ctor();
    rec.lang = locale === "es" ? "es-US" : "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim() ?? "";
      if (transcript) {
        setPrompt(transcript);
        setPendingRoute(null);
        saveChatDraft(transcript, viewerScope);
      }
    };
    rec.onerror = () => {
      setListening(false);
      show(c.voiceUnsupported);
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      show(c.voiceUnsupported);
    }
  };

  const switchLocale = (next: Locale) => {
    if (next === locale) return;
    savePref("lang", next);
    router.refresh();
  };

  const requestRouteApproval = (text: string, explicitWorkflow?: WorkflowKind) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setChatTab("ark");
    setPrompt(trimmed);
    saveChatDraft(trimmed, viewerScope);
    const decision = classifyTaskRoute(trimmed, locale, explicitWorkflow);
    setPendingRoute(decision);
  };

  const overrideRoute = (routeId: AiRouteId) => {
    if (!pendingRoute) return;
    const match = getAiRoutes(locale).find((r) => r.id === routeId);
    if (!match) return;
    setPendingRoute({
      ...pendingRoute,
      route: match,
      manualOverride: true,
      reason:
        locale === "es"
          ? "Ruta seleccionada manualmente antes de ejecutar."
          : "Route manually selected prior to execution.",
    });
  };

  const runIntent = async (
    text: string,
    explicitWorkflow?: WorkflowKind,
    approvedRoute?: { id: AiRouteId; label: string; estimatedCostLabel: string; manualOverride?: boolean },
  ) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const contextPrompt = attachment ? `${trimmed} [${attachment.name}]` : trimmed;
    setPendingRoute(null);
    setRunning(true);
    setPrompt(trimmed);
    saveChatDraft(trimmed, viewerScope);
    try {
      const routePrefix = approvedRoute ? `[${approvedRoute.label} · ${approvedRoute.estimatedCostLabel}] ` : "";
      // Fast-text route returns a concise DEMO text reply without triggering a multi-service bundle plan.
      if (approvedRoute?.id === "cheap_text") {
        setProposal(null);
        const shortContext = trimmed.length > 140 ? `${trimmed.slice(0, 140)}…` : trimmed;
        const fastReply =
          locale === "es"
            ? `${routePrefix}Borrador rápido (DEMO) para "${shortContext}": 1) Confirmar objetivo y responsables, 2) Definir entregable prioritario para hoy, 3) Enviar seguimiento breve al cliente. Si necesitas cotizar proveedores o crear un bundle, cambia la ruta a Razonamiento.`
            : `${routePrefix}Fast draft (DEMO) for "${shortContext}": 1) Confirm goal and owners, 2) Lock today's priority deliverable, 3) Send a concise client follow-up. Switch route to Reasoning if you want provider quotes or a bundle.`;
        startStreamReply(fastReply);
        return;
      }

      const routeWorkflow: WorkflowKind | undefined =
        approvedRoute?.id === "gpu_media"
          ? "content_strategy"
          : approvedRoute?.id === "code_agent"
            ? "commercial_bundle"
            : explicitWorkflow;

      const prefs = loadMemoryPrefs(viewerScope) ?? DEFAULT_PREFS;
      const result = await runOrchestration({
        prompt: contextPrompt,
        workflow: routeWorkflow,
        marketId: prefs.marketId,
        locale,
        marginPct: explicitWorkflow === "commercial_bundle" ? 0 : prefs.defaultMarginPct,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      upsertOperation(result, viewerScope);
      setProposal(result);
      const replySummary =
        locale === "es"
          ? `${routePrefix}Listo — armé un plan en ${result.marketLabel} (${result.items.length > 0 ? `${result.items.length} servicios` : `${result.contentDrafts.length} piezas`}). Revísalo, edita lo que quieras y aprueba solo cuando estés listo.`
          : `${routePrefix}Ready — I built a plan in ${result.marketLabel} (${result.items.length > 0 ? `${result.items.length} services` : `${result.contentDrafts.length} drafts`}). Review, edit anything, and approve only when ready.`;
      startStreamReply(replySummary);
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

  const isChatting = Boolean(proposal || pendingRoute || streamedReply);

  const handleNewChat = () => {
    if (proposal && proposal.status === "awaiting_approval") {
      const cancelled = cancelProposal(proposal);
      upsertOperation(cancelled, viewerScope);
    }
    saveChatDraft("", viewerScope);
    clearAttachment();
    setProposal(null);
    setPendingRoute(null);
    setStreamedReply("");
    setPrompt("");
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-104px)] w-full max-w-[780px] flex-col gap-6 px-5 pt-4 pb-10 lg:max-w-[1100px]">
      {/* Quiet Top Bar matching ark305-chat.html: Demo · not live pill + New chat + EN/ES */}
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-[#33333a] px-3 py-1.5 text-[12px] tracking-[0.04em] whitespace-nowrap text-[#a7a7ad]">
            <i className="block size-[7px] rounded-full bg-[#3ddc84]" aria-hidden />
            <span>
              {isLive
                ? c.liveBadge
                : locale === "es"
                  ? "Demo · no en vivo"
                  : "Demo · not live"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isChatting && chatTab === "ark" && (
              <button
                type="button"
                onClick={handleNewChat}
                className="min-h-[36px] rounded-full border border-[#33333a] px-3.5 text-[13px] font-semibold whitespace-nowrap text-[#f5f5f2] hover:border-[#55555f]"
              >
                {locale === "es" ? "Nuevo chat" : "New chat"}
              </button>
            )}
            <div className="flex items-center rounded-full border border-[#33333a] p-[3px] text-[13px] font-semibold" role="group" aria-label="Language">
              <button
                type="button"
                onClick={() => switchLocale("en")}
                aria-pressed={locale === "en"}
                className={`min-h-[32px] min-w-[40px] rounded-full px-3 transition-colors ${
                  locale === "en" ? "bg-white text-[#050505]" : "text-[#a7a7ad]"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => switchLocale("es")}
                aria-pressed={locale === "es"}
                className={`min-h-[32px] min-w-[40px] rounded-full px-3 transition-colors ${
                  locale === "es" ? "bg-white text-[#050505]" : "text-[#a7a7ad]"
                }`}
              >
                ES
              </button>
            </div>
          </div>
        </div>

        {/* Centered Chat mode switch: Ask ARK | Inbox + live pink unread badge */}
        <div className="mx-auto flex w-full max-w-[430px] gap-1 rounded-full border border-[#26262b] bg-[#111113] p-1">
          <button
            type="button"
            onClick={() => setChatTab("ark")}
            aria-pressed={chatTab === "ark"}
            className={`min-h-[42px] flex-1 rounded-full text-[14.5px] font-bold transition-colors ${
              chatTab === "ark" ? "bg-white text-[#050505]" : "text-[#a7a7ad] hover:text-white"
            }`}
          >
            Ask ARK
          </button>
          <button
            type="button"
            onClick={() => setChatTab("inbox")}
            aria-pressed={chatTab === "inbox"}
            className={`flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full text-[14.5px] font-bold transition-colors ${
              chatTab === "inbox" ? "bg-white text-[#050505]" : "text-[#a7a7ad] hover:text-white"
            }`}
          >
            <span>Inbox</span>
            {inboxUnread > 0 && (
              <span className="inline-grid h-5 min-w-5 place-items-center rounded-full bg-[#f91880] px-1.5 text-[11px] font-extrabold text-white">
                {inboxUnread}
              </span>
            )}
          </button>
        </div>
      </header>

      <div className={chatTab === "inbox" ? "flex flex-1 flex-col" : "hidden"}>
        <TeamInboxDemo
          locale={locale}
          onUnreadChange={setInboxUnread}
          onRouteToArk={(threadPrompt) => {
            setChatTab("ark");
            requestRouteApproval(threadPrompt);
          }}
        />
      </div>

      <div className={chatTab === "ark" ? "mx-auto flex w-full max-w-[740px] flex-col gap-8" : "hidden"}>
      {/* Exact ark305-chat.html Hero: metallic ARK orb + centered Georgia serif headline + subtitle */}
      <section className="flex flex-col gap-5 pt-2">
        {!isChatting && (
          <div className="flex flex-col items-center text-center">
            <div
              aria-hidden
              className="grid size-12 place-items-center rounded-full text-[13px] font-extrabold tracking-[0.08em] text-[#050505]"
              style={{
                background:
                  "radial-gradient(circle at 35% 30%, #fff 0%, #cfcfcf 34%, #555 68%, #111 100%)",
              }}
            >
              ARK
            </div>
            <h1 className="mt-4 font-display text-[clamp(36px,8vw,58px)] leading-[1.02] font-medium tracking-[-0.02em] text-[#f5f5f2]">
              {c.headline}
            </h1>
            <p className="mt-3 max-w-[520px] text-[15.5px] leading-[1.5] text-[#a7a7ad]">
              {locale === "es"
                ? "Dile a ARK qué necesitas resuelto. Recibes un plan con precio DEMO, lo apruebas y el trabajo se ejecuta — no solo se conversa."
                : "Tell ARK what you need done. You get a plan with a DEMO price, approve it, and the work gets finished — not just talked about."}
            </p>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            requestRouteApproval(prompt);
          }}
          className="flex flex-col gap-3"
        >
          <div className="flex items-center gap-1.5 rounded-[28px] border border-[#33333a] bg-[#111113] py-2 pr-2.5 pl-3.5 shadow-[0_18px_50px_rgba(0,0,0,0.55)] transition-colors focus-within:border-[#55555f]">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf,.doc,.docx,.txt"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label={c.attachAria}
              className="flex size-9 shrink-0 items-center justify-center rounded-full text-mute transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
              </svg>
            </button>
            <input
              type="text"
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                setPendingRoute(null);
                saveChatDraft(e.target.value, viewerScope);
              }}
              placeholder={listening ? c.voiceListening : c.inputPlaceholder}
              aria-label={c.inputPlaceholder}
              className="h-10 min-w-0 grow bg-transparent text-[16px] text-white placeholder:text-mute outline-none"
            />
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={c.voiceAria}
              aria-pressed={listening}
              className={`flex size-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                listening ? "bg-white text-black" : "text-mute hover:bg-white/[0.08] hover:text-white"
              }`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="9" y="2" width="6" height="11" rx="3" />
                <path d="M5 10a7 7 0 0 0 14 0" />
                <line x1="12" y1="19" x2="12" y2="22" />
              </svg>
            </button>
            <button
              type="submit"
              disabled={running || !prompt.trim()}
              aria-label={c.submitAria}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-ink transition-opacity disabled:opacity-30"
            >
              {running ? "…" : "→"}
            </button>
          </div>

          {attachment && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                {attachment.previewUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={attachment.previewUrl} alt="" className="size-8 shrink-0 rounded-lg object-cover" />
                )}
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-medium text-white">{attachment.name}</span>
                  <span className="text-[10px] text-mute">
                    {attachment.sizeLabel} · {c.attachmentLocalNote}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={clearAttachment}
                aria-label={c.clearBtn}
                className="shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold text-mute hover:text-white"
              >
                ×
              </button>
            </div>
          )}

          {!isChatting && (
            <p className="text-center text-[11.5px] text-[#73737b]">
              {locale === "es"
                ? "La memoria está apagada por defecto. Nada se envía ni se cobra en esta demo."
                : "Memory is off by default. Nothing is dispatched or charged in this demo."}
            </p>
          )}
          <button
            type="button"
            onClick={handleWhatsApp}
            className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-full bg-white px-5 text-[16px] font-semibold tracking-[-0.01em] text-[#050505] transition-opacity hover:opacity-90 active:opacity-80"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="size-5" aria-hidden>
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.2-4.7-4.1-4.9-4.3-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.4 1.8 2.2 1.2 1.1 2.3 1.5 2.6 1.6.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2.1 1c.3.2.5.3.6.4 0 .1 0 .7-.2 1.3Z" />
            </svg>
            <span>{c.whatsappCta}</span>
          </button>
        </form>
      </section>

      {/* AI Router: route + estimated DEMO cost + explicit approval BEFORE execute */}
      {pendingRoute && (
        <section
          aria-label={locale === "es" ? "Aprobación de AI Router" : "AI Router approval"}
          className="flex flex-col gap-4 rounded-[24px] border border-[#c9a24b]/40 bg-[#c9a24b]/[0.06] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#c9a24b]/20 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#c9a24b] uppercase">
                AI Router · DEMO
              </span>
              <span className="text-xs font-semibold text-white">{pendingRoute.route.tier}</span>
            </div>
            <span className="rounded-full border border-[#c9a24b]/35 bg-black/30 px-2.5 py-0.5 text-[11px] font-semibold text-[#c9a24b] tabular-nums">
              {pendingRoute.route.estimatedCostLabel} · {pendingRoute.route.estimatedLatency}
            </span>
          </div>

          <p className="text-[13px] leading-relaxed text-cream">{pendingRoute.reason}</p>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label={locale === "es" ? "Cambiar ruta" : "Change route"}>
            {getAiRoutes(locale).map((r) => {
              const selected = r.id === pendingRoute.route.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => overrideRoute(r.id)}
                  aria-pressed={selected}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                    selected
                      ? "bg-[#c9a24b] text-black"
                      : "border border-white/14 bg-white/[0.03] text-mute hover:text-white"
                  }`}
                >
                  {r.label} ({r.estimatedCostLabel.replace("DEMO est. ", "")})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-mute">
            <span>{locale === "es" ? "Herramientas:" : "Tools:"}</span>
            {pendingRoute.route.tools.map((tool) => (
              <span key={tool} className="rounded-full border border-white/12 bg-white/[0.03] px-2 py-0.5 text-cream">
                {tool}
              </span>
            ))}
          </div>

          <p className="text-[11px] text-mute">
            {locale === "es"
              ? "Nada se ejecuta hasta que apruebes esta ruta y su costo estimado DEMO."
              : "Nothing executes until you approve this route and its DEMO estimated cost."}
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={running}
              onClick={() =>
                void runIntent(pendingRoute.prompt, pendingRoute.explicitWorkflow, {
                  id: pendingRoute.route.id,
                  label: pendingRoute.route.label,
                  estimatedCostLabel: pendingRoute.route.estimatedCostLabel,
                  manualOverride: pendingRoute.manualOverride,
                })
              }
              className="h-10 grow rounded-full bg-[#c9a24b] text-xs font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {locale === "es" ? "Aprobar ruta y ejecutar" : "Approve route & execute"}
            </button>
            <button
              type="button"
              onClick={() => setPendingRoute(null)}
              className="h-10 rounded-full border border-white/15 px-4 text-xs font-semibold text-mute hover:text-white"
            >
              {c.cancelBtn}
            </button>
          </div>
        </section>
      )}

      {/* Streamed ARK AI reply + tappable quick options */}
      {streamedReply && (
        <div className="flex flex-col gap-2.5">
          <div className="rounded-[20px] border border-white/10 bg-white/[0.03] px-4 py-3 text-[13px] leading-relaxed text-cream">
            {streamedReply}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {c.quickOptions.map((opt) => (
              <button
                key={opt.label}
                type="button"
                disabled={running}
                onClick={() => requestRouteApproval(opt.prompt, opt.workflow)}
                className="rounded-full border border-white/12 bg-white/[0.03] px-3 py-1.5 text-[11px] font-medium text-cream transition-colors hover:border-white/30 hover:text-white disabled:opacity-50"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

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
                      className="rounded-[10px] border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[16px] font-medium text-white outline-none focus:border-white/30"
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
                      className="resize-none rounded-[10px] border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[16px] text-cream outline-none focus:border-white/30"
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
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-mute uppercase">{c.packagesLabel}</p>
          <div className="flex items-center gap-3">
            <Link href="/actividad" className="text-[11px] font-semibold text-mute transition-colors hover:text-white">
              Activity
            </Link>
            <Link href="/portales" className="text-[11px] font-semibold text-mute transition-colors hover:text-white">
              {c.portalsLink} →
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {c.packages.map((pkg) => (
            <button
              key={pkg.workflow}
              type="button"
              disabled={running}
              onClick={() => requestRouteApproval(pkg.prompt, pkg.workflow)}
              className="flex flex-col gap-1.5 rounded-[20px] border border-white/10 bg-white/[0.025] p-5 text-left transition-colors hover:border-[#c9a24b]/40 hover:bg-white/[0.04] disabled:opacity-60"
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[16px] font-semibold tracking-[-0.01em] text-white">{pkg.name}</span>
                <span className="shrink-0 text-[13px] font-semibold text-[#c9a24b] tabular-nums">
                  {livePricingActive ? c.liveQuoteLabel : `DEMO · ${formatCents(pkg.priceCents, "USD", locale)}`}
                </span>
              </div>
              <p className="text-[13px] leading-relaxed text-mute">{pkg.summary}</p>
            </button>
          ))}
        </div>
      </section>
      </div>
    </div>
  );
}
