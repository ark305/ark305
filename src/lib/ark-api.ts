"use client";

import { createClient } from "./supabase/client";
import { supabaseReady } from "./supabase/config";

export const ARK_API_URL = (process.env.NEXT_PUBLIC_ARK_API_URL ?? "").replace(/\/+$/, "");
export const arkApiReady = Boolean(ARK_API_URL);

const API_TIMEOUT_MS = 12_000;

function isAllowedApiUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") return true;
    return parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

export const SERVICE_CATEGORIES = ["transport", "water", "dining", "nightlife", "home", "content", "other"] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

export type ProviderService = {
  id: string;
  providerId: string;
  name: string;
  description: string;
  priceCents: number;
  currency: string;
  durationMinutes: number;
  category: ServiceCategory;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ServiceWriteInput = {
  name: string;
  description?: string;
  priceCents: number;
  currency?: string;
  durationMinutes: number;
  category: ServiceCategory;
  active?: boolean;
};

export type ServicesPage = {
  items: ProviderService[];
  limit: number;
  offset: number;
};

export type LocationFixInput = {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  onDuty?: boolean;
};

export type StoredLocation = {
  providerId: string;
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  onDuty: boolean;
  recordedAt: string;
};

export type NearbyProvider = {
  providerId: string;
  distanceKm: number;
  ageSeconds: number;
  latitude?: number;
  longitude?: number;
};

export type NearbyResponse = {
  origin: { latitude: number; longitude: number };
  radiusKm: number;
  staleAfterMinutes: number;
  items: NearbyProvider[];
};

export type TrackedLocation = StoredLocation & {
  stale: boolean;
  available: boolean;
};

export type ProviderApplicationStatus = "pending" | "approved" | "rejected";

export type ProviderApplication = {
  userId: string;
  status: ProviderApplicationStatus;
  requestedAt: string;
  decidedAt: string | null;
  profile?: { handle: string; name: string; kind: string } | null;
};

export type GhlAccountStatus = {
  providerId: string;
  connected: boolean;
  locationId: string | null;
  pipelineId: string | null;
  pipelineStageId: string | null;
  connectedAt: string | null;
  updatedAt: string | null;
};

export type GhlConnectInput = {
  locationId: string;
  token: string;
  pipelineId?: string | null;
  pipelineStageId?: string | null;
};

export type GhlCalendar = {
  id: string;
  name: string;
  description?: string;
  isActive?: boolean;
};

export type GhlAvailability = {
  calendarId: string;
  timezone: string;
  slots: Record<string, string[]>;
};

export class ArkApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ArkApiError";
  }
}

export async function getAccessToken(): Promise<string | null> {
  if (!supabaseReady) return null;
  try {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!arkApiReady) {
    throw new ArkApiError(503, "api_not_configured", "ARK API URL is not configured");
  }
  if (!isAllowedApiUrl(ARK_API_URL)) {
    throw new ArkApiError(400, "insecure_api_url", "ARK API URL must use HTTPS");
  }
  const token = await getAccessToken();
  if (!token) {
    throw new ArkApiError(401, "unauthorized", "Sign in required");
  }
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const controller = new AbortController();
  let timedOut = false;
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, API_TIMEOUT_MS);

  let res: Response;
  let text: string;
  try {
    res = await fetch(`${ARK_API_URL}${path}`, { ...init, headers, cache: "no-store", signal: controller.signal });
    text = await res.text();
  } catch (err) {
    if (timedOut) {
      throw new ArkApiError(504, "timeout", "Request timed out");
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener("abort", onExternalAbort);
  }
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }
  if (!res.ok) {
    const rec = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    const code = typeof rec?.error === "string" ? rec.error : typeof rec?.code === "string" ? rec.code : `http_${res.status}`;
    const msg = typeof rec?.message === "string" ? rec.message : res.statusText || "Request failed";
    throw new ArkApiError(res.status, code, msg);
  }
  return parsed as T;
}

// --- Provider Services Catalog ---

export function searchServices(
  params: { q?: string; category?: ServiceCategory; providerId?: string; limit?: number; offset?: number } = {},
  signal?: AbortSignal,
) {
  const sp = new URLSearchParams();
  if (params.q?.trim()) sp.set("q", params.q.trim());
  if (params.category) sp.set("category", params.category);
  if (params.providerId) sp.set("providerId", params.providerId);
  if (params.limit !== undefined) sp.set("limit", String(params.limit));
  if (params.offset !== undefined) sp.set("offset", String(params.offset));
  const qs = sp.toString();
  return apiFetch<ServicesPage>(`/services${qs ? `?${qs}` : ""}`, { signal });
}

export function listMyServices(params: { limit?: number; offset?: number } = {}, signal?: AbortSignal) {
  const sp = new URLSearchParams();
  if (params.limit !== undefined) sp.set("limit", String(params.limit));
  if (params.offset !== undefined) sp.set("offset", String(params.offset));
  const qs = sp.toString();
  return apiFetch<ServicesPage>(`/services/mine${qs ? `?${qs}` : ""}`, { signal });
}

