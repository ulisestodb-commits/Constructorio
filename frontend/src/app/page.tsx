import type { Metadata } from "next";
import { LandingPageClient } from "@/components/landing/landing-page-client";

const LANDING_TITLE = "Constructorio | Informes de obra en 2 minutos desde el celular";
const LANDING_DESCRIPTION =
  "Subí una foto real en obra, dejá que la IA redacte el parte técnico y descargá el PDF Historia Clínica listo para tu cliente. 30 días gratis sin tarjeta.";

export const metadata: Metadata = {
  title: LANDING_TITLE,
  description: LANDING_DESCRIPTION,
  openGraph: {
    title: LANDING_TITLE,
    description: LANDING_DESCRIPTION,
    siteName: "Constructorio",
    locale: "es_AR",
    type: "website",
    images: [
      {
        url: "/images/landing-ejemplo-obra.jpg",
        width: 1200,
        height: 900,
        alt: "Constructorio — Informes de obra desde el celular",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: LANDING_TITLE,
    description: LANDING_DESCRIPTION,
    images: ["/images/landing-ejemplo-obra.jpg"],
  },
};

export default function HomePage() {
  return <LandingPageClient />;
}
