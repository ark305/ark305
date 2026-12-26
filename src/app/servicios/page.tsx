import type { Metadata } from "next";
import { ServicesBrowser } from "@/components/services-browser";
import { getContext, getDictionary } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.api.services.title };
}

export default async function ServicesPage() {
  const { locale } = await getContext();
  return <ServicesBrowser locale={locale} />;
}
