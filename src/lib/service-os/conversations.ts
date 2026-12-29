import type { MarketId } from "@/lib/ark-api";
import type { Locale } from "@/lib/locale";
import { detectExplicitMarketFromText, resolveMarket } from "./tools";
import type {
  ArkConversation,
  ArkIntent,
  ContentDraft,
  ExecutionItem,
  PostContext,
  ServiceOsProposal,
} from "./types";

const CONVS_KEY_PREFIX = "ark305.service_os.conversations.v1";
const ACTIVE_CONV_KEY_PREFIX = "ark305.service_os.active_conv.v1";
const PENDING_POST_KEY_PREFIX = "ark305.service_os.pending_post.v1";
const MAX_CONVS = 30;

function scopeKey(prefix: string, scope?: string | null): string {
  const safe = scope && scope.trim().length > 0 ? scope.trim() : "guest";
  return `${prefix}:${safe}`;
}

export const INTENT_META: Record<
  ArkIntent,
  {
    label: Record<Locale, string>;
    short: Record<Locale, string>;
    hint: Record<Locale, string>;
  }
> = {
  hire_service: {
    label: { es: "Contratar servicios", en: "Hire services" },
    short: { es: "Servicios", en: "Hire" },
    hint: {
      es: "Arma una cotización editable con proveedor, entregables y precios confirmados o SIN CONFIRMAR.",
      en: "Builds an editable quote with provider, deliverables, and confirmed or UNCONFIRMED pricing.",
    },
  },
  generate_content: {
    label: { es: "Generar contenido", en: "Generate content" },
    short: { es: "Contenido", en: "Content" },
    hint: {
      es: "Crea borradores editables (Reels, hooks, captions) aprobables pieza por pieza.",
      en: "Creates editable drafts (Reels, hooks, captions) approvable piece by piece.",
    },
  },
  analyze_info: {
    label: { es: "Analizar información", en: "Analyze info" },
    short: { es: "Analizar", en: "Analyze" },
    hint: {
      es: "Responde preguntas y analiza el contexto autorizado sin forzar una cotización.",
      en: "Answers questions and analyzes authorized context without forcing a quote.",
    },
  },
  business_task: {
    label: { es: "Tarea de negocio", en: "Business task" },
    short: { es: "Negocio", en: "Business" },
    hint: {
      es: "Organiza flujos de CRM, seguimiento, facturas, equipo o reventa con pasos claros.",
      en: "Organizes CRM, follow-ups, invoicing, team ops, or resale steps cleanly.",
    },
  },
};

export const ALL_INTENTS: readonly ArkIntent[] = [
  "hire_service",
  "generate_content",
  "analyze_info",
  "business_task",
] as const;

export function detectArkIntent(prompt: string, context?: PostContext): ArkIntent {
  const q = prompt.trim().toLowerCase();
  if (!q) return "analyze_info";

  // Explicit service-hiring / production / quote signals take priority (e.g., "photography and three reels")
  const hasFilmRequestVerb = /(?:^|(?:please|to|can you|could you)\s+)film\b/i.test(q);
  const hasServiceHireVerb =
    hasFilmRequestVerb ||
    /\b(hire|book|quote|request|need|want|schedule|shoot|produce|session|photographer|photography|videographer|chef|suv|yacht|driver|cleaning|remodel|bundle|package|contratar|cotizar|cotización|necesito|quiero|agendar|reservar|grabar|filmar|producir|fotografía|fotografo|foto|fotos|sesión|paquete)\b/i.test(
      q,
    );
  const hasExplicitBookingVerb =
    hasFilmRequestVerb ||
    /\b(hire|book|quote|request|need|want|schedule|contratar|cotizar|cotización|necesito|quiero|agendar|reservar)\b/i.test(
      q,
    );
  const hasPhysicalOrProductionDeliverable =
    hasFilmRequestVerb ||
    /\b(photography|photo|photos|photographer|videographer|videógrafo|shoot|drone|tour|staging|suv|yacht|chef|dinner|hotel|airport|flight|cleaning|remodel|fotografía|fotos|sesión|dron|recorrido|yate|cena|limpieza)\b/i.test(
      q,
    );

  // Explicit analysis / informational question signals
  const hasAnalysisSignal =
    /\b(tell me about|what is|what's|how much|analyze|analyse|explain|compare|summarize|worth it|details|who is|where is|cuéntame|qué es|qué incluye|analiza|explica|compara|resumen|vale la pena|detalles|dónde está|quién es)\b/i.test(
      q,
    );

  // Explicit business operations / CRM signals
  const hasBusinessSignal =
    /\b(crm|highlevel|pipeline|follow-?up|lead|leads|invoice|invoices|accounting|sop|workflow|automate|automation|resell|margin|onboarding|payroll|seguimiento|factura|facturas|contabilidad|automatizar|revender|margen)\b/i.test(
      q,
    );

  // Explicit content-generation signals (copy, scripts, hooks, strategy)
  const hasContentGenSignal =
    /\b(write|draft|script|scripts|caption|captions|hook|hooks|content strategy|editorial|calendar|post ideas|linkedin|carousel|copy|escribe|redacta|guion|guiones|estrategia de contenido|publicaciones|carrusel|reels?)\b/i.test(
      q,
    );

  // Short acknowledgments / gratitude (e.g. "Thanks for the quote") stay conversational
  const isGratitudeOrAck =
    /^(thanks|thank you|thx|gracias|muchas gracias|ok|okay|got it|perfect|perfecto|listo|genial|sounds good|great)\b/i.test(
      q,
    ) &&
    !/\b(hire|book|need|want|schedule|film|shoot|contratar|necesito|quiero|agendar|reservar|filmar|grabar|write|draft|script|escribe|redacta)\b/i.test(
      q,
    );

  // Explicit script/copy-writing requests without physical booking/shoot signals stay generate_content
  const isExplicitScriptOrCopyRequest =
    /\b(write|draft|script|scripts|caption|captions|hook|hooks|copy|escribe|redacta|guion|guiones)\b/i.test(
      q,
    ) &&
    !hasFilmRequestVerb &&
    !/\b(hire|book|quote|shoot|filmar|grabar|contratar|cotizar|reservar|photography|photo|photos|drone|tour|staging|suv|yacht|chef|dinner|hotel|airport|flight|cleaning|remodel|fotografía|fotos|sesión|dron|recorrido|yate|cena|limpieza)\b/i.test(
      q,
    );

  // Greetings & ordinary conversational prompts never force a service transaction
  const isGreetingOrCasual =
    /^(hi|hey|hello|hola|buenas|buenos días|buenas tardes|buenas noches|qué tal|como estas|cómo estás|thanks|gracias|ok|okay|listo|perfecto)\b/i.test(
      q,
    ) &&
    !hasPhysicalOrProductionDeliverable &&
    !hasServiceHireVerb &&
    !hasExplicitBookingVerb &&
    !hasContentGenSignal &&
    !hasBusinessSignal;

  if (isGratitudeOrAck || isGreetingOrCasual) return "analyze_info";
  if (hasAnalysisSignal && !hasExplicitBookingVerb) return "analyze_info";
  if (isExplicitScriptOrCopyRequest) return "generate_content";
  if (hasServiceHireVerb && hasPhysicalOrProductionDeliverable) return "hire_service";
  if (hasBusinessSignal && !hasPhysicalOrProductionDeliverable) return "business_task";
  if (hasContentGenSignal && !hasPhysicalOrProductionDeliverable) return "generate_content";
  if (
    hasFilmRequestVerb ||
    (hasServiceHireVerb &&
      /\b(hire|book|quote|contratar|cotizar|cotización|reservar|bundle|package|paquete|photographer|videographer|chef|suv|yacht|driver|cleaning|remodel)\b/i.test(
        q,
      ))
  ) {
    return "hire_service";
  }
  if (q.endsWith("?") || context) {
    return "analyze_info";
  }
  return "analyze_info";
}

