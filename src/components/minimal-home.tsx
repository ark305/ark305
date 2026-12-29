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
  ALL_INTENTS,
  buildContextualQuoteProposal,
  buildConversationalReply,
  createEmptyConversation,
  detectArkIntent,
  findConversation,
  findConversationByOperationId,
  INTENT_META,
  loadActiveConversationId,
  loadConversations,
  readPendingPostContext,
  saveActiveConversationId,
  upsertConversation,
} from "@/lib/service-os/conversations";
import {
  approveProposal,
  calculateProposalTotals,
  cancelProposal,
  hasApprovableWork,
  runOrchestration,
} from "@/lib/service-os/orchestrator";
import { detectMarketFromPrompt, resolveMarket } from "@/lib/service-os/tools";
import {
  DEFAULT_PREFS,
  findOperation,
  loadChatDraft,
  loadMemoryPrefs,
  loadOperations,
  saveChatDraft,
  upsertOperation,
} from "@/lib/service-os/store";
import type {
  ArkConversation,
  ArkIntent,
  ContentDraft,
  PostContext,
  ServiceOsProposal,
  WorkflowKind,
} from "@/lib/service-os/types";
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
    headline: "What can we solve today?",
    inputPlaceholder: "Ask ARK anything…",
    submitAria: "Send message",
    whatsappCta: "Continue on WhatsApp",
    whatsappDemoToast: "Demo mode: configure NEXT_PUBLIC_ARK_WHATSAPP_NUMBER to open live WhatsApp.",
    whatsappDefaultMsg: "Hi ARK, I need help getting something done.",
    demoBadge: "Demo · not live",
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
      { label: "Quote photography in Miami", prompt: "I need professional photography and 3 reels in Miami." },
      { label: "Draft 3 Reel scripts", prompt: "Write 3 short Reel scripts for my business." },
      { label: "Organize lead follow-ups", prompt: "Help me organize lead follow-ups in my CRM." },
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
    headline: "¿Qué podemos resolver hoy?",
    inputPlaceholder: "Pregúntale a ARK…",
    submitAria: "Enviar mensaje",
    whatsappCta: "Continuar por WhatsApp",
    whatsappDemoToast: "Modo demo: configura NEXT_PUBLIC_ARK_WHATSAPP_NUMBER para abrir WhatsApp en vivo.",
    whatsappDefaultMsg: "Hola ARK, necesito resolver un proyecto.",
    demoBadge: "Demo · no en vivo",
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
      { label: "Cotizar fotografía en Miami", prompt: "Necesito fotografía profesional y 3 reels en Miami." },
      { label: "Escribir 3 guiones de Reels", prompt: "Escribe 3 guiones cortos de Reels para mi negocio." },
      { label: "Organizar seguimiento de leads", prompt: "Ayúdame a organizar el seguimiento de leads en mi CRM." },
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

