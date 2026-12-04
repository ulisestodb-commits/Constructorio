"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Camera, CalendarDays, Layers } from "lucide-react";
import { useRequireAuth } from "@/features/auth/use-require-auth";
import { listPresets } from "@/features/presets/presets-api";
import { PresetsTab } from "@/features/presets/presets-tab";
import { getProjectDetail } from "@/features/projects/projects-api";
import { ScheduleTab } from "@/features/projects/schedule-tab";
import { formatDateAr, PROJECT_STATUS_META } from "@/features/projects/status-badges";
import type { PresetItem, ProjectDetail } from "@/lib/types";

type WorkspaceTab = "schedule" | "presets" | "audits";

export function ProjectWorkspaceClient({ id }: { id: string }) {
  const { user, loading: authLoading } = useRequireAuth();
  const [tab, setTab] = useState<WorkspaceTab>("schedule");
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [presets, setPresets] = useState<PresetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    const [detail, catalog] = await Promise.all([getProjectDetail(id), listPresets()]);
    setProject(detail);
    setPresets(catalog);
  }, [id]);

  useEffect(() => {
    if (!user || !id) return;
    let cancelled = false;
    Promise.all([getProjectDetail(id), listPresets()])
      .then(([detail, catalog]) => { if (!cancelled) { setProject(detail); setPresets(catalog); } })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Error al cargar la obra."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user, id]);

  if (authLoading || !user || loading) return <p className="p-10 text-center text-sm text-slate-500">Cargando obra...</p>;
  if (error || !project) return <WorkspaceError message={error ?? "Obra no encontrada."} />;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <WorkspaceHeader project={project} />
      <WorkspaceTabBar active={tab} onSelect={setTab} />
      <WorkspaceTabBody
        tab={tab} project={project} presets={presets} onRefresh={loadWorkspace}
        onPresetCreated={(p) => setPresets((prev) => [...prev, p])}
      />
    </div>
  );
}

function WorkspaceTabBody({
  tab, project, presets, onRefresh, onPresetCreated,
}: {
  tab: WorkspaceTab; project: ProjectDetail; presets: PresetItem[];
  onRefresh: () => Promise<void>; onPresetCreated: (p: PresetItem) => void;
}) {
  if (tab === "schedule") return <ScheduleTab project={project} onRefresh={onRefresh} />;
  if (tab === "presets") {
    return (
      <PresetsTab project={project} catalogPresets={presets}
        onRefresh={onRefresh} onPresetCreated={onPresetCreated} />
    );
  }
  return <AuditsPlaceholder />;
}

function WorkspaceHeader({ project }: { project: ProjectDetail }) {
  const badge = PROJECT_STATUS_META[project.status];
  return (
    <div className="mb-6">
      <Link href="/projects" className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-[#218C90] hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Volver a Mis Obras
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#16273E]">{project.name}</h1>
          <p className="mt-1 text-xs text-slate-600">
            {project.total_m2} m² · Inicio {formatDateAr(project.start_date)} · Plazo {project.target_days} días
          </p>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-medium ${badge.className}`}>{badge.label}</span>
      </div>
    </div>
  );
}

function WorkspaceTabBar({ active, onSelect }: { active: WorkspaceTab; onSelect: (t: WorkspaceTab) => void }) {
  const tabs: { key: WorkspaceTab; label: string; icon: typeof CalendarDays }[] = [
    { key: "schedule", label: "Cronograma", icon: CalendarDays },
    { key: "presets", label: "Recetas (Presets)", icon: Layers },
    { key: "audits", label: "Auditoría Visual", icon: Camera },
  ];
  return (
    <div className="mb-6 flex gap-2 border-b border-slate-200">
      {tabs.map(({ key, label, icon: Icon }) => (
        <button key={key} type="button" onClick={() => onSelect(key)}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            active === key ? "border-[#218C90] text-[#16273E]" : "border-transparent text-slate-500 hover:text-slate-800"
          }`}>
          <Icon className="h-4 w-4" /> {label}
        </button>
      ))}
    </div>
  );
}

function AuditsPlaceholder() {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
      <Camera className="mx-auto mb-3 h-8 w-8 text-[#218C90]" />
      <h2 className="text-base font-semibold text-[#16273E]">Auditoría Visual con IA</h2>
      <p className="mt-1 text-sm text-slate-500">Próximamente en Paso 5B</p>
    </div>
  );
}

function WorkspaceError({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-2xl p-8">
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{message}</p>
      <Link href="/projects" className="mt-4 inline-block text-xs font-medium text-[#218C90] hover:underline">
        Volver a Mis Obras
      </Link>
    </div>
  );
}
