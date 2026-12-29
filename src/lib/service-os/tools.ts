import {
  ARK_MARKETS,
  arkApiReady,
  getAccessToken,
  getDemoGhlSlots,
  getDemoNearbyProviders,
  getDemoProviderServices,
  getGhlFreeSlots,
  getNearbyProviders,
  listGhlCalendars,
  searchServices,
  type ArkMarket,
  type MarketId,
  type ProviderService,
  type ServiceCategory,
} from "@/lib/ark-api";
import type { ContentDraft, DataSourceMode, ExecutionItem, ToolInvocation, ToolPermission, WorkflowKind } from "./types";

export type ToolContext = {
  locale: "es" | "en";
  market: ArkMarket;
  signal?: AbortSignal;
};

export type ToolRunResult<T> = {
  data: T;
  invocation: ToolInvocation;
  source: DataSourceMode;
};

function nowIso() {
  return new Date().toISOString();
}

function makeInvocation(
  toolId: string,
  permission: ToolPermission,
  readOnly: boolean,
  status: "ok" | "error",
  startedAt: number,
  source: DataSourceMode,
  summary: string,
): ToolInvocation {
  return {
    id: `${toolId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    toolId,
    permission,
    readOnly,
    status,
    durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
    source,
    summary,
    ranAt: nowIso(),
  };
}

export function resolveMarket(marketId: MarketId): ArkMarket {
  return ARK_MARKETS.find((m) => m.id === marketId) ?? ARK_MARKETS[1];
}

const MARKET_KEYWORDS: Record<MarketId, string[]> = {
  miami: ["miami", "brickell", "wynwood", "coral gables", "miami beach", "coconut grove", "design district", "305"],
  "bay-area": ["bay area", "san jose", "palo alto", "silicon valley", "cupertino", "mountain view"],
  "san-francisco": ["san francisco", "soma", "mission", "marina", "embarcadero", "sf"],
  nyc: ["new york", "nyc", "manhattan", "brooklyn", "soho", "midtown"],
  boston: ["boston", "back bay", "cambridge", "seaport"],
  "washington-dc": ["washington", "washington dc", "d.c.", "georgetown", "dupont"],
  chicago: ["chicago", "river north", "west loop", "fulton"],
  austin: ["austin", "downtown austin", "south congress", "domain"],
  "los-angeles": ["los angeles", "beverly hills", "santa monica", "west hollywood", "hollywood"],
};

const MARKET_PRIMARY_CITIES: Record<MarketId, string[]> = {
  miami: ["miami", "brickell", "wynwood", "coral gables", "miami beach", "coconut grove"],
  "bay-area": ["bay area", "san jose", "palo alto", "silicon valley", "cupertino", "mountain view"],
  "san-francisco": ["san francisco", "sf"],
  nyc: ["new york city", "new york", "nyc", "manhattan", "brooklyn"],
  boston: ["boston", "cambridge"],
  "washington-dc": ["washington dc", "washington d.c.", "washington", "d.c."],
  chicago: ["chicago"],
  austin: ["austin"],
  "los-angeles": ["los angeles", "beverly hills", "santa monica", "west hollywood", "hollywood"],
};

const MARKET_UPPER_CODES: Partial<Record<MarketId, string[]>> = {
  "washington-dc": ["DC"],
  "los-angeles": ["LA"],
};

function matchesWord(haystack: string, phrase: string, caseSensitive = false): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, caseSensitive ? "" : "i").test(haystack);
}

export function serviceMatchesMarket(
  service: ProviderService,
  market: ArkMarket,
  nearbyProviderIds: ReadonlySet<string>,
): boolean {
  if (nearbyProviderIds.has(service.providerId)) return true;
  const raw = `${service.name} ${service.description ?? ""}`;
  const keys = MARKET_KEYWORDS[market.id] ?? [market.label.toLowerCase()];
  if (keys.some((k) => matchesWord(raw, k))) return true;
  const codes = MARKET_UPPER_CODES[market.id];
  return codes ? codes.some((code) => matchesWord(raw, code, true)) : false;
}

export function detectExplicitMarketFromText(text: string): MarketId | null {
  if (!text.trim()) return null;
  // Pass 1: explicit city/metro names always take precedence over neighborhoods or incidental words.
  for (const m of ARK_MARKETS) {
    const cities = MARKET_PRIMARY_CITIES[m.id] ?? [m.label.toLowerCase()];
    if (cities.some((c) => matchesWord(text, c))) return m.id;
  }
  // Pass 2: case-sensitive uppercase metro codes (DC, LA).
  for (const m of ARK_MARKETS) {
    const codes = MARKET_UPPER_CODES[m.id];
    if (codes?.some((code) => matchesWord(text, code, true))) return m.id;
  }
  return null;
}

export function detectMarketFromPrompt(prompt: string, fallback: MarketId): MarketId {
  return detectExplicitMarketFromText(prompt) ?? fallback;
}

export function selectMarketServices(
  services: ProviderService[],
  market: ArkMarket,
  nearbyProviderIds: ReadonlySet<string>,
): ProviderService[] {
  return services.filter((s) => serviceMatchesMarket(s, market, nearbyProviderIds));
}

// 1. Modular Tool: catalog.search (reuses ark-api searchServices)
export async function runCatalogSearchTool(
  ctx: ToolContext,
  params: { query?: string; categories?: ServiceCategory[] },
): Promise<ToolRunResult<ProviderService[]>> {
  const started = performance.now();
  const token = arkApiReady ? await getAccessToken() : null;
  if (!arkApiReady || !token) {
    const demo = getDemoProviderServices(ctx.locale).filter(
      (s) => s.active && (!params.categories?.length || params.categories.includes(s.category)),
    );
    return {
      data: demo,
      source: "demo",
      invocation: makeInvocation(
        "catalog.search",
        "catalog:read",
        true,
        "ok",
        started,
        "demo",
        ctx.locale === "es" ? `${demo.length} servicios del catálogo demo` : `${demo.length} demo catalog services`,
      ),
    };
  }

  try {
    const allItems: ProviderService[] = [];
    const pageSize = 50;
    for (let page = 0; page < 5; page += 1) {
      const res = await searchServices({ q: params.query, limit: pageSize, offset: page * pageSize }, ctx.signal);
      allItems.push(...res.items);
      if (res.items.length < pageSize) break;
    }
    const filtered = params.categories?.length
      ? allItems.filter((s) => params.categories!.includes(s.category))
      : allItems;
    return {
      data: filtered,
      source: "live",
      invocation: makeInvocation(
        "catalog.search",
        "catalog:read",
        true,
        "ok",
        started,
        "live",
        ctx.locale === "es" ? `${filtered.length} servicios activos en ark305-api` : `${filtered.length} active services from ark305-api`,
      ),
    };
  } catch {
    return {
      data: [],
      source: "live",
      invocation: makeInvocation(
        "catalog.search",
        "catalog:read",
        true,
        "error",
        started,
        "live",
        ctx.locale === "es" ? "Error consultando /services" : "Error querying /services",
      ),
    };
  }
}

// 2. Modular Tool: availability.check (reuses GHL calendars + free-slots)
export async function runAvailabilityTool(
  ctx: ToolContext,
  providerId?: string,
): Promise<ToolRunResult<{ nextSlots: string[] }>> {
  const started = performance.now();
  const token = arkApiReady ? await getAccessToken() : null;
  if (!arkApiReady || !token) {
    const demoSlots = getDemoGhlSlots();
    const flat = Object.entries(demoSlots).flatMap(([day, times]) => times.map((t) => `${day} · ${t}`));
    return {
      data: { nextSlots: flat.slice(0, 6) },
      source: "demo",
      invocation: makeInvocation(
        "availability.check",
        "availability:read",
        true,
        "ok",
        started,
        "demo",
        ctx.locale === "es" ? `${flat.length} horarios demo generados` : `${flat.length} dynamic demo slots`,
      ),
    };
  }

  if (!providerId) {
    return {
      data: { nextSlots: [] },
      source: "live",
      invocation: makeInvocation(
        "availability.check",
        "availability:read",
        true,
        "ok",
        started,
        "live",
        ctx.locale === "es"
          ? "Sin proveedor local asignado para verificar calendario GHL"
          : "No local provider matched for GHL calendar check",
      ),
    };
  }

  try {
    const cals = await listGhlCalendars(providerId, ctx.signal);
    const first = cals.items[0];
    if (!first) {
      return {
        data: { nextSlots: [] },
        source: "live",
        invocation: makeInvocation(
          "availability.check",
          "availability:read",
          true,
          "ok",
          started,
          "live",
          ctx.locale === "es" ? "Sin calendarios GHL conectados" : "No connected GHL calendars",
        ),
      };
    }
    const start = new Date();
    const end = new Date(start.getTime() + 5 * 86_400_000);
    const avail = await getGhlFreeSlots(
      first.id,
      { startDate: start.toISOString(), endDate: end.toISOString(), providerId },
      ctx.signal,
    );
    const flat = Object.entries(avail.slots ?? {}).flatMap(([day, times]) => times.map((t) => `${day} · ${t}`));
    return {
      data: { nextSlots: flat.slice(0, 6) },
      source: "live",
      invocation: makeInvocation(
        "availability.check",
        "availability:read",
        true,
        "ok",
        started,
        "live",
        ctx.locale === "es" ? `${flat.length} horarios GHL verificados` : `${flat.length} verified GHL slots`,
      ),
    };
  } catch {
    return {
      data: { nextSlots: [] },
      source: "live",
      invocation: makeInvocation(
        "availability.check",
        "availability:read",
        true,
        "error",
        started,
        "live",
        ctx.locale === "es" ? "Error consultando calendarios GHL" : "Error querying GHL calendars",
      ),
    };
  }
}

// 3. Modular Tool: marketplace.nearby (reuses /tracking/nearby)
export async function runNearbyCapacityTool(
  ctx: ToolContext,
): Promise<ToolRunResult<{ activeCount: number; names: string[]; providerIds: string[] }>> {
  const started = performance.now();
  const token = arkApiReady ? await getAccessToken() : null;
  if (!arkApiReady || !token) {
    const demo = getDemoNearbyProviders(ctx.locale, ctx.market.id);
    return {
      data: {
        activeCount: demo.length,
        names: demo.map((p) => p.label),
        providerIds: demo.map((p) => p.providerId),
      },
      source: "demo",
      invocation: makeInvocation(
        "marketplace.nearby",
        "tracking:read",
        true,
        "ok",
        started,
        "demo",
        ctx.locale === "es"
          ? `${demo.length} proveedores activos en ${ctx.market.label}`
          : `${demo.length} active providers in ${ctx.market.label}`,
      ),
    };
  }

  try {
    const res = await getNearbyProviders(
      { latitude: ctx.market.latitude, longitude: ctx.market.longitude, radiusKm: 15 },
      ctx.signal,
    );
    return {
      data: {
        activeCount: res.items.length,
        names: res.items.map(() => (ctx.locale === "es" ? "Proveedor del catálogo" : "Catalog provider")),
        providerIds: res.items.map((p) => p.providerId),
      },
      source: "live",
      invocation: makeInvocation(
        "marketplace.nearby",
        "tracking:read",
        true,
        "ok",
        started,
        "live",
        ctx.locale === "es"
          ? `${res.items.length} proveedores cercanos (15 km)`
          : `${res.items.length} nearby providers (15 km)`,
      ),
    };
  } catch {
    return {
      data: { activeCount: 0, names: [], providerIds: [] },
      source: "live",
      invocation: makeInvocation(
        "marketplace.nearby",
        "tracking:read",
        true,
        "error",
        started,
        "live",
        ctx.locale === "es" ? "Error consultando /tracking/nearby" : "Error querying /tracking/nearby",
      ),
    };
  }
}

// 4. Modular Tool: bundles.compose (builds multi-service execution plan or commercial bundle)
export function runComposeExecutionItemsTool(
  ctx: ToolContext,
  workflow: WorkflowKind,
  marketServices: ProviderService[],
  slotsByProvider: Record<string, string[]>,
  fallbackDemoSlots: string[],
  source: DataSourceMode,
): ToolRunResult<ExecutionItem[]> {
  const started = performance.now();
  const es = ctx.locale === "es";
  const unverifiedLiveSlot = es
    ? "Horario por confirmar con proveedor (sin hueco GHL)"
    : "Time to be confirmed with provider (no verified GHL slot)";
  const slotForService = (svc: ProviderService | undefined, demoIndex: number, demoFallback: string) => {
    if (svc) {
      const verified = slotsByProvider[svc.providerId];
      if (verified && verified.length > 0) return verified[0];
    }
    if (source === "live") return unverifiedLiveSlot;
    return fallbackDemoSlots[demoIndex] ?? demoFallback;
  };

  let items: ExecutionItem[] = [];
  // CTO Blocker fix: in live mode, NEVER invent hardcoded providers or prices.
  // Only compose items from real ark305-api catalog services matched to this market.
  if (source === "live") {
    const isCommercialService = (s: ProviderService) =>
      s.category === "content" ||
      /\b(web|website|crm|gohighlevel|ghl|ads?|campaigns?|campañas?|marketing|audiovisual|video|reels?|seo|funnel|growth)\b/i.test(
        `${s.name} ${s.description ?? ""}`,
      );
    const picked =
      workflow === "personal_day"
        ? (["transport", "content", "dining"] as const)
            .map((cat) => marketServices.find((s) => s.category === cat))
            .filter((s): s is ProviderService => Boolean(s))
        : workflow === "content_strategy"
          ? marketServices.filter((s) => s.category === "content").slice(0, 2)
          : marketServices.filter(isCommercialService).slice(0, 4);

    items = picked.map((svc, idx) => ({
      id: `live-${idx + 1}-${svc.id}`,
      serviceId: svc.id,
      name: svc.name,
      providerName: es ? "Proveedor del catálogo" : "Catalog provider",
      category: svc.category,
      marketLabel: ctx.market.label,
      deliverable: svc.description ?? (es ? "Servicio activo del catálogo" : "Active catalog service"),
      owner: es ? "Proveedor del catálogo" : "Catalog provider",
      slot: slotForService(svc, idx, unverifiedLiveSlot),
      costCents: svc.priceCents,
      included: true,
    }));

    return {
      data: items,
      source: "live",
      invocation: makeInvocation(
        "bundles.compose",
        "bundles:quote",
        true,
        items.length > 0 ? "ok" : "error",
        started,
        "live",
        items.length > 0
          ? es
            ? `${items.length} servicios reales del catálogo en ${ctx.market.label}`
            : `${items.length} live catalog services in ${ctx.market.label}`
          : es
            ? `Sin servicios activos en ${ctx.market.label} (no se inventan precios ni proveedores)`
            : `No active live services in ${ctx.market.label} (no hardcoded prices or providers invented)`,
      ),
    };
  }

  if (workflow === "personal_day") {
    const pick = (cat: ServiceCategory) => marketServices.find((s) => s.category === cat);
    const transport = pick("transport");
    const dining = pick("dining");
    const content = pick("content");
    items = [
      {
        id: "day-1",
        serviceId: transport?.id ?? "svc-transport",
        name: transport?.name ?? (es ? `SUV ejecutiva puerta a puerta · ${ctx.market.label}` : `Executive SUV transfer · ${ctx.market.label}`),
        providerName: "ARK Black Car",
        category: "transport",
        marketLabel: ctx.market.label,
        deliverable: es ? "Traslados coordinados toda la jornada" : "Coordinated door-to-door transfers",
        owner: es ? "Chofer demo (SIN CONFIRMAR)" : "Demo chauffeur (UNCONFIRMED)",
        slot: slotForService(transport, 0, "10:00"),
        costCents: transport?.priceCents ?? 21000,
        included: true,
      },
      {
        id: "day-2",
        serviceId: content?.id ?? "svc-content",
        name: content?.name ?? (es ? `Sesión editorial + reels · ${ctx.market.label}` : `Editorial shoot + reels · ${ctx.market.label}`),
        providerName: "Lente Studio",
        category: "content",
        marketLabel: ctx.market.label,
        deliverable: es ? "15 fotos + 2 reels entregados en 24h" : "15 photos + 2 reels delivered in 24h",
        owner: es ? "Productor audiovisual" : "Audiovisual producer",
        slot: slotForService(content, 1, "13:30"),
        costCents: content?.priceCents ?? 32000,
        included: true,
      },
      {
        id: "day-3",
        serviceId: dining?.id ?? "svc-dining",
        name: dining?.name ?? (es ? `Chef privado · cena de 4 tiempos · ${ctx.market.label}` : `Private chef · 4-course dinner · ${ctx.market.label}`),
        providerName: "Chef Adrián",
        category: "dining",
        marketLabel: ctx.market.label,
        deliverable: es ? "Menú de temporada, compras y limpieza" : "Seasonal menu, groceries & cleanup",
        owner: es ? "Chef privado demo (SIN CONFIRMAR)" : "Demo private chef (UNCONFIRMED)",
        slot: slotForService(dining, 2, "19:30"),
        costCents: dining?.priceCents ?? 48000,
        included: true,
      },
    ];
  } else if (workflow === "commercial_bundle") {
    const content = marketServices.find((s) => s.category === "content");
    items = [
      {
        id: "bundle-1",
        serviceId: "bundle-web",
        name: es ? "Landing page de conversión + agenda" : "Conversion landing page + booking",
        providerName: "ARK Web Studio",
        category: "other",
        marketLabel: ctx.market.label,
        deliverable: es ? "Sitio en Next.js + formulario conectado" : "Next.js site + connected lead form",
        owner: es ? "Equipo Web / UX" : "Web / UX squad",
        slot: es ? "Semana 1" : "Week 1",
        costCents: 140000,
        included: true,
      },
      {
        id: "bundle-2",
        serviceId: "bundle-ghl",
        name: es ? "CRM GoHighLevel + pipeline + seguimiento" : "GoHighLevel CRM + pipeline + follow-up",
        providerName: "ARK RevOps",
        category: "other",
        marketLabel: ctx.market.label,
        deliverable: es ? "Sub-cuenta GHL, calendarios y automatización SMS/WhatsApp" : "GHL sub-account, calendars & SMS/WhatsApp automation",
        owner: es ? "Especialista GHL" : "GHL specialist",
        slot: es ? "Semana 1" : "Week 1",
        costCents: 85000,
        included: true,
      },
      {
        id: "bundle-3",
        serviceId: "bundle-av",
        name: es ? `Producción audiovisual (6 piezas) · ${ctx.market.label}` : `Audiovisual production (6 assets) · ${ctx.market.label}`,
        providerName: "Lente Studio",
        category: "content",
        marketLabel: ctx.market.label,
        deliverable: es ? "3 videos verticales + 3 anuncios editados" : "3 vertical videos + 3 edited ad creatives",
        owner: es ? "Productor local demo (SIN CONFIRMAR)" : "Demo local producer (UNCONFIRMED)",
        slot: slotForService(content, 0, es ? "Semana 2" : "Week 2"),
        costCents: 110000,
        included: true,
      },
      {
        id: "bundle-4",
        serviceId: "bundle-ads",
        name: es ? "Campañas pagas + reporte semanal" : "Paid acquisition campaigns + weekly report",
        providerName: "ARK Growth",
        category: "other",
        marketLabel: ctx.market.label,
        deliverable: es ? "Lanzamiento Meta/Google + optimización CPL" : "Meta/Google launch + CPL optimization",
        owner: es ? "Media buyer" : "Media buyer",
        slot: es ? "Semana 2–4" : "Weeks 2–4",
        costCents: 95000,
        included: true,
      },
    ];
  } else {
    // content_strategy also offers optional production execution
    const content = marketServices.find((s) => s.category === "content");
    items = [
      {
        id: "content-exec-1",
        serviceId: content?.id ?? "svc-content-sprint",
        name: es ? `Sprint de grabación local · ${ctx.market.label}` : `Local shoot sprint · ${ctx.market.label}`,
        providerName: "Lente Studio",
        category: "content",
        marketLabel: ctx.market.label,
        deliverable: es ? "Grabación 2h + edición lista para publicar" : "2h shoot + publish-ready edits",
        owner: es ? "Creador local" : "Local creator",
        slot: slotForService(content, 0, "11:00"),
        costCents: content?.priceCents ?? 32000,
        included: true,
      },
    ];
  }

  return {
    data: items,
    source,
    invocation: makeInvocation(
      "bundles.compose",
      "bundles:quote",
      true,
      "ok",
      started,
      source,
      es ? `${items.length} componentes presupuestados` : `${items.length} components quoted`,
    ),
  };
}

// 5. Modular Tool: content.plan (drafts editable social pieces & collaborations)
export function runContentStrategyTool(
  ctx: ToolContext,
  prompt: string,
  slots: string[],
): ToolRunResult<ContentDraft[]> {
  const started = performance.now();
  const es = ctx.locale === "es";
  const topic = prompt.trim().slice(0, 60) || (es ? "crecimiento en servicios" : "service growth");
  const drafts: ContentDraft[] = [
    {
      id: "draft-1",
      channel: "Instagram Reels",
      format: es ? "Reel 35s · Antes / Después" : "35s Reel · Before / After",
      hook: es
        ? `Cómo coordinamos ${topic} en ${ctx.market.label} sin perder horas en WhatsApp`
        : `How we coordinate ${topic} in ${ctx.market.label} without losing hours in DMs`,
      caption: es
        ? `De la idea a la ejecución verificada en un solo flujo en ${ctx.market.label}. Escribe "PLAN" si quieres ver el desglose.`
        : `From intent to verified execution in one workflow in ${ctx.market.label}. Comment "PLAN" for the breakdown.`,
      collabSuggestion: es ? `Co-creación con @lente.studio (${ctx.market.label})` : `Co-creation with @lente.studio (${ctx.market.label})`,
      scheduledSlot: slots[0] ?? (es ? "Mañana · 11:00" : "Tomorrow · 11:00"),
      status: "draft",
    },
    {
      id: "draft-2",
      channel: "LinkedIn",
      format: es ? "Post de caso + desglose de ROI" : "Case-study post + ROI breakdown",
      hook: es
        ? `Por qué los bundles de servicios superan a contratar 4 proveedores sueltos`
        : `Why coordinated service bundles outperform hiring 4 disconnected vendors`,
      caption: es
        ? `Un solo objetivo, responsables claros, disponibilidad verificada y control en tiempo real. Así operamos en ${ctx.market.label}.`
        : `One goal, clear owners, verified availability, and live verification. How we operate in ${ctx.market.label}.`,
      collabSuggestion: es ? "Etiquetar a 2 socios B2B de la red ARK" : "Tag 2 B2B partners from the ARK network",
      scheduledSlot: slots[1] ?? (es ? "Pasado mañana · 09:30" : "In 2 days · 09:30"),
      status: "draft",
    },
    {
      id: "draft-3",
      channel: "Carousel / Shorts",
      format: es ? "Carrusel 5 láminas · Checklist" : "5-slide Carousel · Checklist",
      hook: es
        ? `Checklist de 5 pasos para lanzar tu oferta en ${ctx.market.label} esta semana`
        : `5-step checklist to launch your offer in ${ctx.market.label} this week`,
      caption: es
        ? `Guarda este checklist y revisa los horarios libres con proveedores verificados en ARK305.`
        : `Save this checklist and check verified provider slots directly on ARK305.`,
      collabSuggestion: es ? "Cross-post con creador de comunidad ARK" : "Cross-post with an ARK community creator",
      scheduledSlot: slots[2] ?? (es ? "En 3 días · 16:00" : "In 3 days · 16:00"),
      status: "draft",
    },
  ];

  return {
    data: drafts,
    source: "demo",
    invocation: makeInvocation(
      "content.plan",
      "content:draft",
      true,
      "ok",
      started,
      "demo",
      es ? `${drafts.length} piezas editables preparadas` : `${drafts.length} editable drafts prepared`,
    ),
  };
}
