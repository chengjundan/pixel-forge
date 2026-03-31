"use client";

import React from "react";
import { useEditorStore } from "@/stores/editor-store";
import { cn } from "@/lib/utils";

export function PalettePanel() {
  const artwork = useEditorStore((s) => s.artwork);
  const selectedColorIndex = useEditorStore((s) => s.selectedColorIndex);
  const setSelectedColorIndex = useEditorStore((s) => s.setSelectedColorIndex);

  if (!artwork) return null;

  return (
    <div className="w-56 border-l bg-card p-3 overflow-y-auto">
      <h3 className="text-sm font-semibold mb-3">Palette ({artwork.palette.length})</h3>
      <div className="space-y-1">
        {artwork.palette.map((color, idx) => (
          <button
            key={idx}
            className={cn(
              "flex items-center gap-2 w-full rounded px-2 py-1.5 text-xs transition-colors",
              idx === selectedColorIndex
                ? "bg-primary/10 ring-1 ring-primary"
                : "hover:bg-accent"
            )}
            onClick={() => setSelectedColorIndex(idx)}
          >
            <span
              className="w-6 h-6 rounded border border-border flex-shrink-0"
              style={{ backgroundColor: color.hex }}
            />
            <span className="font-mono font-medium">{color.code}</span>
            <span className="text-muted-foreground ml-auto">{color.count ?? 0}px</span>
          </button>
        ))}
      </div>
    </div>
  );
}
