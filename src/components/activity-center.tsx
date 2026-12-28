"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatCents } from "@/lib/ark-api";
import type { Locale } from "@/lib/locale";
import { INTENT_META, loadConversations } from "@/lib/service-os/conversations";
import { approveProposal, calculateProposalTotals, cancelProposal, hasApprovableWork } from "@/lib/service-os/orchestrator";
import { computeMetrics, loadOperations, upsertOperation } from "@/lib/service-os/store";
import type { ArkConversation, OperationStatus, ServiceOsProposal } from "@/lib/service-os/types";
import { useToast } from "./toast";

type Filter = "all" | "pending" | "active" | "closed";

const COPY = {
  es: {
    back: "ARK AI",
    title: "Activity · Centro de control",
    sub: "Supervisa qué hace tu asistente, qué necesita aprobación, trazabilidad y métricas del prototipo.",
    metrics: {
      firstProposal: "1ra propuesta",
      conversion: "Conversión",
      errors: "Errores",
      cost: "Costo acumulado",
      verified: "Verificadas",
    },
    filters: {
      all: "Todas",
      pending: "Por aprobar",
      active: "Aprobadas / Cola",
      closed: "Canceladas / Bloq.",
    },
    empty: "Todavía no hay operaciones registradas. Inicia una intención en ARK AI.",
    startBtn: "Ir a ARK AI",
    approve: "Aprobar",
    cancel: "Cancelar",
    auditTitle: "Trazabilidad",
    toolsLabel: "herramientas",
    approvedToast: "Operación aprobada",
    cancelledToast: "Operación cancelada",
    status: {
      awaiting_approval: "Requiere aprobación",
      sandbox_approved: "Aprobada (sandbox demo)",
      saved_locally: "Guardado localmente",
      verified: "Verificada",
      blocked: "Bloqueada",
      cancelled: "Cancelada",
    } as Record<OperationStatus, string>,
  },
  en: {
    back: "ARK AI",
    title: "Activity · Control Center",
    sub: "Monitor what your assistant is doing, pending approvals, audit logs, and prototype metrics.",
    metrics: {
      firstProposal: "1st proposal",
      conversion: "Conversion",
      errors: "Errors",
      cost: "Est. flow cost",
      verified: "Verified",
    },
    filters: {
      all: "All",
      pending: "Needs approval",
      active: "Approved / Queued",
      closed: "Cancelled / Blocked",
    },
    empty: "No operations logged yet. Start an intent in ARK AI.",
    startBtn: "Open ARK AI",
    approve: "Approve",
    cancel: "Cancel",
    auditTitle: "Audit trail",
    toolsLabel: "tools",
    approvedToast: "Operation approved",
    cancelledToast: "Operation cancelled",
    status: {
      awaiting_approval: "Needs approval",
      sandbox_approved: "Approved (demo sandbox)",
      saved_locally: "Saved locally",
      verified: "Verified",
      blocked: "Blocked",
      cancelled: "Cancelled",
    } as Record<OperationStatus, string>,
  },
};

