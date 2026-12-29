import type { Locale } from "@/lib/locale";
import type { WorkflowKind } from "./types";

export type AiRouteId = "cheap_text" | "strong_reasoning" | "gpu_media" | "code_agent";

export type AiRouteSpec = {
  id: AiRouteId;
  label: string;
  tier: string;
  estimatedCostLabel: string;
  estimatedLatency: string;
  description: string;
  tools: string[];
};

export type AiRouteDecision = {
  prompt: string;
  explicitWorkflow?: WorkflowKind;
  route: AiRouteSpec;
  reason: string;
  manualOverride?: boolean;
};

export function getAiRoutes(locale: Locale): AiRouteSpec[] {
  const es = locale === "es";
  return [
    {
      id: "cheap_text",
      label: es ? "Texto rápido" : "Fast text",
      tier: es ? "Modelo económico · Texto" : "Cheap model · Text",
      estimatedCostLabel: es ? "DEMO est. $0.002" : "DEMO est. $0.002",
      estimatedLatency: "~0.8s",
      description: es
        ? "Respuestas rápidas, resúmenes, borradores cortos y seguimiento de inbox."
        : "Quick replies, summaries, short drafts, and inbox follow-ups.",
      tools: es ? ["Clasificador de intención", "Borrador de respuesta"] : ["Intent classifier", "Reply drafter"],
    },
    {
      id: "strong_reasoning",
      label: es ? "Razonamiento" : "Reasoning",
      tier: es ? "Modelo fuerte · Planificación" : "Strong model · Reasoning",
      estimatedCostLabel: es ? "DEMO est. $0.025" : "DEMO est. $0.025",
      estimatedLatency: "~2.1s",
      description: es
        ? "Planes multi-proveedor, bundles comerciales, márgenes y coordinación de agenda."
        : "Multi-provider plans, commercial bundles, margins, and schedule coordination.",
      tools: es
        ? ["Catálogo de servicios", "Disponibilidad GHL", "Calculadora de bundle"]
        : ["Service catalog", "GHL availability", "Bundle calculator"],
    },
    {
      id: "gpu_media",
      label: es ? "GPU Video / Voz" : "GPU Video / Voice",
      tier: es ? "GPU · Video, audio y contenido" : "GPU · Video, voice & media",
      estimatedCostLabel: es ? "DEMO est. $0.180" : "DEMO est. $0.180",
      estimatedLatency: "~4.5s",
      description: es
        ? "Reels, producción audiovisual, transcripción de voz y piezas visuales."
        : "Reels, audiovisual production, voice processing, and visual assets.",
      tools: es
        ? ["Planificador de contenido", "Pipeline audiovisual", "Calendario de publicación"]
        : ["Content planner", "Audiovisual pipeline", "Publishing schedule"],
    },
    {
      id: "code_agent",
      label: es ? "Agente de código" : "Code agent",
      tier: es ? "Agente · Web, CRM y automatizaciones" : "Agent · Web, CRM & automations",
      estimatedCostLabel: es ? "DEMO est. $0.060" : "DEMO est. $0.060",
      estimatedLatency: "~3.2s",
      description: es
        ? "Landing pages, webhooks de HighLevel, integraciones y flujos técnicos."
        : "Landing pages, HighLevel webhooks, integrations, and technical workflows.",
      tools: es
        ? ["Generador web", "Conector HighLevel", "Verificador de flujo"]
        : ["Web builder", "HighLevel connector", "Workflow verifier"],
    },
  ];
}

export function classifyTaskRoute(
  prompt: string,
  locale: Locale,
  explicitWorkflow?: WorkflowKind,
): AiRouteDecision {
  const es = locale === "es";
  const routes = getAiRoutes(locale);
  const byId = Object.fromEntries(routes.map((r) => [r.id, r])) as Record<AiRouteId, AiRouteSpec>;
  const q = prompt.toLowerCase();

  if (explicitWorkflow === "content_strategy") {
    return {
      prompt,
      explicitWorkflow,
      route: byId.gpu_media,
      reason: es
        ? "Detectado flujo de contenido audiovisual y piezas editables."
        : "Detected audiovisual content workflow and editable drafts.",
    };
  }

  if (explicitWorkflow === "commercial_bundle" || explicitWorkflow === "personal_day") {
    return {
      prompt,
      explicitWorkflow,
      route: byId.strong_reasoning,
      reason: es
        ? "Requiere coordinar múltiples proveedores, disponibilidad y cotización."
        : "Requires multi-provider coordination, availability checks, and quote math.",
    };
  }

  if (/\b(web|website|landing|webhook|api|code|código|codigo|automation|automatiz|deploy|crm\s+integration|nextjs|supabase|sql|typescript|python)\b/i.test(q)) {
    return {
      prompt,
      explicitWorkflow,
      route: byId.code_agent,
      reason: es
        ? "Detectada tarea técnica de web, integración o automatización."
        : "Detected technical web, integration, or automation request.",
    };
  }

  // Service booking, provider quotes, and on-site photography/filming ALWAYS route to
  // service planning (strong_reasoning) — never to AI video/voice generation (gpu_media).
  const isScriptOrCopyOnly =
    /\b(write|draft|script|scripts|caption|captions|hook|hooks|copy|escribe|redacta|guion|guiones)\b/i.test(q) &&
    !/\b(hire|book|quote|shoot|film|filmar|grabar|contratar|cotizar|reservar|photography|photo|photos|photographer|fotografía|fotógrafo|sesión|chef|dinner|cena|suv|yacht|yate|driver|chofer|chauffeur|hotel|airport|flight|cleaning|remodel|bundle|paquete)\b/i.test(
      q,
    );

  if (
    !isScriptOrCopyOnly &&
    /\b(bundle|paquete|organiza|organize|chef|dinner|cena|suv|car|auto|hotel|airport|aeropuerto|pickup|recogida|transfer|ride|flight|vuelo|driver|chofer|chauffeur|transport|transporte|crm|campaign|campaña|campana|margin|margen|quote|cotiz|proposal|propuesta|day|día|dia|hire|book|contratar|reservar|agendar|photography|photographer|photoshoot|photo|photos|fotografía|fotógrafo|fotografo|foto|fotos|sesión|sesion|shoot|videographer|videógrafo|film|filmar|grabar)\b/i.test(
      q,
    )
  ) {
    return {
      prompt,
      explicitWorkflow,
      route: byId.strong_reasoning,
      reason: es
        ? "Planificación de servicio, coordinación de proveedores y cotización editable."
        : "Service planning, provider coordination, and editable quote.",
    };
  }

  if (/\b(reel|reels|script|scripts|guion|guiones|video|audio|voz|voice|carrusel|carousel|content|contenido|linkedin|instagram)\b/i.test(q)) {
    return {
      prompt,
      explicitWorkflow,
      route: byId.gpu_media,
      reason: es
        ? "Detectada generación de guiones, voz o estrategia de contenido."
        : "Detected script writing, voice, or content generation task.",
    };
  }

  return {
    prompt,
    explicitWorkflow,
    route: byId.cheap_text,
    reason: es
      ? "Consulta directa resuelta con el modelo de texto más rápido y económico."
      : "Direct request best handled by the fastest low-cost text model.",
  };
}
