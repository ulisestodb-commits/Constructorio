"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, FileDown, Loader2, Menu, Pencil, Plus, X } from "lucide-react";
import { updateProject } from "@/features/projects/projects-api";
import { formatShortDateEs, PROJECT_TYPE_META, resolveProjectType } from "@/features/projects/status-badges";
import { downloadProjectReportPdf } from "@/features/reports/report-api";
import type { ProjectDetail } from "@/lib/types";

interface ProjectHeaderProps {
  project: ProjectDetail;
  onOpenMobileMenu: () => void;
  onRefreshProject: () => Promise<void>;
  onGoToUploadAudit: () => void;
  onEditProject: () => void;
}

export function ProjectHeader({
  project, onOpenMobileMenu, onRefreshProject, onGoToUploadAudit, onEditProject,
}: ProjectHeaderProps) {
  const isRemodel = resolveProjectType(project.project_type) === "remodelacion";
  const [includeMaterials, setIncludeMaterials] = useState(!isRemodel);
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  async function handleDownloadReportPdf() {
    setPdfError(null);
    setDownloading(true);
    try {
      await downloadProjectReportPdf({ projectId: project.id, includeMaterials });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "No se pudo generar el PDF.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <header className="relative z-10 border-b border-[#E7E5E4] bg-white px-4 py-4 sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <button
            type="button" onClick={onOpenMobileMenu} aria-label="Abrir menú"
            className="mt-0.5 inline-flex rounded-lg border border-[#E7E5E4] p-2 text-stone-600 hover:bg-stone-50 lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
          <ProjectBreadcrumbMeta
            project={project}
            onRefreshProject={onRefreshProject}
            onEditProject={onEditProject}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] px-2.5 py-2 text-[11px] font-medium text-stone-600 select-none hover:bg-stone-100">
            <input
              type="checkbox"
              checked={includeMaterials}
              onChange={(e) => setIncludeMaterials(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[#C2410C]"
            />
            Incluir materiales en PDF
          </label>
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadReportPdf()}
            title="Descargar Historia Clínica de Obra en PDF"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C2410C] bg-white px-3.5 py-2 text-xs font-semibold text-[#C2410C] transition hover:bg-[#FFF7ED] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
            {downloading ? "Generando PDF..." : "Descargar Informe PDF"}
          </button>
          <button
            type="button" onClick={onGoToUploadAudit}
            className="relative z-10 inline-flex min-h-[40px] cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#9A3412] active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" /> Cargar Auditoría
          </button>
        </div>
      </div>
      {pdfError ? <p className="mx-auto mt-2 max-w-6xl text-xs text-red-600">{pdfError}</p> : null}
    </header>
  );
}

function ProjectBreadcrumbMeta({
  project, onRefreshProject, onEditProject,
}: { project: ProjectDetail; onRefreshProject: () => Promise<void>; onEditProject: () => void }) {
  const [editingDate, setEditingDate] = useState(false);
  const [startDate, setStartDate] = useState(project.start_date);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const progress = project.global_progress_percentage ?? 0;
  const typeMeta = PROJECT_TYPE_META[resolveProjectType(project.project_type)];

  async function saveStartDate() {
    if (!startDate) return;
    setError(null); setSaving(true);
    try {
      await updateProject(project.id, { start_date: startDate });
      await onRefreshProject();
      setEditingDate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el inicio.");
    } finally { setSaving(false); }
  }

  return (
    <div className="min-w-0">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
        <Link href="/projects" className="font-medium transition hover:text-[#C2410C]">Proyectos</Link>
        <ChevronRight className="h-3.5 w-3.5 text-stone-400" />
        <span className="font-semibold text-[#1C1917]">{project.name} - {project.total_m2} m²</span>
        <button
          type="button"
          onClick={onEditProject}
          title="Editar proyecto"
          aria-label="Editar proyecto"
          className="inline-flex items-center rounded-md p-1 text-stone-400 transition hover:bg-[#FFF7ED] hover:text-[#C2410C]"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${typeMeta.badgeClassName}`}>
          {typeMeta.label}
        </span>
      </nav>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
        {editingDate ? (
          <span className="inline-flex items-center gap-1">
            <span>Inicio:</span>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)}
              className="rounded border border-stone-300 px-2 py-0.5 text-xs text-[#1C1917] outline-none focus:border-[#C2410C]" />
            <button type="button" disabled={saving} onClick={() => void saveStartDate()} title="Guardar fecha"
              className="rounded p-1 text-emerald-600 hover:bg-emerald-50"><Check className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={() => { setStartDate(project.start_date); setEditingDate(false); }}
              title="Cancelar" className="rounded p-1 text-stone-400 hover:bg-stone-100"><X className="h-3.5 w-3.5" /></button>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1">
            <span>Inicio: <strong className="font-medium text-stone-700">{formatShortDateEs(project.start_date)}</strong></span>
            <button type="button" onClick={() => { setStartDate(project.start_date); setEditingDate(true); }}
              title="Editar fecha de inicio" className="rounded p-0.5 text-stone-400 transition hover:bg-[#FFF7ED] hover:text-[#C2410C]">
              <Pencil className="h-3 w-3" />
            </button>
          </span>
        )}
        <span>•</span>
        <span>{project.target_days} días de obra</span>
        <span>•</span>
        <span>Avance Global: <strong className="font-semibold text-[#C2410C]">{progress}%</strong></span>
      </div>
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
