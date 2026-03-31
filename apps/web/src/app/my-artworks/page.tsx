"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Trash2, Plus } from "lucide-react";
import { NavBar } from "@/components/NavBar";
import { useAuthStore } from "@/stores/auth-store";

interface ArtworkSummary {
  id: string;
  title: string;
  width: number;
  height: number;
  previewUrl?: string;
  createdAt: string;
}

export default function MyArtworksPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const openDialog = useAuthStore((s) => s.openDialog);
  const [artworks, setArtworks] = useState<ArtworkSummary[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  useEffect(() => {
    // TODO: Replace with real API call
    // if (!user) return;
    // fetch("/api/artworks", { headers: { Authorization: `Bearer ${token}` } })
    //   .then(r => r.json())
    //   .then(data => setArtworks(data.items));

    // Mock data
    setArtworks([
      {
        id: "art_1",
        title: "My Pixel Portrait",
        width: 48,
        height: 48,
        createdAt: "2026-03-29T10:30:00Z",
      },
      {
        id: "art_2",
        title: "Cat Pixel",
        width: 32,
        height: 32,
        createdAt: "2026-03-28T15:00:00Z",
      },
      {
        id: "art_3",
        title: "Landscape",
        width: 64,
        height: 64,
        createdAt: "2026-03-27T09:00:00Z",
      },
    ]);
  }, [user]);

  const handleDelete = useCallback(async (id: string) => {
    // TODO: Call DELETE /api/artworks/:id
    setArtworks((prev) => prev.filter((a) => a.id !== id));
    setDeleteConfirm(null);
  }, []);

  const handleOpen = useCallback(
    (id: string) => {
      router.push(`/editor/${id}`);
    },
    [router]
  );

  return (
    <>
    <NavBar />
    <main className="min-h-screen py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold">My Artworks</h1>
          <Button onClick={() => router.push("/create")}>
            <Plus className="h-4 w-4 mr-1" />
            Create New
          </Button>
        </div>

        {artworks.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <p>No artworks yet. Create your first pixel art!</p>
            <Button className="mt-4" onClick={() => router.push("/create")}>
              Get Started
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {artworks.map((art) => (
              <div
                key={art.id}
                className="rounded-lg border bg-card overflow-hidden shadow-sm hover:shadow-md transition-shadow cursor-pointer group"
                onClick={() => handleOpen(art.id)}
              >
                {/* Preview */}
                <div className="aspect-square bg-muted flex items-center justify-center" style={{ imageRendering: "pixelated" }}>
                  {art.previewUrl ? (
                    <img src={art.previewUrl} alt={art.title} className="w-full h-full object-contain" style={{ imageRendering: "pixelated" }} />
                  ) : (
                    <div className="text-4xl text-muted-foreground/30 font-mono">
                      {art.width}×{art.height}
                    </div>
                  )}
                </div>

                {/* Info */}
                <div className="p-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium truncate">{art.title || "Untitled"}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(art.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteConfirm(art.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Delete confirmation dialog */}
        {deleteConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" role="dialog" aria-modal="true" aria-label="Delete confirmation">
            <div className="rounded-lg border bg-card p-6 shadow-lg max-w-xs w-full">
              <h3 className="font-semibold mb-2">Delete Artwork?</h3>
              <p className="text-sm text-muted-foreground mb-4">
                This action cannot be undone.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setDeleteConfirm(null)}>
                  Cancel
                </Button>
                <Button variant="destructive" size="sm" onClick={() => handleDelete(deleteConfirm)}>
                  Delete
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
    </>
  );
}
