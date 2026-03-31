"use client";

import React, { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { NavBar } from "@/components/NavBar";
import { UploadZone } from "@/components/upload/UploadZone";
import { ParamsPanel } from "@/components/generate/ParamsPanel";
import { Button } from "@/components/ui/button";
import type { GenerateParams } from "@pixel-forge/shared";

const DEFAULT_PARAMS: GenerateParams = {
  resolution: 48,
  paletteSize: 24,
  style: "cute",
  structureStrength: 0.6,
};

export default function CreatePage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [params, setParams] = useState<GenerateParams>(DEFAULT_PARAMS);
  const [submitting, setSubmitting] = useState(false);

  const handleFileReady = useCallback((f: File, url: string) => {
    setFile(f);
    setPreviewUrl(url);
  }, []);

  const handleGenerate = async () => {
    if (!file) return;
    setSubmitting(true);
    try {
      // TODO: Replace with real API call when backend is ready
      // POST /api/upload → get imageUrl
      // POST /api/generate → get taskId
      const mockTaskId = `task_${Date.now()}`;
      router.push(`/generate/${mockTaskId}`);
    } catch {
      setSubmitting(false);
    }
  };

  return (
    <>
    <NavBar />
    <main className="min-h-screen py-12 px-4">
      <div className="max-w-lg mx-auto space-y-8">
        <div className="text-center">
          <h1 className="text-2xl font-bold">Create Pixel Art</h1>
          <p className="text-muted-foreground mt-1">Upload a photo and customize your pixel portrait</p>
        </div>

        <UploadZone onFileReady={handleFileReady} />

        {previewUrl && (
          <>
            <ParamsPanel params={params} onChange={setParams} />
            <div className="flex justify-center">
              <Button
                size="lg"
                onClick={handleGenerate}
                disabled={submitting}
              >
                {submitting ? "Generating..." : "Generate Pixel Art"}
              </Button>
            </div>
          </>
        )}
      </div>
    </main>
    </>
  );
}
