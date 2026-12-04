import Link from "next/link";
import { ArrowRight, Calendar, Clock, Ruler } from "lucide-react";
import { formatDateAr, PROJECT_STATUS_META } from "@/features/projects/status-badges";
import type { ProjectSummary } from "@/lib/types";

export function ProjectCard({ project }: { project: ProjectSummary }) {
  const badge = PROJECT_STATUS_META[project.status];
  return (
    <Link
      href={`/projects/${project.id}`}
      className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-[#218C90] hover:shadow-md"
    >
      <div>
        <div className="mb-3 flex items-start justify-between gap-2">
          <h2 className="text-base font-semibold text-[#16273E] group-hover:text-[#218C90]">
            {project.name}
          </h2>
          <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.className}`}>
            {badge.label}
          </span>
        </div>
        <div className="space-y-2 text-xs text-slate-600">
          <p className="flex items-center gap-2">
            <Ruler className="h-3.5 w-3.5 text-[#218C90]" />
            Superficie: <strong className="text-[#16273E]">{project.total_m2} m²</strong>
          </p>
          <p className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 text-[#218C90]" />
            Inicio: <strong className="text-[#16273E]">{formatDateAr(project.start_date)}</strong>
          </p>
          <p className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 text-[#218C90]" />
            Plazo objetivo: <strong className="text-[#16273E]">{project.target_days} días</strong>
          </p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-end gap-1 text-xs font-medium text-[#218C90]">
        Abrir tablero <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
}
