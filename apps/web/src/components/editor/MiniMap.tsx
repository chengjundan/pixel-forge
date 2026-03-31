"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { useEditorStore } from "@/stores/editor-store";

const MAP_SIZE = 140;
const BASE_CELL_SIZE = 10;

export function MiniMap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const artwork = useEditorStore((s) => s.artwork);
  const zoom = useEditorStore((s) => s.zoom);
  const offset = useEditorStore((s) => s.offset);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !artwork) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height, pixels, palette } = artwork;
    const maxDim = Math.max(width, height);
    const cellPx = MAP_SIZE / maxDim;
    const totalW = width * cellPx;
    const totalH = height * cellPx;
    const padX = (MAP_SIZE - totalW) / 2;
    const padY = (MAP_SIZE - totalH) / 2;

    canvas.width = MAP_SIZE;
    canvas.height = MAP_SIZE;

    ctx.fillStyle = "#1a1a2e";
    ctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);

    // Draw pixels
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const color = palette[pixels[y][x]];
        if (!color) continue;
        ctx.fillStyle = color.hex;
        ctx.fillRect(padX + x * cellPx, padY + y * cellPx, Math.ceil(cellPx), Math.ceil(cellPx));
      }
    }

    // Draw viewport rectangle
    const editorCellSize = zoom * BASE_CELL_SIZE;
    // Approximate viewport as 800x600 (will update on actual canvas size)
    const vpW = 800 / editorCellSize;
    const vpH = 600 / editorCellSize;
    const vpX = -offset.x / editorCellSize;
    const vpY = -offset.y / editorCellSize;

    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      padX + vpX * cellPx,
      padY + vpY * cellPx,
      vpW * cellPx,
      vpH * cellPx
    );
  }, [artwork, zoom, offset]);

  useEffect(() => {
    render();
  }, [render]);

  if (!artwork) return null;

  return (
    <div className="absolute bottom-2 right-2 rounded border bg-card/90 shadow-lg backdrop-blur-sm p-1">
      <canvas ref={canvasRef} width={MAP_SIZE} height={MAP_SIZE} className="block rounded" />
    </div>
  );
}
