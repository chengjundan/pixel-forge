"use client";

import React from "react";
import { Slider } from "@/components/ui/slider";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import type { GenerateParams } from "@pixel-forge/shared";

const STYLE_OPTIONS: { value: GenerateParams["style"]; label: string }[] = [
  { value: "cute", label: "Cute" },
  { value: "cool", label: "Cool" },
  { value: "realistic", label: "Realistic" },
  { value: "chibi", label: "Chibi" },
];

interface ParamsPanelProps {
  params: GenerateParams;
  onChange: (params: GenerateParams) => void;
}

export function ParamsPanel({ params, onChange }: ParamsPanelProps) {
  const update = <K extends keyof GenerateParams>(key: K, value: GenerateParams[K]) => {
    onChange({ ...params, [key]: value });
  };

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader>
        <CardTitle>Generation Settings</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Resolution */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span>Resolution</span>
            <span className="text-muted-foreground">{params.resolution}×{params.resolution}</span>
          </div>
          <Slider
            value={params.resolution}
            onValueChange={(v) => update("resolution", v)}
            min={32}
            max={128}
            step={8}
          />
        </div>

        {/* Palette Size */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span>Colors</span>
            <span className="text-muted-foreground">{params.paletteSize}</span>
          </div>
          <Slider
            value={params.paletteSize}
            onValueChange={(v) => update("paletteSize", v)}
            min={8}
            max={64}
            step={1}
          />
        </div>

        {/* Style Preset */}
        <div className="space-y-2">
          <span className="text-sm">Style</span>
          <div className="grid grid-cols-4 gap-2">
            {STYLE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                className={`rounded-md border px-3 py-2 text-sm transition-colors ${
                  params.style === opt.value
                    ? "border-primary bg-primary/10 text-primary font-medium"
                    : "border-border hover:border-primary/50"
                }`}
                onClick={() => update("style", opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Structure Strength */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span>Structure Strength</span>
            <span className="text-muted-foreground">{params.structureStrength.toFixed(1)}</span>
          </div>
          <Slider
            value={params.structureStrength}
            onValueChange={(v) => update("structureStrength", Math.round(v * 10) / 10)}
            min={0.1}
            max={1.0}
            step={0.1}
          />
        </div>
      </CardContent>
    </Card>
  );
}
