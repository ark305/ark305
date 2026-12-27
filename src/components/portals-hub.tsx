"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PortalesSuiteDemo } from "./portales-suite-demo";
import { ARK_MARKETS, type MarketId } from "@/lib/ark-api";
import type { Locale } from "@/lib/locale";
import {
  DEFAULT_PREFS,
  DEFAULT_WORKSPACE,
  VERTICAL_DEFAULT_MODULES,
  canAccessModule,
  filterModulesForRole,
  loadMemoryPrefs,
  loadWorkspaceConfig,
  saveMemoryPrefs,
  saveWorkspaceConfig,
} from "@/lib/service-os/store";
import type { PortalModuleId, UserMemoryPrefs, VerticalPackId, WorkspaceConfig, WorkspaceRole } from "@/lib/service-os/types";

type ModuleMeta = {
  id: PortalModuleId;
  href: string | null;
  title: Record<Locale, string>;
  desc: Record<Locale, string>;
};

const MODULES: ModuleMeta[] = [
  {
    id: "services",
    href: "/servicios",
    title: { es: "Servicios / Marketplace", en: "Services / Marketplace" },
    desc: { es: "Catálogo activo, precios y disponibilidad", en: "Active catalog, pricing & availability" },
  },
  {
    id: "activity",
    href: "/actividad",
    title: { es: "Activity", en: "Activity" },
    desc: { es: "Aprobaciones, métricas y auditoría", en: "Approvals, metrics & audit trail" },
  },
  {
    id: "social",
    href: "/comunidad",
    title: { es: "Social / Perfiles", en: "Social / Profiles" },
    desc: { es: "Comunidad, perfiles y descubrimiento", en: "Community, profiles & discovery" },
  },
  {
    id: "provider",
    href: "/panel",
    title: { es: "Proveedor / Empleado", en: "Provider / Employee" },
    desc: { es: "Turnos GPS, catálogo propio y ejecución", en: "GPS shifts, own catalog & task execution" },
  },
  {
    id: "crm",
    href: "/panel",
    title: { es: "CRM / GoHighLevel", en: "CRM / GoHighLevel" },
    desc: { es: "Sub-cuentas GHL, calendarios y seguimiento", en: "GHL sub-accounts, calendars & follow-up" },
  },
  {
    id: "content",
    href: "/",
    title: { es: "Contenido", en: "Content" },
    desc: { es: "Borradores editables y aprobación por pieza", en: "Editable drafts & per-piece approval" },
  },
  {
    id: "accounting",
    href: "/actividad",
    title: { es: "Contabilidad", en: "Accounting" },
    desc: { es: "Costos, márgenes y control presupuestario", en: "Costs, margins & budget tracking" },
  },
  {
    id: "business-ops",
    href: "/actividad",
    title: { es: "Operaciones de negocio", en: "Business Ops" },
    desc: { es: "Procesos, responsables y entregables", en: "Processes, owners & deliverables" },
  },
];

const VERTICALS: { id: VerticalPackId; label: Record<Locale, string> }[] = [
  { id: "personal-life", label: { es: "Vida personal", en: "Personal life" } },
  { id: "blue-collar", label: { es: "Oficios / Blue collar", en: "Blue collar" } },
  { id: "agriculture", label: { es: "Agricultura", en: "Agriculture" } },
  { id: "real-estate", label: { es: "Bienes raíces", en: "Real Estate" } },
  { id: "restaurants", label: { es: "Restaurantes", en: "Restaurants" } },
];

const ROLES: { id: WorkspaceRole; label: Record<Locale, string>; hint: Record<Locale, string> }[] = [
  {
    id: "owner",
    label: { es: "Dueño", en: "Owner" },
    hint: { es: "Gestiona procesos y aprobaciones", en: "Manages processes & approvals" },
  },
  {
    id: "employee",
    label: { es: "Empleado", en: "Employee" },
    hint: { es: "Ejecuta tareas y entregas", en: "Executes tasks & deliveries" },
  },
  {
    id: "client",
    label: { es: "Cliente", en: "Client" },
    hint: { es: "Solicita resultados terminados", en: "Requests finished outcomes" },
  },
];

