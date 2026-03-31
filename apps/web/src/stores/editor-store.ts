import { create } from "zustand";
import type {
  PixelArtwork,
  PaletteColor,
  HistoryEntry,
  PixelChange,
} from "@pixel-forge/shared";

export type EditorTool = "brush" | "eyedropper" | "fill" | "eraser";

interface EditorState {
  artwork: PixelArtwork | null;
  /** Currently selected palette index */
  selectedColorIndex: number;
  /** Current tool */
  tool: EditorTool;
  /** Zoom level (1x ~ 40x) */
  zoom: number;
  /** Canvas offset (pan) */
  offset: { x: number; y: number };
  /** Undo stack pointer — points to the next index to write */
  historyIndex: number;
  /** Whether the space key is held */
  spaceHeld: boolean;
  /** Dirty flag for save */
  dirty: boolean;
  /** Hovered pixel position (for info bar) */
  hoverPixel: { x: number; y: number } | null;

  // Actions
  loadArtwork: (artwork: PixelArtwork) => void;
  setTool: (tool: EditorTool) => void;
  setSelectedColorIndex: (index: number) => void;
  setZoom: (zoom: number, anchorX?: number, anchorY?: number) => void;
  setOffset: (offset: { x: number; y: number }) => void;
  setSpaceHeld: (held: boolean) => void;
  setHoverPixel: (p: { x: number; y: number } | null) => void;

  /** Paint a single pixel, recording history */
  paintPixel: (x: number, y: number) => void;
  /** Flood fill from (x, y) */
  floodFill: (x: number, y: number) => void;
  /** Eyedropper — pick color at (x, y) */
  pickColor: (x: number, y: number) => void;
  /** Erase pixel at (x, y) — set to palette index 0 */
  erasePixel: (x: number, y: number) => void;

  undo: () => void;
  redo: () => void;
  markClean: () => void;
}

function recountPalette(artwork: PixelArtwork): PaletteColor[] {
  const counts = new Array(artwork.palette.length).fill(0);
  for (const row of artwork.pixels) {
    for (const idx of row) {
      if (idx >= 0 && idx < counts.length) counts[idx]++;
    }
  }
  return artwork.palette.map((c, i) => ({ ...c, count: counts[i] }));
}

function applyChanges(pixels: number[][], changes: PixelChange[], forward: boolean): number[][] {
  const next = pixels.map((row) => [...row]);
  for (const ch of changes) {
    next[ch.y][ch.x] = forward ? ch.newColorIndex : ch.oldColorIndex;
  }
  return next;
}

/** Maximum number of history entries to prevent unbounded memory growth */
const MAX_HISTORY_SIZE = 200;

function trimHistory(history: HistoryEntry[], index: number): { history: HistoryEntry[]; index: number } {
  if (history.length <= MAX_HISTORY_SIZE) return { history, index };
  const excess = history.length - MAX_HISTORY_SIZE;
  return {
    history: history.slice(excess),
    index: Math.max(0, index - excess),
  };
}

