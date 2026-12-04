"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { AssignedPresetRow } from "@/features/presets/assigned-preset-row";
import { AssignPresetForm } from "@/features/presets/assign-preset-form";
import { CreatePresetForm } from "@/features/presets/create-preset-form";
import { PresetCatalogSection } from "@/features/presets/preset-catalog-section";
import { ProjectMaterialsSummaryCard } from "@/features/presets/project-materials-summary";
import {
  assignProjectPreset,
  deleteProjectPreset,
  updateProjectPreset,
} from "@/features/projects/projects-api";
import type {
  PresetItem,
  ProjectDetail,
  ProjectPresetCreatePayload,
  ProjectPresetUpdatePayload,
} from "@/lib/types";

type PresetsSubTab = "assigned" | "catalog";

interface PresetsTabProps {
  project: ProjectDetail;
  catalogPresets: PresetItem[];
  onProjectChange: Dispatch<SetStateAction<ProjectDetail | null>>;
  onRefreshProject: () => Promise<void>;
  onPresetCreated: (preset: PresetItem) => void;
  onPresetUpdated: (preset: PresetItem) => void;
  onCatalogReplaced: (presets: PresetItem[]) => void;
}

function usePresetActions(
  project: ProjectDetail,
  onProjectChange: Dispatch<SetStateAction<ProjectDetail | null>>,
  onRefreshProject: () => Promise<void>
) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function onAssign(payload: ProjectPresetCreatePayload) {
    setError(null); setNotice(null); setBusy(true);
    try {
      const saved = await assignProjectPreset(project.id, payload);
      onProjectChange((p) => (p ? { ...p, project_presets: [...p.project_presets, saved] } : p));
      await onRefreshProject();
      setNotice(`Receta "${saved.preset_name ?? "seleccionada"}" asignada correctamente.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo asignar la receta.");
    } finally { setBusy(false); }
  }

  async function onUpdate(itemId: string, payload: ProjectPresetUpdatePayload) {
    setError(null); setNotice(null); setBusy(true);
    try {
      const saved = await updateProjectPreset(project.id, itemId, payload);
      onProjectChange((p) =>
        p ? { ...p, project_presets: p.project_presets.map((x) => (x.id === itemId ? saved : x)) } : p
      );
      await onRefreshProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la receta.");
    } finally { setBusy(false); }
  }

  async function onDelete(itemId: string) {
    setError(null); setNotice(null); setBusy(true);
    const snap = project.project_presets;
    onProjectChange((p) => (p ? { ...p, project_presets: p.project_presets.filter((x) => x.id !== itemId) } : p));
    try {
      await deleteProjectPreset(project.id, itemId);
      await onRefreshProject();
    } catch (err) {
      onProjectChange((p) => (p ? { ...p, project_presets: snap } : p));
      setError(err instanceof Error ? err.message : "No se pudo quitar la receta.");
    } finally { setBusy(false); }
  }

  return { busy, error, notice, onAssign, onUpdate, onDelete };
}

export function PresetsTab({
  project, catalogPresets, onProjectChange, onRefreshProject,
  onPresetCreated, onPresetUpdated, onCatalogReplaced,
}: PresetsTabProps) {
  const [subTab, setSubTab] = useState<PresetsSubTab>("assigned");
  const [showCreate, setShowCreate] = useState(false);
  const { busy, error, notice, onAssign, onUpdate, onDelete } = usePresetActions(
    project, onProjectChange, onRefreshProject
  );
  const assignedIds = new Set(project.project_presets.map((item) => item.preset_id));

  return (
    <div className="space-y-5">
      <PresetsSubTabBar
        active={subTab} assignedCount={project.project_presets.length}
        catalogCount={catalogPresets.length} onSelect={setSubTab}
      />
      {subTab === "assigned" ? (
        <>
          <AssignPresetForm presets={catalogPresets} assignedPresetIds={assignedIds} busy={busy} onAssign={onAssign} />
          {notice ? <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700">{notice}</p> : null}
          {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">{error}</p> : null}
          <AssignedPresetsTable project={project} catalogPresets={catalogPresets} busy={busy} onUpdate={onUpdate} onDelete={onDelete} />
          <ProjectMaterialsSummaryCard summary={project.projected_materials} />
        </>
      ) : (
        <>
          <CustomPresetToggle show={showCreate} onToggle={() => setShowCreate((v) => !v)}
            onCreated={(p) => { onPresetCreated(p); setShowCreate(false); }} />
          <PresetCatalogSection presets={catalogPresets} onCatalogReplaced={onCatalogReplaced} onPresetUpdated={onPresetUpdated} />
        </>
      )}
    </div>
  );
}

function PresetsSubTabBar({
  active, assignedCount, catalogCount, onSelect,
}: {
  active: PresetsSubTab; assignedCount: number; catalogCount: number;
  onSelect: (tab: PresetsSubTab) => void;
}) {
  const items: { key: PresetsSubTab; label: string }[] = [
    { key: "assigned", label: `Asignadas a esta obra (${assignedCount})` },
    { key: "catalog", label: `Catálogo del estudio (${catalogCount})` },
  ];
  return (
    <div className="inline-flex rounded-lg border border-slate-200 bg-[#F4F7F9] p-1">
      {items.map((item) => (
        <button key={item.key} type="button" onClick={() => onSelect(item.key)}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
            active === item.key ? "bg-white text-[#16273E] shadow-xs" : "text-slate-600 hover:text-[#16273E]"
          }`}>
          {item.label}
        </button>
      ))}
    </div>
  );
}

function CustomPresetToggle(
  { show, onToggle, onCreated }: { show: boolean; onToggle: () => void; onCreated: (p: PresetItem) => void }
) {
  return (
    <>
      <div className="flex justify-end">
        <button type="button" onClick={onToggle} className="text-xs font-medium text-[#218C90] hover:underline">
          {show ? "Ocultar formulario" : "+ Crear receta personalizada"}
        </button>
      </div>
      {show ? <CreatePresetForm onCreated={onCreated} /> : null}
    </>
  );
}

function AssignedPresetsTable({
  project, catalogPresets, busy, onUpdate, onDelete,
}: {
  project: ProjectDetail; catalogPresets: PresetItem[]; busy: boolean;
  onUpdate: (id: string, p: ProjectPresetUpdatePayload) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  if (!project.project_presets.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
        Todavía no asignaste recetas constructivas a esta obra.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
      <table className="w-full min-w-[680px] text-left">
        <thead className="bg-[#F4F7F9] text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-3">Receta</th><th className="px-3 py-3">Categoría</th>
            <th className="px-3 py-3">Cantidad</th><th className="px-3 py-3">Desperdicio</th>
            <th className="px-3 py-3 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {project.project_presets.map((item) => {
            const match = catalogPresets.find((p) => p.id === item.preset_id);
            return (
              <AssignedPresetRow
                key={`${item.id}-${item.estimated_quantity}-${item.custom_waste_percentage ?? "null"}`}
                item={item} category={item.preset_category ?? match?.category ?? null}
                standardWaste={match?.waste_percentage ?? null}
                busy={busy} onUpdate={onUpdate} onDelete={onDelete}
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
