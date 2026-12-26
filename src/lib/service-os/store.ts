import type { PortalModuleId, PrototypeMetrics, ServiceOsProposal, UserMemoryPrefs, VerticalPackId, WorkspaceConfig } from "./types";

const OPS_KEY_PREFIX = "ark305.service_os.operations.v2";
const PREFS_KEY_PREFIX = "ark305.service_os.prefs.v2";
const WORKSPACE_KEY_PREFIX = "ark305.service_os.workspace.v1";
const MAX_OPS = 25;

function scopeKey(prefix: string, scope?: string | null): string {
  const safe = scope && scope.trim().length > 0 ? scope.trim() : "guest";
  return `${prefix}:${safe}`;
}

// Memory is OFF by default — explicit user opt-in required.
export const DEFAULT_PREFS: UserMemoryPrefs = {
  enabled: false,
  marketId: "san-francisco",
  defaultMarginPct: 22,
  recentIntents: [],
};

export const VERTICAL_DEFAULT_MODULES: Record<VerticalPackId, PortalModuleId[]> = {
  "personal-life": ["services", "activity", "social", "content"],
  "blue-collar": ["services", "activity", "provider", "business-ops", "accounting", "crm"],
  agriculture: ["services", "activity", "provider", "business-ops", "accounting"],
  "real-estate": ["services", "activity", "social", "content", "crm", "accounting"],
  restaurants: ["services", "activity", "provider", "business-ops", "content", "accounting"],
};

export const DEFAULT_WORKSPACE: WorkspaceConfig = {
  role: "client",
  vertical: "personal-life",
  enabledModules: VERTICAL_DEFAULT_MODULES["personal-life"],
};

export function loadOperations(scope?: string | null): ServiceOsProposal[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(scopeKey(OPS_KEY_PREFIX, scope));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Array<ServiceOsProposal & { status: string }>).map((item) =>
      item.status === "queued_live" ? { ...item, status: "saved_locally" } : (item as ServiceOsProposal),
    );
  } catch {
    return [];
  }
}

function trimOperations(ops: ServiceOsProposal[]): ServiceOsProposal[] {
  const pending = ops.filter((item) => item.status === "awaiting_approval");
  const decided = ops.filter((item) => item.status !== "awaiting_approval").slice(0, MAX_OPS);
  const keptIds = new Set([...pending, ...decided].map((item) => item.id));
  return ops.filter((item) => keptIds.has(item.id));
}

export function saveOperations(ops: ServiceOsProposal[], scope?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(scopeKey(OPS_KEY_PREFIX, scope), JSON.stringify(trimOperations(ops)));
  } catch {
    // Ignore storage quota errors in private browsing.
  }
}

export function findOperation(id: string, scope?: string | null): ServiceOsProposal | null {
  return loadOperations(scope).find((item) => item.id === id) ?? null;
}

export function upsertOperation(op: ServiceOsProposal, scope?: string | null): ServiceOsProposal[] {
  const current = loadOperations(scope);
  const existing = current.find((item) => item.id === op.id);
  // Never allow a stale awaiting_approval copy (e.g. from another tab) to overwrite a recorded decision.
  if (existing && existing.status !== "awaiting_approval" && (op.status === "awaiting_approval" || op.audit.length < existing.audit.length)) {
    return current;
  }
  const next = trimOperations([op, ...current.filter((item) => item.id !== op.id)]);
  saveOperations(next, scope);
  return next;
}

export function loadMemoryPrefs(scope?: string | null): UserMemoryPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(scopeKey(PREFS_KEY_PREFIX, scope));
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserMemoryPrefs>;
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : DEFAULT_PREFS.enabled,
      marketId: parsed.marketId ?? DEFAULT_PREFS.marketId,
      defaultMarginPct:
        typeof parsed.defaultMarginPct === "number" && parsed.defaultMarginPct >= 0 && parsed.defaultMarginPct <= 60
          ? parsed.defaultMarginPct
          : DEFAULT_PREFS.defaultMarginPct,
      recentIntents: Array.isArray(parsed.recentIntents) ? parsed.recentIntents.slice(0, 5) : [],
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveMemoryPrefs(prefs: UserMemoryPrefs, scope?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(scopeKey(PREFS_KEY_PREFIX, scope), JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors.
  }
}

export function loadWorkspaceConfig(scope?: string | null): WorkspaceConfig {
  if (typeof window === "undefined") return DEFAULT_WORKSPACE;
  try {
    const raw = window.localStorage.getItem(scopeKey(WORKSPACE_KEY_PREFIX, scope));
    if (!raw) return DEFAULT_WORKSPACE;
    const parsed = JSON.parse(raw) as Partial<WorkspaceConfig>;
    return {
      role: parsed.role === "owner" || parsed.role === "employee" || parsed.role === "client" ? parsed.role : DEFAULT_WORKSPACE.role,
      vertical:
        parsed.vertical && parsed.vertical in VERTICAL_DEFAULT_MODULES
          ? parsed.vertical
          : DEFAULT_WORKSPACE.vertical,
      enabledModules: Array.isArray(parsed.enabledModules) ? parsed.enabledModules : DEFAULT_WORKSPACE.enabledModules,
    };
  } catch {
    return DEFAULT_WORKSPACE;
  }
}

export function saveWorkspaceConfig(config: WorkspaceConfig, scope?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(scopeKey(WORKSPACE_KEY_PREFIX, scope), JSON.stringify(config));
  } catch {
    // Ignore storage quota errors.
  }
}

export function computeMetrics(ops: ServiceOsProposal[]): PrototypeMetrics {
  const proposalsGenerated = ops.length;
  const proposalsApproved = ops.filter(
    (o) => o.status === "sandbox_approved" || o.status === "saved_locally" || o.status === "verified",
  ).length;
  const proposalsCancelled = ops.filter((o) => o.status === "cancelled").length;
  const errorsCount = ops.reduce(
    (acc, o) => acc + o.toolTrace.filter((t) => t.status === "error").length + (o.status === "blocked" ? 1 : 0),
    0,
  );
  const avgFirstProposalMs =
    proposalsGenerated > 0 ? Math.round(ops.reduce((acc, o) => acc + o.firstProposalMs, 0) / proposalsGenerated) : 0;
  const totalEstimatedCostUsd = Number(ops.reduce((acc, o) => acc + o.estimatedCostUsd, 0).toFixed(4));
  // Only count tasks that reached true verification (never fake paid transactions).
  const verifiedTasks = ops.filter((o) => o.status === "verified").length;
  return {
    proposalsGenerated,
    proposalsApproved,
    proposalsCancelled,
    errorsCount,
    avgFirstProposalMs,
    totalEstimatedCostUsd,
    verifiedTasks,
  };
}
