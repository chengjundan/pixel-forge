"use client";

import React from "react";
import { Button } from "@/components/ui/button";

interface ResultPreviewProps {
  originalUrl: string | null;
  pixelPreviewUrl: string | null;
  artworkId: string;
  onEdit: () => void;
  onRegenerate: () => void;
}

export function ResultPreview({
  originalUrl,
  pixelPreviewUrl,
  artworkId,
  onEdit,
  onRegenerate,
}: ResultPreviewProps) {
  return (
    <div className="w-full max-w-2xl mx-auto space-y-6">
      <h2 className="text-xl font-bold text-center">Result</h2>

      <div className="grid grid-cols-2 gap-4">
        {/* Original */}
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground text-center">Original</p>
          <div className="aspect-square rounded-lg border bg-muted flex items-center justify-center overflow-hidden">
            {originalUrl ? (
              <img src={originalUrl} alt="Original" className="object-contain w-full h-full" />
            ) : (
              <span className="text-sm text-muted-foreground">No preview</span>
            )}
          </div>
        </div>

        {/* Pixel Art */}
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground text-center">Pixel Art</p>
          <div className="aspect-square rounded-lg border bg-muted flex items-center justify-center overflow-hidden" style={{ imageRendering: "pixelated" }}>
            {pixelPreviewUrl ? (
              <img src={pixelPreviewUrl} alt="Pixel Art" className="object-contain w-full h-full" style={{ imageRendering: "pixelated" }} />
            ) : (
              <span className="text-sm text-muted-foreground">No preview</span>
            )}
          </div>
        </div>
      </div>

      <div className="flex justify-center gap-4">
        <Button onClick={onEdit}>Open in Editor</Button>
        <Button variant="outline" onClick={onRegenerate}>Regenerate</Button>
      </div>
    </div>
  );
}
