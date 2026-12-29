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

  if (/\b(bundle|paquete|organiza|organize|chef|dinner|cena|suv|car|auto|hotel|airport|aeropuerto|pickup|recogida|transfer|ride|flight|vuelo|driver|chofer|chauffeur|transport|transporte|crm|campaign|campaña|campana|margin|margen|quote|cotiz|proposal|propuesta|day|día|dia)\b/i.test(q)) {
    return {
      prompt,
      explicitWorkflow,
      route: byId.strong_reasoning,
      reason: es
        ? "Tarea multi-paso con planificación, proveedores y estimación."
        : "Multi-step task requiring planning, providers, and estimation.",
    };
  }

  if (/\b(reel|reels|video|audio|voz|voice|shoot|film|filmar|grabar|clip|clips|videographer|videógrafo|sesión|sesion|foto|photo|audiovisual|carrusel|carousel|content|contenido|linkedin|instagram)\b/i.test(q)) {
    return {
      prompt,
      explicitWorkflow,
      route: byId.gpu_media,
      reason: es
        ? "Detectada producción de video, voz o estrategia de contenido."
        : "Detected video, voice, or content production task.",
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
