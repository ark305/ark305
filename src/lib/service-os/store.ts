import type { PrototypeMetrics, ServiceOsProposal, UserMemoryPrefs } from "./types";

const OPS_KEY = "ark305.service_os.operations.v1";
const PREFS_KEY = "ark305.service_os.prefs.v1";
const MAX_OPS = 25;

export const DEFAULT_PREFS: UserMemoryPrefs = {
  enabled: true,
  marketId: "san-francisco",
  defaultMarginPct: 22,
  recentIntents: [],
};

export function loadOperations(): ServiceOsProposal[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(OPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ServiceOsProposal[]) : [];
  } catch {
    return [];
  }
}

export function saveOperations(ops: ServiceOsProposal[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(OPS_KEY, JSON.stringify(ops.slice(0, MAX_OPS)));
  } catch {
    // Ignore storage quota errors in private browsing.
  }
}

export function upsertOperation(op: ServiceOsProposal): ServiceOsProposal[] {
  const current = loadOperations();
  const next = [op, ...current.filter((item) => item.id !== op.id)].slice(0, MAX_OPS);
  saveOperations(next);
  return next;
}

export function loadMemoryPrefs(): UserMemoryPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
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

export function saveMemoryPrefs(prefs: UserMemoryPrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors.
  }
}

export function computeMetrics(ops: ServiceOsProposal[]): PrototypeMetrics {
  const proposalsGenerated = ops.length;
  const proposalsApproved = ops.filter(
    (o) => o.status === "sandbox_approved" || o.status === "queued_live" || o.status === "verified",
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
