"use client";

import { useState, type FormEvent } from "react";
import { Building2, Hammer, X } from "lucide-react";
import { createProject } from "@/features/projects/projects-api";
import { PROJECT_TYPE_META } from "@/features/projects/status-badges";
import type { ProjectCreatePayload, ProjectSummary, ProjectType } from "@/lib/types";

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (project: ProjectSummary) => void;
}

const PROJECT_TYPE_OPTIONS: readonly { key: ProjectType; icon: typeof Building2 }[] = [
  { key: "obra_nueva", icon: Building2 },
  { key: "remodelacion", icon: Hammer },
];

export function CreateProjectModal({ open, onClose, onCreated }: CreateProjectModalProps) {
  const [name, setName] = useState("");
  const [projectType, setProjectType] = useState<ProjectType>("obra_nueva");
  const [totalM2, setTotalM2] = useState("150");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [targetDays, setTargetDays] = useState("180");
  const [autoPopulate, setAutoPopulate] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null); setSubmitting(true);
    try {
      const payload: ProjectCreatePayload = {
        name: name.trim(), total_m2: Number(totalM2), start_date: startDate,
        target_days: Number(targetDays), project_type: projectType,
        auto_populate_milestones: autoPopulate,
      };
      onCreated(await createProject(payload));
      setName("");
      onClose();
    } catch (err) { setError(err instanceof Error ? err.message : "Error al crear la obra."); }
    finally { setSubmitting(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-[#E7E5E4] bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b border-[#E7E5E4] pb-3">
          <h2 className="text-lg font-semibold text-[#1C1917]">Nueva Obra</h2>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-stone-400 hover:text-stone-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <ModalFormFields
          name={name} projectType={projectType} totalM2={totalM2} startDate={startDate}
          targetDays={targetDays} autoPopulate={autoPopulate} error={error} submitting={submitting}
          onName={setName} onType={setProjectType} onM2={setTotalM2} onStart={setStartDate}
          onDays={setTargetDays} onAuto={setAutoPopulate} onClose={onClose} onSubmit={handleSubmit}
        />
      </div>
    </div>
  );
}

interface ModalFieldsProps {
  name: string; projectType: ProjectType; totalM2: string; startDate: string; targetDays: string;
  autoPopulate: boolean; error: string | null; submitting: boolean;
  onName: (v: string) => void; onType: (v: ProjectType) => void; onM2: (v: string) => void;
  onStart: (v: string) => void; onDays: (v: string) => void; onAuto: (v: boolean) => void;
  onClose: () => void; onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}

function ModalFormFields(p: ModalFieldsProps) {
  const meta = PROJECT_TYPE_META[p.projectType];
  return (
    <form onSubmit={p.onSubmit} className="space-y-4">
      <div>
        <label className="mb-1.5 block text-xs font-medium text-stone-700">Tipo de proyecto</label>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {PROJECT_TYPE_OPTIONS.map(({ key, icon: Icon }) => {
            const opt = PROJECT_TYPE_META[key];
            const active = p.projectType === key;
            return (
              <button key={key} type="button" onClick={() => p.onType(key)}
                className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                  active
                    ? "border-[#C2410C] bg-[#FFF7ED] ring-1 ring-[#C2410C]/30"
                    : "border-[#E7E5E4] bg-white hover:border-stone-300"
                }`}>
                <span className="flex items-center gap-2 text-xs font-semibold text-[#1C1917]">
                  <Icon className={`h-4 w-4 ${active ? "text-[#C2410C]" : "text-stone-400"}`} />
                  {opt.label}
                </span>
                <span className="mt-1 text-[11px] leading-snug text-stone-500">
                  {opt.selectorDescription}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-stone-700">Nombre de la obra</label>
        <input type="text" required minLength={2} value={p.name} onChange={(e) => p.onName(e.target.value)}
          placeholder={p.projectType === "remodelacion" ? "Ej. Remodelación Depto Palermo" : "Ej. Casa Nordelta Lote 42"}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#C2410C]" />
      </div>
      <ProjectNumericInputs totalM2={p.totalM2} startDate={p.startDate} targetDays={p.targetDays}
        onM2={p.onM2} onStart={p.onStart} onDays={p.onDays} />
      <label className="flex items-center gap-2 rounded-lg bg-[#FAFAF9] p-3 text-xs text-[#1C1917]">
        <input type="checkbox" checked={p.autoPopulate} onChange={(e) => p.onAuto(e.target.checked)} className="h-4 w-4 accent-[#C2410C]" />
        Cargar cronograma estándar de {meta.label.toLowerCase()} ({meta.milestoneCount} hitos)
      </label>
      {p.error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{p.error}</p> : null}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={p.onClose} className="rounded-lg border border-stone-300 px-4 py-2 text-xs font-medium text-stone-700">Cancelar</button>
        <button type="submit" disabled={p.submitting} className="rounded-lg bg-[#C2410C] px-4 py-2 text-xs font-medium text-white hover:bg-[#9A3412] disabled:opacity-60">
          {p.submitting ? "Creando..." : "Crear obra"}
        </button>
      </div>
    </form>
  );
}

function ProjectNumericInputs(p: {
  totalM2: string; startDate: string; targetDays: string;
  onM2: (v: string) => void; onStart: (v: string) => void; onDays: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div>
        <label className="mb-1 block text-xs font-medium text-stone-700">Superficie (m²)</label>
        <input type="number" step="0.01" min="1" required value={p.totalM2} onChange={(e) => p.onM2(e.target.value)}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#C2410C]" />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-stone-700">Fecha de inicio</label>
        <input type="date" required value={p.startDate} onChange={(e) => p.onStart(e.target.value)}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#C2410C]" />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-stone-700">Plazo (días)</label>
        <input type="number" min="1" max="3650" required value={p.targetDays} onChange={(e) => p.onDays(e.target.value)}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#C2410C]" />
      </div>
    </div>
  );
}