function nextMessageId(role: "u" | "a"): string {
  return `m-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function MinimalHome({
  locale,
  viewerScope,
  initialPrompt = "",
  initialTab = "ark",
  initialOpId = "",
  initialThreadId = "",
  initialPostId = "",
}: {
  locale: Locale;
  viewerScope: string;
  homeStart?: "ai" | "feed";
  initialPrompt?: string;
  initialTab?: "ark" | "inbox";
  initialOpId?: string;
  initialThreadId?: string;
  initialPostId?: string;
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
  const [conversations, setConversations] = useState<ArkConversation[]>([]);
  const [activeConv, setActiveConv] = useState<ArkConversation | null>(null);
  const [detectedIntent, setDetectedIntent] = useState<ArkIntent>("analyze_info");
  const [intentOverridden, setIntentOverridden] = useState(false);
  const [intentPickerOpen, setIntentPickerOpen] = useState(false);
  const [hasLiveSession, setHasLiveSession] = useState(false);
  const [streamedReply, setStreamedReply] = useState("");
  const [listening, setListening] = useState(false);
  const [attachment, setAttachment] = useState<AttachedFile | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [vvStyle, setVvStyle] = useState<{ height: number; top: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const streamTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const composerWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!vv) return;
    const syncViewport = () => {
      const isMobile = window.innerWidth < 1024;
      const kbHeight = window.innerHeight - vv.height;
      const open = isMobile && kbHeight > 120;
      setKeyboardOpen(open);
      document.documentElement.dataset.keyboardOpen = open ? "true" : "false";
      if (open) {
        setVvStyle({ height: Math.round(vv.height), top: Math.round(vv.offsetTop) });
      } else {
        setVvStyle(null);
      }
    };
    syncViewport();
    vv.addEventListener("resize", syncViewport);
    vv.addEventListener("scroll", syncViewport);
    return () => {
      vv.removeEventListener("resize", syncViewport);
      vv.removeEventListener("scroll", syncViewport);
      document.documentElement.dataset.keyboardOpen = "false";
    };
  }, []);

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
      const savedConvs = loadConversations(viewerScope);
      setConversations(savedConvs);

      // 1. Contextual Feed post handoff: open thread with authorized post context without forcing a quote
      if (initialPostId) {
        const pendingCtx = readPendingPostContext(initialPostId);
        const existingForPost = savedConvs.find((cv) => cv.context?.postId === initialPostId);
        const target =
          existingForPost ??
          createEmptyConversation(
            pendingCtx ?? {
              postId: initialPostId,
              authorHandle: "ark305",
              authorName: "ARK305",
              caption:
                locale === "es"
                  ? "Contexto autorizado del post seleccionado."
                  : "Authorized context from the selected post.",
            },
            locale,
          );
        const updatedList = upsertConversation(target, viewerScope);
        saveActiveConversationId(target.id, viewerScope);
        setConversations(updatedList);
        setActiveConv(target);
        setDetectedIntent(target.intent);
        setIntentOverridden(Boolean(target.intentOverridden));
        setPrompt(target.draftText);
        setProposal(target.operationId ? findOperation(target.operationId, viewerScope) : null);
        window.history.replaceState(
          null,
          "",
          `/?view=chat&thread=${encodeURIComponent(target.id)}${target.operationId ? `&op=${encodeURIComponent(target.operationId)}` : ""}`,
        );
        return;
      }

      // 2. Reopen specific quote/draft from Activity by unique ID
      if (initialOpId || initialThreadId) {
        const op = initialOpId ? findOperation(initialOpId, viewerScope) : null;
        const conv =
          (initialThreadId ? findConversation(initialThreadId, viewerScope) : null) ??
          (op ? findConversationByOperationId(op.id, viewerScope) : null);
        if (conv) {
          saveActiveConversationId(conv.id, viewerScope);
          setActiveConv(conv);
          setDetectedIntent(conv.intent);
          setIntentOverridden(Boolean(conv.intentOverridden));
          setPrompt(conv.draftText);
        } else if (op) {
          const restored = createEmptyConversation(op.postContext, locale);
          restored.title = op.prompt.slice(0, 60);
          restored.intent = op.intent ?? "hire_service";
          restored.operationId = op.id;
          const updatedList = upsertConversation(restored, viewerScope);
          saveActiveConversationId(restored.id, viewerScope);
          setConversations(updatedList);
          setActiveConv(restored);
          setDetectedIntent(restored.intent);
        }
        if (op) {
          setProposal(op);
        }
        return;
      }

      // 3. Explicit query prompt (?q=...)
      const targetPrompt = initialPrompt.trim();
      if (targetPrompt) {
        saveChatDraft(targetPrompt, viewerScope);
        const nextIntent = detectArkIntent(targetPrompt);
        setDetectedIntent(nextIntent);
        const fresh = createEmptyConversation(undefined, locale);
        fresh.title = targetPrompt.slice(0, 60);
        fresh.draftText = targetPrompt;
        fresh.intent = nextIntent;
        const updatedList = upsertConversation(fresh, viewerScope);
        saveActiveConversationId(fresh.id, viewerScope);
        setConversations(updatedList);
        setActiveConv(fresh);
        const matchingOp = loadOperations(viewerScope).find(
          (o) => o.status === "awaiting_approval" && o.prompt.trim() === targetPrompt,
        );
        if (matchingOp) setProposal(matchingOp);
        return;
      }

      // 4. Continuity across Feed / Chat / Calendar / Goals / Portals: restore active conversation
      const activeId = loadActiveConversationId(viewerScope);
      const restoredConv =
        (activeId ? savedConvs.find((cv) => cv.id === activeId) : null) ?? savedConvs[0] ?? null;
      if (restoredConv) {
        setActiveConv(restoredConv);
        setDetectedIntent(restoredConv.intent);
        setIntentOverridden(Boolean(restoredConv.intentOverridden));
        setPrompt(restoredConv.draftText);
        if (restoredConv.operationId) {
          const linked = findOperation(restoredConv.operationId, viewerScope);
          if (linked) setProposal(linked);
        }
      } else {
        const savedDraft = loadChatDraft(viewerScope);
        if (savedDraft) {
          setPrompt((prev) => prev || savedDraft);
          setDetectedIntent(detectArkIntent(savedDraft));
        }
        const pending = loadOperations(viewerScope).find((o) => o.status === "awaiting_approval");
        if (pending) setProposal((prev) => prev ?? pending);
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
      const latestConvs = loadConversations(viewerScope);
      setConversations(latestConvs);
      setActiveConv((prev) => {
        if (!prev) return prev;
        const latest = latestConvs.find((cv) => cv.id === prev.id);
        if (latest && latest.updatedAt !== prev.updatedAt) {
          if (latest.operationId) {
            const linkedOp = ops.find((o) => o.id === latest.operationId);
            if (linkedOp) setProposal(linkedOp);
          }
          return latest;
        }
        return prev;
      });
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
  }, [viewerScope, initialPrompt, initialOpId, initialThreadId, initialPostId, locale]);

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
    const targetConvId = activeConv?.id ?? null;
    const rec = new Ctor();
    rec.lang = locale === "es" ? "es-US" : "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim() ?? "";
      if (!transcript) return;
      if (targetConvId) {
        const target = findConversation(targetConvId, viewerScope);
        if (target) {
          const updated = { ...target, draftText: transcript, updatedAt: new Date().toISOString() };
          setConversations(upsertConversation(updated, viewerScope));
          setActiveConv((prev) => {
            if (prev?.id === targetConvId) {
              setPrompt(transcript);
              setPendingRoute(null);
              saveChatDraft(transcript, viewerScope);
              return updated;
            }
            return prev;
          });
          return;
        }
      }
      setPrompt(transcript);
      setPendingRoute(null);
      saveChatDraft(transcript, viewerScope);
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

  const ensureActiveConv = (context?: PostContext): ArkConversation => {
    if (activeConv) return activeConv;
    const fresh = createEmptyConversation(context, locale);
    const updatedList = upsertConversation(fresh, viewerScope);
    saveActiveConversationId(fresh.id, viewerScope);
    setConversations(updatedList);
    setActiveConv(fresh);
    return fresh;
  };

  const persistConv = (next: ArkConversation) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    const updatedList = upsertConversation(stamped, viewerScope);
    saveActiveConversationId(stamped.id, viewerScope);
    setConversations(updatedList);
    setActiveConv(stamped);
    return stamped;
  };

  const selectConversation = (conv: ArkConversation) => {
    const fresh = findConversation(conv.id, viewerScope) ?? conv;
    saveActiveConversationId(fresh.id, viewerScope);
    setActiveConv(fresh);
    setDetectedIntent(fresh.intent);
    setIntentOverridden(Boolean(fresh.intentOverridden));
    setPrompt(fresh.draftText);
    setPendingRoute(null);
    setStreamedReply("");
    setProposal(fresh.operationId ? findOperation(fresh.operationId, viewerScope) : null);
    window.history.replaceState(
      null,
      "",
      `/?view=chat&thread=${encodeURIComponent(fresh.id)}${fresh.operationId ? `&op=${encodeURIComponent(fresh.operationId)}` : ""}`,
    );
  };

  const handleIntentOverride = (nextIntent: ArkIntent) => {
    setDetectedIntent(nextIntent);
    setIntentOverridden(true);
    setIntentPickerOpen(false);
    if (activeConv) {
      persistConv({ ...activeConv, intent: nextIntent, intentOverridden: true });
    }
  };

  const requestRouteApproval = (text: string, explicitWorkflow?: WorkflowKind) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setChatTab("ark");
    setPrompt(trimmed);
    saveChatDraft(trimmed, viewerScope);

    const conv = ensureActiveConv();
    const resolvedIntent: ArkIntent = explicitWorkflow
      ? explicitWorkflow === "content_strategy"
        ? "generate_content"
        : "hire_service"
      : intentOverridden
        ? detectedIntent
        : detectArkIntent(trimmed, conv.context);

    setDetectedIntent(resolvedIntent);

    // For Analyze Info or Business Task (when not explicitly tapping a priced package),
    // answer directly in the conversation without forcing a DEMO-priced quote or plan!
    if (!explicitWorkflow && (resolvedIntent === "analyze_info" || resolvedIntent === "business_task")) {
      const now = new Date().toISOString();
      const reply = buildConversationalReply(trimmed, resolvedIntent, conv.context, locale);
      const updatedConv = persistConv({
        ...conv,
        title: conv.messages.length === 0 && !conv.context ? trimmed.slice(0, 60) : conv.title,
        intent: resolvedIntent,
        intentOverridden,
        draftText: "",
        messages: [
          ...conv.messages,
          { id: nextMessageId("u"), role: "user", text: trimmed, at: now, intent: resolvedIntent },
          { id: nextMessageId("a"), role: "assistant", text: reply, at: now, intent: resolvedIntent },
        ],
      });
      setPrompt("");
      saveChatDraft("", viewerScope);
      setPendingRoute(null);
      setIntentOverridden(false);
      setActiveConv(updatedConv);
      startStreamReply(reply);
      return;
    }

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
      const conv = ensureActiveConv();
      const resolvedIntent: ArkIntent = explicitWorkflow
        ? explicitWorkflow === "content_strategy"
          ? "generate_content"
          : "hire_service"
        : intentOverridden
          ? detectedIntent
          : detectArkIntent(trimmed, conv.context);

      // When asking for custom services (e.g., photography + 3 reels) or quoting from a post context
      // without fixed catalog pricing, build an editable quote clearly labeled UNCONFIRMED.
      const hasMultiServiceSignal =
        /\b(chef|dinner|cena|suv|yacht|yate|driver|chofer|chauffeur|hotel|airport|aeropuerto|flight|vuelo|cleaning|limpieza|remodel|bundle|paquete)\b/i.test(
          trimmed,
        );
      const asksCustomProduction =
        !hasMultiServiceSignal &&
        /\b(photography|photographer|photo|photos|reels?|videographer|videógrafo|shoot|film|filmar|grabar|clips?|fotografía|fotos|sesión)\b/i.test(
          trimmed,
        );
      const useContextualQuote = !explicitWorkflow && (Boolean(conv.context) || asksCustomProduction);

      const priorUserText = conv.messages
        .filter((m) => m.role === "user")
        .map((m) => m.text)
        .join(" ");
      const contextMarketId = conv.context?.location
        ? detectMarketFromPrompt(conv.context.location, prefs.marketId)
        : prefs.marketId;
      const threadFallbackMarketId =
        proposal?.marketId ??
        (priorUserText ? detectMarketFromPrompt(priorUserText, contextMarketId) : contextMarketId);
      const detectedMarketId = detectMarketFromPrompt(contextPrompt, threadFallbackMarketId);
      const detectedMarket = resolveMarket(detectedMarketId);

      let result: ServiceOsProposal;
      if (useContextualQuote) {
        result = buildContextualQuoteProposal({
          prompt: contextPrompt,
          intent: resolvedIntent,
          context: conv.context,
          priorContextText: priorUserText,
          locale,
          marketId: detectedMarketId,
          marketLabel: conv.context?.location ?? detectedMarket.label,
          mode: hasLiveSession && arkApiReady ? "live" : "demo",
          conversationId: conv.id,
          marginPct: prefs.defaultMarginPct,
        });
      } else {
        const orchestrated = await runOrchestration({
          prompt: contextPrompt,
          workflow: routeWorkflow,
          marketId: detectedMarketId,
          locale,
          marginPct: explicitWorkflow === "commercial_bundle" ? 0 : prefs.defaultMarginPct,
          signal: controller.signal,
        });
        result = {
          ...orchestrated,
          intent: resolvedIntent,
          conversationId: conv.id,
          postContext: conv.context,
        };
      }
      if (controller.signal.aborted) return;
      upsertOperation(result, viewerScope);
      setProposal(result);

      const totalsSummary = calculateProposalTotals(result);
      const replySummary =
        locale === "es"
          ? `${routePrefix}Armé una cotización editable (ID: ${result.id}) en ${result.marketLabel}${totalsSummary.hasUnconfirmed ? " — los precios desconocidos están marcados SIN CONFIRMAR" : ""}. Edita lo que necesites; nada se envía ni se reserva sin tu aprobación.`
          : `${routePrefix}I built an editable quote (ID: ${result.id}) in ${result.marketLabel}${totalsSummary.hasUnconfirmed ? " — unknown pricing is clearly labeled UNCONFIRMED" : ""}. Edit anything you need; nothing is sent or booked without your approval.`;

      const now = new Date().toISOString();
      persistConv({
        ...conv,
        title: conv.messages.length === 0 && !conv.context ? trimmed.slice(0, 60) : conv.title,
        intent: resolvedIntent,
        intentOverridden,
        draftText: "",
        operationId: result.id,
        messages: [
          ...conv.messages,
          { id: nextMessageId("u"), role: "user", text: trimmed, at: now, intent: resolvedIntent },
          { id: nextMessageId("a"), role: "assistant", text: replySummary, at: now, intent: resolvedIntent },
        ],
      });
      setPrompt("");
      saveChatDraft("", viewerScope);
      setIntentOverridden(false);
      window.history.replaceState(
        null,
        "",
        `/?view=chat&thread=${encodeURIComponent(conv.id)}&op=${encodeURIComponent(result.id)}`,
      );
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
    const quoteSummary = proposal
      ? locale === "es"
        ? `Hola ARK305, quiero revisar mi cotización ${proposal.id} en ${proposal.marketLabel}: ${proposal.prompt}`
        : `Hi ARK305, I'd like to review my quote ${proposal.id} in ${proposal.marketLabel}: ${proposal.prompt}`
      : "";
    const text = quoteSummary || prompt.trim() || c.whatsappDefaultMsg;
    const url = `https://wa.me/${RAW_WHATSAPP}?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const totals = proposal ? calculateProposalTotals(proposal) : null;
  // Never label Live until real API calls succeed; clearly label Demo when unconfigured or in demo mode.
  // Live badge ONLY after an actual live API response (never from env var alone).
  const isLive = proposal?.mode === "live";

  const isChatting = Boolean(
    proposal || pendingRoute || streamedReply || activeConv?.context || (activeConv && activeConv.messages.length > 0),
  );
  const showIntentChip = prompt.trim().length >= 3 || isChatting || intentOverridden;
  const lastAssistantText = activeConv?.messages[activeConv.messages.length - 1]?.role === "assistant"
    ? activeConv.messages[activeConv.messages.length - 1].text
    : "";
  const showStreamBubble = Boolean(streamedReply && streamedReply !== lastAssistantText);

  useEffect(() => {
    if (chatTab === "ark" && isChatting) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [chatTab, isChatting, activeConv?.messages.length, pendingRoute, proposal?.id, streamedReply]);

  // New Chat NEVER cancels an existing quote — preserves independent threads & drafts in Activity.
  const handleNewChat = () => {
    if (activeConv) {
      persistConv({ ...activeConv, draftText: prompt });
    }
    const fresh = createEmptyConversation(undefined, locale);
    const updatedList = upsertConversation(fresh, viewerScope);
    saveActiveConversationId(fresh.id, viewerScope);
    setConversations(updatedList);
    setActiveConv(fresh);
    setDetectedIntent("analyze_info");
    setIntentOverridden(false);
    setIntentPickerOpen(false);
    saveChatDraft("", viewerScope);
    clearAttachment();
    setProposal(null);
    setPendingRoute(null);
    setStreamedReply("");
    setPrompt("");
    window.history.replaceState(null, "", `/?view=chat&thread=${encodeURIComponent(fresh.id)}`);
    show(
      locale === "es"
        ? "Nuevo chat iniciado — tus borradores anteriores siguen guardados en Activity."
        : "New chat started — your previous drafts remain saved in Activity.",
    );
  };

  const topHeader = (
    <header className="mx-auto flex w-full max-w-[740px] flex-col gap-2.5 lg:max-w-[1060px]">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex min-h-[32px] items-center gap-2 rounded-full border border-[#2c2c32] bg-[#111113] px-3 py-1 text-[11.5px] font-medium tracking-[0.02em] whitespace-nowrap text-[#a7a7ad]">
          <i
            className={`block size-[6px] rounded-full ${isLive ? "bg-[#3ddc84]" : "bg-[#8a8a93]"}`}
            aria-hidden
          />
          <span>{isLive ? c.liveBadge : c.demoBadge}</span>
        </div>

        <div className="flex items-center justify-end gap-1.5">
          {isChatting && chatTab === "ark" && (
            <button
              type="button"
              onClick={handleNewChat}
              className="min-h-[32px] rounded-full border border-[#c9a24b]/45 bg-[#c9a24b]/10 px-3 text-[12px] font-semibold whitespace-nowrap text-[#d9bc75] hover:border-[#c9a24b]"
            >
              + {locale === "es" ? "Nuevo chat" : "New chat"}
            </button>
          )}
          <Link
            href="/perfil"
            aria-label={locale === "es" ? "Ajustes y pantalla de inicio" : "Settings and default home"}
            title={locale === "es" ? "Ajustes · Inicio: Chat / Feed" : "Settings · Default home"}
            className="flex size-8 items-center justify-center rounded-full border border-[#2c2c32] bg-[#111113] text-[#a7a7ad] transition-colors hover:border-[#44444c] hover:text-white"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
            </svg>
          </Link>
          <div
            className="flex items-center rounded-full border border-[#2c2c32] bg-[#111113] p-[2px] text-[12px] font-semibold"
            role="group"
            aria-label="Language"
          >
            <button
              type="button"
              onClick={() => switchLocale("en")}
              aria-pressed={locale === "en"}
              className={`min-h-[28px] min-w-[34px] rounded-full px-2.5 transition-colors ${
                locale === "en" ? "bg-white text-[#050505]" : "text-[#a7a7ad]"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => switchLocale("es")}
              aria-pressed={locale === "es"}
              className={`min-h-[28px] min-w-[34px] rounded-full px-2.5 transition-colors ${
                locale === "es" ? "bg-white text-[#050505]" : "text-[#a7a7ad]"
              }`}
            >
              ES
            </button>
          </div>
        </div>
      </div>

      {/* Compact Chat mode switch: Ask ARK | Inbox */}
      <div className="mx-auto flex w-full max-w-[360px] gap-1 rounded-full border border-[#26262b] bg-[#111113] p-1">
        <button
          type="button"
          onClick={() => setChatTab("ark")}
          aria-pressed={chatTab === "ark"}
          className={`min-h-[36px] flex-1 rounded-full text-[13.5px] font-bold transition-colors ${
            chatTab === "ark" ? "bg-white text-[#050505]" : "text-[#a7a7ad] hover:text-white"
          }`}
        >
          Ask ARK
        </button>
        <button
          type="button"
          onClick={() => setChatTab("inbox")}
          aria-pressed={chatTab === "inbox"}
          className={`flex min-h-[36px] flex-1 items-center justify-center gap-2 rounded-full text-[13.5px] font-bold transition-colors ${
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
  );

  return (
    <>
      <div
        className={
          chatTab === "inbox"
            ? "mx-auto flex min-h-[calc(100dvh-104px)] w-full max-w-[780px] flex-col gap-5 px-4 pt-3 pb-10 lg:max-w-[1100px]"
            : "hidden"
        }
        aria-hidden={chatTab !== "inbox"}
      >
        {topHeader}
        <TeamInboxDemo
          locale={locale}
          onUnreadChange={setInboxUnread}
          onRouteToArk={(threadPrompt) => {
            setChatTab("ark");
            requestRouteApproval(threadPrompt);
          }}
        />
      </div>

      <div
        style={
          chatTab === "ark" && vvStyle
            ? { height: `${vvStyle.height}px`, top: `${vvStyle.top}px`, bottom: "auto" }
            : undefined
        }
        className={
          chatTab === "ark"
            ? "fixed inset-0 z-30 flex flex-col bg-[#050505] lg:left-[228px]"
            : "hidden"
        }
        aria-hidden={chatTab !== "ark"}
      >
      {/* Quiet Top Bar */}
      <div className="shrink-0 border-b border-[#1c1c20] bg-[#050505]/95 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-2.5 backdrop-blur-xl">
        {topHeader}
      </div>

      {/* Scrollable Conversation Area */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <div
          className={`mx-auto flex w-full max-w-[740px] flex-col gap-4 ${
            !isChatting ? "min-h-full justify-center" : ""
          }`}
        >
          {/* Compact Conversational Welcome (hidden as soon as a conversation starts) */}
          {!isChatting && (
            <section className="flex flex-col items-center gap-5 py-4 text-center">
              <div
                aria-hidden
                className="grid size-10 place-items-center rounded-full text-[11px] font-extrabold tracking-[0.08em] text-[#050505]"
                style={{
                  background:
                    "radial-gradient(circle at 35% 30%, #fff 0%, #cfcfcf 34%, #555 68%, #111 100%)",
                }}
              >
                ARK
              </div>
              <h1 className="max-w-[340px] font-display text-[clamp(24px,6vw,34px)] leading-[1.12] font-medium tracking-[-0.02em] text-[#f5f5f2] sm:max-w-[460px]">
                {c.headline}
              </h1>

              {/* Concise, fully localized, never-truncated suggestion chips */}
              <div className="flex w-full max-w-[520px] flex-wrap items-center justify-center gap-2">
                {c.quickOptions.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    disabled={running}
                    onClick={() => requestRouteApproval(opt.prompt, opt.workflow)}
                    className="rounded-full border border-[#2c2c32] bg-[#111113] px-3.5 py-2 text-[13px] leading-snug font-medium text-[#e4e4e7] transition-colors hover:border-[#c9a24b]/60 hover:text-white disabled:opacity-50"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11.5px] text-[#73737b]">
                <span>
                  {locale === "es"
                    ? "Memoria apagada por defecto · nada se envía ni se cobra en demo"
                    : "Memory off by default · nothing is sent or charged in demo"}
                </span>
                {conversations.length > 0 && (
                  <Link
                    href="/actividad"
                    className="font-semibold text-[#c9a24b] underline-offset-4 hover:underline"
                  >
                    {c.viewActivity} ({conversations.length}) →
                  </Link>
                )}
              </div>
            </section>
          )}

          {/* Multi-conversation thread switcher + Activity link when chatting */}
          {isChatting && (
            <div className="flex items-center justify-between gap-2">
              {conversations.length > 1 ? (
                <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
                  {conversations.slice(0, 5).map((cv) => {
                    const active = activeConv?.id === cv.id;
                    return (
                      <button
                        key={cv.id}
                        type="button"
                        onClick={() => selectConversation(cv)}
                        className={`min-h-[30px] max-w-[180px] shrink-0 truncate rounded-full border px-3 text-[11.5px] font-semibold transition-colors ${
                          active
                            ? "border-[#c9a24b]/65 bg-[#c9a24b]/15 text-[#f5f5f2]"
                            : "border-[#26262b] bg-[#111113] text-[#a7a7ad] hover:border-[#44444c] hover:text-white"
                        }`}
                      >
                        {cv.title}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <span />
              )}
              <Link
                href="/actividad"
                className="shrink-0 text-[11.5px] font-semibold text-[#a7a7ad] transition-colors hover:text-[#c9a24b]"
              >
                {c.viewActivity} →
              </Link>
            </div>
          )}

          {/* Authorized Post Context Card (when opened from a Feed post) */}
          {activeConv?.context && (
            <section
              aria-label={locale === "es" ? "Contexto autorizado del post" : "Authorized post context"}
              className="flex flex-col gap-2.5 rounded-[20px] border border-[#c9a24b]/40 bg-[#111113] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c9a24b]/45 bg-[#c9a24b]/12 px-2.5 py-0.5 text-[10.5px] font-bold tracking-wide text-[#d9bc75] uppercase">
                  <span>✦</span>
                  <span>{locale === "es" ? "Contexto autorizado del post" : "Authorized post context"}</span>
                </span>
                <span className="text-[11px] text-[#a7a7ad]">
                  {activeConv.context.priceLabel
                    ? activeConv.context.priceLabel
                    : locale === "es"
                      ? "Precio: SIN CONFIRMAR"
                      : "Pricing: UNCONFIRMED"}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
                <b className="text-[#f5f5f2]">{activeConv.context.authorName}</b>
                <span className="text-[#a7a7ad]">@{activeConv.context.authorHandle}</span>
                {activeConv.context.location && (
                  <span className="text-[#c9a24b]">· {activeConv.context.location}</span>
                )}
              </div>
              <p className="text-[13.5px] leading-relaxed text-[#d7d7dc]">{activeConv.context.caption}</p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  {
                    label: locale === "es" ? "Analizar este post" : "Analyze this post",
                    text:
                      locale === "es"
                        ? "Cuéntame sobre este listado y qué incluye exactamente."
                        : "Tell me about this listing and what details are visible.",
                  },
                  {
                    label: locale === "es" ? "Fotografía + 3 Reels" : "Photography + 3 Reels",
                    text:
                      locale === "es"
                        ? "Necesito fotografía profesional y tres reels para esta propiedad."
                        : "I need photography and three reels for this property.",
                  },
                  {
                    label: locale === "es" ? "Escribir 3 guiones" : "Draft 3 Reel scripts",
                    text:
                      locale === "es"
                        ? "Escribe 3 guiones y captions de Reels para este post."
                        : "Write 3 Reel scripts and captions for this post.",
                  },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => requestRouteApproval(chip.text)}
                    className="rounded-full border border-[#33333a] bg-[#17171a] px-3 py-1.5 text-[12px] font-medium text-[#f5f5f2] hover:border-[#c9a24b]/60"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Conversation History (persisted per thread) */}
          {activeConv && activeConv.messages.length > 0 && (
            <section
              aria-label={locale === "es" ? "Historial de conversación" : "Conversation history"}
              className="flex flex-col gap-2.5"
            >
              {activeConv.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-[18px] px-4 py-3 text-[14px] leading-relaxed whitespace-pre-line ${
                    msg.role === "user"
                      ? "ml-auto max-w-[86%] border border-[#33333a] bg-[#17171a] text-[#f5f5f2]"
                      : "mr-auto max-w-[92%] border border-[#26262b] bg-[#111113] text-[#d7d7dc]"
                  }`}
                >
                  <div className="mb-1 flex items-center gap-2 text-[10.5px] font-semibold text-[#8a8a93]">
                    <span>{msg.role === "user" ? (locale === "es" ? "Tú" : "You") : "ARK AI"}</span>
                    {msg.intent && msg.intent !== "analyze_info" && (
                      <span className="rounded-full border border-[#c9a24b]/30 px-2 py-0.5 text-[9.5px] text-[#d9bc75]">
                        {INTENT_META[msg.intent].short[locale]}
                      </span>
                    )}
                  </div>
                  {msg.text}
                </div>
              ))}
            </section>
          )}

          {/* AI Router: route + estimated DEMO cost + explicit approval BEFORE execute */}
          {pendingRoute && (
            <section
              aria-label={locale === "es" ? "Aprobación de AI Router" : "AI Router approval"}
              className="flex flex-col gap-3.5 rounded-[22px] border border-[#c9a24b]/40 bg-[#c9a24b]/[0.06] p-4"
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

              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label={locale === "es" ? "Cambiar ruta" : "Change route"}
              >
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
                  <span
                    key={tool}
                    className="rounded-full border border-white/12 bg-white/[0.03] px-2 py-0.5 text-cream"
                  >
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

          {/* Live streaming bubble (shown only while streaming or when not yet in history) */}
          {showStreamBubble && (
            <div className="mr-auto max-w-[92%] rounded-[18px] border border-[#26262b] bg-[#111113] px-4 py-3 text-[14px] leading-relaxed text-[#d7d7dc]">
              {streamedReply}
            </div>
          )}

          {/* Active Proposal (editable quote/draft with unique ID, UNCONFIRMED honesty, and optional WhatsApp inside) */}
          {proposal && totals && (
            <section className="flex flex-col gap-4 rounded-[22px] border border-[#c9a24b]/35 bg-[#111113] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-white">{c.statusLabels[proposal.status]}</span>
                  <span className="rounded-md border border-white/10 bg-black/50 px-2 py-0.5 font-mono text-[10.5px] text-[#a7a7ad]">
                    ID: {proposal.id}
                  </span>
                  <span className="text-[11px] font-medium text-[#c9a24b]">{proposal.marketLabel}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {totals.hasUnconfirmed && (
                    <span className="rounded-full border border-[#c9a24b]/60 bg-[#c9a24b]/15 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-[#d9bc75]">
                      {locale === "es" ? "PRECIO SIN CONFIRMAR" : "UNCONFIRMED"}
                    </span>
                  )}
                  <span className="rounded-full border border-white/12 px-2 py-0.5 text-[10px] font-semibold text-mute">
                    {proposal.mode === "live" ? c.liveBadge : c.demoBadge}
                  </span>
                </div>
              </div>

              {proposal.items.length > 0 && (
                <div className="flex flex-col divide-y divide-white/8">
                  {proposal.items.map((item) => {
                    const isUnconfirmed = item.pricingStatus === "unconfirmed" || item.costCents === 0;
                    return (
                      <div key={item.id} className="flex items-start justify-between gap-3 py-3">
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={item.included}
                            disabled={proposal.status !== "awaiting_approval"}
                            aria-label={item.name}
                            onChange={() =>
                              mutateProposal((cur) => ({
                                ...cur,
                                items: cur.items.map((x) => (x.id === item.id ? { ...x, included: !x.included } : x)),
                              }))
                            }
                            className="mt-1 size-4 shrink-0 accent-[#c9a24b]"
                          />
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <span
                              className={`text-[13.5px] font-semibold ${
                                item.included ? "text-white" : "text-mute line-through"
                              }`}
                            >
                              {item.name}
                            </span>
                            <span className="text-[11px] text-mute">
                              {item.providerName} · {item.slot}
                            </span>
                            <input
                              type="text"
                              value={item.deliverable}
                              disabled={proposal.status !== "awaiting_approval"}
                              aria-label={locale === "es" ? "Editar entregable" : "Edit deliverable"}
                              onChange={(e) =>
                                mutateProposal((cur) => ({
                                  ...cur,
                                  items: cur.items.map((x) =>
                                    x.id === item.id ? { ...x, deliverable: e.target.value } : x,
                                  ),
                                }))
                              }
                              className="mt-0.5 w-full rounded-[10px] border border-white/10 bg-black/35 px-2.5 py-1.5 text-[16px] text-[#d7d7dc] outline-none focus:border-[#c9a24b]/60 disabled:opacity-65 sm:text-[13px]"
                            />
                          </div>
                        </div>
                        <span className="shrink-0 pt-0.5 text-[12px] font-bold tabular-nums">
                          {isUnconfirmed ? (
                            <span className="rounded-full border border-[#c9a24b]/60 bg-[#c9a24b]/15 px-2.5 py-1 text-[10.5px] font-extrabold text-[#d9bc75]">
                              {locale === "es" ? "SIN CONFIRMAR" : "UNCONFIRMED"}
                            </span>
                          ) : (
                            <span className="text-cream">{formatCents(item.costCents, "USD", locale)}</span>
                          )}
                        </span>
                      </div>
                    );
                  })}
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
                    <div
                      key={draft.id}
                      className="flex flex-col gap-2 rounded-[16px] border border-white/10 bg-white/[0.02] p-3"
                    >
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
                            draft.status === "approved"
                              ? "bg-teal/20 text-teal"
                              : "border border-white/12 text-cream"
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
                            draft.status === "rejected"
                              ? "bg-[#E07A8F]/20 text-[#E07A8F]"
                              : "border border-white/12 text-mute"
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
                <span className="font-semibold text-white">
                  {totals.hasUnconfirmed
                    ? totals.clientTotalCents > 0
                      ? `${formatCents(totals.clientTotalCents, "USD", locale)} + ${
                          locale === "es" ? "SIN CONFIRMAR" : "UNCONFIRMED"
                        }`
                      : locale === "es"
                        ? "SIN CONFIRMAR (cotización pendiente)"
                        : "UNCONFIRMED (pending vendor pricing)"
                    : formatCents(totals.clientTotalCents, "USD", locale)}
                </span>
              </div>

              <p className="text-[11px] leading-relaxed text-mute">
                {proposal.verificationNote ?? (proposal.mode === "live" ? c.trustLive : c.trustDemo)}
              </p>

              <div className="flex flex-wrap gap-2">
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
                      className="h-10 grow rounded-full bg-white px-4 text-xs font-semibold text-ink disabled:opacity-40"
                    >
                      {c.approveBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        mutateProposal((cur) => cancelProposal(cur));
                        show(c.toastCancelled);
                      }}
                      className="h-10 rounded-full border border-white/15 px-4 text-xs font-semibold text-mute hover:text-white"
                    >
                      {c.cancelBtn}
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href="/actividad"
                      className="flex h-10 grow items-center justify-center rounded-full bg-white px-4 text-xs font-semibold text-ink"
                    >
                      {c.viewActivity}
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setProposal(null);
                        setPrompt("");
                      }}
                      className="h-10 rounded-full border border-white/15 px-4 text-xs font-semibold text-mute hover:text-white"
                    >
                      {c.clearBtn}
                    </button>
                  </>
                )}
              </div>

              {/* Optional WhatsApp handoff inside the relevant conversation/quote (never competing with bottom nav) */}
              <button
                type="button"
                onClick={handleWhatsApp}
                className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-full border border-[#2c2c32] bg-[#17171a] px-4 text-[12.5px] font-medium text-[#d7d7dc] transition-colors hover:border-[#44444c] hover:text-white"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 text-[#a7a7ad]" aria-hidden>
                  <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.2-4.7-4.1-4.9-4.3-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.4 1.8 2.2 1.2 1.1 2.3 1.5 2.6 1.6.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2.1 1c.3.2.5.3.6.4 0 .1 0 .7-.2 1.3Z" />
                </svg>
                <span>{c.whatsappCta}</span>
              </button>
            </section>
          )}

          <div ref={messagesEndRef} className="h-2 shrink-0" />
        </div>
      </div>

      {/* Bottom-Docked Native Composer (directly above BottomNav on mobile; lifts cleanly with soft keyboard) */}
      <div
        ref={composerWrapRef}
        className={`shrink-0 border-t border-[#1c1c20] bg-[#050505]/96 px-4 pt-2.5 backdrop-blur-xl transition-[padding] duration-150 ${
          keyboardOpen
            ? "pb-[calc(10px+env(safe-area-inset-bottom))]"
            : "pb-[calc(88px+env(safe-area-inset-bottom))] lg:pb-5"
        }`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            requestRouteApproval(prompt);
          }}
          className="mx-auto flex w-full max-w-[740px] flex-col gap-2"
        >
          {/* Attachment preview chip */}
          {attachment && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#111113] px-3 py-1.5 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                {attachment.previewUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={attachment.previewUrl} alt="" className="size-7 shrink-0 rounded-lg object-cover" />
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

          {/* Editable Intent Label — shown ONLY when useful (typing or active conversation) */}
          {showIntentChip && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-expanded={intentPickerOpen}
                  onClick={() => setIntentPickerOpen((v) => !v)}
                  className="inline-flex min-h-[26px] items-center gap-1.5 rounded-full border border-[#c9a24b]/45 bg-[#c9a24b]/10 px-2.5 text-[11px] font-semibold text-[#d9bc75] transition-colors hover:border-[#c9a24b]"
                >
                  <span>{INTENT_META[detectedIntent].label[locale]}</span>
                  <span aria-hidden className="text-[10px] opacity-80">
                    {intentPickerOpen ? "▴" : "▾"}
                  </span>
                </button>
                <span className="text-[11px] text-[#73737b]">
                  {locale === "es" ? "Toca para cambiar" : "Tap to change"}
                </span>
              </div>
              {intentPickerOpen && (
                <div className="flex flex-wrap gap-1.5">
                  {ALL_INTENTS.map((intentKey) => {
                    const selected = detectedIntent === intentKey;
                    return (
                      <button
                        key={intentKey}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleIntentOverride(intentKey)}
                        className={`min-h-[28px] rounded-full px-3 text-[11.5px] font-semibold transition-colors ${
                          selected
                            ? "bg-[#c9a24b] text-[#050505]"
                            : "border border-[#33333a] bg-[#17171a] text-[#a7a7ad] hover:border-[#55555f] hover:text-white"
                        }`}
                      >
                        {INTENT_META[intentKey].label[locale]}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Native Chat Composer Bar */}
          <div className="flex items-center gap-1.5 rounded-[26px] border border-[#33333a] bg-[#111113] py-1.5 pr-2 pl-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.45)] transition-colors focus-within:border-[#c9a24b]/60">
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
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
              </svg>
            </button>
            <input
              type="text"
              value={prompt}
              onFocus={() => {
                requestAnimationFrame(() => {
                  composerWrapRef.current?.scrollIntoView({ block: "nearest" });
                });
              }}
              onChange={(e) => {
                const nextVal = e.target.value;
                setPrompt(nextVal);
                setPendingRoute(null);
                saveChatDraft(nextVal, viewerScope);
                if (!intentOverridden) {
                  setDetectedIntent(detectArkIntent(nextVal, activeConv?.context));
                }
                if (activeConv) {
                  const updated = { ...activeConv, draftText: nextVal, updatedAt: new Date().toISOString() };
                  setActiveConv(updated);
                  setConversations(upsertConversation(updated, viewerScope));
                }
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
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <rect x="9" y="2" width="6" height="11" rx="3" />
                <path d="M5 10a7 7 0 0 0 14 0" />
                <line x1="12" y1="19" x2="12" y2="22" />
              </svg>
            </button>
            <button
              type="submit"
              disabled={running || !prompt.trim()}
              aria-label={c.submitAria}
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-ink transition-opacity disabled:opacity-30"
            >
              {running ? "…" : "→"}
            </button>
          </div>
        </form>
      </div>
    </div>
    </>
  );
}