export function PortalsHub({ locale, viewerScope }: { locale: Locale; viewerScope: string }) {
  const router = useRouter();
  const es = locale === "es";

  const switchLocale = () => {
    const next = es ? "en" : "es";
    document.cookie = `ark_lang=${next}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
  const [config, setConfig] = useState<WorkspaceConfig>(DEFAULT_WORKSPACE);
  const [prefs, setPrefs] = useState<UserMemoryPrefs>(DEFAULT_PREFS);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setConfig(loadWorkspaceConfig(viewerScope));
      setPrefs(loadMemoryPrefs(viewerScope));
    });
    return () => {
      active = false;
    };
  }, [viewerScope]);

  const updateConfig = (next: WorkspaceConfig) => {
    const enforced: WorkspaceConfig = {
      ...next,
      enabledModules: filterModulesForRole(next.role, next.enabledModules),
    };
    setConfig(enforced);
    saveWorkspaceConfig(enforced, viewerScope);
  };

  const updatePrefs = (patch: Partial<UserMemoryPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveMemoryPrefs(next, viewerScope);
  };

  const toggleModule = (id: PortalModuleId) => {
    if (!canAccessModule(config.role, id)) return;
    const exists = config.enabledModules.includes(id);
    const enabledModules = exists
      ? config.enabledModules.filter((m) => m !== id)
      : [...config.enabledModules, id];
    updateConfig({ ...config, enabledModules });
  };

  return (
    <div className="flex flex-col gap-6 px-5 pt-7 pb-10">
      <header className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className="text-xs font-semibold text-mute">
            ← {es ? "Volver a ARK AI" : "Back to ARK AI"}
          </Link>
          <button
            type="button"
            onClick={switchLocale}
            className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold text-cream hover:border-white/35"
          >
            {es ? "EN" : "ES"}
          </button>
        </div>
        <h1 className="font-display text-[30px] leading-tight font-semibold text-white">
          {es ? "Portales modulares" : "Modular Portals"}
        </h1>
        <p className="text-[13px] text-mute">
          {es
            ? "Activa solo los módulos que necesita tu rol o industria."
            : "Activate only the modules your role or vertical needs."}
        </p>
      </header>

      {/* Role Selector */}
      <section className="flex flex-col gap-2">
        <p className="text-[11px] font-semibold tracking-[0.12em] text-mute uppercase">
          {es ? "Rol" : "Role"}
        </p>
        <div className="grid grid-cols-3 gap-2">
          {ROLES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => updateConfig({ ...config, role: r.id })}
              className={`rounded-[16px] border p-3 text-left transition-colors ${
                config.role === r.id
                  ? "border-white bg-white text-ink"
                  : "border-white/10 bg-white/[0.025] text-white"
              }`}
            >
              <p className="text-xs font-bold">{r.label[locale]}</p>
              <p className={`mt-0.5 text-[10px] leading-snug ${config.role === r.id ? "text-ink/75" : "text-mute"}`}>
                {r.hint[locale]}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Expanded DEMO Portals Suite */}
      <PortalesSuiteDemo locale={locale} role={config.role} />

      {/* Vertical Packs */}
      <section className="flex flex-col gap-2">
        <p className="text-[11px] font-semibold tracking-[0.12em] text-mute uppercase">
          {es ? "Paquete vertical" : "Vertical pack"}
        </p>
        <div className="flex flex-wrap gap-2">
          {VERTICALS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() =>
                updateConfig({
                  ...config,
                  vertical: v.id,
                  enabledModules: VERTICAL_DEFAULT_MODULES[v.id],
                })
              }
              className={`rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                config.vertical === v.id
                  ? "bg-white text-ink"
                  : "border border-white/12 bg-white/[0.03] text-cream"
              }`}
            >
              {v.label[locale]}
            </button>
          ))}
        </div>
      </section>

      {/* Default Market + Authorized Memory (OFF by default) */}
      <section className="flex flex-col gap-3 rounded-[20px] border border-white/10 bg-white/[0.025] p-4">
        <label className="flex items-center justify-between gap-3 text-xs">
          <span className="font-semibold text-cream">{es ? "Ciudad por defecto" : "Default city"}</span>
          <select
            value={prefs.marketId}
            onChange={(e) => updatePrefs({ marketId: e.target.value as MarketId })}
            className="rounded-full border border-white/15 bg-ink px-3 py-1.5 text-xs font-semibold text-white outline-none"
          >
            {ARK_MARKETS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center justify-between gap-3 border-t border-white/8 pt-3 text-xs">
          <div className="flex flex-col">
            <span className="font-semibold text-cream">{es ? "Memoria autorizada" : "Authorized memory"}</span>
            <span className="text-[11px] text-mute">
              {es ? "Desactivada por defecto hasta que la autorices." : "Off by default until you opt in."}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.enabled}
            onClick={() => updatePrefs({ enabled: !prefs.enabled })}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
              prefs.enabled ? "bg-teal/20 text-teal" : "border border-white/15 text-mute"
            }`}
          >
            {prefs.enabled ? (es ? "Activa" : "On") : es ? "Apagada" : "Off"}
          </button>
        </div>
      </section>

      {/* 8 Toggleable Modules */}
      <section className="flex flex-col gap-2.5">
        <p className="text-[11px] font-semibold tracking-[0.12em] text-mute uppercase">
          {es ? "Módulos activos" : "Active modules"} ({config.enabledModules.length}/{MODULES.length})
        </p>
        <div className="flex flex-col gap-2.5">
          {MODULES.map((mod) => {
            const allowed = canAccessModule(config.role, mod.id);
            const on = allowed && config.enabledModules.includes(mod.id);
            const lockHint =
              mod.id === "accounting" || mod.id === "crm"
                ? es
                  ? "Solo Dueño"
                  : "Owner only"
                : es
                  ? "Dueño / Empleado"
                  : "Owner / Employee";
            return (
              <div
                key={mod.id}
                className={`flex items-center justify-between gap-3 rounded-[18px] border p-3.5 ${
                  allowed ? "border-white/10 bg-white/[0.025]" : "border-white/6 bg-white/[0.01] opacity-65"
                }`}
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-[13px] font-semibold text-white">{mod.title[locale]}</span>
                  <span className="text-[11px] text-mute">{mod.desc[locale]}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {allowed ? (
                    <>
                      {on && mod.href && (
                        <Link
                          href={mod.href}
                          className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold text-cream"
                        >
                          {es ? "Abrir" : "Open"}
                        </Link>
                      )}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        onClick={() => toggleModule(mod.id)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                          on ? "bg-white text-ink" : "border border-white/15 text-mute"
                        }`}
                      >
                        {on ? "On" : "Off"}
                      </button>
                    </>
                  ) : (
                    <span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] font-medium text-mute">
                      {lockHint}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
