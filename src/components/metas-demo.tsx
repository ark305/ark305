"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/lib/locale";
import { savePref } from "@/lib/prefs";
import { useToast } from "./toast";

type GoalCategory = "growth" | "revenue" | "ops" | "itaka";

type DemoGoal = {
  id: string;
  title: string;
  category: GoalCategory;
  progress: number; // 0..100
  targetLabel: string;
  nextAction: string;
  owner: string;
  local?: boolean;
};

const STORAGE_PREFIX = "ark305.metas.local_v1";
const SEED_PROGRESS_PREFIX = "ark305.metas.seed_progress_v1";
const MAX_LOCAL_GOALS = 100;

function storageKey(scope: string) {
  return `${STORAGE_PREFIX}:${scope || "guest"}`;
}

function seedProgressKey(scope: string) {
  return `${SEED_PROGRESS_PREFIX}:${scope || "guest"}`;
}

function loadSeedProgress(scope: string): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(seedProgressKey(scope));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "number" && v >= 0 && v <= 100) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function saveSeedProgress(map: Record<string, number>, scope: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(seedProgressKey(scope), JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

function isDemoGoal(v: unknown): v is DemoGoal {
  if (!v || typeof v !== "object") return false;
  const g = v as Record<string, unknown>;
  return (
    typeof g.id === "string" &&
    typeof g.title === "string" &&
    (g.category === "growth" || g.category === "revenue" || g.category === "ops" || g.category === "itaka") &&
    typeof g.progress === "number" &&
    g.progress >= 0 &&
    g.progress <= 100 &&
    typeof g.targetLabel === "string" &&
    typeof g.nextAction === "string" &&
    typeof g.owner === "string"
  );
}

function loadLocalGoals(scope: string): DemoGoal[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(scope));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isDemoGoal).map((g) => ({ ...g, local: true }));
  } catch {
    return [];
  }
}

function saveLocalGoals(goals: DemoGoal[], scope: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(storageKey(scope), JSON.stringify(goals.filter((g) => g.local).slice(0, MAX_LOCAL_GOALS)));
    return true;
  } catch {
    return false;
  }
}

function buildSeedGoals(locale: Locale): DemoGoal[] {
  const es = locale === "es";
  return [
    {
      id: "goal-1",
      title: es ? "1,000 afiliados activos" : "1,000 active affiliates",
      category: "growth",
      progress: 34,
      targetLabel: es ? "340 / 1,000 (DEMO)" : "340 / 1,000 (DEMO)",
      nextAction: es
        ? "Publicar 3 Reels de onboarding y activar seguimiento por WhatsApp en HighLevel."
        : "Publish 3 onboarding Reels and activate HighLevel WhatsApp follow-up.",
      owner: "Felipe",
    },
    {
      id: "goal-2",
      title: es ? "15 bundles comerciales cerrados (Q1)" : "15 commercial bundles closed (Q1)",
      category: "revenue",
      progress: 60,
      targetLabel: es ? "9 / 15 paquetes (DEMO)" : "9 / 15 bundles (DEMO)",
      nextAction: es
        ? "Enviar propuesta Website + CRM + Video a los 3 leads calificados de San Jose."
        : "Send Website + CRM + Video proposal to the 3 qualified San Jose leads.",
      owner: es ? "Felipe · Ventas DEMO" : "Felipe · Sales DEMO",
    },
    {
      id: "goal-3",
      title: es ? "Piloto live ark305-api + Supabase + HighLevel" : "Live pilot ark305-api + Supabase + HighLevel",
      category: "ops",
      progress: 75,
      targetLabel: es ? "3 / 4 gates listos (DEMO)" : "3 / 4 gates ready (DEMO)",
      nextAction: es
        ? "Conectar subcuenta de prueba de GoHighLevel y validar webhooks + permisos por rol."
        : "Connect GoHighLevel test sub-account and validate webhooks + role permissions.",
      owner: es ? "Equipo Técnico DEMO" : "Tech Team DEMO",
    },
    {
      id: "goal-4",
      title: es ? "Liga Itaka · 8 bloques conquistados en San Jose" : "Itaka League · 8 San Jose blocks conquered",
      category: "itaka",
      progress: 50,
      targetLabel: es ? "4 / 8 bloques (DEMO)" : "4 / 8 blocks (DEMO)",
      nextAction: es
        ? "Confirmar RSVP del evento IRL del jueves y asignar capitanes de zona."
        : "Confirm Thursday IRL event RSVPs and assign territory captains.",
      owner: "@itakaark",
    },
    {
      id: "goal-5",
      title: es ? "Tiempo a primera propuesta útil < 15s" : "Time to first useful proposal < 15s",
      category: "ops",
      progress: 100,
      targetLabel: es ? "Completada en DEMO" : "Completed in DEMO",
      nextAction: es
        ? "Mantener monitoreo en /actividad al conectar modelos live."
        : "Keep monitoring in /actividad once live models are connected.",
      owner: "ARK AI",
    },
  ];
}

