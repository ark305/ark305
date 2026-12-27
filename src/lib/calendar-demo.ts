import type { Locale } from "@/lib/locale";

export type CalendarId = "ark" | "personal" | "itaka";
export type CalendarView = "month" | "week" | "day" | "agenda";

export type CalEvent = {
  id: string;
  title: string;
  calendar: CalendarId;
  date: string; // YYYY-MM-DD (local)
  start: string; // HH:MM
  end: string; // HH:MM
  location?: string;
  /** true for events created on this device; seed events are fictional DEMO data. */
  local?: boolean;
};

export const CALENDAR_STYLE: Record<CalendarId, { dot: string; chip: string; block: string }> = {
  ark: {
    dot: "bg-[#c9a24b]",
    chip: "border-[#c9a24b]/40 bg-[#c9a24b]/12 text-[#e2c47a]",
    block: "border-l-[#c9a24b] bg-[#c9a24b]/16 text-[#f1dca6]",
  },
  personal: {
    dot: "bg-sky-400",
    chip: "border-sky-400/35 bg-sky-400/10 text-sky-200",
    block: "border-l-sky-400 bg-sky-400/14 text-sky-100",
  },
  itaka: {
    dot: "bg-emerald-400",
    chip: "border-emerald-400/35 bg-emerald-400/10 text-emerald-200",
    block: "border-l-emerald-400 bg-emerald-400/14 text-emerald-100",
  },
};

export function calendarLabel(id: CalendarId, locale: Locale): string {
  if (id === "ark") return "ARK";
  if (id === "itaka") return "Itaka";
  return locale === "es" ? "Personal" : "Personal";
}

export const pad2 = (n: number) => String(n).padStart(2, "0");

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function fromIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function addDays(d: Date, n: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + n);
  return next;
}

export function addMonths(d: Date, n: number): Date {
  const next = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(d.getDate(), lastDay));
  return next;
}

export function weekStartIndex(locale: Locale): number {
  return locale === "es" ? 1 : 0;
}

export function startOfWeek(d: Date, locale: Locale): Date {
  const diff = (d.getDay() - weekStartIndex(locale) + 7) % 7;
  return addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -diff);
}

export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function compareEvents(a: CalEvent, b: CalEvent): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  return minutesOf(a.start) - minutesOf(b.start);
}

/** Fictional DEMO events generated relative to the current week (no real people, no live sync). */
export function buildSeedEvents(today: Date, locale: Locale): CalEvent[] {
  const es = locale === "es";
  const base = startOfWeek(today, locale);
  const day = (offset: number) => toIsoDate(addDays(base, offset));
  return [
    { id: "seed-1", calendar: "ark", date: day(0), start: "09:00", end: "10:00", title: es ? "Revisión semanal de bundles" : "Weekly bundle review", location: "ARK HQ (demo)" },
    { id: "seed-2", calendar: "personal", date: day(0), start: "18:30", end: "19:30", title: es ? "Gimnasio" : "Gym", location: "San Jose" },
    { id: "seed-3", calendar: "itaka", date: day(1), start: "13:00", end: "14:30", title: es ? "Revisión creativa · Sprint de contenido" : "Creative review · Content sprint", location: "Studio B (demo)" },
    { id: "seed-4", calendar: "ark", date: day(2), start: "10:30", end: "11:30", title: es ? "Llamada cliente DEMO · Paquete comercial" : "DEMO client call · Growth bundle" },
    { id: "seed-5", calendar: "ark", date: day(2), start: "15:00", end: "16:00", title: es ? "Onboarding proveedor (demo)" : "Provider onboarding (demo)" },
    { id: "seed-6", calendar: "personal", date: day(3), start: "08:00", end: "08:45", title: es ? "Desayuno familiar" : "Family breakfast" },
    { id: "seed-7", calendar: "itaka", date: day(3), start: "19:00", end: "21:00", title: es ? "Evento Itaka · Networking IRL" : "Itaka event · IRL networking", location: "San Jose (demo)" },
    { id: "seed-8", calendar: "ark", date: day(4), start: "09:00", end: "10:00", title: es ? "SUV ejecutiva · Recogida aeropuerto" : "Executive SUV · Airport pickup", location: "SJC (demo)" },
    { id: "seed-9", calendar: "personal", date: day(4), start: "19:00", end: "21:00", title: es ? "Cena con chef privado" : "Private chef dinner" },
    { id: "seed-10", calendar: "itaka", date: day(5), start: "11:00", end: "12:30", title: es ? "Sesión de fotos editorial" : "Editorial photo shoot" },
    { id: "seed-11", calendar: "ark", date: day(8), start: "14:00", end: "15:00", title: es ? "Planificación de metas Q1" : "Q1 goals planning" },
    { id: "seed-12", calendar: "personal", date: day(10), start: "17:00", end: "18:00", title: es ? "Cita médica (demo)" : "Doctor appointment (demo)" },
    { id: "seed-13", calendar: "itaka", date: day(12), start: "18:00", end: "20:00", title: es ? "Liga Itaka · Territorio San Jose" : "Itaka league · San Jose territory" },
    { id: "seed-14", calendar: "ark", date: day(-3), start: "16:00", end: "17:00", title: es ? "Retro de proveedores" : "Provider retro" },
  ];
}

const STORAGE_PREFIX = "ark305.calendar.local_events.v1";
const MAX_LOCAL_EVENTS = 200;

function storageKey(scope?: string | null) {
  return `${STORAGE_PREFIX}:${scope || "guest"}`;
}

function isCalEvent(v: unknown): v is CalEvent {
  if (!v || typeof v !== "object") return false;
  const e = v as Record<string, unknown>;
  return (
    typeof e.id === "string" &&
    typeof e.title === "string" &&
    (e.calendar === "ark" || e.calendar === "personal" || e.calendar === "itaka") &&
    typeof e.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(e.date) &&
    typeof e.start === "string" &&
    /^\d{2}:\d{2}$/.test(e.start) &&
    typeof e.end === "string" &&
    /^\d{2}:\d{2}$/.test(e.end)
  );
}

export function loadLocalEvents(scope?: string | null): CalEvent[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(scope));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isCalEvent).map((e) => ({ ...e, local: true }));
  } catch {
    return [];
  }
}

export function saveLocalEvents(events: CalEvent[], scope?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = events.filter((e) => e.local).slice(-MAX_LOCAL_EVENTS);
    window.localStorage.setItem(storageKey(scope), JSON.stringify(trimmed));
  } catch {
    // Storage full or unavailable: keep in-memory only.
  }
}
