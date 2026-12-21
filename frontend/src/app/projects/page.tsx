"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useRequireAuth } from "@/features/auth/use-require-auth";
import { ProjectsSocialFooter } from "@/components/ui/social-links";
import { CreateProjectModal } from "@/features/projects/create-project-modal";
import { ProjectCard } from "@/features/projects/project-card";
import { listProjects } from "@/features/projects/projects-api";
import { trackNewUserRegistrationIfEligible } from "@/lib/analytics/meta-pixel";
import type { ProjectSummary } from "@/lib/types";

export default function ProjectsPage() {
  const { user, loading: authLoading } = useRequireAuth();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const userId = user?.id;
  const userCreatedAt = user?.created_at;

  useEffect(() => {
    if (!userId || !userCreatedAt) return;
    trackNewUserRegistrationIfEligible({ id: userId, created_at: userCreatedAt });
  }, [userId, userCreatedAt]);

  useEffect(() => {
    if (!userId) return;
    listProjects()
      .then((items) => setProjects(items))
      .catch((err) => setError(err instanceof Error ? err.message : "Error al cargar obras."))
      .finally(() => setLoading(false));
  }, [userId]);

  if (authLoading || !user) {
    return <div className="p-10 text-center text-sm text-slate-500">Verificando sesión...</div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <DashboardHeader onNewProject={() => setModalOpen(true)} />
      <ProjectsListContent loading={loading} error={error} projects={projects} />
      <CreateProjectModal
        open={modalOpen} onClose={() => setModalOpen(false)}
        onCreated={(created) => setProjects((prev) => [created, ...prev])}
      />
      <ProjectsSocialFooter />
    </div>
  );
}

function DashboardHeader({ onNewProject }: { onNewProject: () => void }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917]">Mis Obras</h1>
        <p className="text-sm text-stone-500">Seguimiento de plazos, hitos constructivos y recetas</p>
      </div>
      <button
        type="button" onClick={onNewProject}
        className="inline-flex items-center gap-2 rounded-xl bg-[#C2410C] px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-[#9A3412]"
      >
        <Plus className="h-4 w-4" /> Nueva obra
      </button>
    </div>
  );
}

function ProjectsListContent(
  { loading, error, projects }: { loading: boolean; error: string | null; projects: ProjectSummary[] }
) {
  if (loading) return <p className="text-sm text-slate-500">Cargando obras...</p>;
  if (error) return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p>;
  if (!projects.length) {
    return (
      <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-600">
        Todavía no tenés obras registradas. Creá la primera con el botón &ldquo;Nueva obra&rdquo;.
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
      {projects.map((p) => <ProjectCard key={p.id} project={p} />)}
    </div>
  );
}