export function buildConversationalReply(
  prompt: string,
  intent: ArkIntent,
  context: PostContext | undefined,
  locale: Locale,
): string {
  const es = locale === "es";

  if (intent === "analyze_info") {
    const q = prompt.trim().toLowerCase();
    if (context) {
      const priceText = context.priceLabel
        ? context.priceLabel
        : es
          ? "sin precio confirmado en el post (SIN CONFIRMAR)"
          : "no confirmed service price in the post (UNCONFIRMED)";
      const locText = context.location
        ? context.location
        : es
          ? "ubicación no especificada"
          : "location not specified";

      const asksPrice = /\b(price|cost|how much|budget|fee|rate|precio|cuesta|costo|cuánto|presupuesto|tarifa)\b/i.test(q);
      const asksLocation = /\b(where|location|neighborhood|area|city|address|dónde|ubicación|zona|ciudad|dirección)\b/i.test(q);
      const asksAuthor = /\b(who|author|agent|provider|contact|phone|email|quién|autor|agente|proveedor|contacto|teléfono)\b/i.test(q);

      if (asksPrice) {
        return es
          ? `Precio visible en el post de @${context.authorHandle}: ${priceText}. Las tarifas de servicios adicionales (como fotografía, Reels o producción) no figuran en el post y figuran como SIN CONFIRMAR hasta solicitar cotización.`
          : `Visible pricing in @${context.authorHandle}'s post: ${priceText}. Additional service fees (such as photography, Reels, or production) are not listed in the post and remain UNCONFIRMED until quoted.`;
      }
      if (asksLocation) {
        return es
          ? `Según el post de @${context.authorHandle}: "${context.caption}" (zona del perfil: ${locText}). No se muestran direcciones privadas ni datos fuera de la publicación.`
          : `From @${context.authorHandle}'s post: "${context.caption}" (profile area: ${locText}). Private addresses and off-post details are not exposed.`;
      }
      if (asksAuthor) {
        return es
          ? `Publicado por ${context.authorName} (@${context.authorHandle}) en ${locText}. Solo muestro datos autorizados del post; el contacto directo o envío externo requiere tu aprobación previa.`
          : `Posted by ${context.authorName} (@${context.authorHandle}) in ${locText}. Only authorized public post details are shown; direct outreach requires your approval first.`;
      }
      return es
        ? `Respuesta sobre "${prompt.slice(0, 90)}" para el post de ${context.authorName} (@${context.authorHandle}) en ${locText}:\n• Detalles autorizados: "${context.caption}"\n• Precio visible: ${priceText}.\n• Nada se ha cotizado ni reservado todavía. Si deseas contratar servicios o redactar guiones, indícamelo y armaré el borrador editable.`
        : `Regarding "${prompt.slice(0, 90)}" on ${context.authorName}'s (@${context.authorHandle}) post in ${locText}:\n• Authorized details: "${context.caption}"\n• Visible pricing: ${priceText}.\n• Nothing has been quoted or booked yet. If you'd like to request services or draft scripts, just tell me and I'll prepare an editable draft.`;
    }

    const asksPrice = /\b(price|cost|how much|budget|precio|cuesta|costo|cuánto)\b/i.test(q);
    const mentionsMiami = /\b(miami|brickell|wynwood|coral gables|miami beach|305)\b/i.test(q);
    if (asksPrice) {
      return es
        ? `Sin un servicio específico confirmado${mentionsMiami ? " en Miami" : ""}, los precios figuran como SIN CONFIRMAR. Indica el servicio y detalles para armar un borrador editable sin compromiso.`
        : `Without a confirmed service scope${mentionsMiami ? " in Miami" : ""}, vendor pricing remains UNCONFIRMED. Share what you need and I can prepare an editable draft with zero commitment.`;
    }
    if (/^(hi|hey|hello|hola|buenas|buenos días|buenas tardes|buenas noches|qué tal|como estas|cómo estás)\b/i.test(q)) {
      return es
        ? "Hola — soy ARK AI (Demo · no en vivo). Pregúntame lo que necesites: analizar un post del Feed, redactar guiones, organizar una tarea o cotizar un servicio en Miami u otra ciudad. Nada se envía ni se cobra sin tu aprobación."
        : "Hi — I'm ARK AI (Demo · not live). Ask me anything: break down a Feed post, draft scripts, plan a business task, or scope a service in Miami or another city. Nothing is sent or booked without your approval.";
    }
    if (mentionsMiami) {
      return es
        ? `Entendido en Miami sobre "${prompt.slice(0, 90)}". En esta demo respondo sin forzar cotizaciones ni inventar disponibilidad en vivo. Si quieres que prepare un borrador editable para Miami (con precios desconocidos marcados SIN CONFIRMAR), dime qué entregables necesitas o cambia la intención a "Contratar servicios".`
        : `Got it for Miami regarding "${prompt.slice(0, 90)}". In this demo I answer directly without forcing quotes or inventing live availability. If you want an editable Miami draft (with unknown pricing labeled UNCONFIRMED), tell me the deliverables or switch intent to "Hire services".`;
    }
    return es
      ? `Sobre "${prompt.slice(0, 100)}": puedo ayudarte a analizarlo, preparar ideas/guiones o estructurar un borrador sin forzar una cotización. Si quieres cotizar proveedores, dime los entregables y la ciudad, o cambia la intención a "Contratar servicios".`
      : `Regarding "${prompt.slice(0, 100)}": I can break this down, draft ideas/scripts, or structure a plan without forcing a quote. If you'd like vendor quotes, share the deliverables and city, or switch intent to "Hire services".`;
  }

  if (intent === "business_task") {
    const ctxLine = context
      ? es
        ? ` Contexto vinculado: @${context.authorHandle}${context.location ? ` (${context.location})` : ""}.`
        : ` Linked context: @${context.authorHandle}${context.location ? ` (${context.location})` : ""}.`
      : "";
    return es
      ? `Detecté una tarea de negocio.${ctxLine} Plan sugerido (sin ejecutar nada externo):\n1. Registrar contacto/oportunidad y responsable interno.\n2. Definir entregable, fecha límite y seguimiento en CRM/Inbox.\n3. Pedir tu aprobación explícita antes de enviar mensajes o cobrar.\nSi necesitas cotizar proveedores externos para esta tarea, cambia la intención a "Contratar servicios".`
      : `Detected a business task.${ctxLine} Suggested workflow (no external action taken):\n1. Log the lead/opportunity and assign an internal owner.\n2. Set deliverables, due date, and CRM/Inbox follow-up.\n3. Require explicit approval before sending messages or invoicing.\nIf you need external vendors quoted for this task, switch the intent chip to "Hire services".`;
  }

  return es
    ? "Armé un borrador editable abajo. Todo precio desconocido queda marcado explícitamente como SIN CONFIRMAR, y nada se envía ni se reserva sin tu aprobación."
    : "I prepared an editable draft below. Any unknown pricing is explicitly labeled UNCONFIRMED, and nothing is sent or booked without your approval.";
}

