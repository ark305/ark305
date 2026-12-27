"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Locale } from "@/lib/locale";
import type { WorkspaceRole } from "@/lib/service-os/types";
import { useToast } from "./toast";

type SuitePortalId =
  | "dashboard"
  | "contacts"
  | "opportunities"
  | "dialer"
  | "academy"
  | "pos"
  | "territory"
  | "events";

type DemoStateMode = "normal" | "empty" | "loading" | "api_down" | "gps_denied";

const PORTAL_ROLES: Record<SuitePortalId, WorkspaceRole[]> = {
  dashboard: ["owner", "employee", "client"],
  contacts: ["owner", "employee"],
  opportunities: ["owner", "employee"],
  dialer: ["owner", "employee"],
  academy: ["owner", "employee", "client"],
  pos: ["owner", "employee"],
  territory: ["owner", "employee", "client"],
  events: ["owner", "employee", "client"],
};

type ContactItem = { id: string; name: string; phone: string; email: string; tag: string; city: string };
type OppStage = "lead" | "qualified" | "proposal" | "won";
type OppItem = { id: string; title: string; contact: string; stage: OppStage; valueDemo: number; notes: string };
type PosItem = { id: string; name: Record<Locale, string>; priceDemo: number };

const DEMO_CONTACTS: ContactItem[] = [
  { id: "c1", name: "Mateo Rivera (DEMO)", phone: "+1 (408) 555-0142", email: "mateo@san-jose.demo.example", tag: "Bundle", city: "San Jose" },
  { id: "c2", name: "Sofía Delgado (DEMO)", phone: "+1 (415) 555-0188", email: "sofia@bay.demo.example", tag: "CRM", city: "San Francisco" },
  { id: "c3", name: "Lucas Navarro (DEMO)", phone: "+1 (212) 555-0124", email: "lucas@nyc.demo.example", tag: "Content", city: "New York City" },
  { id: "c4", name: "Camila Torres (DEMO)", phone: "+1 (512) 555-0199", email: "camila@austin.demo.example", tag: "VIP", city: "Austin" },
];

const INITIAL_OPPS: OppItem[] = [
  { id: "o1", title: "Website + HighLevel CRM (DEMO)", contact: "Mateo Rivera", stage: "proposal", valueDemo: 4300, notes: "Awaiting approval of margin & timeline." },
  { id: "o2", title: "Content Sprint 7 Days (DEMO)", contact: "Lucas Navarro", stage: "qualified", valueDemo: 320, notes: "Needs 3 Reels + LinkedIn hooks." },
  { id: "o3", title: "Personal Executive Day (DEMO)", contact: "Camila Torres", stage: "lead", valueDemo: 1010, notes: "SUV + private chef + photo session." },
  { id: "o4", title: "Restaurant Launch Pack (DEMO)", contact: "Sofía Delgado", stage: "won", valueDemo: 2800, notes: "Sandbox approved — no real charge." },
];

const POS_CATALOG: PosItem[] = [
  { id: "p1", name: { es: "Content Sprint (DEMO)", en: "Content Sprint (DEMO)" }, priceDemo: 320 },
  { id: "p2", name: { es: "Día Personal Ejecutivo (DEMO)", en: "Executive Personal Day (DEMO)" }, priceDemo: 1010 },
  { id: "p3", name: { es: "Paquete Comercial CRM + Web (DEMO)", en: "Growth Bundle CRM + Web (DEMO)" }, priceDemo: 4300 },
];

type LauncherApp = {
  id: string;
  label: string;
  esLabel: string;
  icon: string;
  portal?: SuitePortalId;
  href?: string;
  academyTab?: "aprende" | "crea" | "vende";
};

