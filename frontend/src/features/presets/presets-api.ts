import { apiRequest } from "@/lib/api";
import type {
  PresetCategory,
  PresetCreatePayload,
  PresetItem,
  PresetUnit,
  PresetUpdatePayload,
} from "@/lib/types";

export const PRESET_CATEGORY_ORDER: PresetCategory[] = [
  "foundations",
  "structure",
  "masonry",
  "roofing",
  "subfloors",
  "plastering",
];

export const PRESET_CATEGORY_LABELS: Record<PresetCategory, string> = {
  foundations: "Fundaciones",
  structure: "Estructura",
  masonry: "Mampostería",
  roofing: "Cubierta",
  subfloors: "Pisos Base",
  plastering: "Revoques",
};

export const PRESET_UNIT_LABELS: Record<PresetUnit, string> = {
  m2: "m\u00B2",
  m3: "m\u00B3",
  ml: "ml",
};

export function listPresets(): Promise<PresetItem[]> {
  return apiRequest<PresetItem[]>("/api/v1/presets");
}

export function createPreset(payload: PresetCreatePayload): Promise<PresetItem> {
  return apiRequest<PresetItem>("/api/v1/presets", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updatePreset(presetId: string, payload: PresetUpdatePayload): Promise<PresetItem> {
  return apiRequest<PresetItem>(`/api/v1/presets/${presetId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function restoreDefaultPresets(): Promise<PresetItem[]> {
  return apiRequest<PresetItem[]>("/api/v1/presets/restore-defaults", {
    method: "POST",
  });
}

export function groupPresetsByCategory(presets: PresetItem[]): Record<PresetCategory, PresetItem[]> {
  const grouped: Record<PresetCategory, PresetItem[]> = {
    foundations: [],
    structure: [],
    masonry: [],
    roofing: [],
    subfloors: [],
    plastering: [],
  };
  for (const preset of presets) {
    grouped[preset.category].push(preset);
  }
  return grouped;
}
