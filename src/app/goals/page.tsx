import Link from "next/link";
import { getContext } from "@/lib/i18n";

export default async function GoalsPage() {
  const { locale } = await getContext();
  const es = locale === "es";

  const goals = es
    ? [
        { title: "Primera propuesta útil", status: "Medido en Activity" },
        { title: "Conversión propuesta → solicitud", status: "Aprobación explícita" },
        { title: "Tareas verificadas por backend", status: "Solo con confirmación real" },
      ]
    : [
        { title: "First useful proposal latency", status: "Measured in Activity" },
        { title: "Proposal → request conversion", status: "Explicit approval" },
        { title: "Backend-verified tasks", status: "Only on real confirmation" },
      ];

  return (
    <div className="flex flex-col gap-6 px-5 pt-8 pb-12">
      <header className="flex flex-col gap-1.5">
        <h1 className="font-display text-[30px] leading-tight font-semibold text-white">
          {es ? "Objetivos" : "Goals"}
        </h1>
        <p className="text-[13px] text-mute">
          {es
            ? "Resultados medibles sin métricas inventadas."
            : "Measurable outcomes with zero fabricated metrics."}
        </p>
      </header>

      <div className="flex flex-col gap-3">
        {goals.map((g) => (
          <div key={g.title} className="flex items-center justify-between gap-3 rounded-[20px] border border-white/10 bg-white/[0.025] p-5">
            <span className="text-[14px] font-semibold text-white">{g.title}</span>
            <span className="shrink-0 rounded-full border border-white/12 px-2.5 py-0.5 text-[11px] text-mute">
              {g.status}
            </span>
          </div>
        ))}
      </div>

      <Link
        href="/actividad"
        className="w-fit rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black"
      >
        {es ? "Ver métricas en Activity" : "View metrics in Activity"}
      </Link>
    </div>
  );
}
