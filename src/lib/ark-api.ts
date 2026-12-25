"use client";

import { createClient } from "./supabase/client";
import { supabaseReady } from "./supabase/config";

export const ARK_API_URL = (process.env.NEXT_PUBLIC_ARK_API_URL ?? "").replace(/\/+$/, "");
export const arkApiReady = Boolean(ARK_API_URL);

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
  const token = await getAccessToken();
  if (!token) {
    throw new ArkApiError(401, "unauthorized", "Sign in required");
  }
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(`${ARK_API_URL}${path}`, { ...init, headers, cache: "no-store" });
  const text = await res.text();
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

export function searchServices(params: { q?: string; category?: ServiceCategory; providerId?: string; limit?: number; offset?: number } = {}) {
  const sp = new URLSearchParams();
  if (params.q?.trim()) sp.set("q", params.q.trim());
  if (params.category) sp.set("category", params.category);
  if (params.providerId) sp.set("providerId", params.providerId);
  if (params.limit !== undefined) sp.set("limit", String(params.limit));
  if (params.offset !== undefined) sp.set("offset", String(params.offset));
  const qs = sp.toString();
  return apiFetch<ServicesPage>(`/services${qs ? `?${qs}` : ""}`);
}

export function listMyServices(params: { limit?: number; offset?: number } = {}) {
  const sp = new URLSearchParams();
  if (params.limit !== undefined) sp.set("limit", String(params.limit));
  if (params.offset !== undefined) sp.set("offset", String(params.offset));
  const qs = sp.toString();
  return apiFetch<ServicesPage>(`/services/mine${qs ? `?${qs}` : ""}`);
}

