"use client";

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Camera, Check, Layers, Pencil, X } from "lucide-react";
import { useRequireAuth } from "@/features/auth/use-require-auth";
import { AuditsTab } from "@/features/audits/audits-tab";
import { listPresets } from "@/features/presets/presets-api";
import { PresetsTab } from "@/features/presets/presets-tab";
import { getProjectDetail, updateProject } from "@/features/projects/projects-api";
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

  const refreshProjectOnly = useCallback(async () => {
    setProject(await getProjectDetail(id));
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
      <WorkspaceHeader project={project} onRefreshProject={refreshProjectOnly} />
      <WorkspaceTabBar active={tab} onSelect={setTab} />
      <WorkspaceTabBody
        tab={tab} project={project} presets={presets}
        onProjectChange={setProject} onRefreshProject={refreshProjectOnly}
        onPresetCreated={(p) => setPresets((prev) => [...prev, p])}
        onPresetUpdated={(p) => {
          setPresets((prev) => prev.map((item) => (item.id === p.id ? p : item)));
          void refreshProjectOnly();
        }}
        onCatalogReplaced={(catalog) => {
          setPresets(catalog);
          void refreshProjectOnly();
        }}
      />
    </div>
  );
}

function WorkspaceTabBody({
  tab, project, presets, onProjectChange, onRefreshProject,
  onPresetCreated, onPresetUpdated, onCatalogReplaced,
}: {
  tab: WorkspaceTab; project: ProjectDetail; presets: PresetItem[];
  onProjectChange: Dispatch<SetStateAction<ProjectDetail | null>>;
  onRefreshProject: () => Promise<void>;
  onPresetCreated: (p: PresetItem) => void;
  onPresetUpdated: (p: PresetItem) => void;
  onCatalogReplaced: (presets: PresetItem[]) => void;
}) {
  if (tab === "schedule") {
    return <ScheduleTab project={project} onProjectChange={onProjectChange} onRefreshProject={onRefreshProject} />;
  }
  if (tab === "presets") {
    return (
      <PresetsTab project={project} catalogPresets={presets}
        onProjectChange={onProjectChange} onRefreshProject={onRefreshProject}
        onPresetCreated={onPresetCreated}
        onPresetUpdated={onPresetUpdated} onCatalogReplaced={onCatalogReplaced} />
    );
  }
  return <AuditsTab projectId={project.id} onAuditChanged={onRefreshProject} />;
}

function WorkspaceHeader({
  project, onRefreshProject,
}: {
  project: ProjectDetail; onRefreshProject: () => Promise<void>;
}) {
  const badge = PROJECT_STATUS_META[project.status];
  const [editingDate, setEditingDate] = useState(false);
  const [startDate, setStartDate] = useState(project.start_date);
  const [savingDate, setSavingDate] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);

  async function saveStartDate() {
    if (!startDate) return;
    setDateError(null);
    setSavingDate(true);
    try {
      await updateProject(project.id, { start_date: startDate });
      await onRefreshProject();
      setEditingDate(false);
    } catch (err) {
      setDateError(err instanceof Error ? err.message : "No se pudo actualizar el inicio.");
    } finally {
      setSavingDate(false);
    }
  }

  return (
    <div className="mb-6">
      <Link href="/projects" className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-[#218C90] hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Volver a Mis Obras
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#16273E]">{project.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span>{project.total_m2} m² ·</span>
            {editingDate ? (
              <span className="inline-flex items-center gap-1.5">
                <span>Inicio</span>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)}
                  className="rounded border border-slate-300 px-2 py-0.5 text-xs outline-none focus:border-[#218C90]" />
                <button type="button" disabled={savingDate} onClick={() => void saveStartDate()} title="Guardar fecha"
                  className="rounded p-1 text-emerald-600 hover:bg-emerald-50"><Check className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => { setStartDate(project.start_date); setEditingDate(false); }}
                  title="Cancelar" className="rounded p-1 text-slate-400 hover:bg-slate-100"><X className="h-3.5 w-3.5" /></button>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <span>Inicio {formatDateAr(project.start_date)}</span>
                <button type="button" onClick={() => { setStartDate(project.start_date); setEditingDate(true); }}
                  title="Editar fecha de inicio" className="rounded p-0.5 text-[#218C90] hover:bg-teal-50">
                  <Pencil className="h-3 w-3" />
                </button>
              </span>
            )}
            <span>· Plazo {project.target_days} días</span>
          </div>
          {dateError ? <p className="mt-1 text-xs text-red-600">{dateError}</p> : null}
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