export const useEditorStore = create<EditorState>((set, get) => ({
  artwork: null,
  selectedColorIndex: 0,
  tool: "brush",
  zoom: 1,
  offset: { x: 0, y: 0 },
  historyIndex: 0,
  spaceHeld: false,
  dirty: false,
  hoverPixel: null,

  loadArtwork: (artwork) => {
    const palette = recountPalette(artwork);
    const { history: trimmedHistory, index: trimmedIndex } = trimHistory(artwork.history, artwork.history.length);
    set({
      artwork: { ...artwork, palette, history: trimmedHistory },
      selectedColorIndex: 0,
      tool: "brush",
      zoom: 1,
      offset: { x: 0, y: 0 },
      historyIndex: trimmedIndex,
      dirty: false,
    });
  },

  setTool: (tool) => set({ tool }),
  setSelectedColorIndex: (index) => set({ selectedColorIndex: index }),

  setZoom: (newZoom, anchorX, anchorY) => {
    const state = get();
    const clampedZoom = Math.max(1, Math.min(40, newZoom));
    if (anchorX != null && anchorY != null) {
      // Keep the anchor point stable on screen
      const scale = clampedZoom / state.zoom;
      const newOffX = anchorX - (anchorX - state.offset.x) * scale;
      const newOffY = anchorY - (anchorY - state.offset.y) * scale;
      set({ zoom: clampedZoom, offset: { x: newOffX, y: newOffY } });
    } else {
      set({ zoom: clampedZoom });
    }
  },

  setOffset: (offset) => set({ offset }),
  setSpaceHeld: (held) => set({ spaceHeld: held }),
  setHoverPixel: (p) => set({ hoverPixel: p }),

  paintPixel: (x, y) => {
    const { artwork, selectedColorIndex, historyIndex } = get();
    if (!artwork) return;
    if (x < 0 || x >= artwork.width || y < 0 || y >= artwork.height) return;
    const oldIndex = artwork.pixels[y][x];
    if (oldIndex === selectedColorIndex) return;

    const change: PixelChange = { x, y, oldColorIndex: oldIndex, newColorIndex: selectedColorIndex };
    const entry: HistoryEntry = { type: "paint", changes: [change], timestamp: Date.now() };
    const newPixels = applyChanges(artwork.pixels, [change], true);
    const rawHistory = [...artwork.history.slice(0, historyIndex), entry];
    const { history: newHistory, index: newIndex } = trimHistory(rawHistory, rawHistory.length);

    const newArtwork = { ...artwork, pixels: newPixels, history: newHistory };
    newArtwork.palette = recountPalette(newArtwork);
    set({ artwork: newArtwork, historyIndex: newIndex, dirty: true });
  },

  floodFill: (x, y) => {
    const { artwork, selectedColorIndex, historyIndex } = get();
    if (!artwork) return;
    if (x < 0 || x >= artwork.width || y < 0 || y >= artwork.height) return;
    const targetIndex = artwork.pixels[y][x];
    if (targetIndex === selectedColorIndex) return;

    const maxPixels = artwork.width * artwork.height;
    const changes: PixelChange[] = [];
    const visited = new Set<string>();
    const stack: [number, number][] = [[x, y]];

    while (stack.length > 0) {
      const [cx, cy] = stack.pop()!;
      const key = `${cx},${cy}`;
      if (visited.has(key)) continue;
      if (cx < 0 || cx >= artwork.width || cy < 0 || cy >= artwork.height) continue;
      if (artwork.pixels[cy][cx] !== targetIndex) continue;

      visited.add(key);
      changes.push({ x: cx, y: cy, oldColorIndex: targetIndex, newColorIndex: selectedColorIndex });

      // Safety: stop if we've visited every pixel (should never exceed total)
      if (changes.length >= maxPixels) break;

      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }

    if (changes.length === 0) return;

    const entry: HistoryEntry = { type: "fill", changes, timestamp: Date.now() };
    const newPixels = applyChanges(artwork.pixels, changes, true);
    const rawHistory = [...artwork.history.slice(0, historyIndex), entry];
    const { history: newHistory, index: newIndex } = trimHistory(rawHistory, rawHistory.length);

    const newArtwork = { ...artwork, pixels: newPixels, history: newHistory };
    newArtwork.palette = recountPalette(newArtwork);
    set({ artwork: newArtwork, historyIndex: newIndex, dirty: true });
  },

  pickColor: (x, y) => {
    const { artwork } = get();
    if (!artwork) return;
    if (x < 0 || x >= artwork.width || y < 0 || y >= artwork.height) return;
    set({ selectedColorIndex: artwork.pixels[y][x], tool: "brush" });
  },

  erasePixel: (x, y) => {
    const { artwork, historyIndex } = get();
    if (!artwork) return;
    if (x < 0 || x >= artwork.width || y < 0 || y >= artwork.height) return;
    const oldIndex = artwork.pixels[y][x];
    if (oldIndex === 0) return;

    const change: PixelChange = { x, y, oldColorIndex: oldIndex, newColorIndex: 0 };
    const entry: HistoryEntry = { type: "paint", changes: [change], timestamp: Date.now() };
    const newPixels = applyChanges(artwork.pixels, [change], true);
    const rawHistory = [...artwork.history.slice(0, historyIndex), entry];
    const { history: newHistory, index: newIndex } = trimHistory(rawHistory, rawHistory.length);

    const newArtwork = { ...artwork, pixels: newPixels, history: newHistory };
    newArtwork.palette = recountPalette(newArtwork);
    set({ artwork: newArtwork, historyIndex: newIndex, dirty: true });
  },

  undo: () => {
    const { artwork, historyIndex } = get();
    if (!artwork || historyIndex <= 0) return;
    const entry = artwork.history[historyIndex - 1];
    const newPixels = applyChanges(artwork.pixels, entry.changes, false);
    const newArtwork = { ...artwork, pixels: newPixels };
    newArtwork.palette = recountPalette(newArtwork);
    set({ artwork: newArtwork, historyIndex: historyIndex - 1, dirty: true });
  },

  redo: () => {
    const { artwork, historyIndex } = get();
    if (!artwork || historyIndex >= artwork.history.length) return;
    const entry = artwork.history[historyIndex];
    const newPixels = applyChanges(artwork.pixels, entry.changes, true);
    const newArtwork = { ...artwork, pixels: newPixels };
    newArtwork.palette = recountPalette(newArtwork);
    set({ artwork: newArtwork, historyIndex: historyIndex + 1, dirty: true });
  },

  markClean: () => set({ dirty: false }),
}));
