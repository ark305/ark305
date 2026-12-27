"use client";

import { useMemo, useState } from "react";
import type { Locale } from "@/lib/locale";
import { useToast } from "./toast";

export type InboxChannel = "whatsapp" | "sms" | "email" | "instagram";
type InboxSort = "recent" | "unread" | "starred";

type InboxMessage = {
  id: string;
  sender: "contact" | "team";
  text: string;
  time: string;
};

type InboxThread = {
  id: string;
  contactName: string;
  contactHandle: string;
  channel: InboxChannel;
  unread: number;
  starred: boolean;
  updatedAtOrder: number;
  timeLabel: string;
  subject: string;
  messages: InboxMessage[];
};

const CHANNEL_STYLE: Record<InboxChannel, { label: string; cls: string }> = {
  whatsapp: { label: "WhatsApp", cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" },
  sms: { label: "SMS", cls: "border-sky-400/30 bg-sky-400/10 text-sky-300" },
  email: { label: "Email", cls: "border-violet-400/30 bg-violet-400/10 text-violet-300" },
  instagram: { label: "Instagram", cls: "border-pink-400/30 bg-pink-400/10 text-pink-300" },
};

function buildDemoThreads(locale: Locale): InboxThread[] {
  const es = locale === "es";
  return [
    {
      id: "demo-th-1",
      contactName: "Valeria Navarro",
      contactHandle: "+1 (408) 555-0142",
      channel: "whatsapp",
      unread: 2,
      starred: true,
      updatedAtOrder: 5,
      timeLabel: es ? "Hace 4 min" : "4m ago",
      subject: es ? "Paquete comercial + CRM HighLevel" : "Growth bundle + HighLevel CRM",
      messages: [
        {
          id: "m1",
          sender: "contact",
          text: es
            ? "Hola equipo, queremos lanzar nueva web, CRM en HighLevel y 6 reels en San Jose."
            : "Hi team, we want to launch a new website, HighLevel CRM, and 6 reels in San Jose.",
          time: "10:12",
        },
        {
          id: "m2",
          sender: "contact",
          text: es
            ? "¿Pueden enviarnos una propuesta con entregables antes de las 4 PM?"
            : "Can you send a proposal with deliverables before 4 PM?",
          time: "10:14",
        },
      ],
    },
    {
      id: "demo-th-2",
      contactName: "Marcus Reed",
      contactHandle: "+1 (415) 555-0188",
      channel: "sms",
      unread: 1,
      starred: false,
      updatedAtOrder: 4,
      timeLabel: es ? "Hace 18 min" : "18m ago",
      subject: es ? "Transporte ejecutivo + cena privada" : "Executive SUV + private chef",
      messages: [
        {
          id: "m3",
          sender: "contact",
          text: es
            ? "Necesito coordinar SUV ejecutiva desde las 9 AM y chef privado en San Francisco este jueves."
            : "Need an executive SUV from 9 AM and a private chef in San Francisco this Thursday.",
          time: "09:58",
        },
      ],
    },
    {
      id: "demo-th-3",
      contactName: "Camila Ortiz",
      contactHandle: "@camila.demo",
      channel: "instagram",
      unread: 3,
      starred: true,
      updatedAtOrder: 3,
      timeLabel: es ? "Hace 42 min" : "42m ago",
      subject: es ? "Sprint de contenido semanal" : "Weekly content sprint",
      messages: [
        {
          id: "m4",
          sender: "contact",
          text: es
            ? "Vi su perfil — necesitamos 3 piezas listas (Reels, LinkedIn y carrusel) para el lanzamiento."
            : "Saw your profile — we need 3 ready-to-publish pieces (Reels, LinkedIn, carousel) for launch.",
          time: "09:34",
        },
      ],
    },
    {
      id: "demo-th-4",
      contactName: "Devon Brooks",
      contactHandle: "devon.brooks@demo.example",
      channel: "email",
      unread: 0,
      starred: false,
      updatedAtOrder: 2,
      timeLabel: es ? "Hace 2 h" : "2h ago",
      subject: es ? "Automatización de webhooks + seguimiento" : "Webhook automation + follow-up",
      messages: [
        {
          id: "m5",
          sender: "contact",
          text: es
            ? "Queremos conectar los formularios de la landing con nuestro pipeline de HighLevel."
            : "We want to connect landing page forms straight into our HighLevel pipeline.",
          time: "08:15",
        },
        {
          id: "m6",
          sender: "team",
          text: es
            ? "Recibido (DEMO). Revisamos alcance técnico y te enviamos la ruta estimada."
            : "Received (DEMO). Reviewing technical scope and preparing an estimated route.",
          time: "08:29",
        },
      ],
    },
    {
      id: "demo-th-5",
      contactName: "Elena Solis",
      contactHandle: "elena.solis@demo.example",
      channel: "whatsapp",
      unread: 0,
      starred: false,
      updatedAtOrder: 1,
      timeLabel: es ? "Ayer" : "Yesterday",
      subject: es ? "Resumen rápido de reunión" : "Quick meeting recap",
      messages: [
        {
          id: "m7",
          sender: "contact",
          text: es
            ? "¿Me compartes un resumen corto en 3 puntos de los próximos pasos?"
            : "Can you share a short 3-bullet recap of next steps?",
          time: "17:40",
        },
      ],
    },
  ];
}

export function TeamInboxDemo({
  locale,
  onRouteToArk,
}: {
  locale: Locale;
  onRouteToArk: (prompt: string) => void;
}) {
  const es = locale === "es";
  const { show } = useToast();

  const [threads, setThreads] = useState<InboxThread[]>(() => buildDemoThreads(locale));
  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState<"all" | InboxChannel>("all");
  const [sortBy, setSortBy] = useState<InboxSort>("recent");
  const [selectedId, setSelectedId] = useState<string>("demo-th-1");
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const totalUnread = useMemo(() => threads.reduce((sum, t) => sum + t.unread, 0), [threads]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads
      .filter((t) => {
        if (channelFilter !== "all" && t.channel !== channelFilter) return false;
        if (sortBy === "unread" && t.unread === 0) return false;
        if (sortBy === "starred" && !t.starred) return false;
        if (!q) return true;
        return (
          t.contactName.toLowerCase().includes(q) ||
          t.contactHandle.toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q) ||
          t.messages.some((m) => m.text.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === "unread" && b.unread !== a.unread) return b.unread - a.unread;
        return b.updatedAtOrder - a.updatedAtOrder;
      });
  }, [threads, search, channelFilter, sortBy]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedId) ?? filtered[0] ?? null,
    [threads, selectedId, filtered],
  );

  const openThread = (id: string) => {
    setSelectedId(id);
    setMobileDetailOpen(true);
    setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, unread: 0 } : t)));
  };

  const toggleStar = (id: string) => {
    setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, starred: !t.starred } : t)));
  };

  const activeReplyDraft = activeThread ? (replyDrafts[activeThread.id] ?? "") : "";

  const sendDemoReply = () => {
    const text = activeReplyDraft.trim();
    if (!text || !activeThread) return;
    const threadId = activeThread.id;
    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              updatedAtOrder: Math.max(...prev.map((x) => x.updatedAtOrder)) + 1,
              timeLabel: es ? "Ahora" : "Now",
              messages: [
                ...t.messages,
                {
                  id: `local-${Date.now()}`,
                  sender: "team",
                  text,
                  time: es ? "DEMO" : "DEMO",
                },
              ],
            }
          : t,
      ),
    );
    setReplyDrafts((prev) => ({ ...prev, [threadId]: "" }));
    show(es ? "Respuesta guardada solo en DEMO (no enviada)." : "Reply saved in DEMO only (not sent externally).");
  };

  return (
    <section className="flex flex-col gap-4" aria-label={es ? "Team Inbox DEMO" : "Team Inbox DEMO"}>
      {/* Honest DEMO banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#c9a24b]/30 bg-[#c9a24b]/[0.07] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#c9a24b]/20 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#c9a24b] uppercase">
            DEMO
          </span>
          <span className="text-[12px] text-cream">
            {es
              ? "Conversaciones ficticias (555 / demo.example). Sin conexión live a HighLevel."
              : "Fictional conversations (555 / demo.example). No live HighLevel connection."}
          </span>
        </div>
        <span className="text-[11px] font-semibold text-[#c9a24b] tabular-nums">
          {totalUnread} {es ? "sin leer" : "unread"}
        </span>
      </div>

      {/* Search + Channel Filter + Sort */}
      <div className="flex flex-col gap-2.5">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={es ? "Buscar contacto, canal o mensaje…" : "Search contact, channel, or message…"}
          aria-label={es ? "Buscar en Team Inbox" : "Search Team Inbox"}
          className="h-11 w-full rounded-full border border-white/14 bg-white/[0.04] px-4 text-[16px] text-white placeholder:text-mute outline-none focus:border-[#c9a24b]/50"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={es ? "Filtrar por canal" : "Filter by channel"}>
            {(["all", "whatsapp", "sms", "email", "instagram"] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                aria-pressed={channelFilter === ch}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  channelFilter === ch
                    ? "bg-white text-black"
                    : "border border-white/12 bg-white/[0.03] text-mute hover:text-white"
                }`}
              >
                {ch === "all" ? (es ? "Todos" : "All") : CHANNEL_STYLE[ch].label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] p-0.5 text-[11px] font-semibold">
            {(
              [
                { id: "recent", label: es ? "Recientes" : "Recent" },
                { id: "unread", label: es ? "No leídos" : "Unread" },
                { id: "starred", label: es ? "Destacados" : "Starred" },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSortBy(s.id)}
                aria-pressed={sortBy === s.id}
                className={`rounded-full px-2.5 py-1 transition-colors ${
                  sortBy === s.id ? "bg-[#c9a24b]/20 text-[#c9a24b]" : "text-mute hover:text-white"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Responsive Split: mobile list <-> detail, desktop 2 columns */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[290px_1fr]">
        {/* Thread list */}
        <div className={`flex flex-col gap-2 ${mobileDetailOpen ? "hidden md:flex" : "flex"}`}>
          {filtered.length === 0 ? (
            <div className="rounded-[20px] border border-white/10 bg-white/[0.02] p-5 text-center text-xs text-mute">
              {es ? "No hay conversaciones DEMO con ese filtro." : "No DEMO conversations match this filter."}
            </div>
          ) : (
            filtered.map((th) => {
              const selected = activeThread?.id === th.id;
              const badge = CHANNEL_STYLE[th.channel];
              const lastMsg = th.messages[th.messages.length - 1];
              return (
                <div
                  key={th.id}
                  className={`flex flex-col gap-2 rounded-[18px] border p-3.5 transition-colors ${
                    selected
                      ? "border-[#c9a24b]/45 bg-white/[0.06]"
                      : "border-white/10 bg-white/[0.025] hover:border-white/22"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openThread(th.id)}
                      className="flex min-w-0 grow flex-col gap-0.5 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-semibold text-white">{th.contactName}</span>
                        {th.unread > 0 && (
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#c9a24b] text-[10px] font-bold text-black tabular-nums">
                            {th.unread}
                          </span>
                        )}
                      </div>
                      <span className="truncate text-[11px] text-mute">{th.contactHandle}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStar(th.id)}
                      aria-label={th.starred ? (es ? "Quitar destacado" : "Unstar") : es ? "Destacar" : "Star"}
                      aria-pressed={th.starred}
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-sm leading-none ${
                        th.starred ? "text-[#c9a24b]" : "text-mute hover:text-white"
                      }`}
                    >
                      {th.starred ? "★" : "☆"}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => openThread(th.id)}
                    className="flex flex-col gap-1.5 text-left"
                  >
                    <p className="line-clamp-2 text-[12px] leading-snug text-cream/85">{lastMsg?.text}</p>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="text-[10px] text-mute">{th.timeLabel}</span>
                    </div>
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Thread Detail */}
        {activeThread && (
          <div
            className={`flex flex-col justify-between gap-4 rounded-[22px] border border-white/12 bg-white/[0.03] p-4 ${
              mobileDetailOpen ? "flex" : "hidden md:flex"
            }`}
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMobileDetailOpen(false)}
                    className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-cream md:hidden"
                  >
                    ← {es ? "Lista" : "List"}
                  </button>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-white">{activeThread.contactName}</p>
                    <p className="truncate text-[11px] text-mute">
                      {activeThread.contactHandle} · {activeThread.subject}
                    </p>
                  </div>
                </div>
                <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${CHANNEL_STYLE[activeThread.channel].cls}`}>
                  {CHANNEL_STYLE[activeThread.channel].label}
                </span>
              </div>

              <div className="flex flex-col gap-2.5">
                {activeThread.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                      msg.sender === "team"
                        ? "self-end border border-[#c9a24b]/35 bg-[#c9a24b]/12 text-white"
                        : "self-start border border-white/10 bg-white/[0.04] text-cream"
                    }`}
                  >
                    <p>{msg.text}</p>
                    <span className="mt-1 block text-right text-[10px] text-mute">{msg.time}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2.5 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => {
                  const contactNotes = activeThread.messages
                    .filter((m) => m.sender === "contact")
                    .map((m) => m.text)
                    .join(" ")
                    .trim();
                  const combined = `${activeThread.subject}: ${contactNotes || activeThread.subject}`;
                  onRouteToArk(combined.slice(0, 420));
                }}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full border border-[#c9a24b]/45 bg-[#c9a24b]/14 text-xs font-semibold text-[#c9a24b] transition-colors hover:bg-[#c9a24b]/22"
              >
                {es ? "Enviar hilo al AI Router de ARK →" : "Route thread to ARK AI Router →"}
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendDemoReply();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={activeReplyDraft}
                  onChange={(e) => {
                    const val = e.target.value;
                    setReplyDrafts((prev) => ({ ...prev, [activeThread.id]: val }));
                  }}
                  placeholder={es ? "Responder (solo DEMO local)…" : "Reply (local DEMO only)…"}
                  aria-label={es ? "Respuesta DEMO" : "DEMO reply"}
                  className="h-10 min-w-0 grow rounded-full border border-white/14 bg-white/[0.04] px-3.5 text-[16px] text-white placeholder:text-mute outline-none focus:border-white/35"
                />
                <button
                  type="submit"
                  disabled={!activeReplyDraft.trim()}
                  className="h-10 shrink-0 rounded-full bg-white px-4 text-xs font-semibold text-black disabled:opacity-35"
                >
                  {es ? "Enviar" : "Send"}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
