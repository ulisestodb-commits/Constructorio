import { apiRequest } from "@/lib/api";
import type { ProjectReportData } from "@/features/reports/report-types";

let cachedLogoDataUrl: string | null = null;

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

async function loadReportLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const size = 256;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, size, size);
      cachedLogoDataUrl = canvas.toDataURL("image/png");
      resolve(cachedLogoDataUrl);
    };
    img.onerror = () => resolve(null);
    img.src = "/logo-icon.png";
  });
}

export async function downloadProjectReportPdf(options: {
  projectId: string;
  includeMaterials: boolean;
  upToAuditId?: string;
}): Promise<void> {
  const [raw, logoDataUrl] = await Promise.all([
    fetchProjectReportData(options.projectId),
    loadReportLogoDataUrl(),
  ]);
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
  const docElement = buildProjectReportDocument(reportData, options.includeMaterials, logoDataUrl);
  const blob = await pdf(docElement).toBlob();
  const dateStamp = (scopedAudits[0]?.audit_date ?? raw.generated_at).slice(0, 10);
  const fileName = `informe-obra-${slugifyFileName(raw.name)}-${dateStamp}.pdf`;
  triggerBrowserDownload(blob, fileName);
}
