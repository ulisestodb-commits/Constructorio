import { ApiError, apiFetchBlob, apiRequest } from "@/lib/api";
import { getSupabaseClient } from "@/lib/supabase";
import type { AuditItem, AuditUpdatePayload } from "@/lib/types";

const AUDIT_PHOTOS_BUCKET = "audit-photos";

const UPLOAD_ERROR_MESSAGES: Record<number, string> = {
  400: "Archivo inválido. Subí una imagen JPEG, PNG o WebP válida.",
  413: "La imagen supera el límite máximo de 5 MB.",
  429: "Se alcanzó el límite mensual de auditorías para esta obra.",
  502: "El motor de IA no pudo analizar la imagen. Intentá nuevamente.",
};

export function listAudits(projectId: string): Promise<AuditItem[]> {
  return apiRequest<AuditItem[]>(`/api/v1/projects/${projectId}/audits`);
}

export function updateAudit(
  projectId: string,
  auditId: string,
  payload: AuditUpdatePayload
): Promise<AuditItem> {
  return apiRequest<AuditItem>(`/api/v1/projects/${projectId}/audits/${auditId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteAudit(projectId: string, auditId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/projects/${projectId}/audits/${auditId}`, {
    method: "DELETE",
  });
}

export async function uploadAudit(
  projectId: string,
  file: File,
  auditDate?: string
): Promise<AuditItem> {
  const formData = new FormData();
  formData.append("file", file);
  if (auditDate) {
    formData.append("audit_date", auditDate);
  }
  try {
    return await apiRequest<AuditItem>(`/api/v1/projects/${projectId}/audits`, {
      method: "POST",
      body: formData,
    });
  } catch (err) {
    if (err instanceof ApiError && UPLOAD_ERROR_MESSAGES[err.status]) {
      throw new ApiError(err.status, UPLOAD_ERROR_MESSAGES[err.status]);
    }
    throw err;
  }
}

export async function createManualAudit(
  projectId: string,
  payload: {
    auditDate?: string;
    aiSummary: string;
    categoryProgress?: Record<string, number>;
    milestoneProgressUpdates?: Record<string, number>;
  }
): Promise<AuditItem> {
  const formData = new FormData();
  formData.append("ai_summary", payload.aiSummary);
  if (payload.auditDate) {
    formData.append("audit_date", payload.auditDate);
  }
  if (payload.categoryProgress) {
    formData.append("category_progress", JSON.stringify(payload.categoryProgress));
  }
  if (payload.milestoneProgressUpdates && Object.keys(payload.milestoneProgressUpdates).length) {
    formData.append("milestone_progress_updates", JSON.stringify(payload.milestoneProgressUpdates));
  }
  return apiRequest<AuditItem>(`/api/v1/projects/${projectId}/audits`, {
    method: "POST",
    body: formData,
  });
}

export async function downloadAuditPdf(
  projectId: string,
  auditId: string,
  fileName: string,
  includeMaterials = true
): Promise<void> {
  const query = `?include_materials=${includeMaterials ? "true" : "false"}`;
  const blob = await apiFetchBlob(`/api/v1/projects/${projectId}/audits/${auditId}/pdf${query}`);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function getSignedAuditPhotoUrl(storagePath: string): Promise<string | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.storage
    .from(AUDIT_PHOTOS_BUCKET)
    .createSignedUrl(storagePath, 3600);
  if (error || !data?.signedUrl) {
    return null;
  }
  return data.signedUrl;
}
