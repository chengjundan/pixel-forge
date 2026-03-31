"use client";

import React, { useCallback, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useEditorStore } from "@/stores/editor-store";
import { PixelCanvas } from "@/components/editor/PixelCanvas";
import { PalettePanel } from "@/components/editor/PalettePanel";
import { Toolbar } from "@/components/editor/Toolbar";
import { InfoBar } from "@/components/editor/InfoBar";
import { MiniMap } from "@/components/editor/MiniMap";
import { MobileGuard } from "@/components/editor/MobileGuard";
import { EditorTutorial } from "@/components/editor/EditorTutorial";
import { createMockArtwork } from "@/lib/mock-artwork";

export default function EditorPage() {
  const { artworkId } = useParams<{ artworkId: string }>();
  const router = useRouter();
  const loadArtwork = useEditorStore((s) => s.loadArtwork);
  const markClean = useEditorStore((s) => s.markClean);
  const artwork = useEditorStore((s) => s.artwork);

  // Load artwork data
  useEffect(() => {
    async function load() {
      try {
        // TODO: Replace with real API call when backend is ready
        // const res = await fetch(`/api/artworks/${artworkId}`);
        // const data = await res.json();
        // loadArtwork(data);

        // Mock: generate sample artwork
        const mock = createMockArtwork(artworkId);
        loadArtwork(mock);
      } catch {
        router.push("/create");
      }
    }
    load();
  }, [artworkId, loadArtwork, router]);

  const handleSave = useCallback(async () => {
    const state = useEditorStore.getState();
    if (!state.artwork) return;

    const payload = {
      id: state.artwork.id,
      width: state.artwork.width,
      height: state.artwork.height,
      palette: state.artwork.palette,
      pixels: state.artwork.pixels,
      metadata: state.artwork.metadata,
    };

    try {
      // TODO: Replace with real API call
      // await fetch(`/api/artworks/${artworkId}`, {
      //   method: "PUT",
      //   headers: { "Content-Type": "application/json" },
      //   body: JSON.stringify(payload),
      // });
      console.log("Saving artwork:", payload.id);
      markClean();
    } catch (err) {
      console.error("Save failed:", err);
    }
  }, [artworkId, markClean]);

  // Keyboard shortcuts for tools
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const store = useEditorStore.getState();
      switch (e.key.toLowerCase()) {
        case "b": store.setTool("brush"); break;
        case "i": store.setTool("eyedropper"); break;
        case "g": store.setTool("fill"); break;
        case "e": store.setTool("eraser"); break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!artwork) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Loading editor...</p>
      </main>
    );
  }

  return (
    <MobileGuard>
      <main className="h-screen flex flex-col">
        <Toolbar onSave={handleSave} />
        <div className="flex flex-1 overflow-hidden">
          <div className="flex-1 bg-muted/30 relative">
            <PixelCanvas />
            <MiniMap />
          </div>
          <PalettePanel />
        </div>
        <InfoBar />
      </main>
      <EditorTutorial />
    </MobileGuard>
  );
}
