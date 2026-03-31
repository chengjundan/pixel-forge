"use client";

import React from "react";
import { useEditorStore } from "@/stores/editor-store";

export function InfoBar() {
  const artwork = useEditorStore((s) => s.artwork);
  const hoverPixel = useEditorStore((s) => s.hoverPixel);
  const zoom = useEditorStore((s) => s.zoom);
  const tool = useEditorStore((s) => s.tool);

  const hoverColor = artwork && hoverPixel
    ? artwork.palette[artwork.pixels[hoverPixel.y]?.[hoverPixel.x]]
    : null;

  return (
    <div className="flex items-center gap-4 border-t bg-card px-3 py-1 text-xs text-muted-foreground">
      {hoverPixel ? (
        <>
          <span>X: {hoverPixel.x} Y: {hoverPixel.y}</span>
          {hoverColor && (
            <>
              <div className="flex items-center gap-1">
                <span
                  className="inline-block w-3 h-3 rounded border border-border"
                  style={{ backgroundColor: hoverColor.hex }}
                />
                <span className="font-mono">{hoverColor.code}</span>
                <span>{hoverColor.hex}</span>
              </div>
            </>
          )}
        </>
      ) : (
        <span>Hover over canvas to see pixel info</span>
      )}
      <span className="ml-auto">Zoom: {Math.round(zoom * 100)}%</span>
      <span>Tool: {tool}</span>
      {artwork && <span>{artwork.width}×{artwork.height}</span>}
    </div>
  );
}
