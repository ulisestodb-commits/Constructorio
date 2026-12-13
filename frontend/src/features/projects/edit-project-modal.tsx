"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Loader2, X } from "lucide-react";
import { updateProject } from "@/features/projects/projects-api";
import type { ProjectDetail, ProjectSummary, ProjectUpdatePayload } from "@/lib/types";

interface EditProjectModalProps {
  project: ProjectDetail;
  onClose: () => void;
  onSaved: (updated: ProjectSummary) => Promise<void>;
}

function buildValidatedPayload(
  name: string,
  totalM2: string,
  targetDays: string,
  startDate: string
): { payload?: ProjectUpdatePayload; error?: string } {
  const trimmedName = name.trim();
  if (trimmedName.length < 2) {
    return { error: "Ingresá un nombre de proyecto de al menos 2 caracteres." };
  }
  const parsedM2 = Number(totalM2);
  if (!Number.isFinite(parsedM2) || parsedM2 <= 0) {
    return { error: "La superficie debe ser un número positivo mayor a 0." };
  }
  const parsedDays = Number(targetDays);
  if (!Number.isInteger(parsedDays) || parsedDays <= 0 || parsedDays > 3650) {
    return { error: "El plazo estimado debe ser un número entero entre 1 y 3650 días." };
  }
  if (!startDate) {
    return { error: "Seleccioná una fecha de inicio válida." };
  }
  return {
    payload: {
      name: trimmedName,
      total_m2: parsedM2,
      target_days: parsedDays,
      start_date: startDate,
    },
  };
}

export function ProjectSaveNotice({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div
      role="status"
      className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800"
    >
      <span className="flex items-center gap-2">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
        {message}
      </span>
      <button
        type="button" onClick={onDismiss} aria-label="Cerrar aviso"
        className="rounded p-0.5 text-emerald-600 transition hover:bg-emerald-100"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function EditProjectModal({ project, onClose, onSaved }: EditProjectModalProps) {
  const [name, setName] = useState(project.name);
  const [totalM2, setTotalM2] = useState(String(project.total_m2));
  const [targetDays, setTargetDays] = useState(String(project.target_days));
  const [startDate, setStartDate] = useState(project.start_date.slice(0, 10));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const check = buildValidatedPayload(name, totalM2, targetDays, startDate);
    if (check.error || !check.payload) {
      setError(check.error ?? "Verificá los datos ingresados.");
      return;
    }
    setSubmitting(true);
    try {
      const updated = await updateProject(project.id, check.payload);
      await onSaved(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron guardar los cambios.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-project-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#E7E5E4] bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b border-[#E7E5E4] pb-3">
          <h2 id="edit-project-title" className="text-lg font-semibold text-[#1C1917]">
            Editar proyecto
          </h2>
          <button
            type="button" onClick={onClose} aria-label="Cerrar modal"
            className="rounded-md p-1 text-stone-400 transition hover:text-stone-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <EditProjectFormFields
          name={name} totalM2={totalM2} targetDays={targetDays} startDate={startDate}
          error={error} submitting={submitting}
          onName={setName} onM2={setTotalM2} onDays={setTargetDays} onStart={setStartDate}
          onClose={onClose} onSubmit={handleSubmit}
        />
      </div>
    </div>
  );
}

interface EditProjectFormFieldsProps {
  name: string; totalM2: string; targetDays: string; startDate: string;
  error: string | null; submitting: boolean;
  onName: (v: string) => void; onM2: (v: string) => void;
  onDays: (v: string) => void; onStart: (v: string) => void;
  onClose: () => void; onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}

function EditProjectFormFields(p: EditProjectFormFieldsProps) {
  return (
    <form onSubmit={p.onSubmit} className="space-y-4">
      <div>
        <label className="mb-1 block text-xs font-medium text-stone-700">Nombre del proyecto</label>
        <input
          type="text" required minLength={2} maxLength={150} value={p.name}
          onChange={(e) => p.onName(e.target.value)} disabled={p.submitting}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#C2410C] disabled:bg-stone-50"
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-stone-700">Superficie (m²)</label>
          <input
            type="number" step="0.01" min="0.01" required value={p.totalM2}
            onChange={(e) => p.onM2(e.target.value)} disabled={p.submitting}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#C2410C] disabled:bg-stone-50"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-stone-700">Plazo (días de obra)</label>
          <input
            type="number" min="1" max="3650" step="1" required value={p.targetDays}
            onChange={(e) => p.onDays(e.target.value)} disabled={p.submitting}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#C2410C] disabled:bg-stone-50"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-stone-700">Fecha de inicio</label>
          <input
            type="date" required value={p.startDate}
            onChange={(e) => p.onStart(e.target.value)} disabled={p.submitting}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#C2410C] disabled:bg-stone-50"
          />
        </div>
      </div>
      <p className="rounded-lg bg-[#FAFAF9] px-3 py-2 text-[11px] text-stone-500">
        Los hitos, recetas asignadas y auditorías ya cargadas se conservarán intactos.
      </p>
      {p.error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{p.error}</p> : null}
      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button" onClick={p.onClose} disabled={p.submitting}
          className="rounded-lg border border-stone-300 px-4 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
        >
          Cancelar
        </button>
        <button
          type="submit" disabled={p.submitting}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#9A3412] disabled:opacity-60"
        >
          {p.submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          {p.submitting ? "Guardando..." : "Guardar cambios"}
        </button>
      </div>
    </form>
  );
}
