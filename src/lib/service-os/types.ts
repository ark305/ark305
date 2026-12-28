import type { MarketId, ServiceCategory } from "@/lib/ark-api";

export type PipelineStage = "intent" | "plan" | "tools" | "approval" | "execution" | "verification";

export const PIPELINE_STAGES: readonly PipelineStage[] = [
  "intent",
  "plan",
  "tools",
  "approval",
  "execution",
  "verification",
] as const;

export type WorkflowKind = "personal_day" | "commercial_bundle" | "content_strategy";

export type ArkIntent = "hire_service" | "generate_content" | "analyze_info" | "business_task";

export type PricingStatus = "demo" | "live" | "unconfirmed";

export type PostContext = {
  postId: string;
  authorHandle: string;
  authorName: string;
  caption: string;
  location?: string;
  priceLabel?: string;
  serviceId?: string;
  category?: string;
};

export type ConversationMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: string;
  intent?: ArkIntent;
};

export type ArkConversation = {
  id: string;
  title: string;
  context?: PostContext;
  intent: ArkIntent;
  intentOverridden?: boolean;
  messages: ConversationMessage[];
  draftText: string;
  operationId?: string;
  createdAt: string;
  updatedAt: string;
};

export type ToolPermission =
  | "catalog:read"
  | "availability:read"
  | "tracking:read"
  | "bundles:quote"
  | "content:draft"
  | "requests:create";

export type DataSourceMode = "live" | "demo";

export type ToolInvocation = {
  id: string;
  toolId: string;
  permission: ToolPermission;
  readOnly: boolean;
  status: "ok" | "error";
  durationMs: number;
  source: DataSourceMode;
  summary: string;
  ranAt: string;
};

export type ExecutionItem = {
  id: string;
  serviceId: string;
  name: string;
  providerName: string;
  category: ServiceCategory;
  marketLabel: string;
  deliverable: string;
  owner: string;
  slot: string;
  costCents: number;
  pricingStatus?: PricingStatus;
  included: boolean;
};

export type ContentDraft = {
  id: string;
  channel: "Instagram Reels" | "LinkedIn" | "Carousel / Shorts";
  format: string;
  hook: string;
  caption: string;
  collabSuggestion: string;
  scheduledSlot: string;
  status: "draft" | "approved" | "rejected";
};

export type OperationStatus =
  | "awaiting_approval"
  | "sandbox_approved"
  | "saved_locally"
  | "verified"
  | "blocked"
  | "cancelled";

export type WorkspaceRole = "owner" | "employee" | "client";

export type VerticalPackId =
  | "personal-life"
  | "blue-collar"
  | "agriculture"
  | "real-estate"
  | "restaurants";

export type PortalModuleId =
  | "services"
  | "activity"
  | "social"
  | "accounting"
  | "provider"
  | "business-ops"
  | "content"
  | "crm";

export type WorkspaceConfig = {
  role: WorkspaceRole;
  vertical: VerticalPackId;
  enabledModules: PortalModuleId[];
};

export type AuditEntry = {
  at: string;
  stage: PipelineStage;
  actor: "ark_ai" | "user" | "tool";
  message: string;
};

export type ServiceOsProposal = {
  id: string;
  workflow: WorkflowKind;
  intent?: ArkIntent;
  conversationId?: string;
  postContext?: PostContext;
  prompt: string;
  marketId: MarketId;
  marketLabel: string;
  locale: "es" | "en";
  mode: DataSourceMode;
  stage: PipelineStage;
  status: OperationStatus;
  /** True only when a real backend endpoint has confirmed execution/verification. */
  backendConfirmed?: boolean;
  planSteps: string[];
  toolTrace: ToolInvocation[];
  items: ExecutionItem[];
  marginPct: number;
  contentDrafts: ContentDraft[];
  firstProposalMs: number;
  estimatedCostUsd: number;
  createdAt: string;
  updatedAt: string;
  verificationNote: string | null;
  audit: AuditEntry[];
};

export type UserMemoryPrefs = {
  enabled: boolean;
  marketId: MarketId;
  defaultMarginPct: number;
  recentIntents: string[];
};

export type PrototypeMetrics = {
  proposalsGenerated: number;
  proposalsApproved: number;
  proposalsCancelled: number;
  errorsCount: number;
  avgFirstProposalMs: number;
  totalEstimatedCostUsd: number;
  verifiedTasks: number;
};
