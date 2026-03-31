"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { useEditorStore } from "@/stores/editor-store";

/** Base cell size in pixels at zoom 1x */
const BASE_CELL_SIZE = 10;
const GRID_THRESHOLD = 8;
const CODE_THRESHOLD = 28;

function getContrastColor(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? "#000000" : "#ffffff";
}

export function PixelCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isPanningRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);
  const rafRef = useRef<number>(0);

  const artwork = useEditorStore((s) => s.artwork);
  const zoom = useEditorStore((s) => s.zoom);
  const offset = useEditorStore((s) => s.offset);
  const tool = useEditorStore((s) => s.tool);
  const spaceHeld = useEditorStore((s) => s.spaceHeld);
  const selectedColorIndex = useEditorStore((s) => s.selectedColorIndex);

  const setZoom = useEditorStore((s) => s.setZoom);
  const setOffset = useEditorStore((s) => s.setOffset);
  const setHoverPixel = useEditorStore((s) => s.setHoverPixel);
  const paintPixel = useEditorStore((s) => s.paintPixel);
  const floodFill = useEditorStore((s) => s.floodFill);
  const pickColor = useEditorStore((s) => s.pickColor);
  const erasePixel = useEditorStore((s) => s.erasePixel);

  // Render loop
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !artwork) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width: cw, height: ch } = canvas;
    const cellSize = zoom * BASE_CELL_SIZE;

    ctx.clearRect(0, 0, cw, ch);

    // Draw checkerboard background for transparency
    ctx.fillStyle = "#f0f0f0";
    ctx.fillRect(0, 0, cw, ch);

    const { width, height, pixels, palette } = artwork;

    // Visible range for culling
    const startCol = Math.max(0, Math.floor(-offset.x / cellSize));
    const endCol = Math.min(width, Math.ceil((cw - offset.x) / cellSize));
    const startRow = Math.max(0, Math.floor(-offset.y / cellSize));
    const endRow = Math.min(height, Math.ceil((ch - offset.y) / cellSize));

    // Draw pixel cells
    for (let y = startRow; y < endRow; y++) {
      for (let x = startCol; x < endCol; x++) {
        const colorIndex = pixels[y][x];
        const color = palette[colorIndex];
        if (!color) continue;
        const sx = x * cellSize + offset.x;
        const sy = y * cellSize + offset.y;

        // Fill color
        ctx.fillStyle = color.hex;
        ctx.fillRect(sx, sy, cellSize, cellSize);

        // Grid lines
        if (cellSize >= GRID_THRESHOLD) {
          ctx.strokeStyle = "rgba(0,0,0,0.15)";
          ctx.lineWidth = 1;
          ctx.strokeRect(sx + 0.5, sy + 0.5, cellSize - 1, cellSize - 1);
        }

        // Color code annotation
        if (cellSize >= CODE_THRESHOLD) {
          ctx.fillStyle = getContrastColor(color.hex);
          const fontSize = Math.min(cellSize * 0.3, 14);
          ctx.font = `${fontSize}px monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(color.code, sx + cellSize / 2, sy + cellSize / 2);
        }
      }
    }

    // Highlight selected color's pixels with a subtle border
    if (cellSize >= GRID_THRESHOLD) {
      ctx.strokeStyle = "rgba(255,255,0,0.6)";
      ctx.lineWidth = 2;
      for (let y = startRow; y < endRow; y++) {
        for (let x = startCol; x < endCol; x++) {
          if (pixels[y][x] === selectedColorIndex) {
            const sx = x * cellSize + offset.x;
            const sy = y * cellSize + offset.y;
            ctx.strokeRect(sx + 1, sy + 1, cellSize - 2, cellSize - 2);
          }
        }
      }
    }
  }, [artwork, zoom, offset, selectedColorIndex]);

  // Trigger re-render when state changes
  useEffect(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafRef.current);
  }, [render]);

  // Resize canvas to fill container
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        // Reset transform before scaling to prevent compounding
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      render();
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [render]);

  // Convert screen coords to pixel coords
  const screenToPixel = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const canvas = canvasRef.current;
      if (!canvas || !artwork) return null;
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const cellSize = zoom * BASE_CELL_SIZE;
      const px = Math.floor((sx - offset.x) / cellSize);
      const py = Math.floor((sy - offset.y) / cellSize);
      if (px < 0 || px >= artwork.width || py < 0 || py >= artwork.height) return null;
      return { x: px, y: py };
    },
    [artwork, zoom, offset]
  );

  const handleToolAction = useCallback(
    (clientX: number, clientY: number) => {
      const p = screenToPixel(clientX, clientY);
      if (!p) return;
      switch (tool) {
        case "brush":
          paintPixel(p.x, p.y);
          break;
        case "fill":
          floodFill(p.x, p.y);
          break;
        case "eyedropper":
          pickColor(p.x, p.y);
          break;
        case "eraser":
          erasePixel(p.x, p.y);
          break;
      }
    },
    [tool, screenToPixel, paintPixel, floodFill, pickColor, erasePixel]
  );

  // Mouse handlers
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      // Middle button or space+left = pan
      if (e.button === 1 || (e.button === 0 && spaceHeld)) {
        isPanningRef.current = true;
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
        e.preventDefault();
        return;
      }
      if (e.button === 0) {
        isDraggingRef.current = true;
        handleToolAction(e.clientX, e.clientY);
      }
    },
    [spaceHeld, handleToolAction]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      // Track hover pixel for info bar
      const p = screenToPixel(e.clientX, e.clientY);
      setHoverPixel(p);

      if (isPanningRef.current) {
        const dx = e.clientX - lastMouseRef.current.x;
        const dy = e.clientY - lastMouseRef.current.y;
        // Read current offset from store to avoid stale closure
        const currentOffset = useEditorStore.getState().offset;
        setOffset({ x: currentOffset.x + dx, y: currentOffset.y + dy });
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
        return;
      }
      if (isDraggingRef.current && (tool === "brush" || tool === "eraser")) {
        handleToolAction(e.clientX, e.clientY);
      }
    },
    [tool, handleToolAction, setOffset, screenToPixel, setHoverPixel]
  );

  const handleMouseUp = useCallback(() => {
    isPanningRef.current = false;
    isDraggingRef.current = false;
  }, []);

  const handleMouseLeave = useCallback(() => {
    isPanningRef.current = false;
    isDraggingRef.current = false;
    setHoverPixel(null);
  }, [setHoverPixel]);

  // Wheel zoom
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault();
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const anchorX = e.clientX - rect.left;
      const anchorY = e.clientY - rect.top;
      const delta = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      // Read current zoom from store to avoid stale closure
      const currentZoom = useEditorStore.getState().zoom;
      setZoom(currentZoom * delta, anchorX, anchorY);
    },
    [setZoom]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === " ") {
        e.preventDefault();
        useEditorStore.getState().setSpaceHeld(true);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "z") {
        e.preventDefault();
        useEditorStore.getState().undo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "y") {
        e.preventDefault();
        useEditorStore.getState().redo();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " ") useEditorStore.getState().setSpaceHeld(false);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const cursorClass = spaceHeld
    ? "cursor-grab"
    : tool === "brush"
    ? "cursor-crosshair"
    : tool === "eyedropper"
    ? "cursor-pointer"
    : tool === "fill"
    ? "cursor-cell"
    : tool === "eraser"
    ? "cursor-crosshair"
    : "";

  return (
    <div ref={containerRef} className={`w-full h-full ${cursorClass}`}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Pixel art canvas editor"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  );
}