const LAUNCHER_SECTIONS: LauncherApp[][] = [
  [
    { id: "dashboard", label: "Dashboard", esLabel: "Dashboard", icon: "⊞", portal: "dashboard" },
    { id: "calendar", label: "Calendar", esLabel: "Calendario", icon: "📅", href: "/calendario" },
    { id: "tasks", label: "Tasks", esLabel: "Metas", icon: "☑", href: "/goals" },
    { id: "askai", label: "Ask AI", esLabel: "Ask AI", icon: "✦", href: "/?view=chat" },
  ],
  [
    { id: "conversations", label: "Conversations", esLabel: "Conversaciones", icon: "💬", href: "/?view=chat" },
    { id: "dialer", label: "Dialer", esLabel: "Dialer", icon: "☎", portal: "dialer" },
    { id: "contacts", label: "Contacts", esLabel: "Contactos", icon: "👤", portal: "contacts" },
    { id: "notifications", label: "Notifications", esLabel: "Actividad", icon: "🔔", href: "/actividad" },
  ],
  [
    { id: "pos", label: "POS", esLabel: "POS", icon: "💳", portal: "pos" },
    { id: "estimates", label: "Estimates", esLabel: "Cotizaciones", icon: "📄" },
    { id: "invoices", label: "Invoices", esLabel: "Facturas", icon: "🧾", portal: "pos" },
    { id: "products", label: "Products", esLabel: "Productos", icon: "📦", portal: "pos" },
    { id: "opportunities", label: "Opportunities", esLabel: "Oportunidades", icon: "🎯", portal: "opportunities" },
    { id: "documents", label: "Documents", esLabel: "Documentos", icon: "📑" },
    { id: "bulk", label: "Bulk Actions", esLabel: "Masivas", icon: "⚡" },
  ],
  [
    { id: "social", label: "Social Planner", esLabel: "Social", icon: "📣", href: "/comunidad" },
    { id: "campaigns", label: "Campaigns", esLabel: "Campañas", icon: "✈" },
    { id: "reputation", label: "Reputation", esLabel: "Reputación", icon: "★", href: "/comunidad" },
    { id: "media", label: "Media Storage", esLabel: "Media", icon: "🖼", href: "/comunidad" },
    { id: "manual", label: "Manual Actions", esLabel: "Manuales", icon: "✋" },
  ],
  [
    { id: "territory", label: "Territory", esLabel: "Territorio", icon: "⚑", portal: "territory" },
    { id: "events", label: "Itaka Events", esLabel: "Eventos Itaka", icon: "🎟", portal: "events" },
  ],
  [
    { id: "academy", label: "Academy", esLabel: "Academy", icon: "🎓", portal: "academy", academyTab: "aprende" },
    { id: "templates", label: "Templates", esLabel: "Plantillas", icon: "▦", portal: "academy", academyTab: "crea" },
    { id: "tools", label: "Quick Tools", esLabel: "Herramientas", icon: "🛠", portal: "academy", academyTab: "crea" },
    { id: "sell", label: "Sell Path", esLabel: "Ruta venta", icon: "📈", portal: "academy", academyTab: "vende" },
  ],
];

const APP_LOCKS: Record<WorkspaceRole, string[]> = {
  owner: [],
  employee: ["pos", "bulk", "campaigns"],
  client: ["dialer", "pos", "products", "bulk", "campaigns", "manual"],
};

function LockIcon({ className = "inline-block size-3 align-[-1px]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className={className} aria-hidden="true">
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
      <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" />
    </svg>
  );
}

