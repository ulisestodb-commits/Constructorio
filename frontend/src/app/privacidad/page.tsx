import type { Metadata } from "next";
import { LegalPageLayout, type LegalSection } from "@/features/legal/legal-page-layout";

export const metadata: Metadata = {
  title: "Política de Privacidad | Constructorio",
  description:
    "Política de privacidad de Constructorio sobre el uso exclusivo de correo electrónico y fotografías de obra.",
};

const PRIVACY_SECTIONS: readonly LegalSection[] = [
  {
    title: "1. Información que recopilamos",
    paragraphs: [
      "Constructorio recopila únicamente los datos necesarios para operar la plataforma de seguimiento técnico de obras: tu dirección de correo electrónico (al registrarte o iniciar sesión con Google) y la información de proyectos que cargues voluntariamente, incluyendo hitos, cómputos de materiales, notas de libro de obra y fotografías de avance de obra.",
    ],
  },
  {
    title: "2. Uso exclusivo de los datos",
    paragraphs: [
      "Tu correo electrónico y las fotografías de obra se utilizan exclusivamente para el funcionamiento de la aplicación —autenticar tu cuenta, registrar el historial cronológico de cada proyecto, asistir en la evaluación de avance— y para generar los informes en formato PDF que solicites.",
      "Nunca utilizamos tus fotografías ni los datos de tus obras para fines publicitarios ni para perfiles comerciales.",
    ],
  },
  {
    title: "3. No compartimos datos con terceros",
    paragraphs: [
      "Constructorio no vende, alquila ni comparte tus datos personales, tu correo electrónico ni tus fotografías de obra con terceros.",
      "Los datos se procesan únicamente dentro de la infraestructura técnica indispensable para prestar el servicio (autenticación, base de datos, almacenamiento privado de imágenes y procesamiento técnico de análisis visual cuando el usuario lo solicita), aplicando medidas de aislamiento y cifrado en tránsito.",
    ],
  },
  {
    title: "4. Seguridad y resguardo",
    paragraphs: [
      "El acceso a cada proyecto está protegido mediante autenticación segura y controles estrictos de pertenencia por usuario, de modo que cada cuenta solo accede a sus propios proyectos, registros y fotografías.",
    ],
  },
  {
    title: "5. Control y eliminación de tu información",
    paragraphs: [
      "Podés modificar o eliminar tus partes de obra, fotografías y configuraciones en cualquier momento desde la aplicación. Si deseás solicitar la eliminación completa de tu cuenta y los datos asociados, podés gestionarlo contactando al equipo responsable de Constructorio.",
    ],
  },
  {
    title: "6. Cambios en esta política",
    paragraphs: [
      "Podemos actualizar esta Política de Privacidad para reflejar mejoras técnicas o requisitos legales. Cualquier modificación será publicada en esta misma página con su fecha de actualización.",
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalPageLayout
      title="Política de Privacidad"
      subtitle="Cómo protegemos y utilizamos tu correo electrónico y las fotografías de obra en Constructorio."
      updatedAt="2026"
      sections={PRIVACY_SECTIONS}
      alternateHref="/terminos"
      alternateLabel="Condiciones del Servicio"
    />
  );
}