const NON_CITY_WORDS = new Set([
  "english",
  "spanish",
  "español",
  "espanol",
  "linkedin",
  "instagram",
  "facebook",
  "tiktok",
  "youtube",
  "whatsapp",
  "google",
  "ark",
  "demo",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
  "my",
  "our",
  "the",
  "this",
  "that",
  "a",
  "an",
]);

function extractUncatalogedCity(text: string): string | null {
  const regex =
    /\b(?:in|en)\s+([A-ZÁÉÍÓÚÑ][a-zA-Záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-zA-Záéíóúñ]+)?(?:,\s*[A-Z]{2})?)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const candidate = match[1].trim();
    const firstWord = candidate.split(/[\s,]/)[0].toLowerCase();
    if (!NON_CITY_WORDS.has(firstWord)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Resolves the effective marketId and display marketLabel for a conversation turn.
 * Priority: explicit location in current prompt > active quote market > explicit
 * location in prior user messages > linked Feed post location > user default market.
 * Ensures displayed city and quote marketId always agree.
 */
export function resolveConversationMarket(input: {
  prompt: string;
  priorUserText?: string;
  activeProposalMarketId?: MarketId;
  activeProposalMarketLabel?: string;
  postContext?: PostContext;
  fallbackMarketId: MarketId;
}): { marketId: MarketId; marketLabel: string; overriddenByExplicitLocation: boolean } {
  const {
    prompt,
    priorUserText,
    activeProposalMarketId,
    activeProposalMarketLabel,
    postContext,
    fallbackMarketId,
  } = input;
  const contextMarketId = postContext?.location
    ? detectExplicitMarketFromText(postContext.location)
    : null;

  const explicitPromptMarket = detectExplicitMarketFromText(prompt);
  if (explicitPromptMarket) {
    return {
      marketId: explicitPromptMarket,
      marketLabel: resolveMarket(explicitPromptMarket).label,
      overriddenByExplicitLocation: Boolean(
        postContext?.location && contextMarketId !== explicitPromptMarket,
      ),
    };
  }

  const uncatalogedPromptCity = extractUncatalogedCity(prompt);
  if (uncatalogedPromptCity) {
    return {
      marketId: fallbackMarketId,
      marketLabel: uncatalogedPromptCity,
      overriddenByExplicitLocation: Boolean(
        postContext?.location &&
          postContext.location.toLowerCase() !== uncatalogedPromptCity.toLowerCase(),
      ),
    };
  }

  if (activeProposalMarketId) {
    return {
      marketId: activeProposalMarketId,
      marketLabel: activeProposalMarketLabel || resolveMarket(activeProposalMarketId).label,
      overriddenByExplicitLocation: Boolean(
        postContext?.location && contextMarketId !== activeProposalMarketId,
      ),
    };
  }

  const explicitPriorMarket = detectExplicitMarketFromText(priorUserText ?? "");
  if (explicitPriorMarket) {
    return {
      marketId: explicitPriorMarket,
      marketLabel: resolveMarket(explicitPriorMarket).label,
      overriddenByExplicitLocation: Boolean(
        postContext?.location && contextMarketId !== explicitPriorMarket,
      ),
    };
  }

  const uncatalogedPriorCity = extractUncatalogedCity(priorUserText ?? "");
  if (uncatalogedPriorCity) {
    return {
      marketId: fallbackMarketId,
      marketLabel: uncatalogedPriorCity,
      overriddenByExplicitLocation: Boolean(
        postContext?.location &&
          postContext.location.toLowerCase() !== uncatalogedPriorCity.toLowerCase(),
      ),
    };
  }

  if (postContext?.location) {
    const resolvedId = contextMarketId ?? fallbackMarketId;
    return {
      marketId: resolvedId,
      marketLabel: contextMarketId ? resolveMarket(contextMarketId).label : postContext.location,
      overriddenByExplicitLocation: false,
    };
  }

  return {
    marketId: fallbackMarketId,
    marketLabel: resolveMarket(fallbackMarketId).label,
    overriddenByExplicitLocation: false,
  };
}

/**
 * Builds an honest, editable quote for contextual service/content requests
 * (e.g., "photography and three reels" on a real estate listing) where unknown
 * prices are explicitly labeled UNCONFIRMED rather than invented.
 */
export function buildContextualQuoteProposal(input: {
  prompt: string;
  intent: ArkIntent;
  context?: PostContext;
  priorContextText?: string;
  locale: Locale;
  marketId: MarketId;
  marketLabel: string;
  mode: "demo";
  conversationId: string;
  marginPct: number;
}): ServiceOsProposal {
  const { prompt, intent, context, priorContextText, locale, marketId, marketLabel, conversationId, marginPct } =
    input;
  // Local contextual quotes have no backend evidence for that exact quote/provider,
  // so they must never be labeled Live.
  const mode = "demo" as const;
  const es = locale === "es";
  const now = new Date().toISOString();
  const q = prompt.toLowerCase();
  const area = marketLabel || context?.location || "Miami";

  const items: ExecutionItem[] = [];
  const wantsPhoto = /\b(photo|photos|photography|photographer|shoot|fotografía|foto|fotos|sesión)\b/i.test(q);
  const numWords = "one|two|three|four|five|six|seven|eight|nine|ten|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez";
  const reelCountMatch = q.match(new RegExp(`\\b(\\d+|${numWords})\\s+(reels?|videos?|clips?)\\b`, "i"));
  const scriptCountMatch = q.match(
    new RegExp(
      `\\b(\\d+|${numWords})\\s+(?:reel\\s+|linkedin\\s+)?(scripts?|hooks?|guiones?|posts?|publicaciones?|carousels?|carruseles?)\\b`,
      "i",
    ),
  );
  const countMap: Record<string, number> = {
    one: 1,
    uno: 1,
    two: 2,
    dos: 2,
    three: 3,
    tres: 3,
    four: 4,
    cuatro: 4,
    five: 5,
    cinco: 5,
    six: 6,
    seis: 6,
    seven: 7,
    siete: 7,
    eight: 8,
    ocho: 8,
    nine: 9,
    nueve: 9,
    ten: 10,
    diez: 10,
  };
  const parseCount = (token?: string) => {
    if (!token) return 3;
    const low = token.toLowerCase();
    return Math.max(1, countMap[low] ?? (Number.parseInt(low, 10) || 3));
  };
  const requestedCount = parseCount(reelCountMatch?.[1]);
  const draftCount = Math.min(5, parseCount(scriptCountMatch?.[1] ?? reelCountMatch?.[1]));
  const wantsReels = Boolean(reelCountMatch) || /\b(reels?|video|videos|videographer)\b/i.test(q);
  const isScriptOnly = intent === "generate_content" && !wantsPhoto;

  if (wantsPhoto) {
    items.push({
      id: `item-photo-${Date.now()}`,
      serviceId: "custom-photography",
      name: es
        ? `Fotografía profesional${context ? ` · @${context.authorHandle}` : ""}`
        : `Professional Photography${context ? ` · @${context.authorHandle}` : ""}`,
      providerName: es
        ? "Por asignar · fotógrafo local (SIN CONFIRMAR)"
        : "TBD · local photographer (UNCONFIRMED)",
      category: "content",
      marketLabel: area,
      deliverable: es
        ? "Sesión editorial completa + galería retocada en alta resolución"
        : "Full editorial shoot + retouched high-res gallery",
      owner: es ? "Productor ARK" : "ARK Producer",
      slot: es
        ? "Disponibilidad y entrega SIN CONFIRMAR"
        : "Availability & delivery UNCONFIRMED",
      costCents: 0,
      pricingStatus: "unconfirmed",
      included: true,
    });
  }

  if (wantsReels && !isScriptOnly) {
    items.push({
      id: `item-reels-${Date.now() + 1}`,
      serviceId: "custom-reels",
      name: es
        ? `Producción de ${requestedCount} Reels verticales`
        : `${requestedCount} Vertical Reels Production`,
      providerName: es
        ? "Por asignar · filmmaker + edición (SIN CONFIRMAR)"
        : "TBD · filmmaker & editor (UNCONFIRMED)",
      category: "content",
      marketLabel: area,
      deliverable: es
        ? `${requestedCount} Reels editados (9:16), hooks, subtítulos y entrega lista para publicar`
        : `${requestedCount} edited vertical Reels (9:16), hooks, captions, and publish-ready export`,
      owner: es ? "Equipo de video ARK" : "ARK Video Team",
      slot: es
        ? "Disponibilidad y entrega SIN CONFIRMAR"
        : "Availability & delivery UNCONFIRMED",
      costCents: 0,
      pricingStatus: "unconfirmed",
      included: true,
    });
  }

  if (items.length === 0 && !isScriptOnly) {
    items.push({
      id: `item-custom-${Date.now()}`,
      serviceId: "custom-request",
      name: es
        ? `Solicitud a medida${context ? ` · @${context.authorHandle}` : ""}`
        : `Custom Service Request${context ? ` · @${context.authorHandle}` : ""}`,
      providerName: es
        ? "Proveedor por asignar (SIN CONFIRMAR)"
        : "TBD · provider UNCONFIRMED",
      category: "other",
      marketLabel: area,
      deliverable: prompt.slice(0, 140),
      owner: es ? "Coordinador ARK" : "ARK Coordinator",
      slot: es
        ? "Disponibilidad y entrega SIN CONFIRMAR"
        : "Availability & delivery UNCONFIRMED",
      costCents: 0,
      pricingStatus: "unconfirmed",
      included: true,
    });
  }

  const propertyPattern =
    /\b(property|listing|real estate|condo|house|penthouse|villa|apartment|propiedad|inmueble|bienes raíces|departamento|casa)\b/i;
  const namesNewNonPropertySubject =
    /\b(for (?:my |a |our |the )?(?:business|bakery|restaurant|cafe|salon|gym|brand|agency|clinic|store|shop|startup|company|coaching|studio)|para (?:mi |un |nuestro )?(?:negocio|panadería|restaurante|café|salón|marca|agencia|clínica|tienda|empresa))\b/i.test(
      q,
    );
  const contextIsProperty = Boolean(
    context &&
      (propertyPattern.test(context.caption) ||
        propertyPattern.test(context.category ?? "")),
  );
  const isPropertyContext =
    contextIsProperty ||
    propertyPattern.test(q) ||
    (!namesNewNonPropertySubject && Boolean(priorContextText) && propertyPattern.test(priorContextText ?? ""));

  const draftTemplates: { format: string; hook: string; caption: string }[] = isPropertyContext
    ? [
        {
          format: es ? "Reel 1 · Hook de propiedad / resultado" : "Reel 1 · Property / outcome hook",
          hook: es
            ? `Lo que nadie te muestra de ${area} en 20 segundos`
            : `What most people miss in ${area} — 20s walkthrough`,
          caption: es
            ? `Recorrido guiado basado en @${context?.authorHandle ?? "ark305"}. Edita el copy antes de aprobar.`
            : `Guided walkthrough based on @${context?.authorHandle ?? "ark305"}. Edit copy before approving.`,
        },
        {
          format: es ? "Reel 2 · Detalles y valor clave" : "Reel 2 · Key details & value",
          hook: es
            ? "3 detalles que cambian el valor de esta oportunidad"
            : "3 details that define the value of this opportunity",
          caption: es
            ? "Enfoque directo a cliente: ubicación, diferenciadores y llamada a la acción clara."
            : "Client-first angle: location, differentiators, and clear CTA.",
        },
        {
          format: es ? "Reel 3 · Tour rápido + CTA directa" : "Reel 3 · Quick tour + direct CTA",
          hook: es
            ? `¿Vale la pena esto en ${area}? Mira los datos clave`
            : `Worth a closer look in ${area}? Here are the real highlights`,
          caption: es
            ? "Cierre directo para agendar visita o pedir disponibilidad con aprobación previa."
            : "Direct close to schedule a walkthrough or request details with explicit approval.",
        },
        {
          format: es ? "Reel 4 · Comparativa local" : "Reel 4 · Local comparison",
          hook: es
            ? `Cómo se compara esta opción frente al resto de ${area}`
            : `How this stands out across ${area}`,
          caption: es
            ? "Puntos objetivos sin inventar cifras no confirmadas."
            : "Objective highlights without inventing unconfirmed figures.",
        },
        {
          format: es ? "Reel 5 · Detrás de cámaras / prueba" : "Reel 5 · Behind the scenes / proof",
          hook: es
            ? "Paso a paso de lo que ocurre antes de cerrar"
            : "Behind the scenes before the deal closes",
          caption: es
            ? "Contenido de confianza listo para ajustar y aprobar pieza por pieza."
            : "Trust-building copy ready to edit and approve piece by piece.",
        },
      ]
    : [
        {
          format: es ? "Reel 1 · Problema → solución en 20s" : "Reel 1 · Problem → solution in 20s",
          hook: es
            ? "El error que le cuesta clientes a tu negocio cada semana (y cómo evitarlo)"
            : "The mistake costing your business clients every week (and how to fix it)",
          caption: es
            ? "Guion corto de alto impacto: abre con el problema, muestra tu solución en 3 pasos y cierra con CTA directa."
            : "Short high-impact script: open with the pain point, show your 3-step solution, and close with a direct CTA.",
        },
        {
          format: es ? "Reel 2 · Prueba de valor y diferenciador" : "Reel 2 · Value proof & differentiator",
          hook: es
            ? "3 razones por las que los clientes eligen tu servicio frente a la competencia"
            : "3 reasons clients choose your business over the competition",
          caption: es
            ? "Enfoque claro en resultados reales, diferenciadores y una invitación directa a escribir por DM."
            : "Clear focus on real outcomes, key differentiators, and a direct invitation to reach out.",
        },
        {
          format: es ? "Reel 3 · Detrás de cámaras + CTA" : "Reel 3 · Behind the scenes + CTA",
          hook: es
            ? "Así trabajamos un pedido real de principio a fin en menos de 30 segundos"
            : "How we deliver a real client project start to finish in under 30 seconds",
          caption: es
            ? "Muestra el proceso real de tu negocio para generar confianza y convertir seguidores en consultas."
            : "Show your real process to build trust and turn viewers into qualified inquiries.",
        },
        {
          format: es ? "Reel 4 · Pregunta frecuente de clientes" : "Reel 4 · Top client FAQ",
          hook: es
            ? "La pregunta que más nos hacen antes de contratar — respondida sin rodeos"
            : "The #1 question clients ask before hiring us — answered plainly",
          caption: es
            ? "Responde objeciones comunes de forma honesta y editable antes de publicar."
            : "Address common objections honestly; edit any line before approving.",
        },
        {
          format: es ? "Reel 5 · Historia de cliente / oferta" : "Reel 5 · Client story / offer",
          hook: es
            ? "Antes y después: qué cambia cuando optimizas este paso en tu negocio"
            : "Before & after: what changes when you streamline this step in your business",
          caption: es
            ? "Borrador listo para ajustar con tus propios datos verificados y aprobar pieza por pieza."
            : "Editable draft ready to customize with your verified details and approve piece by piece.",
        },
      ];

  const wantsLinkedIn = /\blinkedin\b/i.test(q) && !/\breels?\b/i.test(q);
  const wantsCarousel = /\b(carousel|carrusel)\b/i.test(q) && !/\breels?\b/i.test(q);
  const draftChannel: ContentDraft["channel"] = wantsLinkedIn
    ? "LinkedIn"
    : wantsCarousel
      ? "Carousel / Shorts"
      : "Instagram Reels";

  const linkedInTemplates: { format: string; hook: string; caption: string }[] = isPropertyContext
    ? [
        {
          format: es ? "LinkedIn 1 · Destacado de propiedad" : "LinkedIn 1 · Property highlight post",
          hook: es
            ? `Por qué esta propiedad en ${area} destaca frente al mercado actual`
            : `Why this ${area} listing stands out in today's market`,
          caption: es
            ? `Publicación editable de 3 párrafos sobre ${area}: ubicación, diferenciadores clave y CTA para solicitar ficha o visita.`
            : `Editable 3-paragraph post about ${area}: location, key differentiators, and a CTA to request details or a showing.`,
        },
        {
          format: es ? "LinkedIn 2 · Análisis de ubicación" : "LinkedIn 2 · Neighborhood insight",
          hook: es
            ? `3 puntos clave sobre la demanda inmobiliaria en ${area}`
            : `3 takeaways on buyer demand and value in ${area}`,
          caption: es
            ? "Copy profesional listo para ajustar con tus datos verificados antes de publicar."
            : "Professional post copy ready to customize with your verified numbers before publishing.",
        },
        {
          format: es ? "LinkedIn 3 · Detalles de la oportunidad" : "LinkedIn 3 · Listing walkthrough",
          hook: es
            ? `Lo que los compradores más preguntan sobre esta opción en ${area}`
            : `What buyers ask most about this ${area} opportunity`,
          caption: es
            ? "Resumen claro de atributos sin inventar cifras ni disponibilidad no confirmada."
            : "Clear summary of highlights without inventing unconfirmed figures or availability.",
        },
        {
          format: es ? "LinkedIn 4 · Comparativa local" : "LinkedIn 4 · Local market comparison",
          hook: es
            ? `Cómo evaluar una propiedad en ${area} antes de agendar recorrido`
            : `How to evaluate a ${area} property before scheduling a tour`,
          caption: es
            ? "Guía breve en formato post para generar comentarios y consultas calificadas."
            : "Short checklist-style LinkedIn post built to spark comments and qualified inquiries.",
        },
        {
          format: es ? "LinkedIn 5 · Invitación a recorrido" : "LinkedIn 5 · Private showing CTA",
          hook: es
            ? `Agenda un recorrido personalizado para conocer esta propiedad en ${area}`
            : `Request a private walkthrough of this ${area} listing`,
          caption: es
            ? "Cierre directo para recibir mensajes en LinkedIn y coordinar con aprobación previa."
            : "Direct LinkedIn CTA to collect inquiries and coordinate next steps with approval.",
        },
      ]
    : [
        {
          format: es ? "LinkedIn 1 · Post de autoridad" : "LinkedIn 1 · Thought-leadership post",
          hook: es
            ? "Lo que está cambiando la forma de ganar clientes esta semana"
            : "What is changing how service businesses win clients right now",
          caption: es
            ? "Publicación editable de 3 párrafos: contexto real, 3 aprendizajes accionables y pregunta abierta para comentarios."
            : "Editable 3-paragraph post: real context, 3 actionable takeaways, and an open question to drive comments.",
        },
        {
          format: es ? "LinkedIn 2 · Caso y proceso" : "LinkedIn 2 · Process breakdown",
          hook: es
            ? "Cómo pasamos de una consulta inicial a una propuesta clara sin fricción"
            : "How we turn an inbound inquiry into a clear proposal without friction",
          caption: es
            ? "Estructura de post lista para personalizar con tus cifras verificadas y aprobar antes de publicar."
            : "Post copy ready to customize with your verified numbers and approve before publishing.",
        },
        {
          format: es ? "LinkedIn 3 · Pregunta frecuente + CTA" : "LinkedIn 3 · Client FAQ + CTA",
          hook: es
            ? "La objeción que más escuchamos antes de contratar — respondida con transparencia"
            : "The #1 client question before hiring — answered plainly",
          caption: es
            ? "Copy conciso para LinkedIn con cierre directo a mensaje privado o llamada exploratoria."
            : "Concise LinkedIn post copy with a direct call to message or book an intro call.",
        },
        {
          format: es ? "LinkedIn 4 · Lección operativa" : "LinkedIn 4 · Operational lesson",
          hook: es
            ? "El ajuste simple que mejora el seguimiento comercial cada semana"
            : "One simple adjustment that improves client follow-up every week",
          caption: es
            ? "Borrador breve con pasos concretos y sin promesas infladas; editable antes de publicar."
            : "Short draft with concrete steps and no inflated claims; edit any line before approving.",
        },
        {
          format: es ? "LinkedIn 5 · Oferta clara + invitación" : "LinkedIn 5 · Clear offer + invite",
          hook: es
            ? "Si estás buscando resultados más predecibles este mes, empieza por aquí"
            : "If you want more predictable client results this month, start here",
          caption: es
            ? "Post de cierre directo para invitar a conversar por mensaje privado."
            : "Direct closing post inviting qualified readers to start a conversation via DM.",
        },
      ];

  const carouselTemplates: { format: string; hook: string; caption: string }[] = isPropertyContext
    ? [
        {
          format: es ? "Carrusel 1 · Portada de propiedad + 5 slides" : "Carousel 1 · Property cover + 5 slides",
          hook: es
            ? `Slide 1: Descubre esta propiedad en ${area} en 5 slides`
            : `Slide 1: Tour this ${area} listing in 5 slides`,
          caption: es
            ? "Estructura slide por slide (portada, ubicación, 3 atributos clave y CTA para agendar visita)."
            : "Slide-by-slide outline (cover, location, 3 key features, and closing CTA to request a showing).",
        },
        {
          format: es ? "Carrusel 2 · Ventajas de la zona" : "Carousel 2 · Neighborhood highlights",
          hook: es
            ? `Slide 1: Qué hace atractiva esta ubicación en ${area}`
            : `Slide 1: What makes this ${area} location stand out`,
          caption: es
            ? "6 slides editables enfocados en conectividad, estilo de vida y puntos de interés verificados."
            : "6 editable slides highlighting connectivity, lifestyle, and verified nearby points of interest.",
        },
        {
          format: es ? "Carrusel 3 · Checklist del comprador" : "Carousel 3 · Buyer checklist",
          hook: es
            ? `Slide 1: 5 cosas que revisar al visitar una propiedad en ${area}`
            : `Slide 1: 5 things to check when touring a ${area} property`,
          caption: es
            ? "Carrusel educativo diseñado para generar guardados y mensajes directos."
            : "Educational carousel designed to drive saves and qualified buyer DMs.",
        },
        {
          format: es ? "Carrusel 4 · Resumen de atributos" : "Carousel 4 · Feature breakdown",
          hook: es
            ? `Slide 1: Detalles que definen el valor de este inmueble en ${area}`
            : `Slide 1: Key details that define this ${area} property's value`,
          caption: es
            ? "Slides limpios y objetivos sin inventar precios ni disponibilidad."
            : "Clean, objective slides without inventing unconfirmed pricing or availability.",
        },
        {
          format: es ? "Carrusel 5 · Paso a paso para agendar" : "Carousel 5 · Next steps to tour",
          hook: es
            ? `Slide 1: Cómo solicitar información o visita para ${area}`
            : `Slide 1: How to request details or a private tour in ${area}`,
          caption: es
            ? "Cierre en 4 slides con llamado claro a escribir y aprobar cada paso."
            : "4-slide closing deck with a clear call to message and confirm next steps.",
        },
      ]
    : [
        {
          format: es ? "Carrusel 1 · Portada + 5 slides" : "Carousel 1 · Cover + 5 slides",
          hook: es
            ? "Slide 1: 5 pasos para mejorar tus resultados sin perder tiempo"
            : "Slide 1: 5 steps to improve results without wasting time",
          caption: es
            ? "Estructura slide por slide (portada, 3 puntos clave, prueba y slide final con CTA). Edita cada texto antes de aprobar."
            : "Slide-by-slide outline (cover, 3 key points, proof, and closing CTA slide). Edit any slide before approving.",
        },
        {
          format: es ? "Carrusel 2 · Comparativa visual" : "Carousel 2 · Visual breakdown",
          hook: es
            ? "Slide 1: Antes vs. después de ordenar tu proceso comercial"
            : "Slide 1: Before vs. after streamlining your client workflow",
          caption: es
            ? "Guía visual de 6 slides con titulares cortos y caption listo para guardar o compartir."
            : "6-slide visual guide with concise headlines and a save-worthy caption.",
        },
        {
          format: es ? "Carrusel 3 · Checklist accionable" : "Carousel 3 · Actionable checklist",
          hook: es
            ? "Slide 1: Checklist rápido antes de lanzar tu próxima campaña"
            : "Slide 1: Quick checklist before launching your next campaign",
          caption: es
            ? "Checklist editable en formato carrusel para generar guardados y consultas por DM."
            : "Editable checklist formatted for carousel slides to drive saves and DM inquiries.",
        },
        {
          format: es ? "Carrusel 4 · Preguntas frecuentes" : "Carousel 4 · Client FAQ deck",
          hook: es
            ? "Slide 1: 4 dudas comunes antes de contratar (y respuestas claras)"
            : "Slide 1: 4 common questions before hiring (and clear answers)",
          caption: es
            ? "Slides cortos que responden objeciones con transparencia y cierran con CTA."
            : "Short slides answering common objections transparently with a direct CTA.",
        },
        {
          format: es ? "Carrusel 5 · Proceso paso a paso" : "Carousel 5 · Step-by-step workflow",
          hook: es
            ? "Slide 1: Así entregamos un proyecto de inicio a fin"
            : "Slide 1: How we deliver a client project start to finish",
          caption: es
            ? "Recorrido visual en 5 slides listo para editar con tus detalles verificados."
            : "5-slide visual walkthrough ready to customize with your verified details.",
        },
      ];

  const activeTemplates = wantsLinkedIn
    ? linkedInTemplates
    : wantsCarousel
      ? carouselTemplates
      : draftTemplates;

  const contentDrafts: ContentDraft[] =
    intent === "generate_content" || wantsReels || Boolean(scriptCountMatch)
      ? Array.from({ length: draftCount }, (_, idx) => {
          const tpl = activeTemplates[idx % activeTemplates.length];
          return {
            id: `cd-${Date.now()}-${idx + 1}`,
            channel: draftChannel,
            format: tpl.format,
            hook: tpl.hook,
            caption: tpl.caption,
            collabSuggestion: context ? `@${context.authorHandle}` : "@ark305",
            scheduledSlot: es ? "Por confirmar" : "To confirm",
            status: "draft",
          };
        })
      : [];

  return {
    id: `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    workflow: intent === "generate_content" ? "content_strategy" : "commercial_bundle",
    intent,
    conversationId,
    postContext: context,
    prompt,
    marketId,
    marketLabel: area,
    locale,
    mode,
    stage: "approval",
    status: "awaiting_approval",
    backendConfirmed: false,
    planSteps: es
      ? [
          "Contexto autorizado verificado sin exponer datos privados.",
          "Líneas de cotización editables creadas con precios marcados SIN CONFIRMAR donde falta tarifa real.",
          "Pendiente de tu edición y aprobación explícita — nada se envía ni se reserva todavía.",
        ]
      : [
          "Authorized post context verified without exposing private data.",
          "Editable quote line items created with UNCONFIRMED labels wherever live pricing is unknown.",
          "Awaiting your edits and explicit approval — nothing is sent or booked yet.",
        ],
    toolTrace: [
      {
        id: `tool-ctx-${Date.now()}`,
        toolId: "context:read",
        permission: "catalog:read",
        readOnly: true,
        status: "ok",
        durationMs: 18,
        source: mode,
        summary: context
          ? `Authorized post context (@${context.authorHandle})`
          : "User conversation prompt",
        ranAt: now,
      },
      {
        id: `tool-quote-${Date.now() + 1}`,
        toolId: "bundles:quote",
        permission: "bundles:quote",
        readOnly: true,
        status: "ok",
        durationMs: 24,
        source: mode,
        summary: es
          ? `${items.length} ítems editables (precios SIN CONFIRMAR)`
          : `${items.length} editable items (UNCONFIRMED pricing)`,
        ranAt: now,
      },
    ],
    items,
    marginPct,
    contentDrafts,
    firstProposalMs: 42,
    estimatedCostUsd: 0.008,
    createdAt: now,
    updatedAt: now,
    verificationNote: null,
    audit: [
      {
        at: now,
        stage: "intent",
        actor: "ark_ai",
        message: es
          ? `Intención detectada: ${INTENT_META[intent].label.es}`
          : `Detected intent: ${INTENT_META[intent].label.en}`,
      },
      {
        at: now,
        stage: "approval",
        actor: "ark_ai",
        message: es
          ? "Borrador editable guardado localmente con precios SIN CONFIRMAR. Sin envío externo."
          : "Editable draft saved locally with UNCONFIRMED pricing. No external dispatch.",
      },
    ],
  };
}

export function createEmptyConversation(context?: PostContext, locale: Locale = "en"): ArkConversation {
  const now = new Date().toISOString();
  const title = context
    ? `@${context.authorHandle} · ${context.location || (locale === "es" ? "Post" : "Post")}`
    : locale === "es"
      ? "Nueva conversación"
      : "New conversation";
  return {
    id: `conv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    context,
    intent: "analyze_info",
    messages: [],
    draftText: "",
    createdAt: now,
    updatedAt: now,
  };
}

export function loadConversations(scope?: string | null): ArkConversation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(scopeKey(CONVS_KEY_PREFIX, scope));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ArkConversation[]) : [];
  } catch {
    return [];
  }
}

