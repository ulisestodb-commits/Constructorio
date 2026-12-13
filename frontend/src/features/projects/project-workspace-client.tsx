"use client";

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/auth-context";
import { useRequireAuth } from "@/features/auth/use-require-auth";
import { listAudits } from "@/features/audits/audits-api";
import { AuditsTab, sortAuditsChronologically } from "@/features/audits/audits-tab";
import { WorkspaceSidebar, type WorkspaceTab } from "@/features/navigation/sidebar";
import { listPresets } from "@/features/presets/presets-api";
import { PresetsTab } from "@/features/presets/presets-tab";
import { CreateProjectModal } from "@/features/projects/create-project-modal";
import { ProjectHeader } from "@/features/projects/project-header";
import { getProjectDetail, listProjects } from "@/features/projects/projects-api";
import { ScheduleTab } from "@/features/projects/schedule-tab";
import { resolveProjectType } from "@/features/projects/status-badges";
import { SummaryCards } from "@/features/projects/summary-cards";
import type { AuditItem, PresetItem, ProjectDetail, ProjectSummary } from "@/lib/types";

function deriveDisplayName(email: string, metadata?: Record<string, unknown>): string {
  const fullName = typeof metadata?.full_name === "string" ? metadata.full_name.trim() : "";
  if (fullName) return fullName;
  const local = email.split("@")[0] ?? "Arquitecto";
  const formatted = local.replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return `Arq. ${formatted}`;
}

export function ProjectWorkspaceClient({ id }: { id: string }) {
  const router = useRouter();
  const { signOut } = useAuth();
  const { user, loading: authLoading } = useRequireAuth();
  const [tab, setTab] = useState<WorkspaceTab>("schedule");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [allProjects, setAllProjects] = useState<ProjectSummary[]>([]);
  const [presets, setPresets] = useState<PresetItem[]>([]);
  const [audits, setAudits] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshProjectOnly = useCallback(async () => {
    setProject(await getProjectDetail(id));
  }, [id]);

  useEffect(() => {
    if (!user || !id) return;
    let cancelled = false;
    Promise.all([getProjectDetail(id), listPresets(), listAudits(id), listProjects()])
      .then(([detail, catalog, auditList, projectList]) => {
        if (!cancelled) {
          setProject(detail);
          setPresets(catalog);
          setAudits(sortAuditsChronologically(auditList));
          setAllProjects(projectList);
        }
      })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Error al cargar la obra."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user, id]);

  if (authLoading || !user || loading) return <p className="p-10 text-center text-sm text-stone-500">Cargando obra...</p>;
  if (error || !project) {
    return <WorkspaceError message={error ?? "Obra no encontrada o sin permisos de acceso."} />;
  }

  const userEmail = user.email ?? "";
  const userName = deriveDisplayName(userEmail, user.user_metadata);

  return (
    <div className="flex min-h-screen bg-[#FAFAF9]">
      <WorkspaceSidebar
        activeTab={tab} onSelectTab={setTab} project={project} allProjects={allProjects}
        userName={userName} userEmail={userEmail} collapsed={collapsed} mobileOpen={mobileOpen}
        onToggleCollapse={() => setCollapsed((v) => !v)} onCloseMobile={() => setMobileOpen(false)}
        onNewProject={() => setNewProjectOpen(true)}
        onSignOut={async () => { await signOut(); router.replace("/login"); }}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <ProjectHeader
          project={project}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onRefreshProject={refreshProjectOnly}
          onGoToUploadAudit={() => setTab("audits")}
        />
        <div className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-8">
          <SummaryCards
            project={project} audits={audits}
            onOpenSchedule={() => setTab("schedule")}
            onOpenAudits={() => setTab("audits")}
            onOpenPresets={() => setTab("presets")}
          />
          <WorkspaceTabBody
            tab={tab} project={project} presets={presets} audits={audits}
            onProjectChange={setProject} onAuditsChange={setAudits} onRefreshProject={refreshProjectOnly}
            onPresetCreated={(p) => setPresets((prev) => [...prev, p])}
            onPresetUpdated={(p) => {
              setPresets((prev) => prev.map((item) => (item.id === p.id ? p : item)));
              void refreshProjectOnly();
            }}
            onCatalogReplaced={(catalog) => { setPresets(catalog); void refreshProjectOnly(); }}
          />
        </div>
      </div>
      <CreateProjectModal
        open={newProjectOpen} onClose={() => setNewProjectOpen(false)}
        onCreated={(created) => {
          setAllProjects((prev) => [created, ...prev]);
          router.push(`/projects/${created.id}`);
        }}
      />
    </div>
  );
}

function WorkspaceTabBody({
  tab, project, presets, audits, onProjectChange, onAuditsChange, onRefreshProject,
  onPresetCreated, onPresetUpdated, onCatalogReplaced,
}: {
  tab: WorkspaceTab; project: ProjectDetail; presets: PresetItem[]; audits: AuditItem[];
  onProjectChange: Dispatch<SetStateAction<ProjectDetail | null>>;
  onAuditsChange: Dispatch<SetStateAction<AuditItem[]>>;
  onRefreshProject: () => Promise<void>;
  onPresetCreated: (p: PresetItem) => void;
  onPresetUpdated: (p: PresetItem) => void;
  onCatalogReplaced: (presets: PresetItem[]) => void;
}) {
  return (
    <>
      <div className={tab === "schedule" ? "" : "hidden"}>
        <ScheduleTab project={project} onProjectChange={onProjectChange} onRefreshProject={onRefreshProject} />
      </div>
      <div className={tab === "presets" ? "" : "hidden"}>
        <PresetsTab
          project={project} catalogPresets={presets}
          onProjectChange={onProjectChange} onRefreshProject={onRefreshProject}
          onPresetCreated={onPresetCreated} onPresetUpdated={onPresetUpdated}
          onCatalogReplaced={onCatalogReplaced}
        />
      </div>
      <div className={tab === "audits" ? "" : "hidden"}>
        <AuditsTab
          projectId={project.id}
          projectType={resolveProjectType(project.project_type)}
          milestones={project.milestones}
          audits={audits}
          onAuditsChange={onAuditsChange}
          onAuditChanged={onRefreshProject}
        />
      </div>
    </>
  );
}

function WorkspaceError({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-2xl p-8">
      <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{message}</p>
      <Link href="/projects" className="mt-4 inline-block text-xs font-medium text-[#C2410C] hover:underline">
        Volver a Mis Obras
      </Link>
    </div>
  );
}
