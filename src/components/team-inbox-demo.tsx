"use client";

import { useEffect, useMemo, useState } from "react";
import type { Locale } from "@/lib/locale";
import { useToast } from "./toast";

export type InboxChannel = "whatsapp" | "sms" | "email" | "instagram";
type InboxFilter = "recent" | "unread" | "starred";
type InboxSort = "recent" | "unread" | "starred";
type ProfileTab = "notes" | "tasks" | "appts";

type InboxMsg = {
  id: string;
  from: "them" | "me";
  text: string;
  time: string;
  channel?: InboxChannel;
  saved?: boolean;
};

type InboxConv = {
  id: string;
  name: string;
  company: string;
  channel: InboxChannel;
  unread: number;
  starred: boolean;
  ts: number;
  stage: number;
  tags: string[];
  phone: string;
  email: string;
  handle: string;
  time: string;
  msgs: InboxMsg[];
  notes: { text: string; when: string }[];
  tasks: { text: string; done: boolean }[];
  appts: { text: string; when: string }[];
};

const STAGE_NAMES: Record<Locale, string[]> = {
  es: ["Nuevo lead", "Calificado", "Propuesta", "Seguimiento", "Ganado DEMO"],
  en: ["New Lead", "Qualified", "Proposal", "Follow-up", "Won DEMO"],
};

const STAGE_COLORS = ["#1d9bf0", "#f7c948", "#c084fc", "#fb923c", "#3ddc84"];

const CHANNEL_META: Record<InboxChannel, { label: string; bg: string; dot: string }> = {
  whatsapp: { label: "WhatsApp", bg: "bg-[#1faa55]", dot: "#1faa55" },
  sms: { label: "SMS", bg: "bg-[#1d9bf0]", dot: "#1d9bf0" },
  email: { label: "Email", bg: "bg-[#8a6d1d]", dot: "#8a6d1d" },
  instagram: {
    label: "Instagram",
    bg: "bg-gradient-to-tr from-[#f9ce34] via-[#ee2a7b] to-[#6228d7]",
    dot: "#ee2a7b",
  },
};

const TEMPLATES: Record<Locale, { label: string; text: string }[]> = {
  es: [
    { label: "Enviar plan con precio (DEMO)", text: "Hola, ya tengo tu plan listo con entregables y precio estimado DEMO. Avísame para aprobarlo." },
    { label: "Confirmar llamada mañana 10:00", text: "Confirmamos nuestra llamada mañana a las 10:00 AM para revisar los detalles." },
    { label: "Seguimiento rápido", text: "¿Pudiste revisar la propuesta? Si quieres ajustamos alcance o fecha." },
  ],
  en: [
    { label: "Send plan with price (DEMO)", text: "Hi, your plan is ready with deliverables and DEMO estimated price. Let me know when to approve." },
    { label: "Confirm call tomorrow 10:00", text: "Confirming our call tomorrow at 10:00 AM to review the details." },
    { label: "Quick follow-up", text: "Did you get a chance to review the proposal? Happy to adjust scope or timing." },
  ],
};

const QUICK_REPLIES: Record<Locale, string[]> = {
  es: ["Armando plan ahora", "Te envío precio DEMO", "¿Mañana a las 10 AM?"],
  en: ["Building plan now", "Sending DEMO price", "Tomorrow at 10 AM?"],
};

