"use client";

import React, { useCallback, useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEditorStore } from "@/stores/editor-store";
import { useToastStore } from "@/stores/toast-store";
import { exportPng } from "@/lib/export-png";
import { exportSheet } from "@/lib/export-sheet";
import { exportJson, importJson } from "@/lib/export-json";
import { exportPdf } from "@/lib/export-pdf";
import { exportSvg } from "@/lib/export-svg";

const PNG_SCALES = [1, 2, 4, 8, 16] as const;

export function ExportMenu() {
  const [open, setOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const artwork = useEditorStore((s) => s.artwork);
  const loadArtwork = useEditorStore((s) => s.loadArtwork);
  const addToast = useToastStore((s) => s.addToast);

  const handleExport = useCallback(
    (type: string, scale?: number) => {
      if (!artwork) return;
      setOpen(false);
      switch (type) {
        case "png":
          exportPng(artwork, scale || 1);
          break;
        case "sheet":
          exportSheet(artwork);
          break;
        case "json":
          exportJson(artwork);
          break;
        case "pdf":
          exportPdf(artwork);
          break;
        case "svg":
          exportSvg(artwork);
          break;
      }
    },
    [artwork]
  );

  const handleImport = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const imported = await importJson(file);
        loadArtwork(imported);
        addToast("Artwork imported successfully", "success");
      } catch (err) {
        const message = err instanceof Error ? err.message : "Import failed";
        addToast(message, "error");
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
      setOpen(false);
    },
    [loadArtwork, addToast]
  );

  return (
    <div className="relative">
      <Button variant="outline" size="sm" onClick={() => setOpen(!open)}>
        <Download className="h-4 w-4 mr-1" />
        Export
      </Button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute top-full left-0 mt-1 z-50 w-56 rounded-md border bg-card shadow-lg py-1">
            {/* PNG options */}
            <div className="px-3 py-1.5 text-xs font-semibold text-muted-foreground">PNG</div>
            {PNG_SCALES.map((s) => (
              <button
                key={s}
                className="w-full text-left px-3 py-1.5 text-sm hover:bg-accent transition-colors"
                onClick={() => handleExport("png", s)}
              >
                PNG {s}x ({artwork ? artwork.width * s : 0}×{artwork ? artwork.height * s : 0})
              </button>
            ))}

            <div className="h-px bg-border my-1" />

            <button
              className="w-full text-left px-3 py-1.5 text-sm hover:bg-accent transition-colors"
              onClick={() => handleExport("sheet")}
            >
              PNG + Color Codes (Sheet)
            </button>

            <div className="h-px bg-border my-1" />

            <button
              className="w-full text-left px-3 py-1.5 text-sm hover:bg-accent transition-colors"
              onClick={() => handleExport("pdf")}
            >
              PDF Print Sheet (A4)
            </button>

            <button
              className="w-full text-left px-3 py-1.5 text-sm hover:bg-accent transition-colors"
              onClick={() => handleExport("svg")}
            >
              SVG Vector
            </button>

            <div className="h-px bg-border my-1" />

            <button
              className="w-full text-left px-3 py-1.5 text-sm hover:bg-accent transition-colors"
              onClick={() => handleExport("json")}
            >
              JSON Data
            </button>

            <button
              className="w-full text-left px-3 py-1.5 text-sm hover:bg-accent transition-colors flex items-center gap-1"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-3 w-3" />
              Import JSON...
            </button>
          </div>
        </>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={handleImport}
      />
    </div>
  );
}
