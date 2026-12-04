import type {
  MilestoneStatus,
  ProjectStatus,
  ScheduleStatus,
  ValidationType,
} from "@/lib/types";

interface BadgeStyle {
  label: string;
  className: string;
}

export const PROJECT_STATUS_META: Record<ProjectStatus, BadgeStyle> = {
  active: { label: "Activa", className: "bg-teal-50 text-[#218C90] border-teal-200" },
  paused: { label: "Pausada", className: "bg-amber-50 text-amber-700 border-amber-200" },
  completed: { label: "Finalizada", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  archived: { label: "Archivada", className: "bg-slate-100 text-slate-600 border-slate-200" },
};

export const SCHEDULE_STATUS_META: Record<ScheduleStatus, BadgeStyle> = {
  on_track: { label: "En fecha", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  at_risk: { label: "En riesgo", className: "bg-amber-50 text-amber-700 border-amber-200" },
  delayed: { label: "Atrasada", className: "bg-red-50 text-red-700 border-red-200" },
};

export const MILESTONE_STATUS_LABELS: Record<MilestoneStatus, string> = {
  pending: "Pendiente",
  in_progress: "En curso",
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