export function PortalesSuiteDemo({
  locale,
  role,
}: {
  locale: Locale;
  role: WorkspaceRole;
}) {
  const es = locale === "es";
  const router = useRouter();
  const { show } = useToast();

  const [active, setActive] = useState<SuitePortalId>("dashboard");
  const [stateMode, setStateMode] = useState<DemoStateMode>("normal");
  const [appsQuery, setAppsQuery] = useState("");
  const [customizing, setCustomizing] = useState(false);
  const [hiddenApps, setHiddenApps] = useState<Record<string, boolean>>({});

  // Contacts
  const [contactQuery, setContactQuery] = useState("");

  // Opportunities
  const [opps, setOpps] = useState<OppItem[]>(INITIAL_OPPS);
  const [editingOppId, setEditingOppId] = useState<string | null>(INITIAL_OPPS[0].id);
  const [editTab, setEditTab] = useState<"details" | "notes">("details");

  // Dialer
  const [dialNumber, setDialNumber] = useState("+1 (408) 555-0142");
  const [dialStatus, setDialStatus] = useState<"idle" | "ringing" | "ended">("idle");

  // Academy
  const [academyTab, setAcademyTab] = useState<"aprende" | "crea" | "vende">("aprende");

  // POS
  const [cart, setCart] = useState<Record<string, number>>({ p1: 1 });
  const [discountPct, setDiscountPct] = useState(10);
  const [posReceipt, setPosReceipt] = useState<string | null>(null);

  // Territory
  const [conquered, setConquered] = useState<Record<string, boolean>>({ sj1: true, sj2: true, sj3: false, sj4: false });

  // Events Itaka
  const [rsvps, setRsvps] = useState<Record<string, boolean>>({ ev1: true, ev2: false, ev3: false });

  const portals: { id: SuitePortalId; label: string }[] = [
    { id: "dashboard", label: "Dashboard" },
    { id: "contacts", label: es ? "Contactos" : "Contacts" },
    { id: "opportunities", label: es ? "Oportunidades" : "Opportunities" },
    { id: "dialer", label: "Dialer" },
    { id: "academy", label: "Academy" },
    { id: "pos", label: "POS" },
    { id: "territory", label: es ? "Territorio" : "Territory" },
    { id: "events", label: es ? "Eventos Itaka" : "Itaka Events" },
  ];

  const locked = !PORTAL_ROLES[active].includes(role);

  const filteredContacts = useMemo(() => {
    const q = contactQuery.trim().toLowerCase();
    if (!q) return DEMO_CONTACTS;
    const isPhoneOnly = /^[\d\s()+.-]+$/.test(q);
    const digits = isPhoneOnly ? q.replace(/\D/g, "") : "";
    return DEMO_CONTACTS.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (digits.length > 0 && c.phone.replace(/\D/g, "").includes(digits)) ||
        c.email.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.tag.toLowerCase().includes(q),
    );
  }, [contactQuery]);

  const posTotals = useMemo(() => {
    let subtotalCents = 0;
    for (const item of POS_CATALOG) {
      subtotalCents += Math.round(item.priceDemo * 100) * (cart[item.id] ?? 0);
    }
    const discountCents = Math.round((subtotalCents * discountPct) / 100);
    const taxableCents = Math.max(0, subtotalCents - discountCents);
    const taxCents = Math.round(taxableCents * 0.0875);
    const totalCents = taxableCents + taxCents;
    const fmt = (cents: number) =>
      (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return {
      subtotal: fmt(subtotalCents),
      discount: fmt(discountCents),
      tax: fmt(taxCents),
      total: fmt(totalCents),
      totalCents,
    };
  }, [cart, discountPct]);

  const editingOpp = opps.find((o) => o.id === editingOppId) ?? null;

  const moveOppStage = (id: string, next: OppStage) => {
    setOpps((prev) => prev.map((o) => (o.id === id ? { ...o, stage: next } : o)));
  };

  const updateOppField = (id: string, patch: Partial<OppItem>) => {
    setOpps((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  };

  return (
    <section className="flex flex-col gap-4 rounded-[26px] border border-[#c9a24b]/30 bg-white/[0.02] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold text-white">
            {es ? "Suite de Portales" : "Portals Suite"}
          </h2>
          <span className="rounded-full border border-[#c9a24b]/40 bg-[#c9a24b]/12 px-2 py-0.5 text-[10px] font-bold text-[#c9a24b]">
            DEMO
          </span>
        </div>

        {/* Preview states: Normal / Empty / Loading / API-down / GPS-denied */}
        <div className="flex flex-wrap items-center gap-1 text-[10px]">
          {(
            [
              { id: "normal", label: "Normal" },
              { id: "empty", label: es ? "Vacío" : "Empty" },
              { id: "loading", label: es ? "Cargando" : "Loading" },
              { id: "api_down", label: "API-down" },
              { id: "gps_denied", label: "GPS-denied" },
            ] as const
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStateMode(st.id)}
              aria-pressed={stateMode === st.id}
              className={`rounded-full border px-2 py-0.5 font-semibold transition-colors ${
                stateMode === st.id
                  ? "border-[#c9a24b] bg-[#c9a24b] text-black"
                  : "border-white/12 text-mute hover:text-white"
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* GHL-style 26-App Launcher Grid matching ark305-chat.html */}
      <div className="flex flex-col gap-3 rounded-[20px] border border-[#26262b] bg-[#111113] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-[#33333a] bg-[#0a0a0c] px-3 py-1.5">
            <span className="text-xs text-[#73737b]" aria-hidden>🔍</span>
            <input
              value={appsQuery}
              onChange={(e) => setAppsQuery(e.target.value)}
              placeholder={es ? "Buscar en 26 apps…" : "Search 26 apps…"}
              aria-label={es ? "Buscar apps" : "Search apps"}
              className="min-h-[30px] min-w-0 flex-1 bg-transparent text-[14px] text-[#f5f5f2] placeholder:text-[#73737b] outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setCustomizing((c) => !c)}
            aria-pressed={customizing}
            className={`min-h-[36px] rounded-full border px-3.5 text-xs font-bold transition-colors ${
              customizing
                ? "border-white bg-white text-[#050505]"
                : "border-[#33333a] text-[#a7a7ad] hover:text-white"
            }`}
          >
            {customizing ? (es ? "Listo" : "Done") : es ? "Personalizar" : "Customize"}
          </button>
        </div>

        <div className="flex flex-col gap-3">
          {LAUNCHER_SECTIONS.map((group, gi) => {
            const q = appsQuery.trim().toLowerCase();
            const items = group.filter((app) => {
              if (!customizing && hiddenApps[app.id]) return false;
              if (!q) return true;
              return (
                app.label.toLowerCase().includes(q) ||
                app.esLabel.toLowerCase().includes(q) ||
                app.id.includes(q)
              );
            });
            if (items.length === 0) return null;
            return (
              <div key={gi} className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-7">
                {items.map((app) => {
                  const locked = APP_LOCKS[role].includes(app.id);
                  const hidden = Boolean(hiddenApps[app.id]);
                  const isCurrent = Boolean(app.portal && app.portal === active);
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => {
                        if (customizing) {
                          setHiddenApps((prev) => ({ ...prev, [app.id]: !prev[app.id] }));
                          return;
                        }
                        if (locked) {
                          show(
                            es
                              ? `${app.esLabel} bloqueado para el rol ${role} (DEMO).`
                              : `${app.label} is locked for the ${role} role (DEMO).`,
                          );
                          return;
                        }
                        if (app.portal) {
                          setActive(app.portal);
                          if (app.academyTab) setAcademyTab(app.academyTab);
                          return;
                        }
                        if (app.href) {
                          router.push(app.href);
                          return;
                        }
                        show(
                          es
                            ? `${app.esLabel} en modo DEMO — se conecta en el piloto.`
                            : `${app.label} is in DEMO mode — connects in the pilot.`,
                        );
                      }}
                      className={`relative flex flex-col items-center gap-1.5 rounded-[16px] border p-2.5 text-center transition-colors ${
                        hidden
                          ? "border-dashed border-[#33333a] opacity-40"
                          : isCurrent
                            ? "border-white bg-white text-[#050505]"
                            : locked
                              ? "border-[#26262b] bg-[#0a0a0c] text-[#73737b]"
                              : "border-[#26262b] bg-[#17171a] text-[#f5f5f2] hover:border-[#44444e]"
                      }`}
                    >
                      <span className="text-lg leading-none" aria-hidden>{app.icon}</span>
                      <span className="line-clamp-1 w-full text-[11px] font-semibold">
                        {es ? app.esLabel : app.label}
                      </span>
                      {locked && !customizing && (
                        <span className="absolute top-1.5 right-1.5 text-[9px]" aria-hidden>
                          <LockIcon className="size-2.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* Portal Selector Pills */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label={es ? "Módulos de portales" : "Portal modules"}>
        {portals.map((p) => {
          const isLocked = !PORTAL_ROLES[p.id].includes(role);
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={active === p.id}
              onClick={() => setActive(p.id)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active === p.id
                  ? "border-white bg-white text-black"
                  : isLocked
                    ? "border-white/10 bg-white/[0.015] text-mute/60"
                    : "border-white/14 bg-white/[0.03] text-cream hover:border-white/30"
              }`}
            >
              {isLocked && <LockIcon className="mr-1 inline-block size-3 align-[-1px]" />}
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Role Lock Gate */}
      {locked ? (
        <div className="rounded-2xl border border-rose-400/35 bg-rose-400/10 p-5 text-center">
          <p className="flex items-center justify-center gap-1.5 text-sm font-semibold text-white">
            <LockIcon className="size-3.5 text-rose-300" />
            {es ? "Bloqueado para el rol actual" : "Locked for current role"} ({role})
          </p>
          <p className="mt-1 text-xs text-cream/80">
            {es
              ? "Cambia el rol arriba a Dueño (Owner) o Empleado (Employee) para abrir este portal DEMO."
              : "Switch role above to Owner or Employee to access this DEMO portal."}
          </p>
        </div>
      ) : stateMode === "loading" ? (
        <div className="flex flex-col gap-2.5 p-4" aria-busy="true">
          <div className="h-5 w-1/3 animate-pulse rounded-full bg-white/10" />
          <div className="h-16 w-full animate-pulse rounded-2xl bg-white/10" />
          <div className="h-16 w-full animate-pulse rounded-2xl bg-white/10" />
          <p className="text-center text-[11px] text-mute">{es ? "Cargando estado DEMO…" : "Loading DEMO state…"}</p>
        </div>
      ) : stateMode === "api_down" ? (
        <div className="rounded-2xl border border-amber-400/35 bg-amber-400/10 p-5">
          <p className="text-sm font-semibold text-amber-200">
            {es ? "Estado API-down (DEMO)" : "API-down state (DEMO)"}
          </p>
          <p className="mt-1 text-xs text-cream/85">
            {es
              ? "ark305-api no respondió. No se muestran datos live inventados ni se confirman operaciones."
              : "ark305-api did not respond. Zero fabricated live data is shown and no operations are confirmed."}
          </p>
          <button
            type="button"
            onClick={() => setStateMode("normal")}
            className="mt-3 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-black"
          >
            {es ? "Reintentar (DEMO)" : "Retry (DEMO)"}
          </button>
        </div>
      ) : stateMode === "empty" ? (
        <div className="rounded-2xl border border-white/12 bg-white/[0.02] p-6 text-center">
          <p className="text-sm font-semibold text-white">{es ? "Sin registros todavía (DEMO)" : "No records yet (DEMO)"}</p>
          <p className="mt-1 text-xs text-mute">
            {es
              ? "Conecta ark305-api + Supabase + HighLevel para poblar este módulo con datos reales."
              : "Connect ark305-api + Supabase + HighLevel to populate this module with live data."}
          </p>
        </div>
      ) : (
        <>
          {/* 1. DASHBOARD */}
          {active === "dashboard" && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
                {[
                  { k: es ? "Leads DEMO" : "DEMO Leads", v: "18" },
                  { k: es ? "Pipeline DEMO" : "DEMO Pipeline", v: "$8,430" },
                  { k: es ? "Bundles activos" : "Active bundles", v: "4" },
                  { k: es ? "Bloques San Jose" : "San Jose blocks", v: "2 / 4" },
                ].map((m) => (
                  <div key={m.k} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                    <p className="text-[11px] text-mute">{m.k}</p>
                    <p className="mt-0.5 text-lg font-bold text-[#c9a24b] tabular-nums">{m.v}</p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-mute">
                {es
                  ? "DEMO — métricas ficticias ilustrativas. El piloto live requiere ark305-api + Supabase + HighLevel."
                  : "DEMO — fictional illustrative metrics. Live pilot requires ark305-api + Supabase + HighLevel."}
              </p>
            </div>
          )}

          {/* 2. CONTACTS */}
          {active === "contacts" && (
            <div className="flex flex-col gap-3">
              <input
                type="search"
                value={contactQuery}
                onChange={(e) => setContactQuery(e.target.value)}
                placeholder={es ? "Buscar contacto ficticio 555 / demo.example…" : "Search fictional 555 / demo.example contact…"}
                aria-label={es ? "Buscar contactos" : "Search contacts"}
                className="h-10 rounded-full border border-white/14 bg-white/[0.04] px-4 text-[16px] text-white placeholder:text-mute outline-none"
              />
              <div className="flex flex-col gap-2">
                {filteredContacts.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{c.name}</p>
                      <p className="truncate text-[11px] text-mute">
                        {c.phone} · {c.email} · {c.city}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full border border-[#c9a24b]/40 bg-[#c9a24b]/10 px-2 py-0.5 text-[10px] font-semibold text-[#c9a24b]">
                        {c.tag}
                      </span>
                      <Link
                        href={`/?view=chat&q=${encodeURIComponent(`Prepara seguimiento para ${c.name} (${c.city})`)}`}
                        className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-black"
                      >
                        ARK AI
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. OPPORTUNITIES (Pipeline Board + Edit Tabs) */}
          {active === "opportunities" && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
                {(
                  [
                    { id: "lead", label: "Lead" },
                    { id: "qualified", label: es ? "Calificado" : "Qualified" },
                    { id: "proposal", label: es ? "Propuesta" : "Proposal" },
                    { id: "won", label: es ? "Ganado DEMO" : "Won DEMO" },
                  ] as const
                ).map((col) => {
                  const colItems = opps.filter((o) => o.stage === col.id);
                  return (
                    <div key={col.id} className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.025] p-2.5">
                      <p className="text-[11px] font-bold uppercase text-[#c9a24b]">
                        {col.label} ({colItems.length})
                      </p>
                      {colItems.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => setEditingOppId(o.id)}
                          className={`rounded-xl border p-2 text-left text-xs transition-colors ${
                            editingOppId === o.id
                              ? "border-[#c9a24b] bg-[#c9a24b]/12"
                              : "border-white/10 bg-white/[0.03] hover:border-white/25"
                          }`}
                        >
                          <p className="font-semibold text-white">{o.title}</p>
                          <p className="text-[11px] text-mute">
                            {o.contact} · DEMO ${o.valueDemo.toLocaleString()}
                          </p>
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>

              {editingOpp && (
                <div className="flex flex-col gap-2.5 rounded-2xl border border-white/12 bg-white/[0.03] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{es ? "Editar oportunidad DEMO" : "Edit DEMO opportunity"}</span>
                    <div className="flex gap-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setEditTab("details")}
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${editTab === "details" ? "bg-white text-black" : "text-mute"}`}
                      >
                        {es ? "Detalles" : "Details"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditTab("notes")}
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${editTab === "notes" ? "bg-white text-black" : "text-mute"}`}
                      >
                        {es ? "Notas" : "Notes"}
                      </button>
                    </div>
                  </div>
                  {editTab === "details" ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <select
                        value={editingOpp.stage}
                        onChange={(e) => moveOppStage(editingOpp.id, e.target.value as OppStage)}
                        aria-label={es ? "Etapa" : "Stage"}
                        className="h-10 rounded-xl border border-white/14 bg-[#141518] px-3 text-[16px] text-white"
                      >
                        <option value="lead">Lead</option>
                        <option value="qualified">{es ? "Calificado" : "Qualified"}</option>
                        <option value="proposal">{es ? "Propuesta" : "Proposal"}</option>
                        <option value="won">{es ? "Ganado DEMO" : "Won DEMO"}</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={editingOpp.valueDemo}
                        onChange={(e) => updateOppField(editingOpp.id, { valueDemo: Math.max(0, Number(e.target.value) || 0) })}
                        aria-label={es ? "Valor DEMO" : "DEMO Value"}
                        className="h-10 rounded-xl border border-white/14 bg-white/[0.04] px-3 text-[16px] text-white"
                      />
                    </div>
                  ) : (
                    <textarea
                      rows={2}
                      value={editingOpp.notes}
                      onChange={(e) => updateOppField(editingOpp.id, { notes: e.target.value })}
                      className="rounded-xl border border-white/14 bg-white/[0.04] p-2.5 text-[16px] text-white outline-none"
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* 4. DIALER (Simulated — NO REAL CALLS) */}
          {active === "dialer" && (
            <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className="text-xs font-semibold text-[#c9a24b]">
                {es ? "SIMULADOR DEMO — NO REALIZA LLAMADAS REALES" : "SIMULATED DEMO — NO REAL CALLS PLACED"}
              </p>
              <input
                type="tel"
                value={dialNumber}
                onChange={(e) => setDialNumber(e.target.value)}
                aria-label={es ? "Número ficticio" : "Fictional number"}
                className="h-11 rounded-xl border border-white/14 bg-white/[0.04] px-3.5 text-[16px] font-mono text-white"
              />
              <div className="grid grid-cols-3 gap-1.5">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDialNumber((n) => (n + d).slice(0, 20))}
                    className="h-10 rounded-xl border border-white/12 bg-white/[0.03] text-sm font-bold text-white hover:bg-white/10"
                  >
                    {d}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDialStatus("ringing");
                    show(es ? "Llamada simulada en DEMO (sin telefonía real)." : "Simulated DEMO call (no real telephony).");
                  }}
                  className="h-10 grow rounded-full bg-emerald-400 text-xs font-bold text-black"
                >
                  {dialStatus === "ringing" ? (es ? "Timbrando (DEMO)…" : "Ringing (DEMO)…") : es ? "Simular llamada DEMO" : "Simulate DEMO call"}
                </button>
                {dialStatus === "ringing" && (
                  <button
                    type="button"
                    onClick={() => setDialStatus("ended")}
                    className="h-10 rounded-full bg-rose-400 px-4 text-xs font-bold text-black"
                  >
                    {es ? "Colgar" : "Hang up"}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 5. ACADEMY & TOOLS (Aprende / Crea / Vende) */}
          {active === "academy" && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-1 rounded-full border border-white/12 bg-white/[0.03] p-1 text-xs font-semibold">
                {(
                  [
                    { id: "aprende", label: es ? "Aprende" : "Learn" },
                    { id: "crea", label: es ? "Crea" : "Create" },
                    { id: "vende", label: es ? "Vende" : "Sell" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAcademyTab(t.id)}
                    className={`h-8 rounded-full ${academyTab === t.id ? "bg-[#c9a24b] text-black" : "text-mute"}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(academyTab === "aprende"
                  ? [
                      { title: es ? "Playbook Service OS (DEMO)" : "Service OS Playbook (DEMO)", sub: "12 min · Skool-style" },
                      { title: es ? "Cómo cerrar bundles con margen" : "Closing multi-service bundles", sub: "18 min · DEMO" },
                    ]
                  : academyTab === "crea"
                    ? [
                        { title: es ? "Plantilla Reels + Hooks (DEMO)" : "Reels + Hooks Template (DEMO)", sub: "Editable in ARK AI" },
                        { title: es ? "Kit de Propuesta Comercial" : "Commercial Proposal Kit", sub: "Website + CRM + Video" },
                      ]
                    : [
                        { title: es ? "Guión de WhatsApp HighLevel" : "HighLevel WhatsApp Script", sub: "Follow-up DEMO" },
                        { title: es ? "Calculadora de Margen" : "Margin Calculator", sub: "20%–35% DEMO" },
                      ]
                ).map((card) => (
                  <div key={card.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                    <p className="text-sm font-semibold text-white">{card.title}</p>
                    <p className="mt-0.5 text-xs text-mute">{card.sub}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. POS DEMO (Cart, Tax, Discount, NO REAL CHARGE) */}
          {active === "pos" && (
            <div className="flex flex-col gap-3">
              <p className="text-xs font-semibold text-[#c9a24b]">
                {es ? "POS DEMO — SIN COBRO REAL NI PROCESAMIENTO DE TARJETAS" : "POS DEMO — NO REAL CHARGE OR CARD PROCESSING"}
              </p>
              <div className="flex flex-col gap-2">
                {POS_CATALOG.map((item) => {
                  const qty = cart[item.id] ?? 0;
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                      <div>
                        <p className="text-sm font-semibold text-white">{item.name[locale]}</p>
                        <p className="text-xs text-mute">DEMO ${item.priceDemo.toLocaleString()}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCart((c) => ({ ...c, [item.id]: Math.max(0, (c[item.id] ?? 0) - 1) }))}
                          className="size-8 rounded-full border border-white/15 text-sm text-white"
                        >
                          −
                        </button>
                        <span className="w-5 text-center text-xs font-bold text-white tabular-nums">{qty}</span>
                        <button
                          type="button"
                          onClick={() => setCart((c) => ({ ...c, [item.id]: (c[item.id] ?? 0) + 1 }))}
                          className="size-8 rounded-full border border-[#c9a24b]/50 text-sm text-[#c9a24b]"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <label className="flex items-center justify-between text-xs text-mute">
                <span>{es ? "Descuento DEMO:" : "DEMO Discount:"} {discountPct}%</span>
                <input
                  type="range"
                  min={0}
                  max={25}
                  step={5}
                  value={discountPct}
                  onChange={(e) => setDiscountPct(Number(e.target.value))}
                  className="accent-[#c9a24b]"
                />
              </label>

              <div className="flex flex-col gap-1 rounded-2xl border border-white/12 bg-white/[0.03] p-3.5 text-xs tabular-nums">
                <div className="flex justify-between text-mute">
                  <span>Subtotal</span>
                  <span>${posTotals.subtotal}</span>
                </div>
                <div className="flex justify-between text-mute">
                  <span>{es ? "Descuento" : "Discount"}</span>
                  <span>−${posTotals.discount}</span>
                </div>
                <div className="flex justify-between text-mute">
                  <span>Tax (8.75% DEMO)</span>
                  <span>${posTotals.tax}</span>
                </div>
                <div className="mt-1 flex justify-between border-t border-white/10 pt-1.5 text-sm font-bold text-white">
                  <span>Total DEMO</span>
                  <span className="text-[#c9a24b]">${posTotals.total}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={posTotals.totalCents === 0}
                onClick={() => {
                  const id = `DEMO-${Date.now().toString().slice(-4)}`;
                  setPosReceipt(id);
                  show(es ? `Recibo ${id} simulado (sin cobro real).` : `Simulated receipt ${id} (no real charge).`);
                }}
                className="h-11 rounded-full bg-[#c9a24b] text-xs font-bold text-black disabled:opacity-40"
              >
                {es ? "Confirmar orden DEMO (sin cobro)" : "Confirm DEMO order (no charge)"}
              </button>
              {posReceipt && (
                <p className="text-center text-xs text-emerald-300">
                  {es ? `Confirmación DEMO ${posReceipt} registrada localmente — sin cobro real.` : `DEMO confirmation ${posReceipt} recorded locally — no real charge.`}
                </p>
              )}
            </div>
          )}

          {/* 7. TERRITORIO (San Jose blocks, walk-to-conquer, leagues, anti-cheat) */}
          {active === "territory" && (
            <div className="flex flex-col gap-3">
              {stateMode === "gps_denied" ? (
                <div className="rounded-2xl border border-amber-400/35 bg-amber-400/10 p-4 text-xs text-cream">
                  <p className="font-bold text-amber-200">{es ? "GPS denegado (DEMO)" : "GPS denied (DEMO)"}</p>
                  <p className="mt-1">
                    {es
                      ? "Activa ubicación para validar caminata real. Anti-cheat bloquea conquistas sin GPS verificado."
                      : "Enable location to verify real walking. Anti-cheat blocks territory claims without verified GPS."}
                  </p>
                </div>
              ) : (
                <>
                  <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-3.5 py-2 text-[11px] text-emerald-200">
                    {es
                      ? "Anti-cheat DEMO: velocidad máxima 12 km/h + verificación GPS en servidor al pasar a piloto."
                      : "Anti-cheat DEMO: 12 km/h max speed + server-side GPS check in live pilot."}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {[
                      { id: "sj1", name: "Downtown San Jose · Block A", pts: "420 pts" },
                      { id: "sj2", name: "Santana Row · Block B", pts: "380 pts" },
                      { id: "sj3", name: "Willow Glen · Block C", pts: "290 pts" },
                      { id: "sj4", name: "North San Jose · Block D", pts: "310 pts" },
                    ].map((b) => {
                      const owned = Boolean(conquered[b.id]);
                      return (
                        <div key={b.id} className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                          <div>
                            <p className="text-xs font-semibold text-white">{b.name}</p>
                            <p className="text-[11px] text-mute">{b.pts} · Liga San Jose DEMO</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setConquered((p) => ({ ...p, [b.id]: !p[b.id] }))}
                            className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                              owned ? "bg-[#c9a24b] text-black" : "border border-white/15 text-cream"
                            }`}
                          >
                            {owned ? (es ? "Conquistado" : "Claimed") : es ? "Caminar DEMO" : "Walk DEMO"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* 8. EVENTOS ITAKA (IRL Discovery / RSVP DEMO) */}
          {active === "events" && (
            <div className="flex flex-col gap-2.5">
              {[
                { id: "ev1", title: "Itaka Founders & Operators IRL", place: "San Jose · Thu 19:00 (DEMO)" },
                { id: "ev2", title: "Content & AI Studio Night", place: "San Francisco · Sat 17:00 (DEMO)" },
                { id: "ev3", title: "Liga Itaka Walk-to-Conquer", place: "Santana Row · Sun 09:00 (DEMO)" },
              ].map((ev) => {
                const going = Boolean(rsvps[ev.id]);
                return (
                  <div key={ev.id} className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                    <div>
                      <p className="text-sm font-semibold text-white">{ev.title}</p>
                      <p className="text-xs text-mute">{ev.place}</p>
                    </div>
                    <button
                      type="button"
                      aria-pressed={going}
                      onClick={() => {
                        setRsvps((p) => ({ ...p, [ev.id]: !p[ev.id] }));
                        show(going ? (es ? "RSVP DEMO cancelado." : "DEMO RSVP cancelled.") : es ? "RSVP DEMO confirmado (local)." : "DEMO RSVP confirmed (local).");
                      }}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold ${
                        going ? "bg-[#c9a24b] text-black" : "border border-white/15 text-white hover:border-white/35"
                      }`}
                    >
                      {going ? (es ? "Asisto ✓" : "Going ✓") : "RSVP DEMO"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
