import Link from "next/link";
import { getContext } from "@/lib/i18n";

export default async function CalendarioPage() {
  const { locale } = await getContext();
  const es = locale === "es";

  const blocks = es
    ? [
        { time: "09:00", title: "SUV ejecutiva · Recogida aeropuerto", tag: "ARK", cls: "border-[#c9a24b]/40 bg-[#c9a24b]/10 text-[#c9a24b]" },
        { time: "13:30", title: "Revisión creativa · Sprint de contenido", tag: "Itaka", cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" },
        { time: "19:00", title: "Cena privada · Menú degustación", tag: "Personal", cls: "border-white/18 bg-white/[0.05] text-cream" },
      ]
    : [
        { time: "09:00", title: "Executive SUV · Airport pickup", tag: "ARK", cls: "border-[#c9a24b]/40 bg-[#c9a24b]/10 text-[#c9a24b]" },
        { time: "13:30", title: "Creative review · Content sprint", tag: "Itaka", cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" },
        { time: "19:00", title: "Private chef dinner · Tasting menu", tag: "Personal", cls: "border-white/18 bg-white/[0.05] text-cream" },
      ];

  return (
    <div className="flex flex-col gap-6 px-5 pt-8 pb-12">
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <h1 className="font-display text-[30px] leading-tight font-semibold text-white">
            {es ? "Calendario" : "Calendar"}
          </h1>
          <span className="rounded-full border border-[#c9a24b]/40 bg-[#c9a24b]/12 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#c9a24b] uppercase">
            DEMO
          </span>
        </div>
        <p className="text-[13px] text-mute">
          {es
            ? "Vista previa de agenda unificada (ARK · Personal · Itaka). Las vistas Mes/Semana/Día/Agenda y creación de eventos llegan en el siguiente PR."
            : "Unified schedule preview (ARK · Personal · Itaka). Full Month/Week/Day/Agenda views and event creation arrive in the next PR."}
        </p>
      </header>

      <div className="flex flex-col gap-3">
        {blocks.map((b) => (
          <div
            key={b.time + b.title}
            className="flex items-center justify-between gap-3 rounded-[20px] border border-white/10 bg-white/[0.025] p-4"
          >
            <div className="flex items-center gap-3">
              <span className="w-12 shrink-0 text-xs font-semibold text-mute tabular-nums">{b.time}</span>
              <span className="text-[14px] font-medium text-white">{b.title}</span>
            </div>
            <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${b.cls}`}>
              {b.tag}
            </span>
          </div>
        ))}
      </div>

      <Link
        href="/?view=chat"
        className="w-fit rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black"
      >
        {es ? "Planificar con ARK AI" : "Plan with ARK AI"}
      </Link>
    </div>
  );
}
