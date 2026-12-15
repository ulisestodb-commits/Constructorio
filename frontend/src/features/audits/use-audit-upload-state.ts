"use client";

import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
  AI_RATE_LIMIT_MESSAGE,
  analyzeAuditPreview,
  createAudit,
} from "@/features/audits/audits-api";
import { buildCategoryProgressMap } from "@/features/audits/category-progress-grid";
import {
  buildMilestoneProgressMap,
  extractChangedMilestoneUpdates,
} from "@/features/audits/other-milestones-editor";
import { ApiError } from "@/lib/api";
import { compressImageToJpeg } from "@/lib/image-compressor";
import type { AuditItem, MilestoneItem, PresetCategory, ProjectType } from "@/lib/types";

function getTodayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function clampPercentage(raw: number): number {
  return Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : 0;
}

export function useAuditUploadState(
  projectId: string,
  projectType: ProjectType,
  otherMilestones: MilestoneItem[],
  latestAudit: AuditItem | null,
  onUploaded: (audit: AuditItem) => void
) {
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [auditDate, setAuditDate] = useState(getTodayIsoDate);
  const [summary, setSummary] = useState("");
  const [catOverrides, setCatOverrides] = useState<Partial<Record<PresetCategory, number>>>({});
  const [otherOverrides, setOtherOverrides] = useState<Record<string, number>>({});
  const [aiDraftApplied, setAiDraftApplied] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [aiRateLimitAlert, setAiRateLimitAlert] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const categoryValues = useMemo(
    () => ({ ...buildCategoryProgressMap(latestAudit?.calculated_materials_json.category_progress), ...catOverrides }),
    [latestAudit, catOverrides]
  );
  const otherValues = useMemo(
    () => ({ ...buildMilestoneProgressMap(otherMilestones), ...otherOverrides }),
    [otherMilestones, otherOverrides]
  );

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const raw = input.files?.[0];
    if (!raw) { input.value = ""; return; }
    setPhotoError(null); setSubmitError(null); setAiRateLimitAlert(null);
    setAiDraftApplied(false); setCompressing(true);
    try {
      const compressed = await compressImageToJpeg(raw);
      setPhotoFile(compressed);
      setPreviewUrl(URL.createObjectURL(compressed));
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "No se pudo procesar la foto.");
    } finally {
      input.value = "";
      setCompressing(false);
    }
  }

  async function handleAnalyzeWithAi() {
    if (!photoFile) return;
    setPhotoError(null); setSubmitError(null); setAiRateLimitAlert(null); setAnalyzing(true);
    try {
      const draft = await analyzeAuditPreview(projectId, photoFile, auditDate);
      setSummary(draft.ai_summary);
      if (projectType !== "remodelacion") {
        setCatOverrides(buildCategoryProgressMap(draft.category_progress));
      }
      setAiDraftApplied(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setAiRateLimitAlert(AI_RATE_LIMIT_MESSAGE);
      } else {
        setPhotoError(err instanceof Error ? err.message : "No se pudo analizar la foto con IA.");
      }
    } finally { setAnalyzing(false); }
  }

  async function handleSubmit() {
    setPhotoError(null); setSubmitError(null); setSubmitting(true);
    try {
      const changed = extractChangedMilestoneUpdates(otherMilestones, otherValues);
      const created = await createAudit(projectId, {
        file: photoFile, auditDate, aiSummary: summary.trim(),
        categoryProgress: projectType === "remodelacion" ? undefined : categoryValues,
        milestoneProgressUpdates: Object.keys(changed).length ? changed : undefined,
      });
      onUploaded(created);
      setPhotoFile(null); setPreviewUrl(null); setSummary("");
      setCatOverrides({}); setOtherOverrides({}); setAiDraftApplied(false); setAiRateLimitAlert(null);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "No se pudo guardar la auditoría.");
    } finally { setSubmitting(false); }
  }

  return {
    photoFile, previewUrl, auditDate, setAuditDate, summary, setSummary,
    categoryValues, otherValues, aiDraftApplied, aiRateLimitAlert,
    compressing, analyzing, submitting, photoError, submitError,
    setCategoryValue: (key: PresetCategory, raw: number) =>
      setCatOverrides((prev) => ({ ...prev, [key]: clampPercentage(raw) })),
    setOtherValue: (id: string, val: number) => setOtherOverrides((p) => ({ ...p, [id]: val })),
    handleFileChange, handleAnalyzeWithAi, handleSubmit,
    clearPhoto: () => {
      setPhotoFile(null); setPreviewUrl(null); setAiDraftApplied(false);
      setAiRateLimitAlert(null); setPhotoError(null);
    },
  };
}
