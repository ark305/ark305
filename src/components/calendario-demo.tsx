"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  addDays,
  addMonths,
  buildSeedEvents,
  CALENDAR_STYLE,
  calendarLabel,
  compareEvents,
  fromIsoDate,
  loadLocalEvents,
  MAX_LOCAL_EVENTS,
  minutesOf,
  saveLocalEvents,
  startOfWeek,
  toIsoDate,
  type CalendarId,
  type CalendarView,
  type CalEvent,
} from "@/lib/calendar-demo";
import type { Locale } from "@/lib/locale";
import { savePref } from "@/lib/prefs";
import { useToast } from "./toast";

function formatMonthTitle(d: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "es" ? "es-US" : "en-US", {
    month: "long",
    year: "numeric",
  }).format(d);
}

function formatDayTitle(d: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "es" ? "es-US" : "en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(d);
}

function formatShortWeekday(d: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "es" ? "es-US" : "en-US", {
    weekday: "short",
  })
    .format(d)
    .replace(".", "");
}

function formatDateHeading(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "es" ? "es-US" : "en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(fromIsoDate(iso));
}

export function CalendarioDemo({
  locale,
  viewerScope,
  initialDateIso,
}: {
  locale: Locale;
  viewerScope: string;
  initialDateIso: string;
}) {
  const es = locale === "es";
  const router = useRouter();
  const { show } = useToast();

  const [todayIso, setTodayIso] = useState<string>(initialDateIso);
  const todayDate = useMemo(() => fromIsoDate(todayIso), [todayIso]);
  const [view, setView] = useState<CalendarView>("month");
  const [cursorIso, setCursorIso] = useState<string>(initialDateIso);
  const [selectedIso, setSelectedIso] = useState<string>(initialDateIso);
  const [search, setSearch] = useState("");
  const [enabled, setEnabled] = useState<Record<CalendarId, boolean>>({
    ark: true,
    personal: true,
    itaka: true,
  });
  const [localEvents, setLocalEvents] = useState<CalEvent[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [activeEvent, setActiveEvent] = useState<CalEvent | null>(null);
  const createDialogRef = useRef<HTMLFormElement | null>(null);
  const detailDialogRef = useRef<HTMLDivElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialogEl = createOpen ? createDialogRef.current : activeEvent ? detailDialogRef.current : null;
    if (!dialogEl) return;
    prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusableSelector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusables = () => Array.from(dialogEl.querySelectorAll<HTMLElement>(focusableSelector));
    const first = focusables()[0];
    (first ?? dialogEl).focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (createOpen) setCreateOpen(false);
        else setActiveEvent(null);
        return;
      }
      if (e.key === "Tab") {
        const items = focusables();
        if (items.length === 0) {
          e.preventDefault();
          return;
        }
        const firstItem = items[0];
        const lastItem = items[items.length - 1];
        if (e.shiftKey && document.activeElement === firstItem) {
          e.preventDefault();
          lastItem.focus();
        } else if (!e.shiftKey && document.activeElement === lastItem) {
          e.preventDefault();
          firstItem.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      prevFocusRef.current?.focus();
    };
  }, [createOpen, activeEvent]);

  // Create form state
  const [draftTitle, setDraftTitle] = useState("");
  const [draftCalendar, setDraftCalendar] = useState<CalendarId>("ark");
  const [draftDate, setDraftDate] = useState(initialDateIso);
  const [draftStart, setDraftStart] = useState("10:00");
  const [draftEnd, setDraftEnd] = useState("11:00");
  const [draftLocation, setDraftLocation] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const clientToday = toIsoDate(new Date());
      if (clientToday !== initialDateIso) {
        setTodayIso(clientToday);
        setCursorIso((prev) => (prev === initialDateIso ? clientToday : prev));
        setSelectedIso((prev) => (prev === initialDateIso ? clientToday : prev));
        setDraftDate((prev) => (prev === initialDateIso ? clientToday : prev));
      }
      setLocalEvents(loadLocalEvents(viewerScope));
    });
    const onStorage = () => {
      if (active) setLocalEvents(loadLocalEvents(viewerScope));
    };
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
    };
  }, [viewerScope, initialDateIso]);

  const seedEvents = useMemo(() => buildSeedEvents(todayDate, locale), [todayDate, locale]);
  const allEvents = useMemo(() => [...seedEvents, ...localEvents].sort(compareEvents), [seedEvents, localEvents]);

  const counts = useMemo(() => {
    const c: Record<CalendarId, number> = { ark: 0, personal: 0, itaka: 0 };
    for (const ev of allEvents) c[ev.calendar] += 1;
    return c;
  }, [allEvents]);

  const visibleEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEvents.filter((ev) => {
      if (!enabled[ev.calendar]) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        (ev.location ?? "").toLowerCase().includes(q) ||
        calendarLabel(ev.calendar, locale).toLowerCase().includes(q)
      );
    });
  }, [allEvents, enabled, search, locale]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    for (const ev of visibleEvents) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [visibleEvents]);

  const cursorDate = useMemo(() => fromIsoDate(cursorIso), [cursorIso]);

  const switchLocale = (next: Locale) => {
    if (next === locale) return;
    savePref("lang", next);
    router.refresh();
  };

  const stepPeriod = (dir: -1 | 1) => {
    const next =
      view === "month"
        ? addMonths(cursorDate, dir)
        : view === "week"
          ? addDays(cursorDate, dir * 7)
          : addDays(cursorDate, dir);
    const iso = toIsoDate(next);
    setCursorIso(iso);
    setSelectedIso(iso);
  };

  const jumpToday = () => {
    const nowIso = toIsoDate(new Date());
    setTodayIso(nowIso);
    setCursorIso(nowIso);
    setSelectedIso(nowIso);
  };

  const openCreateModal = (dateIso = selectedIso) => {
    setDraftTitle("");
    setDraftCalendar("ark");
    setDraftDate(dateIso);
    setDraftStart("10:00");
    setDraftEnd("11:00");
    setDraftLocation("");
    setFormError(null);
    setCreateOpen(true);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draftTitle.trim();
    if (!title) {
      setFormError(es ? "Escribe un título para el evento." : "Enter an event title.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draftDate) || !/^\d{2}:\d{2}$/.test(draftStart) || !/^\d{2}:\d{2}$/.test(draftEnd)) {
      setFormError(es ? "Selecciona fecha y horas válidas." : "Select a valid date and time range.");
      return;
    }
    if (minutesOf(draftEnd) <= minutesOf(draftStart)) {
      setFormError(es ? "La hora de fin debe ser posterior a la de inicio." : "End time must be after start time.");
      return;
    }
    if (localEvents.length >= MAX_LOCAL_EVENTS) {
      setFormError(
        es
          ? `Límite de ${MAX_LOCAL_EVENTS} eventos DEMO locales alcanzado. Elimina uno para crear otro.`
          : `Limit of ${MAX_LOCAL_EVENTS} local DEMO events reached. Delete one before creating another.`,
      );
      return;
    }
    const safeTitle = Array.from(title).slice(0, 120).join("");
    const trimmedLoc = draftLocation.trim();
    const safeLocation = trimmedLoc ? Array.from(trimmedLoc).slice(0, 80).join("") : undefined;
    const created: CalEvent = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: safeTitle,
      calendar: draftCalendar,
      date: draftDate,
      start: draftStart,
      end: draftEnd,
      location: safeLocation,
      local: true,
    };
    const next = [...localEvents, created];
    const persisted = saveLocalEvents(next, viewerScope);
    if (!persisted) {
      setFormError(
        es
          ? "No se pudo guardar en localStorage (almacenamiento lleno o bloqueado)."
          : "Could not save to localStorage (storage full or blocked).",
      );
      return;
    }
    setLocalEvents(next);
    setEnabled((prev) => ({ ...prev, [draftCalendar]: true }));
    setSelectedIso(draftDate);
    setCursorIso(draftDate);
    setCreateOpen(false);
    show(es ? "Evento guardado solo en DEMO local (sin sync externo)." : "Event saved in local DEMO only (no external sync).");
  };

  const deleteLocalEvent = (id: string) => {
    const next = localEvents.filter((ev) => ev.id !== id);
    const persisted = saveLocalEvents(next, viewerScope);
    if (!persisted) {
      show(
        es
          ? "No se pudo actualizar localStorage; el evento podría reaparecer al recargar."
          : "Could not update localStorage; the event could reappear after reload.",
      );
      return;
    }
    setLocalEvents(next);
    setActiveEvent(null);
    show(es ? "Evento DEMO eliminado." : "DEMO event deleted.");
  };

  // Month grid (6 weeks = 42 cells)
  const monthCells = useMemo(() => {
    const firstOfMonth = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
    const gridStart = startOfWeek(firstOfMonth, locale);
    return Array.from({ length: 42 }, (_, i) => {
      const d = addDays(gridStart, i);
      return {
        date: d,
        iso: toIsoDate(d),
        inMonth: d.getMonth() === cursorDate.getMonth(),
      };
    });
  }, [cursorDate, locale]);

  // Week days (7 days)
  const weekDays = useMemo(() => {
    const start = startOfWeek(cursorDate, locale);
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i);
      return { date: d, iso: toIsoDate(d) };
    });
  }, [cursorDate, locale]);

  // Agenda grouped dates
  const agendaGroups = useMemo(() => {
    const dates = Array.from(eventsByDate.keys()).sort();
    return dates.map((iso) => ({ iso, items: eventsByDate.get(iso) ?? [] }));
  }, [eventsByDate]);

  const selectedDayEvents = eventsByDate.get(selectedIso) ?? [];

  const periodHeading =
    view === "month"
      ? formatMonthTitle(cursorDate, locale)
      : view === "week"
        ? `${formatDateHeading(weekDays[0].iso, locale)} – ${formatDateHeading(weekDays[6].iso, locale)}`
        : view === "day"
          ? formatDayTitle(cursorDate, locale)
          : es
            ? "Agenda próxima"
            : "Upcoming agenda";

  return (
    <div className="flex flex-col gap-5 px-4 pt-6 pb-12 md:px-6">
      {/* Top Bar: Title + DEMO Pill + ES/EN */}
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-[28px] leading-none font-semibold tracking-[-0.02em] text-white">
              {es ? "Calendario" : "Calendar"}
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
              onClick={() => openCreateModal(selectedIso)}
              className="h-9 shrink-0 whitespace-nowrap rounded-full bg-[#c9a24b] px-3 text-xs font-bold text-black transition-opacity hover:opacity-90"
            >
              + {es ? "Evento" : "Event"}
            </button>
          </div>
        </div>

        {/* Honest DEMO notice — zero fake-live sync claims */}
        <div className="rounded-2xl border border-[#c9a24b]/30 bg-[#c9a24b]/[0.07] px-3.5 py-2 text-[12px] text-cream">
          <strong className="mr-1.5 text-[#c9a24b]">DEMO</strong>
          {es
            ? "Agenda local ficticia. Sin sincronización live con Google Calendar ni HighLevel."
            : "Local fictional schedule. No live Google Calendar or HighLevel sync."}
        </div>

        {/* View Switcher: Month / Week / Day / Agenda */}
        <div
          className="grid grid-cols-4 gap-1 rounded-full border border-white/12 bg-white/[0.03] p-1 text-xs font-semibold"
          role="tablist"
          aria-label={es ? "Vistas de calendario" : "Calendar views"}
        >
          {(
            [
              { id: "month", label: es ? "Mes" : "Month" },
              { id: "week", label: es ? "Semana" : "Week" },
              { id: "day", label: es ? "Día" : "Day" },
              { id: "agenda", label: "Agenda" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={view === tab.id}
              onClick={() => setView(tab.id)}
              className={`h-8 rounded-full transition-colors ${
                view === tab.id ? "bg-white text-black" : "text-mute hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search (16px to prevent iOS zoom) + Calendar Toggles */}
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={es ? "Buscar evento, lugar o bloque…" : "Search event, location, or block…"}
            aria-label={es ? "Buscar en calendario" : "Search calendar"}
            className="h-10 w-full rounded-full border border-white/14 bg-white/[0.04] px-4 text-[16px] text-white placeholder:text-mute outline-none focus:border-[#c9a24b]/50 md:max-w-[300px]"
          />

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={es ? "Filtrar calendarios" : "Toggle calendars"}>
            {(["ark", "personal", "itaka"] as const).map((cal) => {
              const on = enabled[cal];
              const style = CALENDAR_STYLE[cal];
              return (
                <button
                  key={cal}
                  type="button"
                  onClick={() => setEnabled((prev) => ({ ...prev, [cal]: !prev[cal] }))}
                  aria-pressed={on}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-opacity ${
                    on ? style.chip : "border-white/10 bg-white/[0.02] text-mute opacity-55"
                  }`}
                >
                  <span className={`size-2 rounded-full ${style.dot}`} aria-hidden />
                  <span>{calendarLabel(cal, locale)}</span>
                  <span className="text-[10px] opacity-80 tabular-nums">{counts[cal]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Period Navigation */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={jumpToday}
              className="rounded-full border border-white/15 px-3 py-1 text-xs font-semibold text-cream hover:border-white/35"
            >
              {es ? "Hoy" : "Today"}
            </button>
            {view !== "agenda" && (
              <>
                <button
                  type="button"
                  onClick={() => stepPeriod(-1)}
                  aria-label={es ? "Anterior" : "Previous"}
                  className="flex size-8 items-center justify-center rounded-full border border-white/12 text-sm text-cream hover:border-white/30"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() => stepPeriod(1)}
                  aria-label={es ? "Siguiente" : "Next"}
                  className="flex size-8 items-center justify-center rounded-full border border-white/12 text-sm text-cream hover:border-white/30"
                >
                  ›
                </button>
              </>
            )}
          </div>
          <p className="truncate text-sm font-semibold capitalize text-white">{periodHeading}</p>
        </div>
      </header>

      {/* MONTH VIEW */}
      {view === "month" && (
        <section className="flex flex-col gap-4">
          <div className="overflow-hidden rounded-[22px] border border-white/12 bg-white/[0.02]">
            <div className="grid grid-cols-7 border-b border-white/10 text-center text-[11px] font-semibold uppercase text-mute">
              {weekDays.map((wd) => (
                <div key={wd.iso} className="py-2">
                  {formatShortWeekday(wd.date, locale)}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {monthCells.map((cell) => {
                const dayEvents = eventsByDate.get(cell.iso) ?? [];
                const isToday = cell.iso === todayIso;
                const isSelected = cell.iso === selectedIso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      setSelectedIso(cell.iso);
                      setCursorIso(cell.iso);
                    }}
                    className={`flex min-h-[58px] flex-col items-start gap-1 border-r border-b border-white/[0.06] p-1.5 text-left transition-colors md:min-h-[82px] md:p-2 ${
                      isSelected
                        ? "bg-[#c9a24b]/14"
                        : cell.inMonth
                          ? "hover:bg-white/[0.04]"
                          : "bg-white/[0.01] opacity-40"
                    }`}
                  >
                    <span
                      className={`flex size-6 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${
                        isToday ? "bg-[#c9a24b] text-black" : isSelected ? "text-[#c9a24b]" : "text-cream"
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>
                    {dayEvents.length > 0 && (
                      <>
                        <div className="flex flex-wrap gap-1 md:hidden">
                          {dayEvents.slice(0, 3).map((ev) => (
                            <span key={ev.id} className={`size-1.5 rounded-full ${CALENDAR_STYLE[ev.calendar].dot}`} />
                          ))}
                        </div>
                        <div className="hidden w-full flex-col gap-0.5 md:flex">
                          {dayEvents.slice(0, 2).map((ev) => (
                            <span
                              key={ev.id}
                              className={`truncate rounded px-1 py-0.5 text-[10px] font-medium border-l-2 ${CALENDAR_STYLE[ev.calendar].block}`}
                            >
                              {ev.start} {ev.title}
                            </span>
                          ))}
                          {dayEvents.length > 2 && (
                            <span className="text-[10px] text-mute">+{dayEvents.length - 2}</span>
                          )}
                        </div>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Panel */}
          <div className="flex flex-col gap-2.5 rounded-[22px] border border-white/10 bg-white/[0.025] p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold capitalize text-white">
                {formatDayTitle(fromIsoDate(selectedIso), locale)}
              </h2>
              <button
                type="button"
                onClick={() => openCreateModal(selectedIso)}
                className="text-xs font-semibold text-[#c9a24b] hover:underline"
              >
                + {es ? "Añadir aquí" : "Add here"}
              </button>
            </div>
            {selectedDayEvents.length === 0 ? (
              <p className="text-xs text-mute">
                {es ? "Sin eventos DEMO para este día." : "No DEMO events for this day."}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {selectedDayEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setActiveEvent(ev)}
                    className={`flex items-center justify-between gap-3 rounded-2xl border-l-4 px-3.5 py-2.5 text-left transition-opacity hover:opacity-90 ${CALENDAR_STYLE[ev.calendar].block}`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-white">{ev.title}</p>
                      <p className="truncate text-[11px] opacity-80 tabular-nums">
                        {ev.start}–{ev.end}
                        {ev.location ? ` · ${ev.location}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[10px] font-semibold">
                      {calendarLabel(ev.calendar, locale)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* WEEK VIEW */}
      {view === "week" && (
        <section className="grid grid-cols-1 gap-2.5 md:grid-cols-7">
          {weekDays.map((wd) => {
            const list = eventsByDate.get(wd.iso) ?? [];
            const isToday = wd.iso === todayIso;
            return (
              <div
                key={wd.iso}
                className={`flex flex-col gap-2 rounded-[18px] border p-3 ${
                  isToday ? "border-[#c9a24b]/45 bg-[#c9a24b]/[0.06]" : "border-white/10 bg-white/[0.025]"
                }`}
              >
                <div className="flex items-center justify-between md:flex-col md:items-start md:gap-0.5">
                  <span className="text-[11px] font-semibold uppercase text-mute">
                    {formatShortWeekday(wd.date, locale)}
                  </span>
                  <span
                    className={`text-sm font-bold tabular-nums ${isToday ? "text-[#c9a24b]" : "text-white"}`}
                  >
                    {wd.date.getDate()}
                  </span>
                </div>
                {list.length === 0 ? (
                  <p className="text-[11px] text-mute">—</p>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {list.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setActiveEvent(ev)}
                        className={`flex flex-col gap-0.5 rounded-xl border-l-2 px-2 py-1.5 text-left text-[11px] ${CALENDAR_STYLE[ev.calendar].block}`}
                      >
                        <span className="font-semibold text-white">{ev.title}</span>
                        <span className="text-[10px] opacity-80 tabular-nums">
                          {ev.start}–{ev.end}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* DAY VIEW (Hourly Timeline, dynamically includes early/late events) */}
      {view === "day" && (() => {
        const dayList = eventsByDate.get(cursorIso) ?? [];
        const eventHours = dayList.map((ev) => Number(ev.start.split(":")[0]));
        const minH = eventHours.length > 0 ? Math.min(7, ...eventHours) : 7;
        const maxH = eventHours.length > 0 ? Math.max(21, ...eventHours) : 21;
        const hours = Array.from({ length: maxH - minH + 1 }, (_, i) => i + minH);
        return (
        <section className="flex flex-col divide-y divide-white/[0.07] rounded-[22px] border border-white/12 bg-white/[0.02]">
          {hours.map((h) => {
            const label = `${String(h).padStart(2, "0")}:00`;
            const slotEvents = dayList.filter((ev) => Number(ev.start.split(":")[0]) === h);
            return (
              <div key={h} className="flex min-h-[50px] items-start gap-3 px-3.5 py-2">
                <span className="w-11 shrink-0 pt-0.5 text-[11px] font-semibold text-mute tabular-nums">{label}</span>
                <div className="flex min-w-0 grow flex-col gap-1.5">
                  {slotEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setActiveEvent(ev)}
                      className={`flex items-center justify-between gap-2 rounded-xl border-l-4 px-3 py-2 text-left ${CALENDAR_STYLE[ev.calendar].block}`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-white">{ev.title}</p>
                        <p className="truncate text-[11px] opacity-80 tabular-nums">
                          {ev.start}–{ev.end}
                          {ev.location ? ` · ${ev.location}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 text-[10px] font-semibold">{calendarLabel(ev.calendar, locale)}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
        );
      })()}

      {/* AGENDA VIEW */}
      {view === "agenda" && (
        <section className="flex flex-col gap-3">
          {agendaGroups.length === 0 ? (
            <div className="rounded-[22px] border border-white/10 bg-white/[0.025] p-6 text-center text-xs text-mute">
              {es ? "No hay eventos DEMO con los filtros actuales." : "No DEMO events match the current filters."}
            </div>
          ) : (
            agendaGroups.map((group) => (
              <div key={group.iso} className="flex flex-col gap-2 rounded-[20px] border border-white/10 bg-white/[0.025] p-4">
                <h2 className="text-xs font-bold tracking-wide uppercase text-[#c9a24b]">
                  {formatDateHeading(group.iso, locale)}
                </h2>
                <div className="flex flex-col gap-2">
                  {group.items.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setActiveEvent(ev)}
                      className={`flex items-center justify-between gap-3 rounded-xl border-l-4 px-3 py-2 text-left ${CALENDAR_STYLE[ev.calendar].block}`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-white">{ev.title}</p>
                        <p className="truncate text-[11px] opacity-80 tabular-nums">
                          {ev.start}–{ev.end}
                          {ev.location ? ` · ${ev.location}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 text-[10px] font-semibold">
                        {calendarLabel(ev.calendar, locale)}
                        {ev.local ? " · Local" : ""}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* EVENT DETAIL SHEET */}
      {activeEvent && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm md:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={activeEvent.title}
        >
          <div
            ref={detailDialogRef}
            tabIndex={-1}
            className="flex w-full max-w-[440px] flex-col gap-4 rounded-[26px] border border-white/14 bg-[#0D0E10] p-5 outline-none"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <span className={`w-fit rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${CALENDAR_STYLE[activeEvent.calendar].chip}`}>
                  {calendarLabel(activeEvent.calendar, locale)} · DEMO
                </span>
                <h3 className="text-base font-semibold text-white">{activeEvent.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveEvent(null)}
                aria-label={es ? "Cerrar" : "Close"}
                className="rounded-full px-2 py-1 text-sm text-mute hover:text-white"
              >
                ×
              </button>
            </div>

            <div className="flex flex-col gap-1 text-xs text-cream">
              <p className="tabular-nums">
                {formatDateHeading(activeEvent.date, locale)} · {activeEvent.start}–{activeEvent.end}
              </p>
              {activeEvent.location && <p className="text-mute">{activeEvent.location}</p>}
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href={`/?view=chat&q=${encodeURIComponent(
                  es
                    ? `Organiza y prepara este bloque de calendario: ${activeEvent.title} (${activeEvent.date} ${activeEvent.start})`
                    : `Prepare and coordinate this calendar block: ${activeEvent.title} (${activeEvent.date} ${activeEvent.start})`,
                )}`}
                className="flex h-10 grow items-center justify-center rounded-full bg-[#c9a24b] px-4 text-xs font-bold text-black"
              >
                {es ? "Preparar con ARK AI" : "Prepare with ARK AI"}
              </Link>
              {activeEvent.local && (
                <button
                  type="button"
                  onClick={() => deleteLocalEvent(activeEvent.id)}
                  className="h-10 rounded-full border border-rose-400/35 px-4 text-xs font-semibold text-rose-300 hover:bg-rose-400/10"
                >
                  {es ? "Eliminar" : "Delete"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CREATE EVENT DEMO MODAL */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm md:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={es ? "Crear evento DEMO" : "Create DEMO event"}
        >
          <form
            ref={createDialogRef}
            tabIndex={-1}
            onSubmit={handleCreate}
            className="flex w-full max-w-[460px] flex-col gap-3.5 rounded-[26px] border border-white/15 bg-[#0D0E10] p-5 outline-none"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-white">
                  {es ? "Crear evento" : "Create event"}
                </h2>
                <span className="rounded-full bg-[#c9a24b]/20 px-2 py-0.5 text-[10px] font-bold text-[#c9a24b]">
                  DEMO
                </span>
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
              placeholder={es ? "Título del evento" : "Event title"}
              aria-label={es ? "Título del evento" : "Event title"}
              className="h-11 rounded-2xl border border-white/14 bg-white/[0.04] px-3.5 text-[16px] text-white placeholder:text-mute outline-none focus:border-[#c9a24b]/60"
            />

            <div className="grid grid-cols-3 gap-1.5">
              {(["ark", "personal", "itaka"] as const).map((cal) => (
                <button
                  key={cal}
                  type="button"
                  onClick={() => setDraftCalendar(cal)}
                  aria-pressed={draftCalendar === cal}
                  className={`h-9 rounded-full border text-xs font-semibold transition-colors ${
                    draftCalendar === cal ? CALENDAR_STYLE[cal].chip : "border-white/12 text-mute"
                  }`}
                >
                  {calendarLabel(cal, locale)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-[11px] text-mute">
                {es ? "Fecha" : "Date"}
                <input
                  type="date"
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  className="h-10 rounded-xl border border-white/14 bg-white/[0.04] px-2.5 text-[16px] text-white outline-none"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-mute">
                {es ? "Inicio" : "Start"}
                <input
                  type="time"
                  value={draftStart}
                  onChange={(e) => setDraftStart(e.target.value)}
                  className="h-10 rounded-xl border border-white/14 bg-white/[0.04] px-2.5 text-[16px] text-white outline-none"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-mute">
                {es ? "Fin" : "End"}
                <input
                  type="time"
                  value={draftEnd}
                  onChange={(e) => setDraftEnd(e.target.value)}
                  className="h-10 rounded-xl border border-white/14 bg-white/[0.04] px-2.5 text-[16px] text-white outline-none"
                />
              </label>
            </div>

            <input
              type="text"
              value={draftLocation}
              onChange={(e) => setDraftLocation(e.target.value)}
              placeholder={es ? "Ubicación (opcional)" : "Location (optional)"}
              aria-label={es ? "Ubicación" : "Location"}
              className="h-11 rounded-2xl border border-white/14 bg-white/[0.04] px-3.5 text-[16px] text-white placeholder:text-mute outline-none focus:border-white/30"
            />

            {formError && <p className="text-xs text-rose-300">{formError}</p>}

            <p className="text-[11px] text-mute">
              {es
                ? "Se guarda solo localmente en este navegador (DEMO). Sin sync externo."
                : "Saved locally in this browser only (DEMO). No external sync."}
            </p>

            <div className="flex gap-2">
              <button
                type="submit"
                className="h-11 grow rounded-full bg-[#c9a24b] text-xs font-bold text-black"
              >
                {es ? "Guardar evento DEMO" : "Save DEMO event"}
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