const CATEGORY_STYLE: Record<GoalCategory, string> = {
  growth: "border-[#c9a24b]/40 bg-[#c9a24b]/12 text-[#c9a24b]",
  revenue: "border-emerald-400/40 bg-emerald-400/12 text-emerald-300",
  ops: "border-sky-400/40 bg-sky-400/12 text-sky-300",
  itaka: "border-violet-400/40 bg-violet-400/12 text-violet-300",
};

function categoryLabel(cat: GoalCategory, locale: Locale): string {
  const es = locale === "es";
  if (cat === "growth") return es ? "Crecimiento" : "Growth";
  if (cat === "revenue") return es ? "Ingresos" : "Revenue";
  if (cat === "ops") return es ? "Operación" : "Ops";
  return "Itaka";
}

export function MetasDemo({ locale, viewerScope }: { locale: Locale; viewerScope: string }) {
  const es = locale === "es";
  const router = useRouter();
  const { show } = useToast();

  const [filter, setFilter] = useState<"all" | "active" | "done">("all");
  const [search, setSearch] = useState("");
  const [seedProgress, setSeedProgress] = useState<Record<string, number>>({});
  const [localGoals, setLocalGoals] = useState<DemoGoal[]>([]);
  const [createOpen, setCreateOpen] = useState(false);

  // Create form
  const [draftTitle, setDraftTitle] = useState("");
  const [draftOwner, setDraftOwner] = useState("Felipe");
  const [draftNextAction, setDraftNextAction] = useState("");
  const [draftCategory, setDraftCategory] = useState<GoalCategory>("growth");
  const [draftProgress, setDraftProgress] = useState(20);
  const [formError, setFormError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLFormElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setLocalGoals(loadLocalGoals(viewerScope));
      setSeedProgress(loadSeedProgress(viewerScope));
    });
    const onStorage = () => {
      if (!active) return;
      setLocalGoals(loadLocalGoals(viewerScope));
      setSeedProgress(loadSeedProgress(viewerScope));
    };
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
    };
  }, [viewerScope]);

  useEffect(() => {
    const dialogEl = createOpen ? dialogRef.current : null;
    if (!dialogEl) return;
    prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const selector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusables = () => Array.from(dialogEl.querySelectorAll<HTMLElement>(selector));
    (focusables()[0] ?? dialogEl).focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setCreateOpen(false);
        return;
      }
      if (e.key === "Tab") {
        const items = focusables();
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      prevFocusRef.current?.focus();
    };
  }, [createOpen]);

  const seeds = useMemo(() => buildSeedGoals(locale), [locale]);
  const allGoals = useMemo(
    () => [
      ...localGoals,
      ...seeds.map((g) => {
        const override = seedProgress[g.id];
        if (override === undefined) return g;
        const label =
          override >= 100
            ? es
              ? "Completada en DEMO"
              : "Completed in DEMO"
            : `${override}% (DEMO)`;
        return { ...g, progress: override, targetLabel: label };
      }),
    ],
    [localGoals, seeds, seedProgress, es],
  );

  const visibleGoals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allGoals.filter((g) => {
      if (filter === "active" && g.progress >= 100) return false;
      if (filter === "done" && g.progress < 100) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.nextAction.toLowerCase().includes(q) ||
        g.owner.toLowerCase().includes(q)
      );
    });
  }, [allGoals, filter, search]);

  const avgProgress = useMemo(() => {
    if (allGoals.length === 0) return 0;
    return Math.round(allGoals.reduce((acc, g) => acc + g.progress, 0) / allGoals.length);
  }, [allGoals]);

  const switchLocale = (next: Locale) => {
    if (next === locale) return;
    savePref("lang", next);
    router.refresh();
  };

  const bumpProgress = (goal: DemoGoal, delta: number) => {
    const nextVal = Math.max(0, Math.min(100, goal.progress + delta));
    if (goal.local) {
      const nextList = localGoals.map((g) => (g.id === goal.id ? { ...g, progress: nextVal, targetLabel: `${nextVal}% (DEMO)` } : g));
      if (!saveLocalGoals(nextList, viewerScope)) {
        show(es ? "No se pudo guardar en localStorage." : "Could not save to localStorage.");
        return;
      }
      setLocalGoals(nextList);
    } else {
      const nextMap = { ...seedProgress, [goal.id]: nextVal };
      if (!saveSeedProgress(nextMap, viewerScope)) {
        show(es ? "No se pudo guardar en localStorage." : "Could not save to localStorage.");
        return;
      }
      setSeedProgress(nextMap);
    }
  };

  const deleteLocalGoal = (id: string) => {
    const nextList = localGoals.filter((g) => g.id !== id);
    if (!saveLocalGoals(nextList, viewerScope)) {
      show(es ? "No se pudo actualizar localStorage." : "Could not update localStorage.");
      return;
    }
    setLocalGoals(nextList);
    show(es ? "Meta DEMO eliminada." : "DEMO goal deleted.");
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draftTitle.trim();
    const nextAction = draftNextAction.trim();
    const owner = draftOwner.trim() || "Felipe";
    if (!title) {
      setFormError(es ? "Escribe el título de la meta." : "Enter a goal title.");
      return;
    }
    if (!nextAction) {
      setFormError(es ? "Escribe la próxima acción." : "Enter the next action.");
      return;
    }
    if (localGoals.length >= MAX_LOCAL_GOALS) {
      setFormError(es ? `Límite de ${MAX_LOCAL_GOALS} metas DEMO alcanzado.` : `Limit of ${MAX_LOCAL_GOALS} DEMO goals reached.`);
      return;
    }
    const clamped = Math.max(0, Math.min(100, Math.round(draftProgress)));
    const created: DemoGoal = {
      id: `local-goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: Array.from(title).slice(0, 120).join(""),
      category: draftCategory,
      progress: clamped,
      targetLabel: `${clamped}% (DEMO)`,
      nextAction: Array.from(nextAction).slice(0, 180).join(""),
      owner: Array.from(owner).slice(0, 50).join(""),
      local: true,
    };
    const nextList = [created, ...localGoals];
    if (!saveLocalGoals(nextList, viewerScope)) {
      setFormError(es ? "No se pudo guardar en localStorage." : "Could not save to localStorage.");
      return;
    }
    setLocalGoals(nextList);
    setCreateOpen(false);
    show(es ? "Meta guardada solo en DEMO local." : "Goal saved in local DEMO only.");
  };

  return (
    <div className="flex flex-col gap-5 px-4 pt-6 pb-12 md:px-6">
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-[28px] leading-none font-semibold tracking-[-0.02em] text-white">
              {es ? "Metas" : "Goals"}
            </h1>
            <span className="rounded-full border border-[#c9a24b]/40 bg-[#c9a24b]/12 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#c9a24b] uppercase">
              DEMO
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => switchLocale("es")}
                aria-pressed={locale === "es"}
                className={`rounded-full px-2.5 py-1 transition-colors ${locale === "es" ? "bg-white text-black" : "text-mute"}`}
              >
                ES
              </button>
              <button
                type="button"
                onClick={() => switchLocale("en")}
                aria-pressed={locale === "en"}
                className={`rounded-full px-2.5 py-1 transition-colors ${locale === "en" ? "bg-white text-black" : "text-mute"}`}
              >
                EN
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setDraftTitle("");
                setDraftNextAction("");
                setDraftOwner("Felipe");
                setDraftCategory("growth");
                setDraftProgress(20);
                setFormError(null);
                setCreateOpen(true);
              }}
              className="h-9 shrink-0 whitespace-nowrap rounded-full bg-[#c9a24b] px-3 text-xs font-bold text-black hover:opacity-90"
            >
              + {es ? "Meta" : "Goal"}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-[#c9a24b]/30 bg-[#c9a24b]/[0.07] px-3.5 py-2 text-[12px] text-cream">
          <strong className="mr-1.5 text-[#c9a24b]">DEMO</strong>
          {es
            ? "Objetivos y avances ficticios guardados localmente. Sin métricas live inventadas."
            : "Fictional goals and progress saved locally. Zero fabricated live metrics."}
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
            <p className="text-[11px] text-mute">{es ? "Total DEMO" : "Total DEMO"}</p>
            <p className="text-lg font-bold text-white tabular-nums">{allGoals.length}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
            <p className="text-[11px] text-mute">{es ? "Avance medio" : "Avg progress"}</p>
            <p className="text-lg font-bold text-[#c9a24b] tabular-nums">{avgProgress}%</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
            <p className="text-[11px] text-mute">{es ? "Completadas" : "Completed"}</p>
            <p className="text-lg font-bold text-emerald-300 tabular-nums">
              {allGoals.filter((g) => g.progress >= 100).length}
            </p>
          </div>
        </div>

        {/* Search + Filter */}
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={es ? "Buscar meta, acción o dueño…" : "Search goal, action, or owner…"}
            aria-label={es ? "Buscar metas" : "Search goals"}
            className="h-10 w-full rounded-full border border-white/14 bg-white/[0.04] px-4 text-[16px] text-white placeholder:text-mute outline-none focus:border-[#c9a24b]/50 md:max-w-[300px]"
          />
          <div className="flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.03] p-1 text-xs font-semibold">
            {(
              [
                { id: "all", label: es ? "Todas" : "All" },
                { id: "active", label: es ? "En curso" : "Active" },
                { id: "done", label: es ? "Completadas" : "Done" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`h-7 rounded-full px-3 transition-colors ${filter === f.id ? "bg-white text-black" : "text-mute hover:text-white"}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Goals List */}
      <section className="flex flex-col gap-3">
        {visibleGoals.length === 0 ? (
          <div className="rounded-[22px] border border-white/10 bg-white/[0.025] p-6 text-center text-xs text-mute">
            {es ? "Sin metas DEMO con los filtros actuales." : "No DEMO goals match the current filters."}
          </div>
        ) : (
          visibleGoals.map((goal) => (
            <article
              key={goal.id}
              className="flex flex-col gap-3 rounded-[22px] border border-white/12 bg-white/[0.025] p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${CATEGORY_STYLE[goal.category]}`}>
                      {categoryLabel(goal.category, locale)}
                    </span>
                    <span className="text-[11px] text-mute">{goal.targetLabel}</span>
                  </div>
                  <h2 className="text-[15px] font-semibold text-white">{goal.title}</h2>
                </div>
                <span className="shrink-0 text-sm font-bold text-[#c9a24b] tabular-nums">{goal.progress}%</span>
              </div>

              {/* Progress Bar */}
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={goal.progress} aria-valuemin={0} aria-valuemax={100}>
                <div
                  className="h-full rounded-full bg-[#c9a24b] transition-all"
                  style={{ width: `${goal.progress}%` }}
                />
              </div>

              {/* Next Action + Owner */}
              <div className="flex flex-col gap-1 text-xs">
                <p className="text-cream/90">
                  <span className="font-semibold text-white">{es ? "Próxima acción:" : "Next action:"}</span> {goal.nextAction}
                </p>
                <p className="text-mute">
                  {es ? "Dueño:" : "Owner:"} <span className="text-cream">{goal.owner}</span>
                </p>
              </div>

              {/* Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => bumpProgress(goal, -10)}
                    aria-label={es ? "Restar 10%" : "Decrease 10%"}
                    className="h-8 rounded-full border border-white/15 px-3 text-xs font-semibold text-cream hover:border-white/35"
                  >
                    −10%
                  </button>
                  <button
                    type="button"
                    onClick={() => bumpProgress(goal, 10)}
                    aria-label={es ? "Sumar 10%" : "Increase 10%"}
                    className="h-8 rounded-full border border-[#c9a24b]/40 bg-[#c9a24b]/10 px-3 text-xs font-semibold text-[#c9a24b] hover:bg-[#c9a24b]/20"
                  >
                    +10%
                  </button>
                  {goal.local && (
                    <button
                      type="button"
                      onClick={() => deleteLocalGoal(goal.id)}
                      className="h-8 rounded-full border border-rose-400/35 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-400/10"
                    >
                      {es ? "Eliminar" : "Delete"}
                    </button>
                  )}
                </div>

                <Link
                  href={`/?view=chat&q=${encodeURIComponent(
                    Array.from(
                      es
                        ? `Meta "${Array.from(goal.title).slice(0, 80).join("")}": ${goal.nextAction}`
                        : `Goal "${Array.from(goal.title).slice(0, 80).join("")}": ${goal.nextAction}`,
                    )
                      .slice(0, 270)
                      .join(""),
                  )}`}
                  className="flex h-8 items-center rounded-full bg-white px-3.5 text-xs font-bold text-black hover:opacity-90"
                >
                  {es ? "Ejecutar con ARK AI →" : "Run with ARK AI →"}
                </Link>
              </div>
            </article>
          ))
        )}
      </section>

      <div className="flex items-center justify-between rounded-[20px] border border-white/10 bg-white/[0.02] px-4 py-3 text-xs">
        <span className="text-mute">
          {es ? "¿Buscas trazabilidad de operaciones ejecutadas?" : "Looking for executed operation audit logs?"}
        </span>
        <Link href="/actividad" className="font-semibold text-[#c9a24b] hover:underline">
          {es ? "Abrir Activity →" : "Open Activity →"}
        </Link>
      </div>

      {/* Create Goal DEMO Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm md:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={es ? "Crear meta DEMO" : "Create DEMO goal"}
        >
          <form
            ref={dialogRef}
            tabIndex={-1}
            onSubmit={handleCreate}
            className="flex max-h-[90dvh] w-full max-w-[460px] flex-col gap-3.5 overflow-y-auto rounded-[26px] border border-white/15 bg-[#0D0E10] p-5 outline-none"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-white">{es ? "Nueva meta" : "New goal"}</h2>
                <span className="rounded-full bg-[#c9a24b]/20 px-2 py-0.5 text-[10px] font-bold text-[#c9a24b]">DEMO</span>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label={es ? "Cerrar" : "Close"}
                className="rounded-full px-2 py-1 text-sm text-mute hover:text-white"
              >
                ×
              </button>
            </div>

            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder={es ? "Ej. 1,000 afiliados activos" : "e.g. 1,000 active affiliates"}
              aria-label={es ? "Título de la meta" : "Goal title"}
              className="h-11 rounded-2xl border border-white/14 bg-white/[0.04] px-3.5 text-[16px] text-white placeholder:text-mute outline-none focus:border-[#c9a24b]/60"
            />

            <input
              type="text"
              value={draftNextAction}
              onChange={(e) => setDraftNextAction(e.target.value)}
              placeholder={es ? "Próxima acción concreta" : "Concrete next action"}
              aria-label={es ? "Próxima acción" : "Next action"}
              className="h-11 rounded-2xl border border-white/14 bg-white/[0.04] px-3.5 text-[16px] text-white placeholder:text-mute outline-none focus:border-[#c9a24b]/60"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={draftOwner}
                onChange={(e) => setDraftOwner(e.target.value)}
                placeholder={es ? "Dueño" : "Owner"}
                aria-label={es ? "Dueño" : "Owner"}
                className="h-10 rounded-xl border border-white/14 bg-white/[0.04] px-3 text-[16px] text-white outline-none"
              />
              <select
                value={draftCategory}
                onChange={(e) => setDraftCategory(e.target.value as GoalCategory)}
                aria-label={es ? "Categoría" : "Category"}
                className="h-10 rounded-xl border border-white/14 bg-[#141518] px-3 text-[16px] text-white outline-none"
              >
                <option value="growth">{categoryLabel("growth", locale)}</option>
                <option value="revenue">{categoryLabel("revenue", locale)}</option>
                <option value="ops">{categoryLabel("ops", locale)}</option>
                <option value="itaka">Itaka</option>
              </select>
            </div>

            <label className="flex flex-col gap-1 text-xs text-mute">
              <span>
                {es ? "Progreso inicial:" : "Initial progress:"} <strong className="text-[#c9a24b]">{draftProgress}%</strong>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={draftProgress}
                onChange={(e) => setDraftProgress(Number(e.target.value))}
                className="accent-[#c9a24b]"
              />
            </label>

            {formError && <p className="text-xs text-rose-300">{formError}</p>}

            <div className="flex gap-2">
              <button type="submit" className="h-11 grow rounded-full bg-[#c9a24b] text-xs font-bold text-black">
                {es ? "Guardar meta DEMO" : "Save DEMO goal"}
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="h-11 rounded-full border border-white/15 px-4 text-xs font-semibold text-mute hover:text-white"
              >
                {es ? "Cancelar" : "Cancel"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
