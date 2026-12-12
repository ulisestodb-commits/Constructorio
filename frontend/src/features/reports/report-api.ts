import { apiRequest } from "@/lib/api";
import type { ProjectReportData } from "@/features/reports/report-types";

export function fetchProjectReportData(projectId: string): Promise<ProjectReportData> {
  return apiRequest<ProjectReportData>(`/api/v1/projects/${projectId}/report-data`);
}

function slugifyFileName(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "obra";
}

function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function downloadProjectReportPdf(options: {
  projectId: string;
  includeMaterials: boolean;
  upToAuditId?: string;
}): Promise<void> {
  const raw = await fetchProjectReportData(options.projectId);
  let scopedAudits = raw.audits;
  if (options.upToAuditId) {
    const idx = raw.audits.findIndex((item) => item.id === options.upToAuditId);
    if (idx >= 0) {
      scopedAudits = raw.audits.slice(idx);
    }
  }
  const reportData: ProjectReportData = { ...raw, audits: scopedAudits };
  const [{ pdf }, { buildProjectReportDocument }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("@/features/reports/project-report-pdf"),
  ]);
  const docElement = buildProjectReportDocument(reportData, options.includeMaterials);
  const blob = await pdf(docElement).toBlob();
  const dateStamp = (scopedAudits[0]?.audit_date ?? raw.generated_at).slice(0, 10);
  const fileName = `informe-obra-${slugifyFileName(raw.name)}-${dateStamp}.pdf`;
  triggerBrowserDownload(blob, fileName);
}
