"use client";

import { useState } from "react";
import { AssignedPresetRow } from "@/features/presets/assigned-preset-row";
import { AssignPresetForm } from "@/features/presets/assign-preset-form";
import { CreatePresetForm } from "@/features/presets/create-preset-form";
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

interface PresetsTabProps {
  project: ProjectDetail;
  catalogPresets: PresetItem[];
  onRefresh: () => Promise<void>;
  onPresetCreated: (preset: PresetItem) => void;
}

export function PresetsTab({
  project, catalogPresets, onRefresh, onPresetCreated,
}: PresetsTabProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const assignedIds = new Set(project.project_presets.map((item) => item.preset_id));

  async function runAction(action: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await action();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la receta.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {error ? <p className="rounded-lg bg-red-50 px-4 py-3 text-xs text-red-700">{error}</p> : null}
      <AssignPresetForm
        presets={catalogPresets} assignedPresetIds={assignedIds} busy={busy}
        onAssign={(p: ProjectPresetCreatePayload) => runAction(async () => { await assignProjectPreset(project.id, p); })}
      />
      <AssignedPresetsTable
        project={project} busy={busy}
        onUpdate={(id, p) => runAction(async () => { await updateProjectPreset(project.id, id, p); })}
        onDelete={(id) => runAction(() => deleteProjectPreset(project.id, id))}
      />
      <CustomPresetToggle show={showCreate} onToggle={() => setShowCreate((v) => !v)}
        onCreated={(p) => { onPresetCreated(p); setShowCreate(false); }} />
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
          {show ? "Ocultar formulario de preset personalizado" : "+ Crear preset personalizado del estudio"}
        </button>
      </div>
      {show ? <CreatePresetForm onCreated={onCreated} /> : null}
    </>
  );
}

function AssignedPresetsTable({
  project, busy, onUpdate, onDelete,
}: {
  project: ProjectDetail; busy: boolean;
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
      <table className="w-full min-w-[640px] text-left">
        <thead className="bg-[#F4F7F9] text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-3">Receta</th>
            <th className="px-3 py-3">Cantidad est.</th>
            <th className="px-3 py-3">Desp. custom (%)</th>
            <th className="px-3 py-3">Desp. efectivo</th>
            <th className="px-3 py-3 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {project.project_presets.map((item) => (
            <AssignedPresetRow
              key={`${item.id}-${item.estimated_quantity}-${item.custom_waste_percentage ?? "null"}`}
              item={item} busy={busy} onUpdate={onUpdate} onDelete={onDelete}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
