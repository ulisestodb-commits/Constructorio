"use client";

import { useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import {
  createMilestone,
  deleteMilestone,
  updateMilestone,
} from "@/features/projects/projects-api";
import type {
  MilestoneCreatePayload,
  MilestoneUpdatePayload,
  ProjectDetail,
} from "@/lib/types";

function confirmPendingDependencies(project: ProjectDetail, id: string): boolean {
  const target = project.milestones.find((m) => m.id === id);
  if (!target || target.status === "completed") return true;
  const pending = project.milestones.filter(
    (m) =>
      m.id !== id &&
      m.status !== "completed" &&
      (m.id === target.depends_on_milestone_id || m.target_day < target.target_day)
  );
  if (!pending.length) return true;
  const preview = pending.slice(0, 4).map((m) => `- ${m.name}`).join("\n");
  const extra = pending.length > 4 ? `\n... y ${pending.length - 4} más` : "";
  return window.confirm(
    `Los siguientes hitos previos siguen pendientes:\n${preview}${extra}\n\n¿Deseás marcar "${target.name}" como completado igual?`
  );
}

async function runQueuedUpdate(
  projectRef: MutableRefObject<ProjectDetail>, id: string, payload: MilestoneUpdatePayload,
  onProjectChange: Dispatch<SetStateAction<ProjectDetail | null>>, setError: (e: string | null) => void
) {
  const current = projectRef.current;
  const isCompleting = payload.status === "completed" || payload.progress_percentage === 100;
  if (isCompleting && !confirmPendingDependencies(current, id)) return;
  setError(null);
  const snap = current.milestones;
  const optimistic = { ...current, milestones: snap.map((m) => (m.id === id ? { ...m, ...payload } : m)) };
  projectRef.current = optimistic;
  onProjectChange(optimistic);
  try {
    const updated = await updateMilestone(current.id, id, payload);
    const next = { ...projectRef.current, milestones: projectRef.current.milestones.map((m) => (m.id === id ? updated : m)) };
    projectRef.current = next;
    onProjectChange(next);
  } catch (err) {
    const reverted = { ...projectRef.current, milestones: snap };
    projectRef.current = reverted;
    onProjectChange(reverted);
    setError(err instanceof Error ? err.message : "No se pudo actualizar el hito.");
  }
}

export function useMilestoneActions(
  project: ProjectDetail,
  onProjectChange: Dispatch<SetStateAction<ProjectDetail | null>>,
  onRefreshProject: () => Promise<void>
) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const projectRef = useRef<ProjectDetail>(project);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingCountRef = useRef(0);

  useEffect(() => {
    if (pendingCountRef.current === 0) projectRef.current = project;
  }, [project]);

  function enqueue(task: () => Promise<void>): Promise<void> {
    pendingCountRef.current += 1;
    const run = queueRef.current.then(async () => {
      try { await task(); }
      finally {
        pendingCountRef.current -= 1;
        if (pendingCountRef.current === 0) await onRefreshProject();
      }
    });
    queueRef.current = run.catch(() => undefined);
    return run;
  }

  async function onCreate(payload: MilestoneCreatePayload) {
    setError(null); setBusy(true);
    try {
      await enqueue(async () => {
        const created = await createMilestone(projectRef.current.id, payload);
        const next = { ...projectRef.current, milestones: [...projectRef.current.milestones, created] };
        projectRef.current = next;
        onProjectChange(next);
      });
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo crear el hito."); }
    finally { setBusy(false); }
  }

  return {
    busy, error, onCreate,
    onUpdate: (id: string, p: MilestoneUpdatePayload) =>
      enqueue(() => runQueuedUpdate(projectRef, id, p, onProjectChange, setError)),
    onDelete: (id: string) =>
      enqueue(async () => {
        setError(null);
        const snap = projectRef.current.milestones;
        const next = { ...projectRef.current, milestones: snap.filter((m) => m.id !== id) };
        projectRef.current = next; onProjectChange(next);
        try { await deleteMilestone(projectRef.current.id, id); }
        catch (err) {
          const rev = { ...projectRef.current, milestones: snap };
          projectRef.current = rev; onProjectChange(rev);
          setError(err instanceof Error ? err.message : "No se pudo eliminar el hito.");
        }
      }),
  };
}
