"use client";

import { useState } from "react";
import {
  DEMO_STEPS,
  type DemoMetrics,
  type DemoStepId,
} from "@/components/landing/landing-data";
import {
  DemoStepAdjust,
  DemoStepPhoto,
  DemoStepSummary,
} from "@/components/landing/landing-demo-steps";

interface LandingInteractiveDemoProps {
  progressMap: Record<string, number>;
  draftText: string;
  metrics: DemoMetrics;
  onChangeProgress: (categoryId: string, value: number) => void;
  onChangeDraft: (text: string) => void;
  onOpenPdfPreview: () => void;
}

export function LandingInteractiveDemo(props: LandingInteractiveDemoProps) {
  const [activeStep, setActiveStep] = useState<DemoStepId>(1);
  const [analyzing, setAnalyzing] = useState(false);

  function handleSimulateAnalysis() {
    setAnalyzing(true);
    window.setTimeout(() => {
      setAnalyzing(false);
      setActiveStep(2);
    }, 650);
  }

  return (
    <section id="demo" className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="rounded-2xl border border-[#2E2C29] bg-[#23211F] p-4 shadow-lg sm:p-6">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#C84311] uppercase">
              Demo interactiva
            </p>
            <h2 className="mt-1 text-lg font-bold text-[#F7F5F2] sm:text-xl">
              Probá el flujo real en 3 pasos
            </h2>
          </div>
          <div className="inline-flex items-center gap-2 self-start rounded-lg border border-[#2E2C29] bg-[#1A1918] px-3 py-1.5 text-xs">
            <span className="text-[#A39E98]">Avance global:</span>
            <span className="font-bold text-[#F7F5F2]">{props.metrics.globalPercent}%</span>
          </div>
        </div>

        <StepSelector activeStep={activeStep} onSelect={setActiveStep} />

        <div className="mt-5">
          {activeStep === 1 ? (
            <DemoStepPhoto analyzing={analyzing} onAnalyze={handleSimulateAnalysis} />
          ) : null}
          {activeStep === 2 ? (
            <DemoStepAdjust
              progressMap={props.progressMap}
              draftText={props.draftText}
              metrics={props.metrics}
              onChangeProgress={props.onChangeProgress}
              onChangeDraft={props.onChangeDraft}
              onNext={() => setActiveStep(3)}
            />
          ) : null}
          {activeStep === 3 ? (
            <DemoStepSummary
              metrics={props.metrics}
              draftText={props.draftText}
              onBack={() => setActiveStep(2)}
              onOpenPdfPreview={props.onOpenPdfPreview}
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}

function StepSelector({
  activeStep,
  onSelect,
}: {
  activeStep: DemoStepId;
  onSelect: (step: DemoStepId) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Pasos de la demo"
      className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#2E2C29] bg-[#1A1918] p-1"
    >
      {DEMO_STEPS.map((step) => {
        const selected = step.id === activeStep;
        return (
          <button
            key={step.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onSelect(step.id)}
            className={`min-h-[42px] rounded-lg px-2 py-2 text-xs font-semibold transition sm:text-sm ${
              selected
                ? "bg-[#C84311] text-[#F7F5F2] shadow-xs"
                : "text-[#A39E98] hover:text-[#F7F5F2]"
            }`}
          >
            {step.shortLabel}
          </button>
        );
      })}
    </div>
  );
}
