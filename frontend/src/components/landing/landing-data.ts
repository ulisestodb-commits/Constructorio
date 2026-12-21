export const LANDING_DEMO_IMAGE = "/images/landing-ejemplo-obra.jpg";

export type DemoStepId = 1 | 2 | 3;

export interface DemoStepMeta {
  id: DemoStepId;
  shortLabel: string;
  title: string;
}

export interface DemoCategoryItem {
  id: string;
  label: string;
  weight: number;
  initialProgress: number;
}

export interface ValueCardItem {
  id: string;
  title: string;
  description: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const DEMO_PROJECT = {
  name: "Casa en Arroyo Seco",
  surfaceLabel: "90 m²",
  durationLabel: "180 días",
  entryDate: "14/12/2026",
  entryNumber: "Parte #08",
  location: "Arroyo Seco, Santa Fe",
  phaseLabel: "Obra Gris",
} as const;

export const DEMO_STEPS: readonly DemoStepMeta[] = [
  { id: 1, shortLabel: "1. Foto", title: "Subís 1 foto" },
  { id: 2, shortLabel: "2. IA + Ajustes", title: "La IA redacta y ajustás" },
  { id: 3, shortLabel: "3. PDF", title: "Descargás el PDF" },
];

export const DEMO_CATEGORIES: readonly DemoCategoryItem[] = [
  { id: "foundations", label: "Replanteo y fundaciones", weight: 0.25, initialProgress: 100 },
  { id: "structure", label: "Estructura", weight: 0.45, initialProgress: 75 },
  { id: "plastering", label: "Revoques", weight: 0.3, initialProgress: 30 },
];

export const INITIAL_DEMO_PROGRESS: Record<string, number> = Object.fromEntries(
  DEMO_CATEGORIES.map((item) => [item.id, item.initialProgress])
);

export const DEFAULT_DRAFT_TEXT =
  "Se verifica ejecución de mampostería portante de ladrillo hueco en planta baja y encofrado de vigas de encadenado superior. Correcta alineación de plomos y juntas. Se recomienda humedecer paños previo a iniciar revoque grueso.";

export const VALUE_CARDS: readonly ValueCardItem[] = [
  {
    id: "board",
    title: "Tablero de todas tus obras",
    description:
      "Plazos, m² y estado de cada obra nueva o remodelación en una sola vista.",
  },
  {
    id: "ai-reports",
    title: "Partes técnicos con IA editable",
    description:
      "Borrador profesional en segundos a partir de una foto; siempre editás antes de guardar.",
  },
  {
    id: "schedule",
    title: "Cronograma por hitos",
    description:
      "Seguimiento claro de Obra Gris (60%) y Terminaciones (40%) con desvíos al día.",
  },
  {
    id: "presets",
    title: "Tus propias recetas y presets",
    description:
      "Cargá tus rendimientos por m² y proyectá materiales en cada obra nueva.",
  },
];

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: "card",
    question: "¿Necesito ingresar tarjeta de crédito para probarlo?",
    answer:
      "No. Tenés 30 días gratis en una obra real, sin cargar tarjeta y sin contratos.",
  },
  {
    id: "mobile",
    question: "¿Funciona bien desde el celular en plena obra?",
    answer:
      "Sí. Funciona directo desde el navegador del celular sacando foto o eligiendo de la galería, optimizando el peso antes de subirla.",
  },
  {
    id: "editable",
    question: "¿Puedo editar lo que redacta la IA?",
    answer:
      "Sí. Siempre genera un borrador editable tanto en texto como en porcentajes antes de guardar el asiento o emitir el PDF.",
  },
  {
    id: "remodel",
    question: "¿Sirve para remodelaciones o rubros específicos?",
    answer:
      "Sí. Incluye plantillas para obra nueva y remodelación, además de recetas y presets personalizables.",
  },
];

export interface DemoMetrics {
  globalPercent: number;
  greyWorkPercent: number;
  finishesPercent: number;
  statusLabel: string;
}

export function computeDemoMetrics(progressMap: Record<string, number>): DemoMetrics {
  let weightedSum = 0;
  for (const item of DEMO_CATEGORIES) {
    const val = progressMap[item.id] ?? 0;
    weightedSum += val * item.weight;
  }
  const globalPercent = Math.round(weightedSum);
  const greyWorkPercent = Math.min(100, Math.round(globalPercent / 0.6));
  const finishesPercent = Math.max(0, Math.round((globalPercent - 60) / 0.4));

  const statusLabel =
    globalPercent >= 85
      ? "Avance avanzado"
      : globalPercent >= 50
        ? "En ritmo"
        : "Etapa inicial";

  return { globalPercent, greyWorkPercent, finishesPercent, statusLabel };
}
