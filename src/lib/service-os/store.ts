import type {
  PortalModuleId,
  PrototypeMetrics,
  ServiceOsProposal,
  UserMemoryPrefs,
  VerticalPackId,
  WorkspaceConfig,
  WorkspaceRole,
} from "./types";

const OPS_KEY_PREFIX = "ark305.service_os.operations.v2";
// Bumped to v3 so legacy v2 users who had memory enabled by default are reset to OFF until explicit opt-in.
const PREFS_KEY_PREFIX = "ark305.service_os.prefs.v3";
const LEGACY_PREFS_KEY_PREFIX = "ark305.service_os.prefs.v2";
const WORKSPACE_KEY_PREFIX = "ark305.service_os.workspace.v1";
const CHAT_DRAFT_KEY_PREFIX = "ark305.service_os.chat_draft.v1";
const MAX_OPS = 25;

function scopeKey(prefix: string, scope?: string | null): string {
  const safe = scope && scope.trim().length > 0 ? scope.trim() : "guest";
  return `${prefix}:${safe}`;
}

// Memory is OFF by default — explicit user opt-in required (including migrated users).
export const DEFAULT_PREFS: UserMemoryPrefs = {
  enabled: false,
  marketId: "san-francisco",
  defaultMarginPct: 22,
  recentIntents: [],
};

export const ROLE_ALLOWED_MODULES: Record<WorkspaceRole, PortalModuleId[]> = {
  client: ["services", "activity", "social", "content"],
  employee: ["services", "activity", "social", "provider", "business-ops", "content"],
  owner: ["services", "activity", "social", "accounting", "provider", "business-ops", "content", "crm"],
};

export function canAccessModule(role: WorkspaceRole, moduleId: PortalModuleId): boolean {
  return ROLE_ALLOWED_MODULES[role].includes(moduleId);
}

export function filterModulesForRole(role: WorkspaceRole, modules: PortalModuleId[]): PortalModuleId[] {
  const allowed = new Set(ROLE_ALLOWED_MODULES[role]);
  return Array.from(new Set(modules.filter((m) => allowed.has(m))));
}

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
  enabledModules: filterModulesForRole("client", VERTICAL_DEFAULT_MODULES["personal-life"]),
};

export function loadOperations(scope?: string | null): ServiceOsProposal[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(scopeKey(OPS_KEY_PREFIX, scope));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as ServiceOsProposal[]).map((item) => {
      if ((item.status as string) === "queued_live") {
        return { ...item, status: "saved_locally" };
      }
      if (item.status === "verified" && item.backendConfirmed !== true) {
        return { ...item, status: "saved_locally" };
      }
      return item;
    });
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
    if (!raw) {
      // Preserve saved city/margin from legacy v2 prefs while forcing memory OFF until explicit opt-in.
      const legacyRaw = window.localStorage.getItem(scopeKey(LEGACY_PREFS_KEY_PREFIX, scope));
      if (!legacyRaw) return DEFAULT_PREFS;
      const legacy = JSON.parse(legacyRaw) as Partial<UserMemoryPrefs>;
      return {
        enabled: false,
        marketId: legacy.marketId ?? DEFAULT_PREFS.marketId,
        defaultMarginPct:
          typeof legacy.defaultMarginPct === "number" && legacy.defaultMarginPct >= 0 && legacy.defaultMarginPct <= 60
            ? legacy.defaultMarginPct
            : DEFAULT_PREFS.defaultMarginPct,
        recentIntents: [],
      };
    }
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
    const role: WorkspaceRole =
      parsed.role === "owner" || parsed.role === "employee" || parsed.role === "client"
        ? parsed.role
        : DEFAULT_WORKSPACE.role;
    const vertical: VerticalPackId =
      parsed.vertical && parsed.vertical in VERTICAL_DEFAULT_MODULES
        ? parsed.vertical
        : DEFAULT_WORKSPACE.vertical;
    const rawModules = Array.isArray(parsed.enabledModules) ? parsed.enabledModules : VERTICAL_DEFAULT_MODULES[vertical];
    return {
      role,
      vertical,
      enabledModules: filterModulesForRole(role, rawModules),
    };
  } catch {
    return DEFAULT_WORKSPACE;
  }
}

export function saveWorkspaceConfig(config: WorkspaceConfig, scope?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const enforced: WorkspaceConfig = {
      ...config,
      enabledModules: filterModulesForRole(config.role, config.enabledModules),
    };
    window.localStorage.setItem(scopeKey(WORKSPACE_KEY_PREFIX, scope), JSON.stringify(enforced));
  } catch {
    // Ignore storage quota errors.
  }
}

export function loadChatDraft(scope?: string | null): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(scopeKey(CHAT_DRAFT_KEY_PREFIX, scope)) ?? "";
  } catch {
    return "";
  }
}

export function saveChatDraft(text: string, scope?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const key = scopeKey(CHAT_DRAFT_KEY_PREFIX, scope);
    if (!text) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, text.slice(0, 500));
    }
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
  // Only count tasks confirmed by a real backend (never client-only or demo approvals).
  const verifiedTasks = ops.filter((o) => o.status === "verified" && o.backendConfirmed === true).length;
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
