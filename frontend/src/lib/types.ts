export type ProjectStatus = "active" | "paused" | "completed" | "archived";
export type ProjectType = "obra_nueva" | "remodelacion";
export type MilestoneStatus = "pending" | "in_progress" | "completed";
export type MilestonePhase = "obra_gris" | "terminaciones";
export type ValidationType = "ai_visual" | "manual_checklist";
export type ScheduleStatus = "on_track" | "at_risk" | "delayed";
export type PresetCategory =
  | "foundations" | "structure" | "masonry" | "roofing" | "subfloors" | "plastering";
export type PresetUnit = "m2" | "m3" | "ml";

export interface ProjectSummary {
  id: string;
  user_id: string;
  name: string;
  total_m2: number;
  start_date: string;
  target_days: number;
  project_type?: ProjectType;
  status: ProjectStatus;
  created_at: string | null;
  updated_at: string | null;
}

export interface ProjectCreatePayload {
  name: string;
  total_m2: number;
  start_date: string;
  target_days: number;
  project_type: ProjectType;
  auto_populate_milestones: boolean;
}

export interface ProjectUpdatePayload {
  name?: string;
  total_m2?: number;
  start_date?: string;
  target_days?: number;
  status?: ProjectStatus;
}

export interface MilestoneItem {
  id: string;
  project_id: string;
  user_id: string;
  name: string;
  target_day: number;
  depends_on_milestone_id: string | null;
  validation_type: ValidationType;
  phase: MilestonePhase;
  status: MilestoneStatus;
  progress_percentage: number;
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
  phase: MilestonePhase;
}

export interface MilestoneUpdatePayload {
  name?: string;
  target_day?: number;
  depends_on_milestone_id?: string | null;
  phase?: MilestonePhase;
  status?: MilestoneStatus;
  progress_percentage?: number;
  completed_at?: string | null;
}

export interface ProjectPresetItem {
  id: string;
  project_id: string;
  preset_id: string;
  estimated_quantity: number;
  custom_waste_percentage: number | null;
  effective_waste_percentage: number | null;
  preset_name: string | null;
  preset_category?: PresetCategory | null;
  preset_unit: string | null;
  calculated_materials?: MaterialCalculationResult | null;
  created_at: string | null;
}

export interface MaterialCalculationResult {
  preset_name: string;
  unit: PresetUnit;
  quantity: number;
  waste_percentage: number;
  materials: Record<string, CalculatedMaterialBreakdown>;
  steel_bars_12m: Record<string, SteelBarRequirement>;
  mesh_panels?: Record<string, MeshPanelRequirement>;
}

export interface ProjectMaterialsSummary {
  totals: Record<string, CalculatedMaterialBreakdown>;
  steel_bars_12m: Record<string, SteelBarRequirement>;
  mesh_panels?: Record<string, MeshPanelRequirement>;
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
  projected_materials?: ProjectMaterialsSummary;
  global_progress_percentage?: number;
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
  name: string; category: PresetCategory; unit: PresetUnit;
  base_consumption_json: Record<string, number>; waste_percentage: number;
}
export interface PresetUpdatePayload {
  name?: string; category?: PresetCategory; unit?: PresetUnit;
  base_consumption_json?: Record<string, number>; waste_percentage?: number;
}

export type AuditStatus = "processing" | "completed" | "failed";

export interface CalculatedMaterialBreakdown {
  net_quantity: number;
  gross_quantity: number;
  consumed_quantity?: number;
  consumed_percentage?: number;
  commercial_presentation?: string | null;
}
export interface SteelBarRequirement {
  total_ml: number;
  commercial_bars_12m: number;
  bar_length_m: number;
}
export interface MeshPanelRequirement {
  total_m2: number;
  commercial_panels: number;
  panel_area_m2: number;
}
export interface AuditMaterialsSummary {
  progress_delta_percentage: number;
  category_progress?: Record<string, number>;
  category_deltas?: Record<string, number>;
  totals: Record<string, CalculatedMaterialBreakdown>;
  steel_bars_12m: Record<string, SteelBarRequirement>;
  mesh_panels?: Record<string, MeshPanelRequirement>;
}
export interface AuditUpdatePayload {
  audit_date?: string;
  ai_summary?: string;
  category_progress?: Record<string, number>;
  milestone_progress_updates?: Record<string, number>;
}
export interface AuditItem {
  id: string;
  project_id: string;
  user_id: string;
  image_url: string | null;
  previous_audit_id: string | null;
  progress_percentage: number | null;
  ai_observations: string | null;
  calculated_materials_json: AuditMaterialsSummary;
  audit_date?: string | null;
  status: AuditStatus;
  created_at: string;
  updated_at: string | null;
}
