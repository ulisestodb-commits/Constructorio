import Link from "next/link";
import { ArrowRight, Calendar, Clock, Ruler } from "lucide-react";
import {
  formatShortDateEs,
  PROJECT_STATUS_META,
  PROJECT_TYPE_META,
  resolveProjectType,
} from "@/features/projects/status-badges";
import type { ProjectSummary } from "@/lib/types";

export function ProjectCard({ project }: { project: ProjectSummary }) {
  const badge = PROJECT_STATUS_META[project.status];
  const typeMeta = PROJECT_TYPE_META[resolveProjectType(project.project_type)];
  return (
    <Link
      href={`/projects/${project.id}`}
      className="group flex flex-col justify-between rounded-xl border border-[#E7E5E4] bg-white p-5 shadow-xs transition hover:border-[#C2410C]/60 hover:shadow-md"
    >
      <div>
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-[#1C1917] transition group-hover:text-[#C2410C]">
              {project.name}
            </h2>
            <span className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${typeMeta.badgeClassName}`}>
              {typeMeta.label}
            </span>
          </div>
          <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.className}`}>
            {badge.label}
          </span>
        </div>
        <div className="space-y-2 text-xs text-stone-600">
          <p className="flex items-center gap-2">
            <Ruler className="h-3.5 w-3.5 text-[#C2410C]" />
            Superficie: <strong className="text-[#1C1917]">{project.total_m2} m²</strong>
          </p>
          <p className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 text-[#C2410C]" />
            Inicio: <strong className="text-[#1C1917]">{formatShortDateEs(project.start_date)}</strong>
          </p>
          <p className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 text-[#C2410C]" />
            Plazo objetivo: <strong className="text-[#1C1917]">{project.target_days} días</strong>
          </p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-end gap-1 text-xs font-medium text-[#C2410C]">
        Abrir tablero <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
}
