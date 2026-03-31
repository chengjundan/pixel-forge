"use client";

import React from "react";
import { Paintbrush, Pipette, PaintBucket, Eraser, Undo2, Redo2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEditorStore } from "@/stores/editor-store";
import { ExportMenu } from "@/components/editor/ExportMenu";
import type { EditorTool } from "@/stores/editor-store";
import { cn } from "@/lib/utils";

const TOOLS: { id: EditorTool; icon: React.ReactNode; label: string }[] = [
  { id: "brush", icon: <Paintbrush className="h-4 w-4" />, label: "Brush (B)" },
  { id: "eyedropper", icon: <Pipette className="h-4 w-4" />, label: "Eyedropper (I)" },
  { id: "fill", icon: <PaintBucket className="h-4 w-4" />, label: "Fill (G)" },
  { id: "eraser", icon: <Eraser className="h-4 w-4" />, label: "Eraser (E)" },
];

interface ToolbarProps {
  onSave?: () => void;
}

export function Toolbar({ onSave }: ToolbarProps) {
  const tool = useEditorStore((s) => s.tool);
  const setTool = useEditorStore((s) => s.setTool);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const historyIndex = useEditorStore((s) => s.historyIndex);
  const artwork = useEditorStore((s) => s.artwork);
  const dirty = useEditorStore((s) => s.dirty);
  const zoom = useEditorStore((s) => s.zoom);

  const canUndo = historyIndex > 0;
  const canRedo = artwork ? historyIndex < artwork.history.length : false;

  return (
    <div className="flex items-center gap-1 border-b bg-card px-3 py-2">
      {/* Tool buttons */}
      {TOOLS.map((t) => (
        <Button
          key={t.id}
          variant={tool === t.id ? "default" : "ghost"}
          size="icon"
          title={t.label}
          onClick={() => setTool(t.id)}
          className={cn(tool === t.id && "ring-1 ring-ring")}
        >
          {t.icon}
        </Button>
      ))}

      <div className="w-px h-6 bg-border mx-1" />

      {/* Undo/Redo */}
      <Button variant="ghost" size="icon" title="Undo (Ctrl+Z)" onClick={undo} disabled={!canUndo}>
        <Undo2 className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="icon" title="Redo (Ctrl+Y)" onClick={redo} disabled={!canRedo}>
        <Redo2 className="h-4 w-4" />
      </Button>

      <div className="w-px h-6 bg-border mx-1" />

      {/* Save */}
      {onSave && (
        <Button variant="outline" size="sm" onClick={onSave} disabled={!dirty}>
          <Save className="h-4 w-4 mr-1" />
          Save
        </Button>
      )}

      {/* Export */}
      <ExportMenu />

      {/* Zoom indicator */}
      <span className="ml-auto text-xs text-muted-foreground">
        {Math.round(zoom * 100)}%
      </span>
    </div>
  );
}