function seedConvs(): InboxConv[] {
  return [
    {
      id: "c1",
      name: "Maria Torres",
      company: "Realtor · Miami (demo)",
      channel: "whatsapp",
      unread: 2,
      starred: true,
      ts: 1000,
      stage: 2,
      tags: ["realtor", "miami", "hot-lead"],
      phone: "+1 (305) 555-0142",
      email: "maria@demo.example",
      handle: "@maria.demo",
      time: "5:38 PM",
      msgs: [
        { id: "m1", from: "them", text: "Hi! I saw the listing shoot on your feed. I have two listings going live next week.", time: "9:38 AM" },
        { id: "m2", from: "them", text: "Can ARK do photos, reel and the follow-up in one plan?", time: "9:41 AM" },
      ],
      notes: [{ text: "Wants proof before price. Send feed post first.", when: "Demo note" }],
      tasks: [{ text: "Send listing shoot plan with price", done: false }],
      appts: [{ text: "Tomorrow 10:00 — call", when: "Demo appointment" }],
    },
    {
      id: "c2",
      name: "Chris Demo",
      company: "Remodeling · Houston (demo)",
      channel: "sms",
      unread: 1,
      starred: false,
      ts: 990,
      stage: 3,
      tags: ["contractor", "website"],
      phone: "+1 (713) 555-0119",
      email: "chris@demo.example",
      handle: "",
      time: "3:21 PM",
      msgs: [
        { id: "m3", from: "me", text: "Plan is ready: website + CRM + content. Approve and we start.", time: "Yesterday", channel: "sms", saved: true },
        { id: "m4", from: "them", text: "Looks good. Can you add the kitchen photos?", time: "8:15 AM" },
      ],
      notes: [],
      tasks: [{ text: "Add kitchen photos to proposal", done: false }],
      appts: [],
    },
    {
      id: "c3",
      name: "Sofia Reyes",
      company: "Restaurant · Brickell (demo)",
      channel: "instagram",
      unread: 1,
      starred: false,
      ts: 980,
      stage: 1,
      tags: ["restaurant", "content"],
      phone: "",
      email: "sofia@demo.example",
      handle: "@sofia.demo",
      time: "2:49 PM",
      msgs: [
        { id: "m5", from: "them", text: "Love the menu content. We need 3 pieces a week.", time: "Yesterday" },
        { id: "m6", from: "me", text: "Perfect — Content Sprint covers exactly that. Sending the plan.", time: "Yesterday", channel: "instagram", saved: true },
      ],
      notes: [{ text: "Prefers Instagram DMs. Shoots before service.", when: "Demo note" }],
      tasks: [],
      appts: [{ text: "Friday 4:00 PM — content shoot", when: "Demo appointment" }],
    },
    {
      id: "c4",
      name: "James Cole",
      company: "Blue collar crew · Dallas (demo)",
      channel: "whatsapp",
      unread: 0,
      starred: false,
      ts: 970,
      stage: 0,
      tags: ["blue-collar", "new-lead"],
      phone: "+1 (214) 555-0173",
      email: "james@demo.example",
      handle: "",
      time: "Yesterday",
      msgs: [{ id: "m7", from: "them", text: "Need help quoting jobs faster. What do you offer?", time: "Yesterday" }],
      notes: [],
      tasks: [{ text: "Qualify: crew size + job volume", done: false }],
      appts: [],
    },
    {
      id: "c5",
      name: "Ana Lucia",
      company: "Agro exporter · Colombia (demo)",
      channel: "email",
      unread: 3,
      starred: true,
      ts: 960,
      stage: 2,
      tags: ["agriculture", "spanish"],
      phone: "+57 300 555 0120",
      email: "ana@demo.example",
      handle: "",
      time: "Yesterday",
      msgs: [
        { id: "m8", from: "them", text: "Hola, necesitamos coordinar compradores y logística de cosecha.", time: "Mon" },
        { id: "m9", from: "them", text: "¿ARK puede armar el plan en español?", time: "Mon" },
      ],
      notes: [{ text: "Spanish first. Buyers in Miami + Houston.", when: "Demo note" }],
      tasks: [],
      appts: [],
    },
    {
      id: "c6",
      name: "David Park",
      company: "Property manager (demo)",
      channel: "email",
      unread: 0,
      starred: false,
      ts: 950,
      stage: 4,
      tags: ["won", "crm"],
      phone: "+1 (646) 555-0135",
      email: "david@demo.example",
      handle: "",
      time: "Tuesday",
      msgs: [
        { id: "m10", from: "me", text: "Welcome aboard — CRM and follow-up are live in your portal.", time: "Last week", channel: "email", saved: true },
        { id: "m11", from: "them", text: "Great, first leads already answered. Thank you!", time: "Last week" },
      ],
      notes: [],
      tasks: [{ text: "Monthly check-in", done: true }],
      appts: [],
    },
    {
      id: "c7",
      name: "Valeria Prado",
      company: "Fitness studio · San Jose (demo)",
      channel: "instagram",
      unread: 2,
      starred: false,
      ts: 940,
      stage: 1,
      tags: ["fitness", "content"],
      phone: "",
      email: "valeria@demo.example",
      handle: "@valeria.demo",
      time: "12:43 PM",
      msgs: [{ id: "m12", from: "them", text: "Hey! Can ARK shoot our Saturday class and post it same day?", time: "12:43 PM" }],
      notes: [],
      tasks: [{ text: "Quote class shoot + reel", done: false }],
      appts: [],
    },
    {
      id: "c8",
      name: "Diego Ramos",
      company: "Roofing crew · Austin (demo)",
      channel: "whatsapp",
      unread: 0,
      starred: false,
      ts: 930,
      stage: 2,
      tags: ["contractor", "quotes"],
      phone: "+1 (512) 555-0164",
      email: "diego@demo.example",
      handle: "",
      time: "Yesterday",
      msgs: [{ id: "m13", from: "them", text: "The quote template works. Next crew starts Monday.", time: "Yesterday" }],
      notes: [],
      tasks: [],
      appts: [],
    },
    {
      id: "c9",
      name: "Camila Ortiz",
      company: "Bakery · Orlando (demo)",
      channel: "sms",
      unread: 1,
      starred: true,
      ts: 920,
      stage: 3,
      tags: ["restaurant", "hot-lead"],
      phone: "+1 (407) 555-0128",
      email: "camila@demo.example",
      handle: "",
      time: "Yesterday",
      msgs: [{ id: "m14", from: "them", text: "Ready to approve the content plan. Send the link please.", time: "Yesterday" }],
      notes: [{ text: "Decision maker. Spanish or English.", when: "Demo note" }],
      tasks: [{ text: "Send approval link", done: false }],
      appts: [],
    },
    {
      id: "c10",
      name: "Bruno Silva",
      company: "Auto shop · Newark (demo)",
      channel: "email",
      unread: 0,
      starred: false,
      ts: 910,
      stage: 0,
      tags: ["blue-collar", "new-lead"],
      phone: "+1 (973) 555-0151",
      email: "bruno@demo.example",
      handle: "",
      time: "Tuesday",
      msgs: [{ id: "m15", from: "them", text: "We miss calls after 6 PM. Can an AI answer and book?", time: "Tuesday" }],
      notes: [],
      tasks: [{ text: "Qualify: call volume after hours", done: false }],
      appts: [],
    },
  ];
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function ChannelIcon({ channel }: { channel: InboxChannel }) {
  if (channel === "whatsapp") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className="size-[11px]" aria-hidden>
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.2-4.7-4.1-4.9-4.3-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.4 1.8 2.2 1.2 1.1 2.3 1.5 2.6 1.6.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2.1 1c.3.2.5.3.6.4 0 .1 0 .7-.2 1.3Z" />
      </svg>
    );
  }
  if (channel === "sms") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className="size-[11px]" aria-hidden>
        <path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-5 4V5a2 2 0 0 1 2-2Z" />
      </svg>
    );
  }
  if (channel === "email") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="size-[11px]" aria-hidden>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m4 7 8 6 8-6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="size-[11px]" aria-hidden>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function TeamInboxDemo({
  locale,
  onRouteToArk,
  onUnreadChange,
}: {
  locale: Locale;
  onRouteToArk: (prompt: string) => void;
  onUnreadChange?: (count: number) => void;
}) {
  const es = locale === "es";
  const { show } = useToast();

  const [convs, setConvs] = useState<InboxConv[]>(() => seedConvs());
  const [activeId, setActiveId] = useState<string>("c1");
  const [mobileThreadOpen, setMobileThreadOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<InboxFilter>("recent");
  const [sortMode, setSortMode] = useState<InboxSort>("recent");
  const [channelFilter, setChannelFilter] = useState<InboxChannel | "all">("all");
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  const [sortPanelOpen, setSortPanelOpen] = useState(false);

  const [newFormOpen, setNewFormOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newChannel, setNewChannel] = useState<InboxChannel>("whatsapp");

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sendChannel, setSendChannel] = useState<InboxChannel>("whatsapp");
  const [tplOpen, setTplOpen] = useState(false);

  const [profileTab, setProfileTab] = useState<ProfileTab>("notes");
  const [profileEntry, setProfileEntry] = useState("");
  const [newTag, setNewTag] = useState("");

  const totalUnread = useMemo(() => convs.reduce((sum, c) => sum + c.unread, 0), [convs]);

  useEffect(() => {
    onUnreadChange?.(totalUnread);
  }, [totalUnread, onUnreadChange]);

  const activeConv = useMemo(
    () => convs.find((c) => c.id === activeId) ?? convs[0] ?? null,
    [convs, activeId],
  );

  const visibleConvs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = convs.filter((c) => {
      if (channelFilter !== "all" && c.channel !== channelFilter) return false;
      if (filterMode === "unread" && c.unread === 0) return false;
      if (filterMode === "starred" && !c.starred) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q)) ||
        c.msgs.some((m) => m.text.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      if (sortMode === "unread") return b.unread - a.unread || b.ts - a.ts;
      if (sortMode === "starred") return Number(b.starred) - Number(a.starred) || b.ts - a.ts;
      return b.ts - a.ts;
    });
  }, [convs, query, channelFilter, filterMode, sortMode]);

  const openConv = (c: InboxConv) => {
    setActiveId(c.id);
    setSendChannel(c.channel);
    setMobileThreadOpen(true);
    setTplOpen(false);
    if (c.unread > 0) {
      setConvs((prev) => prev.map((x) => (x.id === c.id ? { ...x, unread: 0 } : x)));
    }
  };

  const handleCreateConv = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    const id = `c-${Date.now()}`;
    const created: InboxConv = {
      id,
      name: clean,
      company: es ? "Contacto DEMO" : "Demo contact",
      channel: newChannel,
      unread: 0,
      starred: false,
      ts: Date.now(),
      stage: 0,
      tags: ["demo"],
      phone: "+1 (305) 555-0199",
      email: `${clean.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@demo.example`,
      handle: "",
      time: es ? "Ahora" : "Now",
      msgs: [],
      notes: [],
      tasks: [],
      appts: [],
    };
    setConvs((prev) => [created, ...prev]);
    setActiveId(id);
    setSendChannel(newChannel);
    setNewName("");
    setNewFormOpen(false);
    setMobileThreadOpen(true);
    show(es ? "Conversación DEMO agregada localmente." : "DEMO conversation added locally.");
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv) return;
    const text = (drafts[activeConv.id] ?? "").trim();
    if (!text) return;
    const msg: InboxMsg = {
      id: `m-${Date.now()}`,
      from: "me",
      text,
      time: es ? "Ahora" : "Now",
      channel: sendChannel,
      saved: true,
    };
    setConvs((prev) =>
      prev.map((c) =>
        c.id === activeConv.id
          ? { ...c, msgs: [...c.msgs, msg], ts: Date.now(), time: es ? "Ahora" : "Now" }
          : c,
      ),
    );
    setDrafts((prev) => ({ ...prev, [activeConv.id]: "" }));
    setTplOpen(false);
  };

  const handleAddProfileItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv) return;
    const clean = profileEntry.trim();
    if (!clean) return;
    setConvs((prev) =>
      prev.map((c) => {
        if (c.id !== activeConv.id) return c;
        if (profileTab === "notes") return { ...c, notes: [{ text: clean, when: "Demo" }, ...c.notes] };
        if (profileTab === "tasks") return { ...c, tasks: [{ text: clean, done: false }, ...c.tasks] };
        return { ...c, appts: [{ text: clean, when: "Demo" }, ...c.appts] };
      }),
    );
    setProfileEntry("");
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv) return;
    const clean = newTag.trim().toLowerCase();
    if (!clean) return;
    setConvs((prev) =>
      prev.map((c) =>
        c.id === activeConv.id && !c.tags.includes(clean)
          ? { ...c, tags: [...c.tags, clean] }
          : c,
      ),
    );
    setNewTag("");
  };

  const currentDraft = activeConv ? drafts[activeConv.id] ?? "" : "";

  return (
    <div className="relative flex min-h-[600px] flex-1 overflow-hidden rounded-[20px] border border-[#26262b] bg-[#0a0a0c] lg:h-[calc(100dvh-150px)]">
      {/* LEFT: Conversations List */}
      <aside
        aria-label={es ? "Conversaciones" : "Conversations"}
        className={`flex min-h-0 w-full flex-col border-[#26262b] md:w-[330px] md:shrink-0 md:border-r ${
          mobileThreadOpen ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="shrink-0 px-3.5 pt-4 pb-3">
          <div className="mb-3.5 flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <b className="flex items-center gap-1 text-[22px] tracking-[-0.01em] text-[#f5f5f2]">
                <span>Team Inbox</span>
              </b>
              <small className="mt-0.5 flex flex-wrap items-center gap-2 text-[13.5px] text-[#a7a7ad]">
                <span>{es ? "Conversaciones" : "Conversations"}</span>
                <span className="rounded-full border border-[#33333a] px-2.5 py-0.5 text-[11px] text-[#a7a7ad]">
                  {es ? "Contactos DEMO" : "Demo contacts"}
                </span>
              </small>
            </div>
            <button
              type="button"
              onClick={() => setNewFormOpen((o) => !o)}
              className="ml-auto min-h-[36px] shrink-0 rounded-full bg-white px-3.5 text-[13px] font-extrabold text-[#050505]"
            >
              {es ? "+ Nuevo" : "+ New"}
            </button>
          </div>

          <div className="flex min-h-[50px] items-center gap-2.5 rounded-[14px] border border-[#26282e] bg-[#1c1e22] px-4">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-5 shrink-0 text-[#a7a7ad]" aria-hidden>
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={es ? "Buscar conversaciones" : "Search conversations"}
              aria-label={es ? "Buscar conversaciones" : "Search conversations"}
              className="min-w-0 flex-1 bg-transparent py-3 text-[16px] text-[#f5f5f2] placeholder:text-[#73737b] outline-none"
            />
          </div>

          {/* 5-button filter row matching ark305-chat.html */}
          <div className="mt-3 grid grid-cols-5 gap-1.5" role="group" aria-label="Inbox filters">
            <button
              type="button"
              onClick={() => {
                setFilterPanelOpen((o) => !o);
                setSortPanelOpen(false);
              }}
              aria-pressed={filterPanelOpen || channelFilter !== "all"}
              className={`min-h-[40px] rounded-full px-1 text-[12px] font-semibold transition-colors ${
                filterPanelOpen || channelFilter !== "all"
                  ? "bg-[#12836f] text-white"
                  : "bg-[#3a3d44] text-[#e7e9ea] hover:bg-[#464a53]"
              }`}
            >
              {es ? "Canal" : "Filter"}
            </button>
            <button
              type="button"
              onClick={() => {
                setSortPanelOpen((o) => !o);
                setFilterPanelOpen(false);
              }}
              aria-pressed={sortPanelOpen}
              className={`min-h-[40px] rounded-full px-1 text-[12px] font-semibold transition-colors ${
                sortPanelOpen
                  ? "bg-[#12836f] text-white"
                  : "bg-[#3a3d44] text-[#e7e9ea] hover:bg-[#464a53]"
              }`}
            >
              {es ? "Orden" : "Sort"}
            </button>
            {(
              [
                { id: "recent", label: es ? "Rec." : "Recent" },
                { id: "unread", label: es ? "No leídos" : "Unread" },
                { id: "starred", label: es ? "Dest." : "Starred" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                aria-pressed={filterMode === f.id}
                className={`min-h-[40px] truncate rounded-full px-1 text-[12px] font-semibold transition-colors ${
                  filterMode === f.id
                    ? "bg-[#12836f] text-white"
                    : "bg-[#3a3d44] text-[#e7e9ea] hover:bg-[#464a53]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filterPanelOpen && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {(["all", "whatsapp", "sms", "email", "instagram"] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannelFilter(ch)}
                  aria-pressed={channelFilter === ch}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold ${
                    channelFilter === ch ? "bg-[#12836f] text-white" : "bg-[#26282e] text-[#d7dae0]"
                  }`}
                >
                  {ch !== "all" && (
                    <span className="size-2 rounded-full" style={{ background: CHANNEL_META[ch].dot }} />
                  )}
                  {ch === "all" ? (es ? "Todos" : "All") : CHANNEL_META[ch].label}
                </button>
              ))}
            </div>
          )}

          {sortPanelOpen && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {(
                [
                  { id: "recent", label: es ? "Más recientes" : "Most recent" },
                  { id: "unread", label: es ? "No leídos primero" : "Unread first" },
                  { id: "starred", label: es ? "Destacados primero" : "Starred first" },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSortMode(s.id)}
                  aria-pressed={sortMode === s.id}
                  className={`min-h-[36px] rounded-full px-3 text-[12.5px] font-semibold ${
                    sortMode === s.id ? "bg-[#12836f] text-white" : "bg-[#26282e] text-[#d7dae0]"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}

          {newFormOpen && (
            <form onSubmit={handleCreateConv} className="mt-3 flex flex-wrap gap-1.5">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={60}
                placeholder={es ? "Nombre del contacto…" : "Contact name…"}
                aria-label={es ? "Nombre del contacto" : "Contact name"}
                className="min-h-[44px] min-w-[140px] flex-1 rounded-[12px] border border-[#33333a] bg-[#17171a] px-3 text-[16px] text-[#f5f5f2] outline-none"
              />
              <select
                value={newChannel}
                onChange={(e) => setNewChannel(e.target.value as InboxChannel)}
                aria-label={es ? "Canal" : "Channel"}
                className="min-h-[44px] rounded-[12px] border border-[#33333a] bg-[#17171a] px-2.5 text-[13.5px] text-[#f5f5f2]"
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="sms">SMS</option>
                <option value="email">Email</option>
                <option value="instagram">Instagram</option>
              </select>
              <button
                type="submit"
                className="min-h-[44px] rounded-[12px] bg-white px-4 text-[13.5px] font-extrabold text-[#050505]"
              >
                {es ? "Agregar" : "Add"}
              </button>
            </form>
          )}
        </div>

        <div className="no-scrollbar flex-1 overflow-y-auto pt-1 pb-4">
          {visibleConvs.length === 0 ? (
            <p className="px-6 py-8 text-center text-[14px] text-[#a7a7ad]">
              {es ? "No hay conversaciones que coincidan." : "No matching conversations."}
            </p>
          ) : (
            visibleConvs.map((c) => {
              const lastMsg = c.msgs[c.msgs.length - 1];
              const isSelected = activeConv?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openConv(c)}
                  aria-current={isSelected ? "true" : undefined}
                  className={`mx-3 mb-2 flex w-[calc(100%-24px)] items-center gap-3 rounded-[14px] border p-3.5 text-left transition-colors ${
                    isSelected
                      ? "border-[#2e4a44] bg-[#23262c]"
                      : "border-transparent bg-[#1c1e22] hover:bg-[#21242a]"
                  }`}
                >
                  <div className="relative shrink-0">
                    <div className="grid size-[50px] place-items-center rounded-full bg-[#3a3d44] text-[15px] font-extrabold text-[#d7dae0]">
                      {initials(c.name)}
                    </div>
                    <span
                      title={CHANNEL_META[c.channel].label}
                      className={`absolute -right-0.5 -bottom-0.5 grid size-5 place-items-center rounded-full border-2 border-[#1c1e22] text-white ${CHANNEL_META[c.channel].bg}`}
                    >
                      <ChannelIcon channel={c.channel} />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className={`truncate text-[15.5px] text-[#f5f5f2] ${c.unread > 0 ? "font-extrabold" : "font-semibold"}`}>
                        {c.name}
                      </span>
                      {c.starred && (
                        <span className="text-[12px] text-[#f7c948]" aria-label={es ? "Destacado" : "Starred"}>
                          ★
                        </span>
                      )}
                    </div>
                    <span className={`mt-0.5 block truncate text-[13.5px] ${c.unread > 0 ? "text-[#d8d8de]" : "text-[#a7a7ad]"}`}>
                      {lastMsg ? lastMsg.text : c.company}
                    </span>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#33333a] px-2 py-0.5 text-[10.5px] font-bold text-[#a7a7ad]">
                        <i className="block size-1.5 rounded-full" style={{ background: STAGE_COLORS[c.stage] }} />
                        {STAGE_NAMES[locale][c.stage]}
                      </span>
                      {c.tags.slice(0, 1).map((tag) => (
                        <span key={tag} className="rounded-full bg-[#1d9bf0]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#9ecbff]">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5 self-start pt-0.5">
                    <time className="text-[12px] whitespace-nowrap text-[#a7a7ad]">{c.time}</time>
                    {c.unread > 0 && (
                      <span className="grid h-6 min-w-6 place-items-center rounded-full bg-[#12836f] px-1.5 text-[12px] font-extrabold text-white">
                        {c.unread}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* CENTER: Thread Pane */}
      <section
        aria-label={es ? "Conversación activa" : "Active conversation"}
        className={`min-h-0 min-w-0 flex-1 flex-col ${mobileThreadOpen ? "flex" : "hidden md:flex"}`}
      >
        {activeConv && (
          <>
            <div className="flex shrink-0 items-center gap-2.5 border-b border-[#26262b] px-3.5 py-2.5">
              <button
                type="button"
                onClick={() => setMobileThreadOpen(false)}
                className="grid size-10 shrink-0 place-items-center rounded-full border border-[#33333a] text-[#a7a7ad] md:hidden"
                aria-label={es ? "Volver a la lista" : "Back to list"}
              >
                ←
              </button>
              <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#3a3d44] text-[13px] font-extrabold text-[#d7dae0]">
                {initials(activeConv.name)}
              </div>
              <div className="min-w-0 flex-1">
                <b className="block truncate text-[15px] text-[#f5f5f2]">{activeConv.name}</b>
                <small className="block truncate text-[12px] text-[#a7a7ad]">{activeConv.company}</small>
              </div>
              <button
                type="button"
                onClick={() =>
                  setConvs((prev) =>
                    prev.map((c) => (c.id === activeConv.id ? { ...c, starred: !c.starred } : c)),
                  )
                }
                aria-label={es ? "Destacar" : "Star"}
                className={`grid size-9 shrink-0 place-items-center rounded-full border border-[#33333a] text-sm ${
                  activeConv.starred ? "text-[#f7c948]" : "text-[#a7a7ad]"
                }`}
              >
                ★
              </button>
              <button
                type="button"
                onClick={() => {
                  const summary = activeConv.msgs.map((m) => `${m.from === "them" ? activeConv.name : "Team"}: ${m.text}`).join(" | ");
                  onRouteToArk(
                    es
                      ? `Responde y arma plan para ${activeConv.name} (${activeConv.company}) en ${CHANNEL_META[activeConv.channel].label}: ${summary}`
                      : `Reply and build a plan for ${activeConv.name} (${activeConv.company}) on ${CHANNEL_META[activeConv.channel].label}: ${summary}`,
                  );
                }}
                className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[12px] font-extrabold text-[#050505]"
              >
                Ask ARK
              </button>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="grid size-9 shrink-0 place-items-center rounded-full border border-[#33333a] text-xs font-bold text-[#a7a7ad] xl:hidden"
                aria-label={es ? "Perfil del contacto" : "Contact profile"}
              >
                i
              </button>
            </div>

            <div className="no-scrollbar flex flex-1 flex-col gap-1 overflow-y-auto px-4 pt-4 pb-2">
              <span className="mb-3 self-center rounded-full border border-[#26262b] px-3 py-0.5 text-[11px] text-[#73737b]">
                {es ? "Hilo DEMO · sin envío real" : "DEMO thread · nothing really sent"}
              </span>
              {activeConv.msgs.map((m) => (
                <div
                  key={m.id}
                  className={`flex max-w-[82%] flex-col ${
                    m.from === "me" ? "items-end self-end" : "items-start self-start"
                  }`}
                >
                  <div
                    className={`rounded-[20px] px-4 py-2.5 text-[14.5px] leading-[1.45] whitespace-pre-wrap break-words ${
                      m.from === "me"
                        ? "rounded-br-[6px] bg-white text-[#0f1419]"
                        : "rounded-bl-[6px] bg-[#202027] text-[#f5f5f2]"
                    }`}
                  >
                    {m.text}
                  </div>
                  <div className="mx-1 mt-1 mb-2.5 flex items-center gap-1.5 text-[11px] text-[#73737b]">
                    <span>{m.time}</span>
                    {m.saved && <span className="font-bold text-[#3ddc84]">{es ? "Guardado local" : "Saved locally"}</span>}
                  </div>
                </div>
              ))}
            </div>

            <div className="shrink-0 border-t border-[#26262b] px-3.5 pt-2.5 pb-3">
              {tplOpen && (
                <div className="mb-2 flex flex-col gap-1 rounded-[14px] border border-[#33333a] bg-[#17171a] p-2">
                  {TEMPLATES[locale].map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => {
                        setDrafts((prev) => ({ ...prev, [activeConv.id]: tpl.text }));
                        setTplOpen(false);
                      }}
                      className="rounded-lg px-2.5 py-2 text-left text-xs text-[#f5f5f2] hover:bg-white/10"
                    >
                      <b className="block">{tpl.label}</b>
                      <span className="line-clamp-1 text-[#a7a7ad]">{tpl.text}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="no-scrollbar mb-2 flex gap-1.5 overflow-x-auto">
                {QUICK_REPLIES[locale].map((qr) => (
                  <button
                    key={qr}
                    type="button"
                    onClick={() => setDrafts((prev) => ({ ...prev, [activeConv.id]: qr }))}
                    className="shrink-0 rounded-full border border-[#33333a] bg-[#17171a] px-3 py-1 text-[12px] text-[#f5f5f2] hover:border-[#55555f]"
                  >
                    {qr}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSend} className="flex items-end gap-2">
                <select
                  value={sendChannel}
                  onChange={(e) => setSendChannel(e.target.value as InboxChannel)}
                  aria-label={es ? "Canal de envío" : "Send via channel"}
                  className="min-h-[44px] rounded-[12px] border border-[#33333a] bg-[#17171a] px-2 text-[13px] text-[#f5f5f2]"
                >
                  <option value="whatsapp">WA</option>
                  <option value="sms">SMS</option>
                  <option value="email">Email</option>
                  <option value="instagram">IG</option>
                </select>
                <button
                  type="button"
                  onClick={() => setTplOpen((o) => !o)}
                  aria-expanded={tplOpen}
                  aria-label={es ? "Plantillas" : "Templates"}
                  className="grid size-[44px] shrink-0 place-items-center rounded-[12px] border border-[#33333a] bg-[#17171a] text-[#f7c948]"
                >
                  ⚡
                </button>
                <textarea
                  rows={1}
                  value={currentDraft}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [activeConv.id]: e.target.value }))
                  }
                  placeholder={es ? "Escribe un mensaje…" : "Type a message…"}
                  aria-label={es ? "Escribe un mensaje" : "Type a message"}
                  className="min-h-[44px] max-h-[110px] min-w-0 flex-1 resize-none rounded-[14px] border border-[#33333a] bg-[#17171a] px-3 py-2.5 text-[16px] text-[#f5f5f2] placeholder:text-[#73737b] outline-none"
                />
                <button
                  type="submit"
                  disabled={!currentDraft.trim()}
                  className="min-h-[44px] shrink-0 rounded-full bg-white px-4 text-[13.5px] font-extrabold text-[#050505] disabled:opacity-40"
                >
                  {es ? "Enviar" : "Send"}
                </button>
              </form>
              <p className="mt-2 text-center text-[11px] text-[#73737b]">
                {es
                  ? "Demo — los mensajes se guardan solo en esta sesión. Nada se envía realmente."
                  : "Demo — messages are saved locally in this session. Nothing is really sent."}
              </p>
            </div>
          </>
        )}
      </section>

      {/* RIGHT: Contact Profile Pane */}
      {activeConv && (
        <aside
          aria-label={es ? "Perfil del contacto" : "Contact profile"}
          className={`w-[260px] shrink-0 flex-col gap-3 overflow-y-auto border-l border-[#26262b] bg-[#0d0d10] p-4 ${
            profileOpen ? "absolute inset-y-0 right-0 z-10 flex shadow-2xl xl:static" : "hidden xl:flex"
          }`}
        >
          <div className="flex items-center justify-between">
            <b className="text-sm text-[#f5f5f2]">{activeConv.name}</b>
            <button
              type="button"
              onClick={() => setProfileOpen(false)}
              className="text-xs text-[#a7a7ad] xl:hidden"
            >
              ✕
            </button>
          </div>
          <div className="flex flex-col gap-1 text-xs text-[#a7a7ad]">
            {activeConv.phone && <span>{activeConv.phone}</span>}
            {activeConv.email && <span>{activeConv.email}</span>}
            {activeConv.handle && <span>{activeConv.handle}</span>}
          </div>

          <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#a7a7ad]">
            {es ? "Etapa del pipeline" : "Pipeline stage"}
            <select
              value={activeConv.stage}
              onChange={(e) => {
                const stage = Number(e.target.value);
                setConvs((prev) => prev.map((c) => (c.id === activeConv.id ? { ...c, stage } : c)));
              }}
              className="min-h-[38px] rounded-[10px] border border-[#33333a] bg-[#17171a] px-2.5 text-xs text-[#f5f5f2]"
            >
              {STAGE_NAMES[locale].map((s, idx) => (
                <option key={s} value={idx}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-[#a7a7ad]">Tags</span>
            <div className="flex flex-wrap gap-1">
              {activeConv.tags.map((tag) => (
                <span key={tag} className="rounded-full bg-[#1d9bf0]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#9ecbff]">
                  {tag}
                </span>
              ))}
            </div>
            <form onSubmit={handleAddTag} className="flex gap-1">
              <input
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder="+ tag"
                className="h-8 min-w-0 flex-1 rounded-lg border border-[#33333a] bg-[#17171a] px-2 text-xs text-[#f5f5f2] outline-none"
              />
              <button type="submit" className="h-8 rounded-lg bg-white px-2.5 text-[11px] font-bold text-black">
                +
              </button>
            </form>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-full border border-[#26262b] bg-[#17171a] p-0.5 text-[11px] font-semibold">
            {(
              [
                { id: "notes", label: es ? "Notas" : "Notes" },
                { id: "tasks", label: es ? "Tareas" : "Tasks" },
                { id: "appts", label: es ? "Citas" : "Appts" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setProfileTab(t.id)}
                className={`h-7 rounded-full ${profileTab === t.id ? "bg-white text-black" : "text-[#a7a7ad]"}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleAddProfileItem} className="flex gap-1">
            <input
              value={profileEntry}
              onChange={(e) => setProfileEntry(e.target.value)}
              placeholder={es ? "Agregar (DEMO)…" : "Add (DEMO)…"}
              className="h-8 min-w-0 flex-1 rounded-lg border border-[#33333a] bg-[#17171a] px-2 text-xs text-[#f5f5f2] outline-none"
            />
            <button type="submit" className="h-8 rounded-lg bg-white px-2.5 text-[11px] font-bold text-black">
              +
            </button>
          </form>

          <div className="flex flex-col gap-1.5 text-xs">
            {profileTab === "notes" &&
              activeConv.notes.map((n, i) => (
                <div key={i} className="rounded-xl border border-[#26262b] bg-[#17171a] p-2.5 text-[#f5f5f2]">
                  {n.text}
                </div>
              ))}
            {profileTab === "tasks" &&
              activeConv.tasks.map((tk, i) => (
                <div key={i} className="rounded-xl border border-[#26262b] bg-[#17171a] p-2.5 text-[#f5f5f2]">
                  {tk.done ? "✓ " : "○ "}
                  {tk.text}
                </div>
              ))}
            {profileTab === "appts" &&
              activeConv.appts.map((ap, i) => (
                <div key={i} className="rounded-xl border border-[#26262b] bg-[#17171a] p-2.5 text-[#f5f5f2]">
                  {ap.text}
                </div>
              ))}
          </div>
        </aside>
      )}
    </div>
  );
}
