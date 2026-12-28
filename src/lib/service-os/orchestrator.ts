import type { MarketId } from "@/lib/ark-api";
import {
  detectMarketFromPrompt,
  resolveMarket,
  runAvailabilityTool,
  runCatalogSearchTool,
  runComposeExecutionItemsTool,
  runContentStrategyTool,
  runNearbyCapacityTool,
  selectMarketServices,
} from "./tools";
import type { ServiceOsProposal, WorkflowKind } from "./types";

export function detectWorkflow(prompt: string, explicit?: WorkflowKind): WorkflowKind {
  if (explicit) return explicit;
  const norm = prompt.toLowerCase();
  const isPersonalDay =
    /\b(mi d[ií]a|my day|organiza.*d[ií]a|organize.*day|itinerar|transporte|transport|chef privado|private chef|cena|dinner|yate|yacht)\b/.test(
      norm,
    );
  const isContentStrategy =
    /\b(estrategia de contenido|content strategy|reels?|linkedin|carrusel|carousel|publicaci[oó]n|publicaciones|social media|redes sociales|instagram|shorts|campa[ñn]a editorial)\b/.test(
      norm,
    );
  const isCommercialBundle =
    /\b(paquete|bundle|clientes|leads|website|web|crm|ghl|comercial|empresa|business|ventas|agency|agencia)\b/.test(norm);

  if (isPersonalDay && !isContentStrategy) return "personal_day";
  if (isCommercialBundle && !isContentStrategy) return "commercial_bundle";
  if (isContentStrategy || /\b(contenido|content|posts?|creator|creador)\b/.test(norm)) return "content_strategy";
  return "personal_day";
}

function buildPlanSteps(workflow: WorkflowKind, locale: "es" | "en", marketLabel: string): string[] {
  const es = locale === "es";
  if (workflow === "personal_day") {
    return es
      ? [
          `Interpretar horario y preferencias para tu día en ${marketLabel}`,
          "Consultar servicios activos y proveedores cercanos disponibles",
          "Verificar ventanas libres en calendarios GHL",
          "Presentar plan editable y esperar tu aprobación antes de solicitar reservas",
        ]
      : [
          `Interpret schedule and preferences for your day in ${marketLabel}`,
          "Query active catalog services and nearby available providers",
          "Check open time windows in GHL calendars",
          "Present editable plan and wait for your approval before creating requests",
        ];
  }
  if (workflow === "commercial_bundle") {
    return es
      ? [
          `Descomponer el objetivo comercial en entregables ejecutables (${marketLabel})`,
          "Seleccionar capacidades: Website, CRM GoHighLevel, Audiovisual y Campañas",
          "Calcular costo base, margen editable, responsables y cronograma",
          "Esperar tu aprobación antes de emitir la propuesta comercial",
        ]
      : [
          `Decompose commercial goal into executable deliverables (${marketLabel})`,
          "Select capabilities: Website, GoHighLevel CRM, Audiovisual, and Campaigns",
          "Calculate base cost, editable margin, owners, and timeline",
          "Wait for your approval before issuing the commercial proposal",
        ];
  }
  return es
    ? [
        `Definir ángulo editorial y canales clave para ${marketLabel}`,
        "Preparar 3 piezas editables (hook, copy, formato) y colaboraciones",
        "Cruzar horarios de grabación con creadores disponibles",
        "Esperar tu revisión y aprobación por pieza antes de programar",
      ]
    : [
        `Define editorial angle and priority channels for ${marketLabel}`,
        "Draft 3 editable pieces (hook, caption, format) and creator collabs",
        "Match shoot windows with available local creators",
        "Wait for your per-piece review and approval before scheduling",
      ];
}

