"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { createProject } from "@/features/projects/projects-api";
import type { ProjectCreatePayload, ProjectSummary } from "@/lib/types";

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (project: ProjectSummary) => void;
}

export function CreateProjectModal({ open, onClose, onCreated }: CreateProjectModalProps) {
  const [name, setName] = useState("");
  const [totalM2, setTotalM2] = useState("150");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [targetDays, setTargetDays] = useState("180");
  const [autoPopulate, setAutoPopulate] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload: ProjectCreatePayload = {
        name: name.trim(), total_m2: Number(totalM2), start_date: startDate,
        target_days: Number(targetDays), auto_populate_milestones: autoPopulate,
      };
      onCreated(await createProject(payload));
      setName("");
      onClose();
    } catch (err) { setError(err instanceof Error ? err.message : "Error al crear la obra."); }
    finally { setSubmitting(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        <ModalHeader onClose={onClose} />
        <ModalFormFields name={name} totalM2={totalM2} startDate={startDate} targetDays={targetDays}
          autoPopulate={autoPopulate} error={error} submitting={submitting}
          onName={setName} onM2={setTotalM2} onStart={setStartDate} onDays={setTargetDays}
          onAuto={setAutoPopulate} onClose={onClose} onSubmit={handleSubmit} />
      </div>
    </div>
  );
}

function ModalHeader({ onClose }: { onClose: () => void }) {
  return (
    <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
      <h2 className="text-lg font-semibold text-[#16273E]">Nueva Obra</h2>
      <button type="button" onClick={onClose} className="rounded-md p-1 text-slate-400 hover:text-slate-700">
        <X className="h-5 w-5" />
      </button>
    </div>
  );
}

interface ModalFieldsProps {
  name: string; totalM2: string; startDate: string; targetDays: string;
  autoPopulate: boolean; error: string | null; submitting: boolean;
  onName: (v: string) => void; onM2: (v: string) => void; onStart: (v: string) => void;
  onDays: (v: string) => void; onAuto: (v: boolean) => void; onClose: () => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}

function ModalFormFields(p: ModalFieldsProps) {
  return (
    <form onSubmit={p.onSubmit} className="space-y-4">
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">Nombre de la obra</label>
        <input type="text" required minLength={2} value={p.name} onChange={(e) => p.onName(e.target.value)}
          placeholder="Ej. Casa Nordelta Lote 42"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#218C90]" />
      </div>
      <ProjectNumericInputs totalM2={p.totalM2} startDate={p.startDate} targetDays={p.targetDays}
        onM2={p.onM2} onStart={p.onStart} onDays={p.onDays} />
      <label className="flex items-center gap-2 rounded-lg bg-[#F4F7F9] p-3 text-xs text-[#16273E]">
        <input type="checkbox" checked={p.autoPopulate} onChange={(e) => p.onAuto(e.target.checked)} className="h-4 w-4 accent-[#218C90]" />
        Cargar cronograma estándar de obra húmeda (6 hitos)
      </label>
      {p.error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{p.error}</p> : null}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={p.onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">Cancelar</button>
        <button type="submit" disabled={p.submitting} className="rounded-lg bg-[#218C90] px-4 py-2 text-xs font-medium text-white hover:bg-[#1b7477] disabled:opacity-60">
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
        <label className="mb-1 block text-xs font-medium text-slate-700">Superficie (m²)</label>
        <input type="number" step="0.01" min="1" required value={p.totalM2} onChange={(e) => p.onM2(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#218C90]" />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">Fecha de inicio</label>
        <input type="date" required value={p.startDate} onChange={(e) => p.onStart(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#218C90]" />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">Plazo (días)</label>
        <input type="number" min="1" max="3650" required value={p.targetDays} onChange={(e) => p.onDays(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#218C90]" />
      </div>
    </div>
  );
}