export function getServiceById(id: string, signal?: AbortSignal) {
  return apiFetch<ProviderService>(`/services/${encodeURIComponent(id)}`, { signal });
}

export function createProviderService(input: ServiceWriteInput) {
  return apiFetch<ProviderService>("/services", { method: "POST", body: JSON.stringify(input) });
}

export function updateProviderService(id: string, input: Partial<ServiceWriteInput>) {
  return apiFetch<ProviderService>(`/services/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deactivateProviderService(id: string) {
  return apiFetch<ProviderService>(`/services/${encodeURIComponent(id)}/deactivate`, { method: "POST" });
}

// --- Live GPS Tracking ---

export function shareLocation(fix: LocationFixInput) {
  return apiFetch<StoredLocation>("/tracking/location", { method: "POST", body: JSON.stringify(fix) });
}

export function getNearbyProviders(origin: { latitude: number; longitude: number; radiusKm?: number }, signal?: AbortSignal) {
  const sp = new URLSearchParams({
    latitude: origin.latitude.toFixed(6),
    longitude: origin.longitude.toFixed(6),
  });
  if (origin.radiusKm !== undefined) sp.set("radiusKm", String(origin.radiusKm));
  return apiFetch<NearbyResponse>(`/tracking/nearby?${sp.toString()}`, { signal });
}

export function listTrackedLocations(signal?: AbortSignal) {
  return apiFetch<{ staleAfterMinutes: number; items: TrackedLocation[] }>("/tracking/locations", { signal });
}

// --- Provider Approval ---

export function getMyProviderApplication(signal?: AbortSignal) {
  return apiFetch<{ application: ProviderApplication | null }>("/profiles/me/provider-application", { signal });
}

export function applyAsProvider() {
  return apiFetch<{ application: ProviderApplication }>("/profiles/me/provider-application", { method: "POST" });
}

export function listProviderApplications(status: ProviderApplicationStatus = "pending", signal?: AbortSignal) {
  return apiFetch<{ items: ProviderApplication[] }>(`/profiles/provider-applications?status=${status}`, { signal });
}

export function decideProviderApplication(userId: string, decision: "approve" | "reject") {
  return apiFetch<{ application: ProviderApplication }>(
    `/profiles/provider-applications/${encodeURIComponent(userId)}/${decision}`,
    { method: "POST" },
  );
}

// --- GoHighLevel Sub-Accounts & Calendars ---

export function getMyGhlAccount(signal?: AbortSignal) {
  return apiFetch<GhlAccountStatus>("/ghl/account", { signal });
}

export function connectGhlAccount(input: GhlConnectInput) {
  return apiFetch<GhlAccountStatus>("/ghl/account", { method: "PUT", body: JSON.stringify(input) });
}

export function disconnectGhlAccount() {
  return apiFetch<GhlAccountStatus>("/ghl/account", { method: "DELETE" });
}

export function listGhlAccounts(signal?: AbortSignal) {
  return apiFetch<{ items: GhlAccountStatus[] }>("/ghl/accounts", { signal });
}

export function listGhlCalendars(providerId?: string, signal?: AbortSignal) {
  const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : "";
  return apiFetch<{ items: GhlCalendar[] }>(`/ghl/calendars${qs}`, { signal });
}

export function getGhlFreeSlots(
  calendarId: string,
  params: { startDate: string; endDate: string; timezone?: string; providerId?: string },
  signal?: AbortSignal,
) {
  const sp = new URLSearchParams({ startDate: params.startDate, endDate: params.endDate });
  if (params.timezone) sp.set("timezone", params.timezone);
  if (params.providerId) sp.set("providerId", params.providerId);
  return apiFetch<GhlAvailability>(`/ghl/calendars/${encodeURIComponent(calendarId)}/free-slots?${sp.toString()}`, { signal });
}

// --- Demo-first fallback datasets (used ONLY when NEXT_PUBLIC_ARK_API_URL or Supabase session is missing) ---

const DEMO_TS = "2026-01-01T12:00:00.000Z";

export function getDemoProviderServices(locale: "es" | "en"): ProviderService[] {
  const es = locale === "es";
  return [
    {
      id: "demo-svc-1",
      providerId: "demo-provider-lente305",
      name: es ? "Sesión editorial + reels en Brickell" : "Editorial shoot + reels in Brickell",
      description: es ? "Fotografía y 2 reels editados en 24h para marca personal o negocio." : "Photography and 2 edited reels delivered in 24h for personal brands or businesses.",
      priceCents: 28000,
      currency: "USD",
      durationMinutes: 120,
      category: "content",
      active: true,
      createdAt: DEMO_TS,
      updatedAt: DEMO_TS,
    },
    {
      id: "demo-svc-2",
      providerId: "demo-provider-bluewater",
      name: es ? "Charter privado 48ft Biscayne Bay" : "48ft Private Charter · Biscayne Bay",
      description: es ? "Capitán certificado, hielo, agua y parada en sandbar para hasta 10 personas." : "Licensed captain, ice, water and sandbar stop for up to 10 guests.",
      priceCents: 125000,
      currency: "USD",
      durationMinutes: 240,
      category: "water",
      active: true,
      createdAt: DEMO_TS,
      updatedAt: DEMO_TS,
    },
    {
      id: "demo-svc-3",
      providerId: "demo-provider-blackcar",
      name: es ? "SUV Escalade con chofer (aeropuerto / eventos)" : "Chauffeured Escalade SUV (airport / events)",
      description: es ? "Traslado privado puerta a puerta en Brickell, Miami Beach y MIA." : "Private door-to-door transfer across Brickell, Miami Beach and MIA.",
      priceCents: 18500,
      currency: "USD",
      durationMinutes: 90,
      category: "transport",
      active: true,
      createdAt: DEMO_TS,
      updatedAt: DEMO_TS,
    },
    {
      id: "demo-svc-4",
      providerId: "demo-provider-chefadri",
      name: es ? "Chef privado · cena de 4 tiempos" : "Private chef · 4-course dinner",
      description: es ? "Menú mediterráneo-caribeño a domicilio, compras y limpieza incluidos." : "In-home Mediterranean-Caribbean menu with grocery shopping and cleanup included.",
      priceCents: 45000,
      currency: "USD",
      durationMinutes: 180,
      category: "dining",
      active: true,
      createdAt: DEMO_TS,
      updatedAt: DEMO_TS,
    },
    {
      id: "demo-svc-5",
      providerId: "demo-provider-noches305",
      name: es ? "Mesa VIP + host en Wynwood / Beach" : "VIP table + host in Wynwood / Beach",
      description: es ? "Coordinación de entrada prioritaria y mesa reservada sin fila." : "Priority entry coordination and reserved table with zero line.",
      priceCents: 35000,
      currency: "USD",
      durationMinutes: 180,
      category: "nightlife",
      active: true,
      createdAt: DEMO_TS,
      updatedAt: DEMO_TS,
    },
    {
      id: "demo-svc-6",
      providerId: "demo-provider-casalimpia",
      name: es ? "Limpieza profunda + turnover Airbnb" : "Deep cleaning + Airbnb turnover",
      description: es ? "Equipo de 2 personas con insumos ecológicos y checklist fotográfico." : "2-person crew with eco supplies and photo checkout checklist.",
      priceCents: 16000,
      currency: "USD",
      durationMinutes: 150,
      category: "home",
      active: true,
      createdAt: DEMO_TS,
      updatedAt: DEMO_TS,
    },
  ];
}

export type DemoNearbyProvider = NearbyProvider & { label: string; area: string; category: ServiceCategory };

export function getDemoNearbyProviders(locale: "es" | "en"): DemoNearbyProvider[] {
  const es = locale === "es";
  return [
    { providerId: "demo-provider-blackcar", label: es ? "Miami Black Car · SUV" : "Miami Black Car · SUV", area: "Brickell", category: "transport", distanceKm: 0.8, ageSeconds: 45 },
    { providerId: "demo-provider-lente305", label: es ? "Lente 305 · Foto y Drone" : "Lente 305 · Photo & Drone", area: "Downtown Miami", category: "content", distanceKm: 1.4, ageSeconds: 120 },
    { providerId: "demo-provider-chefadri", label: es ? "Chef Adrián · Privado" : "Chef Adrián · Private", area: "Coconut Grove", category: "dining", distanceKm: 2.3, ageSeconds: 210 },
    { providerId: "demo-provider-bluewater", label: es ? "Blue Water · Marina" : "Blue Water · Marina", area: "Key Biscayne", category: "water", distanceKm: 3.1, ageSeconds: 310 },
  ];
}

export function getDemoGhlCalendars(locale: "es" | "en"): GhlCalendar[] {
  const es = locale === "es";
  return [
    { id: "demo-cal-1", name: es ? "Reservas Miami · Principal" : "Miami Bookings · Main", description: es ? "Disponibilidad de demostración" : "Demo availability", isActive: true },
    { id: "demo-cal-2", name: es ? "Llamada de cotización (15 min)" : "Quote call (15 min)", description: es ? "Consulta rápida con el proveedor" : "Quick consultation with provider", isActive: true },
  ];
}

export function getDemoGhlSlots(): Record<string, string[]> {
  const isoDay = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };
  return {
    [isoDay(1)]: ["10:00", "12:30", "15:00", "17:30"],
    [isoDay(2)]: ["11:00", "14:00", "16:30"],
  };
}

export function formatCents(cents: number, currency: string, locale: "es" | "en") {
  try {
    return new Intl.NumberFormat(locale === "es" ? "es-US" : "en-US", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
    }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
  }
}
