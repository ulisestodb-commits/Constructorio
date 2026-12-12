import type {
  MilestoneStatus,
  ProjectStatus,
  ProjectType,
  ScheduleStatus,
  ValidationType,
} from "@/lib/types";

interface BadgeStyle {
  label: string;
  className: string;
}

export interface ProjectTypeMeta {
  label: string;
  basePhaseLabel: string;
  baseWeightLabel: string;
  finishingWeightLabel: string;
  baseSubtitle: string;
  finishingSubtitle: string;
  milestoneCount: number;
  selectorDescription: string;
  badgeClassName: string;
}

export const PROJECT_TYPE_META: Record<ProjectType, ProjectTypeMeta> = {
  obra_nueva: {
    label: "Obra nueva",
    basePhaseLabel: "Obra Gris",
    baseWeightLabel: "OBRA GRIS (60%)",
    finishingWeightLabel: "TERMINACIONES (40%)",
    baseSubtitle: "Estructura, envolvente e instalaciones base",
    finishingSubtitle: "Cielorrasos, aberturas, pisos, pintura y entrega",
    milestoneCount: 11,
    selectorDescription: "11 hitos • 60% Obra Gris / 40% Terminaciones",
    badgeClassName: "border-stone-200 bg-stone-100 text-stone-700",
  },
  remodelacion: {
    label: "Remodelación",
    basePhaseLabel: "Obra Base",
    baseWeightLabel: "OBRA BASE (50%)",
    finishingWeightLabel: "TERMINACIONES (50%)",
    baseSubtitle: "Demolición, albañilería, instalaciones y revoques",
    finishingSubtitle: "Cielorrasos, pisos, aberturas, pintura y entrega",
    milestoneCount: 9,
    selectorDescription: "9 hitos • 50% Obra Base / 50% Terminaciones",
    badgeClassName: "border-orange-200 bg-[#FFF7ED] text-[#C2410C]",
  },
};

export function resolveProjectType(projectType?: ProjectType): ProjectType {
  return projectType === "remodelacion" ? "remodelacion" : "obra_nueva";
}

const MONTHS_SHORT_ES = [
  "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
] as const;

export const PROJECT_STATUS_META: Record<ProjectStatus, BadgeStyle> = {
  active: { label: "Obra en curso", className: "bg-[#FFF7ED] text-[#C2410C] border-orange-200" },
  paused: { label: "Pausada", className: "bg-amber-50 text-amber-700 border-amber-200" },
  completed: { label: "Finalizada", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  archived: { label: "Archivada", className: "bg-stone-100 text-stone-600 border-stone-200" },
};

export const SCHEDULE_STATUS_META: Record<ScheduleStatus, BadgeStyle> = {
  on_track: { label: "En fecha", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  at_risk: { label: "En riesgo", className: "bg-red-50 text-red-700 border-red-200" },
  delayed: { label: "Atrasada", className: "bg-red-50 text-red-700 border-red-200" },
};

export const MILESTONE_STATUS_META: Record<MilestoneStatus, BadgeStyle> = {
  completed: { label: "Completado", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  in_progress: { label: "En progreso", className: "bg-[#FFF7ED] text-[#C2410C] border-orange-200" },
  pending: { label: "Pendiente", className: "bg-stone-50 text-stone-500 border-stone-200" },
};

export const MILESTONE_STATUS_LABELS: Record<MilestoneStatus, string> = {
  pending: "Pendiente",
  in_progress: "En progreso",
  completed: "Completado",
};

export const VALIDATION_TYPE_LABELS: Record<ValidationType, string> = {
  ai_visual: "IA Visual",
  manual_checklist: "Checklist",
};

export function formatDateAr(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatShortDateEs(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  const monthIdx = Number(parts[1]) - 1;
  const month = MONTHS_SHORT_ES[monthIdx] ?? parts[1];
  return `${Number(parts[2])} ${month} ${parts[0]}`;
}
