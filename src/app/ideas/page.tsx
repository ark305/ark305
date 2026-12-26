import Link from "next/link";
import { getContext } from "@/lib/i18n";

export default async function IdeasPage() {
  const { locale } = await getContext();
  const es = locale === "es";

  const ideas = es
    ? [
        { title: "Día personal completo", detail: "Transporte + sesión de contenido + chef privado en un solo plan." },
        { title: "Paquete de crecimiento", detail: "Web + CRM GoHighLevel + audiovisual + campañas pagas con margen claro." },
        { title: "Sprint de contenido", detail: "Reels, LinkedIn y carrusel editables con aprobación por pieza." },
      ]
    : [
        { title: "Personal Day", detail: "Transport + content shoot + private chef coordinated in one plan." },
        { title: "Growth Bundle", detail: "Website + GoHighLevel CRM + audiovisual + paid ads with clear margin." },
        { title: "Content Sprint", detail: "Editable Reels, LinkedIn & carousel drafts with per-piece approval." },
      ];

  return (
    <div className="flex flex-col gap-6 px-5 pt-8 pb-12">
      <header className="flex flex-col gap-1.5">
        <h1 className="font-display text-[30px] leading-tight font-semibold text-white">
          {es ? "Ideas" : "Ideas"}
        </h1>
        <p className="text-[13px] text-mute">
          {es
            ? "Puntos de partida listos para convertir en trabajo terminado."
            : "Ready starting points to turn into finished work."}
        </p>
      </header>

      <div className="flex flex-col gap-3">
        {ideas.map((idea) => (
          <Link
            key={idea.title}
            href="/"
            className="flex flex-col gap-1 rounded-[20px] border border-white/10 bg-white/[0.025] p-5 transition-colors hover:border-white/25"
          >
            <span className="text-[15px] font-semibold text-white">{idea.title}</span>
            <span className="text-[13px] text-mute">{idea.detail}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
