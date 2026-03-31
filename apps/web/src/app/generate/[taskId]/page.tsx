"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import type { GenerateStep } from "@pixel-forge/shared";

const STEP_LABELS: Record<GenerateStep, string> = {
  analyzing: "Analyzing image content...",
  generating: "Generating anime style...",
  pixelizing: "Creating pixel art...",
  encoding: "Encoding colors & palette...",
  complete: "Done!",
};

const MOCK_STEPS: { step: GenerateStep; progress: number }[] = [
  { step: "analyzing", progress: 10 },
  { step: "analyzing", progress: 20 },
  { step: "generating", progress: 35 },
  { step: "generating", progress: 55 },
  { step: "pixelizing", progress: 70 },
  { step: "pixelizing", progress: 85 },
  { step: "encoding", progress: 95 },
  { step: "complete", progress: 100 },
];

export default function GenerateWaitPage() {
  const { taskId } = useParams<{ taskId: string }>();
  const router = useRouter();
  const [step, setStep] = useState<GenerateStep>("analyzing");
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Mock progress simulation — will be replaced by real WebSocket
  useEffect(() => {
    let idx = 0;
    const timer = setInterval(() => {
      if (idx < MOCK_STEPS.length) {
        setStep(MOCK_STEPS[idx].step);
        setProgress(MOCK_STEPS[idx].progress);
        if (MOCK_STEPS[idx].step === "complete") setDone(true);
        idx++;
      } else {
        clearInterval(timer);
      }
    }, 800);
    return () => clearInterval(timer);
  }, [taskId]);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-8">
      <div className="w-full max-w-md space-y-8 text-center">
        <h1 className="text-2xl font-bold">
          {done ? "Your pixel art is ready!" : "Generating..."}
        </h1>

        <div className="space-y-3">
          <Progress value={progress} />
          <p className="text-sm text-muted-foreground">{STEP_LABELS[step]}</p>
          <p className="text-xs text-muted-foreground">{progress}%</p>
        </div>

        {error && (
          <p className="text-sm text-destructive">{error}</p>
        )}

        {done && (
          <div className="flex justify-center gap-4 pt-4">
            <Button onClick={() => router.push(`/editor/mock_artwork_${taskId}`)}>
              View Result
            </Button>
            <Button variant="outline" onClick={() => router.push("/create")}>
              Create Another
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}