export async function runOrchestration(input: {
  prompt: string;
  workflow?: WorkflowKind;
  marketId: MarketId;
  locale: "es" | "en";
  marginPct: number;
  signal?: AbortSignal;
}): Promise<ServiceOsProposal> {
  const started = performance.now();
  const resolvedMarketId = detectMarketFromPrompt(input.prompt, input.marketId);
  const market = resolveMarket(resolvedMarketId);
  const workflow = detectWorkflow(input.prompt, input.workflow);
  const ctx = { locale: input.locale, market, signal: input.signal };
  const now = new Date().toISOString();

  // Stage 2 & 3: Plan + parallel read-only modular tool calls
  const [catalogRes, nearbyRes] = await Promise.all([
    runCatalogSearchTool(ctx, {}),
    runNearbyCapacityTool(ctx),
  ]);

  const nearbyProviderIds = new Set(nearbyRes.data.providerIds);
  const marketServices = selectMarketServices(catalogRes.data, market, nearbyProviderIds);

  // Query each distinct selected provider's own GHL calendar (never assign provider A's slots to provider B).
  const targetCategories =
    workflow === "personal_day" ? (["transport", "content", "dining"] as const) : (["content"] as const);
  const distinctProviderIds = Array.from(
    new Set(
      targetCategories
        .map((cat) => marketServices.find((s) => s.category === cat)?.providerId)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const availResults =
    distinctProviderIds.length > 0
      ? await Promise.all(
          distinctProviderIds.map(async (providerId) => ({
            providerId,
            res: await runAvailabilityTool(ctx, providerId),
          })),
        )
      : [{ providerId: "", res: await runAvailabilityTool(ctx, undefined) }];

  const slotsByProvider: Record<string, string[]> = {};
  for (const entry of availResults) {
    if (entry.providerId) {
      slotsByProvider[entry.providerId] = entry.res.data.nextSlots;
    }
  }
  const fallbackDemoSlots = availResults.flatMap((e) => e.res.data.nextSlots);

  const source =
    catalogRes.source === "live" || nearbyRes.source === "live" || availResults.some((e) => e.res.source === "live")
      ? "live"
      : "demo";

  const itemsRes = runComposeExecutionItemsTool(
    ctx,
    workflow,
    marketServices,
    slotsByProvider,
    fallbackDemoSlots,
    source,
  );
  const toolTrace = [
    catalogRes.invocation,
    nearbyRes.invocation,
    ...availResults.map((e) => e.res.invocation),
    itemsRes.invocation,
  ];

  const contentDrafts =
    workflow === "content_strategy"
      ? (() => {
          const contentRes = runContentStrategyTool(ctx, input.prompt, fallbackDemoSlots);
          toolTrace.push(contentRes.invocation);
          return contentRes.data;
        })()
      : [];

  const firstProposalMs = Math.max(1, Math.round(performance.now() - started));
  // Transparent low-overhead flow cost estimate (modular tool calls + planning).
  const estimatedCostUsd = Number((0.004 + toolTrace.length * 0.0012).toFixed(4));
  const es = input.locale === "es";

  const hadErrors = toolTrace.some((t) => t.status === "error");
  const liveUnmatched = source === "live" && itemsRes.data.length === 0 && contentDrafts.length === 0;
  const isBlocked = (hadErrors && catalogRes.data.length === 0) || liveUnmatched;

  return {
    id: `op-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    workflow,
    prompt: input.prompt.trim(),
    marketId: market.id,
    marketLabel: market.label,
    locale: input.locale,
    mode: source,
    stage: isBlocked ? "tools" : "approval",
    status: isBlocked ? "blocked" : "awaiting_approval",
    planSteps: buildPlanSteps(workflow, input.locale, market.label),
    toolTrace,
    items: itemsRes.data,
    marginPct: workflow === "commercial_bundle" ? input.marginPct : 0,
    contentDrafts,
    firstProposalMs,
    estimatedCostUsd,
    createdAt: now,
    updatedAt: now,
    verificationNote: liveUnmatched
      ? es
        ? `No hay proveedores activos en vivo para ${market.label}. No se inventaron precios ni proveedores.`
        : `No active live providers matched in ${market.label}. No hardcoded providers or prices were invented.`
      : null,
    audit: [
      {
        at: now,
        stage: "intent",
        actor: "user",
        message: input.prompt.trim(),
      },
      {
        at: now,
        stage: "plan",
        actor: "ark_ai",
        message: es
          ? `Plan de ${buildPlanSteps(workflow, input.locale, market.label).length} pasos generado para ${market.label}`
          : `${buildPlanSteps(workflow, input.locale, market.label).length}-step plan generated for ${market.label}`,
      },
      {
        at: now,
        stage: "tools",
        actor: "tool",
        message: es
          ? `${toolTrace.length} herramientas ejecutadas en ${firstProposalMs} ms (${source === "live" ? "API en vivo" : "modo demo"})`
          : `${toolTrace.length} tools executed in ${firstProposalMs} ms (${source === "live" ? "live API" : "demo mode"})`,
      },
      {
        at: now,
        stage: "approval",
        actor: "ark_ai",
        message: es
          ? "Propuesta lista — esperando tu confirmación explícita antes de ejecutar."
          : "Proposal ready — awaiting your explicit confirmation before execution.",
      },
    ],
  };
}

export function hasApprovableWork(proposal: Pick<ServiceOsProposal, "items" | "contentDrafts">): boolean {
  const hasIncludedService = proposal.items.some((i) => i.included);
  const hasActiveDraft = proposal.contentDrafts.some((d) => d.status !== "rejected");
  return hasIncludedService || hasActiveDraft;
}

export function calculateProposalTotals(proposal: Pick<ServiceOsProposal, "items" | "marginPct" | "workflow">) {
  const included = proposal.items.filter((i) => i.included);
  const confirmedItems = included.filter((i) => i.pricingStatus !== "unconfirmed" && i.costCents > 0);
  const unconfirmedCount = included.length - confirmedItems.length;
  const baseCostCents = confirmedItems.reduce((sum, i) => sum + i.costCents, 0);
  const marginPct = proposal.workflow === "commercial_bundle" ? proposal.marginPct : 0;
  const marginCents = Math.round(baseCostCents * (marginPct / 100));
  const clientTotalCents = baseCostCents + marginCents;
  return {
    includedCount: included.length,
    unconfirmedCount,
    hasUnconfirmed: unconfirmedCount > 0,
    baseCostCents,
    marginCents,
    clientTotalCents,
  };
}

export function approveProposal(op: ServiceOsProposal): ServiceOsProposal {
  if (!hasApprovableWork(op)) return op;
  const now = new Date().toISOString();
  const es = op.locale === "es";
  // NEVER simulate a completed paid transaction or unbacked backend queue:
  // In demo/sandbox mode -> sandbox_approved (preview only, no real charge/booking).
  // In live mode (without backend dispatch endpoint yet) -> saved_locally (honest local approval record).
  const nextStatus = op.mode === "live" ? "saved_locally" : "sandbox_approved";
  const execMessage =
    op.mode === "live"
      ? es
        ? "Aprobación guardada localmente (pendiente de envío al endpoint de órdenes en ark305-api)"
        : "Approval saved locally (pending dispatch to ark305-api order endpoint)"
      : es
        ? "Ejecución simulada en sandbox demo (sin envío externo ni cobro)"
        : "Demo sandbox execution recorded (no external dispatch or charge)";
  const note =
    op.mode === "live"
      ? es
        ? "Guardado localmente. Pendiente de envío real al backend y confirmación de proveedores (sin cobro automático)."
        : "Saved locally. Pending real backend dispatch and provider confirmation (no automatic charge)."
      : es
        ? "Vista previa aprobada en sandbox (demo): no se envió ninguna reserva ni transacción real."
        : "Approved in sandbox preview (demo): no real booking or payment transaction was executed.";

  return {
    ...op,
    stage: "verification",
    status: nextStatus,
    updatedAt: now,
    verificationNote: note,
    audit: [
      ...op.audit,
      {
        at: now,
        stage: "approval",
        actor: "user",
        message: es ? "Aprobación explícita confirmada" : "Explicit approval confirmed",
      },
      {
        at: now,
        stage: "execution",
        actor: "ark_ai",
        message: execMessage,
      },
      {
        at: now,
        stage: "verification",
        actor: "ark_ai",
        message: note,
      },
    ],
  };
}

export function cancelProposal(op: ServiceOsProposal): ServiceOsProposal {
  const now = new Date().toISOString();
  const es = op.locale === "es";
  return {
    ...op,
    status: "cancelled",
    updatedAt: now,
    verificationNote: es ? "Operación cancelada por el usuario. No se ejecutó ninguna acción externa." : "Operation cancelled by user. No external action was executed.",
    audit: [
      ...op.audit,
      {
        at: now,
        stage: op.stage,
        actor: "user",
        message: es ? "Operación cancelada" : "Operation cancelled",
      },
    ],
  };
}
