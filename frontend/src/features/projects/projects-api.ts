import { apiRequest } from "@/lib/api";
import type {
  MilestoneCreatePayload,
  MilestoneItem,
  MilestoneUpdatePayload,
  ProjectCreatePayload,
  ProjectDetail,
  ProjectPresetCreatePayload,
  ProjectPresetItem,
  ProjectPresetUpdatePayload,
  ProjectSummary,
  ProjectUpdatePayload,
} from "@/lib/types";

export function listProjects(): Promise<ProjectSummary[]> {
  return apiRequest<ProjectSummary[]>("/api/v1/projects");
}

export function createProject(payload: ProjectCreatePayload): Promise<ProjectDetail> {
  return apiRequest<ProjectDetail>("/api/v1/projects", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getProjectDetail(projectId: string): Promise<ProjectDetail> {
  return apiRequest<ProjectDetail>(`/api/v1/projects/${projectId}`);
}

export function updateProject(
  projectId: string,
  payload: ProjectUpdatePayload
): Promise<ProjectSummary> {
  return apiRequest<ProjectSummary>(`/api/v1/projects/${projectId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function createMilestone(
  projectId: string,
  payload: MilestoneCreatePayload
): Promise<MilestoneItem> {
  return apiRequest<MilestoneItem>(`/api/v1/projects/${projectId}/milestones`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateMilestone(
  projectId: string,
  milestoneId: string,
  payload: MilestoneUpdatePayload
): Promise<MilestoneItem> {
  return apiRequest<MilestoneItem>(
    `/api/v1/projects/${projectId}/milestones/${milestoneId}`,
    { method: "PATCH", body: JSON.stringify(payload) }
  );
}

export function deleteMilestone(projectId: string, milestoneId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/projects/${projectId}/milestones/${milestoneId}`, {
    method: "DELETE",
  });
}

export function assignProjectPreset(
  projectId: string,
  payload: ProjectPresetCreatePayload
): Promise<ProjectPresetItem> {
  return apiRequest<ProjectPresetItem>(`/api/v1/projects/${projectId}/presets`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateProjectPreset(
  projectId: string,
  itemId: string,
  payload: ProjectPresetUpdatePayload
): Promise<ProjectPresetItem> {
  return apiRequest<ProjectPresetItem>(
    `/api/v1/projects/${projectId}/presets/${itemId}`,
    { method: "PATCH", body: JSON.stringify(payload) }
  );
}

export function deleteProjectPreset(projectId: string, itemId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/projects/${projectId}/presets/${itemId}`, {
    method: "DELETE",
  });
}