export function getServiceById(id: string) {
  return apiFetch<ProviderService>(`/services/${encodeURIComponent(id)}`);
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

export function getNearbyProviders(origin: { latitude: number; longitude: number; radiusKm?: number }) {
  const sp = new URLSearchParams({
    latitude: origin.latitude.toFixed(6),
    longitude: origin.longitude.toFixed(6),
  });
  if (origin.radiusKm !== undefined) sp.set("radiusKm", String(origin.radiusKm));
  return apiFetch<NearbyResponse>(`/tracking/nearby?${sp.toString()}`);
}

export function listTrackedLocations() {
  return apiFetch<{ staleAfterMinutes: number; items: TrackedLocation[] }>("/tracking/locations");
}

// --- Provider Approval ---

export function getMyProviderApplication() {
  return apiFetch<{ application: ProviderApplication | null }>("/profiles/me/provider-application");
}

export function applyAsProvider() {
  return apiFetch<{ application: ProviderApplication }>("/profiles/me/provider-application", { method: "POST" });
}

export function listProviderApplications(status: ProviderApplicationStatus = "pending") {
  return apiFetch<{ items: ProviderApplication[] }>(`/profiles/provider-applications?status=${status}`);
}

export function decideProviderApplication(userId: string, decision: "approve" | "reject") {
  return apiFetch<{ application: ProviderApplication }>(
    `/profiles/provider-applications/${encodeURIComponent(userId)}/${decision}`,
    { method: "POST" },
  );
}

// --- GoHighLevel Sub-Accounts & Calendars ---

export function getMyGhlAccount() {
  return apiFetch<GhlAccountStatus>("/ghl/account");
}

export function connectGhlAccount(input: GhlConnectInput) {
  return apiFetch<GhlAccountStatus>("/ghl/account", { method: "PUT", body: JSON.stringify(input) });
}

export function disconnectGhlAccount() {
  return apiFetch<GhlAccountStatus>("/ghl/account", { method: "DELETE" });
}

export function listGhlAccounts() {
  return apiFetch<{ items: GhlAccountStatus[] }>("/ghl/accounts");
}

export function listGhlCalendars(providerId?: string) {
  const qs = providerId ? `?providerId=${encodeURIComponent(providerId)}` : "";
  return apiFetch<{ items: GhlCalendar[] }>(`/ghl/calendars${qs}`);
}

export function getGhlFreeSlots(calendarId: string, params: { startDate: string; endDate: string; timezone?: string; providerId?: string }) {
  const sp = new URLSearchParams({ startDate: params.startDate, endDate: params.endDate });
  if (params.timezone) sp.set("timezone", params.timezone);
  if (params.providerId) sp.set("providerId", params.providerId);
  return apiFetch<GhlAvailability>(`/ghl/calendars/${encodeURIComponent(calendarId)}/free-slots?${sp.toString()}`);
}

// --- Demo-first fallback datasets (clearly labeled in UI when API/session is unavailable) ---

const NOW_ISO = "2026-12-24T16:00:00.000Z";

export const DEMO_PROVIDER_SERVICES: ProviderService[] = [
  {
    id: "demo-svc-1",
    providerId: "demo-provider-lente305",
    name: "Sesión editorial + reels en Brickell",
    description: "Fotografía y 2 reels editados en 24h para marca personal o negocio.",
    priceCents: 28000,
    currency: "USD",
    durationMinutes: 120,
    category: "content",
    active: true,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: "demo-svc-2",
    providerId: "demo-provider-bluewater",
    name: "Charter privado 48ft Biscayne Bay",
    description: "Capitán certificado, hielo, agua y parada en sandbar para hasta 10 personas.",
    priceCents: 125000,
    currency: "USD",
    durationMinutes: 240,
    category: "water",
    active: true,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: "demo-svc-3",
    providerId: "demo-provider-blackcar",
    name: "SUV Escalade con chofer (aeropuerto / eventos)",
    description: "Traslado privado puerta a puerta en Brickell, Miami Beach y MIA.",
    priceCents: 18500,
    currency: "USD",
    durationMinutes: 90,
    category: "transport",
    active: true,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: "demo-svc-4",
    providerId: "demo-provider-chefadri",
    name: "Chef privado · cena de 4 tiempos",
    description: "Menú mediterráneo-caribeño a domicilio, compras y limpieza incluidos.",
    priceCents: 45000,
    currency: "USD",
    durationMinutes: 180,
    category: "dining",
    active: true,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: "demo-svc-5",
    providerId: "demo-provider-noches305",
    name: "Mesa VIP + host en Wynwood / Beach",
    description: "Coordinación de entrada prioritaria y mesa reservada sin fila.",
    priceCents: 35000,
    currency: "USD",
    durationMinutes: 180,
    category: "nightlife",
    active: true,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: "demo-svc-6",
    providerId: "demo-provider-casalimpia",
    name: "Limpieza profunda + turnover Airbnb",
    description: "Equipo de 2 personas con insumos ecológicos y checklist fotográfico.",
    priceCents: 16000,
    currency: "USD",
    durationMinutes: 150,
    category: "home",
    active: true,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
];

export const DEMO_NEARBY_PROVIDERS: (NearbyProvider & { label: string; category: ServiceCategory })[] = [
  { providerId: "demo-provider-blackcar", label: "Miami Black Car · SUV", category: "transport", distanceKm: 0.8, ageSeconds: 45, latitude: 25.7652, longitude: -80.1936 },
  { providerId: "demo-provider-lente305", label: "Lente 305 · Foto & Drone", category: "content", distanceKm: 1.4, ageSeconds: 120, latitude: 25.7711, longitude: -80.1889 },
  { providerId: "demo-provider-chefadri", label: "Chef Adrián · Privado", category: "dining", distanceKm: 2.3, ageSeconds: 210, latitude: 25.7512, longitude: -80.2041 },
  { providerId: "demo-provider-bluewater", label: "Blue Water · Marina", category: "water", distanceKm: 3.1, ageSeconds: 310, latitude: 25.7782, longitude: -80.1755 },
];

export const DEMO_GHL_CALENDARS: GhlCalendar[] = [
  { id: "demo-cal-1", name: "Reservas Miami · Principal", description: "Disponibilidad en vivo (demo)", isActive: true },
  { id: "demo-cal-2", name: "Llamada de cotización (15 min)", description: "Consulta rápida con el proveedor", isActive: true },
];

export const DEMO_GHL_SLOTS: Record<string, string[]> = {
  "2026-12-26": ["10:00", "12:30", "15:00", "17:30"],
  "2026-12-27": ["11:00", "14:00", "16:30"],
};

export const DEMO_PROVIDER_APPLICATIONS: ProviderApplication[] = [
  {
    userId: "demo-applicant-1",
    status: "pending",
    requestedAt: NOW_ISO,
    decidedAt: null,
    profile: { handle: "miami.detailing", name: "Carlos Vega", kind: "member" },
  },
  {
    userId: "demo-applicant-2",
    status: "pending",
    requestedAt: NOW_ISO,
    decidedAt: null,
    profile: { handle: "sunset.sax", name: "Valeria Cruz", kind: "creator" },
  },
];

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
