"use client";

import { useMemo, useState } from "react";
import { LandingAuthRedirect } from "@/components/landing/landing-auth-redirect";
import {
  DEFAULT_DRAFT_TEXT,
  INITIAL_DEMO_PROGRESS,
  computeDemoMetrics,
} from "@/components/landing/landing-data";
import { LandingHero } from "@/components/landing/landing-hero";
import { LandingInteractiveDemo } from "@/components/landing/landing-interactive-demo";
import { LandingNavbar } from "@/components/landing/landing-navbar";
import { LandingPdfModal } from "@/components/landing/landing-pdf-modal";
import {
  LandingFaq,
  LandingFinalCtaFooter,
  LandingTrialBanner,
  LandingValueGrid,
} from "@/components/landing/landing-sections";

export function LandingPageClient() {
  const [progressMap, setProgressMap] = useState<Record<string, number>>(INITIAL_DEMO_PROGRESS);
  const [draftText, setDraftText] = useState<string>(DEFAULT_DRAFT_TEXT);
  const [pdfOpen, setPdfOpen] = useState<boolean>(false);

  const metrics = useMemo(() => computeDemoMetrics(progressMap), [progressMap]);

  function handleChangeProgress(categoryId: string, value: number) {
    setProgressMap((prev) => ({ ...prev, [categoryId]: value }));
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-[#1A1918] text-[#F7F5F2]">
      <LandingAuthRedirect />
      <LandingNavbar />
      <LandingHero onOpenPdfPreview={() => setPdfOpen(true)} />
      <LandingInteractiveDemo
        progressMap={progressMap}
        draftText={draftText}
        metrics={metrics}
        onChangeProgress={handleChangeProgress}
        onChangeDraft={setDraftText}
        onOpenPdfPreview={() => setPdfOpen(true)}
      />
      <LandingValueGrid />
      <LandingTrialBanner />
      <LandingFaq />
      <LandingFinalCtaFooter />
      <LandingPdfModal
        open={pdfOpen}
        metrics={metrics}
        draftText={draftText}
        onClose={() => setPdfOpen(false)}
      />
    </div>
  );
}
