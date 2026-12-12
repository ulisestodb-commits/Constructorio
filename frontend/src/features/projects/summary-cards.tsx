"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { CalendarCheck2, Camera, FileText, Layers, TrendingUp } from "lucide-react";
import { getSignedAuditPhotoUrl } from "@/features/audits/audits-api";
import {
  formatShortDateEs,
  PROJECT_TYPE_META,
  resolveProjectType,
  SCHEDULE_STATUS_META,
} from "@/features/projects/status-badges";
import type { AuditItem, MilestoneItem, ProjectDetail } from "@/lib/types";

interface SummaryCardsProps {
  project: ProjectDetail;
  audits: AuditItem[];
  onOpenSchedule: () => void;
  onOpenAudits: () => void;
  onOpenPresets: () => void;
}

const CLICKABLE_CARD =
  "flex cursor-pointer flex-col justify-between rounded-xl border border-[#E7E5E4] bg-white p-4 text-left shadow-xs transition hover:border-[#C2410C]/60 hover:shadow-sm";

function phaseAvgPct(items: MilestoneItem[]): number {
  if (!items.length) return 0;
  const total = items.reduce(
    (sum, m) => sum + (m.progress_percentage ?? (m.status === "completed" ? 100 : 0)),
    0
  );
  return Math.round(total / items.length);
}

export function SummaryCards({
  project, audits, onOpenSchedule, onOpenAudits, onOpenPresets,
}: SummaryCardsProps) {
  const latestAudit = audits.length ? audits[audits.length - 1] : null;
  const typeMeta = PROJECT_TYPE_META[resolveProjectType(project.project_type)];
  const greyAvg = phaseAvgPct(project.milestones.filter((m) => m.phase !== "terminaciones"));
  const finAvg = phaseAvgPct(project.milestones.filter((m) => m.phase === "terminaciones"));

  return (
    <section aria-label="Resumen de obra" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <GlobalProgressWidget
        progress={project.global_progress_percentage ?? 0}
        baseLabel={typeMeta.basePhaseLabel}
        greyAvg={greyAvg}
        finAvg={finAvg}
        onClick={onOpenSchedule}
      />
      <ScheduleHealthWidget project={project} onClick={onOpenSchedule} />
      <LatestAuditWidget audit={latestAudit} count={audits.length} onClick={onOpenAudits} />
      <ProjectedMaterialsWidget project={project} onClick={onOpenPresets} />
    </section>
  );
}

function GlobalProgressWidget({
  progress, baseLabel, greyAvg, finAvg, onClick,
}: { progress: number; baseLabel: string; greyAvg: number; finAvg: number; onClick: () => void }) {
  const clamped = Math.max(0, Math.min(100, progress));
  return (
    <button type="button" onClick={onClick} className={CLICKABLE_CARD}>
      <div className="flex w-full items-center justify-between text-xs font-medium text-stone-500">
        <span>Avance Global</span>
        <TrendingUp className="h-4 w-4 text-[#C2410C]" />
      </div>
      <p className="mt-1.5 text-2xl font-bold tracking-tight text-[#1C1917]">{clamped}%</p>
      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-stone-100">
        <div
          className="h-full rounded-full bg-[#C2410C] transition-all duration-300"
          style={{ width: `${clamped}%` }}
        />
      </div>
      <p className="mt-2 text-[11px] text-stone-500">
        {baseLabel}: <strong className="text-stone-700">{greyAvg}%</strong> • Terminaciones:{" "}
        <strong className="text-stone-700">{finAvg}%</strong>
      </p>
    </button>
  );
}

function ScheduleHealthWidget({ project, onClick }: { project: ProjectDetail; onClick: () => void }) {
  const { schedule_summary: s } = project;
  const meta = SCHEDULE_STATUS_META[s.schedule_status];
  const isOnTrack = s.overall_delay_days === 0;
  return (
    <button type="button" onClick={onClick} className={CLICKABLE_CARD}>
      <div className="flex w-full items-center justify-between text-xs font-medium text-stone-500">
        <span>Estado del Cronograma</span>
        <CalendarCheck2 className="h-4 w-4 text-stone-400" />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.className}`}>
          {meta.label}
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
          isOnTrack ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
        }`}>
          {s.overall_delay_days}d de atraso
        </span>
      </div>
      <p className="mt-3 text-[11px] text-stone-500">
        {isOnTrack
          ? "Hitos activos al día"
          : `Fin proyectado: ${formatShortDateEs(s.projected_end_date)}`}
      </p>
    </button>
  );
}

function LatestAuditWidget({
  audit, count, onClick,
}: { audit: AuditItem | null; count: number; onClick: () => void }) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const imgPath = audit?.image_url ?? null;

  useEffect(() => {
    if (!imgPath) return;
    let active = true;
    void getSignedAuditPhotoUrl(imgPath).then((url) => { if (active) setThumbUrl(url); });
    return () => { active = false; };
  }, [imgPath]);

  const dateText = audit ? formatShortDateEs(audit.audit_date ?? audit.created_at) : null;
  const visibleThumb = imgPath ? thumbUrl : null;

  return (
    <button type="button" onClick={onClick} className={CLICKABLE_CARD}>
      <div className="flex w-full items-center justify-between text-xs font-medium text-stone-500">
        <span>Última Auditoría</span>
        <Camera className="h-4 w-4 text-stone-400" />
      </div>
      {audit ? (
        <div className="mt-2 flex items-center gap-3">
          {visibleThumb ? (
            <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
              <Image src={visibleThumb} alt={`Auditoría #${count}`} fill unoptimized className="object-cover" />
            </div>
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-[#FAFAF9] text-[#C2410C]">
              <FileText className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#1C1917]">{dateText}</p>
            <p className="truncate text-[11px] text-stone-500">
              Auditoría #{count}{!imgPath ? " · Manual" : ""}
            </p>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-xs text-stone-400">Sin auditorías registradas aún</p>
      )}
    </button>
  );
}

function ProjectedMaterialsWidget({ project, onClick }: { project: ProjectDetail; onClick: () => void }) {
  const presets = project.project_presets;
  const preview = presets
    .slice(0, 3)
    .map((p) => `${p.estimated_quantity} ${p.preset_unit ?? ""} ${(p.preset_name ?? "Receta").split(" ").slice(0, 2).join(" ")}`.trim());

  return (
    <button type="button" onClick={onClick} className={CLICKABLE_CARD}>
      <div className="flex w-full items-center justify-between text-xs font-medium text-stone-500">
        <span>Materiales Proyectados</span>
        <Layers className="h-4 w-4 text-stone-400" />
      </div>
      {preview.length ? (
        <div className="mt-2">
          <p className="line-clamp-2 text-xs font-medium leading-relaxed text-[#1C1917]">
            {preview.join(" • ")}
          </p>
          <p className="mt-1 text-[11px] text-[#C2410C]">
            {presets.length} {presets.length === 1 ? "receta asignada" : "recetas asignadas"} →
          </p>
        </div>
      ) : (
        <p className="mt-3 text-xs text-stone-400">Asigná recetas para proyectar insumos →</p>
      )}
    </button>
  );
}
