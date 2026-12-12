import type {
  MilestoneItem,
  ProjectMaterialsSummary,
  ProjectType,
  ScheduleSummary,
} from "@/lib/types";

export interface ReportAuditItem {
  id: string;
  audit_date: string;
  created_at: string;
  ai_observations: string;
  has_photo: boolean;
  image_data_url: string | null;
}

export interface ProjectReportData {
  project_id: string;
  name: string;
  project_type: ProjectType;
  total_m2: number;
  start_date: string;
  target_days: number;
  generated_at: string;
  global_progress_percentage: number;
  obra_gris_pct: number;
  terminaciones_pct: number;
  schedule_summary: ScheduleSummary;
  milestones: MilestoneItem[];
  projected_materials: ProjectMaterialsSummary;
  audits: ReportAuditItem[];
}