export function saveConversations(convs: ArkConversation[], scope?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      scopeKey(CONVS_KEY_PREFIX, scope),
      JSON.stringify(convs.slice(0, MAX_CONVS)),
    );
  } catch {
    // Ignore storage quota errors.
  }
}

export function upsertConversation(conv: ArkConversation, scope?: string | null): ArkConversation[] {
  const current = loadConversations(scope);
  const next = [conv, ...current.filter((c) => c.id !== conv.id)].slice(0, MAX_CONVS);
  saveConversations(next, scope);
  return next;
}

export function findConversation(id: string, scope?: string | null): ArkConversation | null {
  return loadConversations(scope).find((c) => c.id === id) ?? null;
}

export function findConversationByOperationId(opId: string, scope?: string | null): ArkConversation | null {
  return loadConversations(scope).find((c) => c.operationId === opId) ?? null;
}

export function loadActiveConversationId(scope?: string | null): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(scopeKey(ACTIVE_CONV_KEY_PREFIX, scope));
  } catch {
    return null;
  }
}

export function saveActiveConversationId(id: string, scope?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(scopeKey(ACTIVE_CONV_KEY_PREFIX, scope), id);
  } catch {
    // Ignore storage quota errors.
  }
}

export function savePendingPostContext(ctx: PostContext): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PENDING_POST_KEY_PREFIX, JSON.stringify(ctx));
  } catch {
    // Ignore sessionStorage errors.
  }
}

export function readPendingPostContext(postId: string): PostContext | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_POST_KEY_PREFIX);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PostContext;
    if (parsed && parsed.postId === postId) return parsed;
    return null;
  } catch {
    return null;
  }
}
