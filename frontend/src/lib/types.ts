export type ProjectStatus = "active" | "paused" | "completed" | "archived";
export type MilestoneStatus = "pending" | "in_progress" | "completed";
export type ValidationType = "ai_visual" | "manual_checklist";
export type ScheduleStatus = "on_track" | "at_risk" | "delayed";
export type PresetCategory =
  | "foundations"
  | "structure"
  | "masonry"
  | "roofing"
  | "subfloors"
  | "plastering";
export type PresetUnit = "m2" | "m3" | "ml";

export interface ProjectSummary {
  id: string;
  user_id: string;
  name: string;
  total_m2: number;
  start_date: string;
  target_days: number;
  status: ProjectStatus;
  created_at: string | null;
  updated_at: string | null;
}

export interface ProjectCreatePayload {
  name: string;
  total_m2: number;
  start_date: string;
  target_days: number;
  auto_populate_milestones: boolean;
}

export interface MilestoneItem {
  id: string;
  project_id: string;
  user_id: string;
  name: string;
  target_day: number;
  depends_on_milestone_id: string | null;
  validation_type: ValidationType;
  status: MilestoneStatus;
  completed_at: string | null;
  planned_date: string;
  projected_date: string;
  delay_days: number;
  inherited_delay_days: number;
  effective_delay_days: number;
}

export interface MilestoneCreatePayload {
  name: string;
  target_day: number;
  depends_on_milestone_id: string | null;
  validation_type: ValidationType;
}

export interface MilestoneUpdatePayload {
  name?: string;
  target_day?: number;
  depends_on_milestone_id?: string | null;
  status?: MilestoneStatus;
}

export interface ProjectPresetItem {
  id: string;
  project_id: string;
  preset_id: string;
  estimated_quantity: number;
  custom_waste_percentage: number | null;
  effective_waste_percentage: number | null;
  preset_name: string | null;
  preset_unit: string | null;
  created_at: string | null;
}

export interface ProjectPresetCreatePayload {
  preset_id: string;
  estimated_quantity: number;
  custom_waste_percentage: number | null;
}

export interface ProjectPresetUpdatePayload {
  estimated_quantity?: number;
  custom_waste_percentage?: number | null;
}

export interface ScheduleSummary {
  planned_end_date: string;
  projected_end_date: string;
  overall_delay_days: number;
  schedule_status: ScheduleStatus;
}

export interface ProjectDetail extends ProjectSummary {
  milestones: MilestoneItem[];
  project_presets: ProjectPresetItem[];
  schedule_summary: ScheduleSummary;
}

export interface PresetItem {
  id: string;
  user_id: string | null;
  name: string;
  category: PresetCategory;
  unit: PresetUnit;
  base_consumption_json: Record<string, number>;
  waste_percentage: number;
  is_default: boolean;
}

export interface PresetCreatePayload {
  name: string;
  category: PresetCategory;
  unit: PresetUnit;
  base_consumption_json: Record<string, number>;
  waste_percentage: number;
}
