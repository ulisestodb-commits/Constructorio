import { Suspense } from "react";
import { ProjectWorkspaceClient } from "@/features/projects/project-workspace-client";

async function WorkspaceLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectWorkspaceClient id={id} />;
}

export default function ProjectWorkspacePage({ params }: PageProps<"/projects/[id]">) {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm text-slate-500">Cargando obra...</div>}>
      <WorkspaceLoader params={params} />
    </Suspense>
  );
}