export function ActivityCenter({ locale, viewerScope }: { locale: Locale; viewerScope: string }) {
  const c = COPY[locale];
  const { show } = useToast();
  const [ops, setOps] = useState<ServiceOsProposal[]>([]);
  const [convs, setConvs] = useState<ArkConversation[]>([]);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setOps(loadOperations(viewerScope));
        setConvs(loadConversations(viewerScope));
      }
    });
    return () => {
      active = false;
    };
  }, [viewerScope]);

  const metrics = computeMetrics(ops);
  const conversionPct =
    metrics.proposalsGenerated > 0 ? Math.round((metrics.proposalsApproved / metrics.proposalsGenerated) * 100) : 0;

  const visible = ops.filter((o) => {
    if (filter === "pending") return o.status === "awaiting_approval";
    if (filter === "active") return o.status === "sandbox_approved" || o.status === "saved_locally" || o.status === "verified";
    if (filter === "closed") return o.status === "cancelled" || o.status === "blocked";
    return true;
  });

  const handleApprove = (op: ServiceOsProposal) => {
    if (!hasApprovableWork(op)) return;
    setOps(upsertOperation(approveProposal(op), viewerScope));
    show(c.approvedToast);
  };

  const handleCancel = (op: ServiceOsProposal) => {
    setOps(upsertOperation(cancelProposal(op), viewerScope));
    show(c.cancelledToast);
  };

  return (
    <div className="flex flex-col gap-4 px-4 pt-6 pb-10">
      <header className="flex flex-col gap-1.5">
        <Link href="/" className="text-[13px] font-semibold text-mute">
          ← {c.back}
        </Link>
        <h1 className="font-display text-[30px] leading-tight font-semibold text-white">{c.title}</h1>
        <p className="text-[13px] text-mute">{c.sub}</p>
      </header>

      {/* Prototype Metrics */}
      <div className="grid grid-cols-3 gap-2 tabular-nums">
        <div className="rounded-[18px] border border-white/10 bg-white/[0.03] p-3">
          <p className="text-[10px] font-semibold text-mute">{c.metrics.firstProposal}</p>
          <p className="mt-1 text-base font-extrabold text-white">{metrics.avgFirstProposalMs} ms</p>
        </div>
        <div className="rounded-[18px] border border-white/10 bg-white/[0.03] p-3">
          <p className="text-[10px] font-semibold text-mute">{c.metrics.conversion}</p>
          <p className="mt-1 text-base font-extrabold text-teal">{conversionPct}%</p>
        </div>
        <div className="rounded-[18px] border border-white/10 bg-white/[0.03] p-3">
          <p className="text-[10px] font-semibold text-mute">{c.metrics.errors}</p>
          <p className="mt-1 text-base font-extrabold text-cream">{metrics.errorsCount}</p>
        </div>
        <div className="rounded-[18px] border border-white/10 bg-white/[0.03] p-3">
          <p className="text-[10px] font-semibold text-mute">{c.metrics.cost}</p>
          <p className="mt-1 text-base font-extrabold text-gold-soft">${metrics.totalEstimatedCostUsd.toFixed(4)}</p>
        </div>
        <div className="col-span-2 rounded-[18px] border border-white/10 bg-white/[0.03] p-3">
          <p className="text-[10px] font-semibold text-mute">{c.metrics.verified}</p>
          <p className="mt-1 text-base font-extrabold text-white">
            {metrics.verifiedTasks} / {metrics.proposalsGenerated}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {(["all", "pending", "active", "closed"] as Filter[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`h-9 shrink-0 rounded-full px-3.5 text-xs font-semibold ${
              filter === key ? "bg-cream text-ink" : "border border-white/10 bg-white/[0.04] text-cream"
            }`}
          >
            {c.filters[key]}
          </button>
        ))}
      </div>

      {/* Saved Conversations (multi-thread continuity) */}
      {convs.length > 0 && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold tracking-wider text-mute uppercase">
              {locale === "es" ? "Conversaciones guardadas" : "Saved conversations"} ({convs.length})
            </h2>
            <Link href="/?view=chat" className="text-xs font-bold text-[#c9a24b] hover:underline">
              {locale === "es" ? "Abrir Ask ARK →" : "Open Ask ARK →"}
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            {convs.slice(0, 6).map((conv) => (
              <Link
                key={conv.id}
                href={`/?view=chat&thread=${encodeURIComponent(conv.id)}${conv.operationId ? `&op=${encodeURIComponent(conv.operationId)}` : ""}`}
                className="flex items-center justify-between gap-3 rounded-[18px] border border-white/10 bg-[#111113] px-3.5 py-2.5 transition-colors hover:border-[#c9a24b]/60"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-[#f5f5f2]">{conv.title}</span>
                    <span className="rounded-full border border-[#c9a24b]/35 bg-[#c9a24b]/10 px-2 py-0.5 text-[10px] font-bold text-[#d9bc75]">
                      {INTENT_META[conv.intent].short[locale]}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-mute">
                    ID: {conv.id}
                    {conv.context ? ` · @${conv.context.authorHandle}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-bold text-[#c9a24b]">
                  {locale === "es" ? "Reabrir →" : "Reopen →"}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Operations List */}
      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[22px] border border-white/10 bg-white/[0.025] p-6 text-center">
          <p className="text-sm text-mute">{c.empty}</p>
          <Link href="/" className="gold-grad flex h-10 items-center rounded-full px-5 text-xs font-extrabold text-ink">
            {c.startBtn}
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visible.map((op) => {
            const totals = calculateProposalTotals(op);
            return (
              <article key={op.id} className="flex flex-col gap-2.5 rounded-[22px] border border-white/10 bg-white/[0.035] p-4">
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      op.status === "awaiting_approval"
                        ? "border border-gold/40 bg-gold/15 text-gold-soft"
                        : op.status === "cancelled" || op.status === "blocked"
                          ? "border border-[#E07A8F]/40 bg-[#E07A8F]/15 text-[#E07A8F]"
                          : "bg-teal/15 text-teal"
                    }`}
                  >
                    {c.status[op.status]}
                  </span>
                  <span className="text-[11px] font-semibold text-mute tabular-nums">
                    {op.marketLabel} · {op.firstProposalMs} ms
                  </span>
                </div>

                <p className="text-sm font-bold text-white">{op.prompt}</p>

                <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-mute">
                  <span className="rounded-md border border-white/10 bg-black/40 px-2 py-0.5">ID: {op.id}</span>
                  {op.postContext && (
                    <span className="rounded-md border border-[#c9a24b]/30 bg-[#c9a24b]/10 px-2 py-0.5 font-sans text-[#d9bc75]">
                      @{op.postContext.authorHandle}
                      {op.postContext.location ? ` · ${op.postContext.location}` : ""}
                    </span>
                  )}
                  {op.intent && (
                    <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-sans text-cream/85">
                      {INTENT_META[op.intent].label[locale]}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-mute tabular-nums">
                  <span>
                    {op.toolTrace.length} {c.toolsLabel} · ${op.estimatedCostUsd.toFixed(4)}
                  </span>
                  <div className="flex items-center gap-2">
                    {totals.hasUnconfirmed && (
                      <span className="rounded-full border border-[#c9a24b]/55 bg-[#c9a24b]/15 px-2.5 py-0.5 text-[10.5px] font-extrabold tracking-wide text-[#d9bc75]">
                        {locale === "es" ? "PRECIO SIN CONFIRMAR" : "UNCONFIRMED PRICING"}
                      </span>
                    )}
                    {totals.clientTotalCents > 0 && (
                      <span className="font-bold text-gold-soft">{formatCents(totals.clientTotalCents, "USD", locale)}</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Link
                    href={`/?view=chat&op=${encodeURIComponent(op.id)}${op.conversationId ? `&thread=${encodeURIComponent(op.conversationId)}` : ""}`}
                    className="inline-flex h-8 items-center rounded-full border border-[#c9a24b]/50 bg-[#c9a24b]/10 px-3.5 text-[11.5px] font-bold text-[#d9bc75] hover:bg-[#c9a24b]/20"
                  >
                    {locale === "es" ? "Reabrir borrador en Chat →" : "Reopen draft in Chat →"}
                  </Link>
                </div>

                {op.verificationNote && <p className="text-[11px] leading-relaxed text-cream/80">{op.verificationNote}</p>}

                {/* Audit Trail */}
                <details className="rounded-[14px] border border-white/8 bg-white/[0.02] px-3 py-2 text-[11px]">
                  <summary className="cursor-pointer font-semibold text-mute">
                    {c.auditTitle} ({op.audit.length})
                  </summary>
                  <ul className="mt-2 flex flex-col gap-1 text-cream/80">
                    {op.audit.map((entry, idx) => (
                      <li key={`${op.id}-a-${idx}`}>
                        <span className="font-mono text-[10px] text-teal uppercase">[{entry.stage}]</span> {entry.message}
                      </li>
                    ))}
                  </ul>
                </details>

                {op.status === "awaiting_approval" && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!hasApprovableWork(op)}
                      onClick={() => handleApprove(op)}
                      className="gold-grad h-9 grow rounded-full text-xs font-extrabold text-ink disabled:opacity-50"
                    >
                      {c.approve}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCancel(op)}
                      className="h-9 rounded-full border border-[#E07A8F]/40 px-4 text-xs font-bold text-[#E07A8F]"
                    >
                      {c.cancel}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
