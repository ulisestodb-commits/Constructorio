import type { Metadata } from "next";
import { LegalPageLayout, type LegalSection } from "@/features/legal/legal-page-layout";

export const metadata: Metadata = {
  title: "Condiciones del Servicio | Constructorio",
  description:
    "Condiciones de uso del servicio Constructorio para dirección técnica, seguimiento de obras y generación de informes PDF.",
};

const TERMS_SECTIONS: readonly LegalSection[] = [
  {
    title: "1. Aceptación de las condiciones",
    paragraphs: [
      "Al crear una cuenta o utilizar Constructorio, aceptás estas Condiciones del Servicio. Si no estás de acuerdo con alguno de sus términos, te pedimos no utilizar la plataforma.",
    ],
  },
  {
    title: "2. Uso de la plataforma y cuenta",
    paragraphs: [
      "Constructorio es una herramienta digital para el seguimiento de obras, control de hitos, cálculo teórico de materiales y generación de informes técnicos en PDF.",
      "Sos responsable de mantener la confidencialidad de tu cuenta y de la veracidad y legalidad de los contenidos y fotografías de obra que subas a la plataforma.",
    ],
  },
  {
    title: "3. Tratamiento de datos e informes PDF",
    paragraphs: [
      "Los datos proporcionados por el usuario —incluido el correo electrónico y las fotografías de obra— se emplean únicamente para brindar el funcionamiento de la aplicación y generar los informes PDF solicitados por el propio usuario.",
      "Constructorio no comparte ni cede esta información a terceros, en concordancia con nuestra Política de Privacidad.",
    ],
  },
  {
    title: "4. Carácter orientativo de cálculos y análisis",
    paragraphs: [
      "Los cómputos de materiales, proyecciones de cronograma y borradores de avance generados por la aplicación tienen carácter orientativo y de apoyo a la gestión. Toda decisión técnica, compra de materiales o certificación de obra debe ser verificada y aprobada por un profesional habilitado.",
    ],
  },
  {
    title: "5. Uso aceptable y límites técnicos",
    paragraphs: [
      "Queda prohibido utilizar la plataforma para cargar archivos maliciosos, intentar acceder a proyectos o cuentas de terceros, o realizar un uso automatizado abusivo que afecte la disponibilidad del servicio. Constructorio aplica límites de uso razonable y validaciones de seguridad para proteger a todos los usuarios.",
    ],
  },
  {
    title: "6. Disponibilidad y modificaciones",
    paragraphs: [
      "Trabajamos para mantener el servicio disponible y seguro, pudiendo realizar tareas de mantenimiento o actualizar funcionalidades y estas Condiciones del Servicio cuando resulte necesario. La versión vigente estará siempre accesible en esta página.",
    ],
  },
];

export default function TermsOfServicePage() {
  return (
    <LegalPageLayout
      title="Condiciones del Servicio"
      subtitle="Reglas claras de uso de Constructorio para el seguimiento técnico de tus obras."
      updatedAt="2026"
      sections={TERMS_SECTIONS}
      alternateHref="/privacidad"
      alternateLabel="Política de Privacidad"
    />
  );
}
