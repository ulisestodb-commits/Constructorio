import { ApiError, apiRequest } from "@/lib/api";
import { getSupabaseClient } from "@/lib/supabase";
import type { AuditItem, AuditUpdatePayload } from "@/lib/types";

const AUDIT_PHOTOS_BUCKET = "audit-photos";

export const AI_RATE_LIMIT_MESSAGE =
  "Alcanzaste el límite de análisis con IA por hora. Podés completar el parte manualmente o volver a intentar más tarde.";

const UPLOAD_ERROR_MESSAGES: Record<number, string> = {
  400: "Datos o archivo inválidos. Verificá el parte técnico o la imagen (JPEG, PNG o WebP).",
  413: "La imagen supera el límite máximo de 5 MB.",
  429: "Se alcanzó el límite de consultas o auditorías permitidas.",
  502: "El motor de IA no pudo analizar la imagen. Intentá nuevamente.",
};

const AI_PREVIEW_ERROR_MESSAGES: Record<number, string> = {
  ...UPLOAD_ERROR_MESSAGES,
  429: AI_RATE_LIMIT_MESSAGE,
};

export interface AuditPreviewDraft {
  ai_summary: string;
  category_progress: Record<string, number>;
}

export interface CreateAuditPayload {
  file?: File | null;
  auditDate?: string;
  aiSummary?: string;
  categoryProgress?: Record<string, number>;
  milestoneProgressUpdates?: Record<string, number>;
}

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

export async function analyzeAuditPreview(
  projectId: string,
  file: File,
  auditDate?: string
): Promise<AuditPreviewDraft> {
  const formData = new FormData();
  formData.append("file", file);
  if (auditDate) {
    formData.append("audit_date", auditDate);
  }
  try {
    return await apiRequest<AuditPreviewDraft>(
      `/api/v1/projects/${projectId}/audits/analyze-preview`,
      { method: "POST", body: formData }
    );
  } catch (err) {
    if (err instanceof ApiError && AI_PREVIEW_ERROR_MESSAGES[err.status]) {
      throw new ApiError(err.status, AI_PREVIEW_ERROR_MESSAGES[err.status]);
    }
    throw err;
  }
}

export async function createAudit(
  projectId: string,
  payload: CreateAuditPayload
): Promise<AuditItem> {
  const formData = new FormData();
  if (payload.file) {
    formData.append("file", payload.file);
  }
  if (payload.auditDate) {
    formData.append("audit_date", payload.auditDate);
  }
  if (payload.aiSummary?.trim()) {
    formData.append("ai_summary", payload.aiSummary.trim());
  }
  if (payload.categoryProgress) {
    formData.append("category_progress", JSON.stringify(payload.categoryProgress));
  }
  if (payload.milestoneProgressUpdates && Object.keys(payload.milestoneProgressUpdates).length) {
    formData.append("milestone_progress_updates", JSON.stringify(payload.milestoneProgressUpdates));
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
