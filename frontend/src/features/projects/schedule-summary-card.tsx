import { AlertTriangle, CalendarCheck2, Clock } from "lucide-react";
import { formatDateAr, SCHEDULE_STATUS_META } from "@/features/projects/status-badges";
import type { ScheduleSummary } from "@/lib/types";

export function GlobalProgressHeader({ progress }: { progress: number }) {
  const clamped = Math.max(0, Math.min(100, progress));
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-semibold text-[#16273E]">Avance global de obra</span>
        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 font-semibold text-[#218C90]">
          {clamped}%
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-[#218C90] transition-all duration-300"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export function ScheduleSummaryCard({ summary }: { summary: ScheduleSummary }) {
  const meta = SCHEDULE_STATUS_META[summary.schedule_status];
  return (
    <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-4">
      <div>
        <p className="text-xs font-medium text-slate-500">Estado del cronograma</p>
        <span className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${meta.className}`}>
          {meta.label}
        </span>
      </div>
      <div>
        <p className="text-xs font-medium text-slate-500">Atraso acumulado</p>
        <p className="mt-1 flex items-center gap-1.5 text-lg font-semibold text-[#16273E]">
          <AlertTriangle className="h-4 w-4 text-[#218C90]" />
          {summary.overall_delay_days} días
        </p>
      </div>
      <div>
        <p className="text-xs font-medium text-slate-500">Fin planificado</p>
        <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-700">
          <Clock className="h-4 w-4 text-slate-400" />
          {formatDateAr(summary.planned_end_date)}
        </p>
      </div>
      <div>
        <p className="text-xs font-medium text-slate-500">Fin proyectado</p>
        <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#16273E]">
          <CalendarCheck2 className="h-4 w-4 text-[#218C90]" />
          {formatDateAr(summary.projected_end_date)}
        </p>
      </div>
    </div>
  );
}
