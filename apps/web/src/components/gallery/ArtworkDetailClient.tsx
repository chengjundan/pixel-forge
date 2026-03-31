"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { NavBar } from "@/components/NavBar";
import { Button } from "@/components/ui/button";
import { Heart, Share2, Wand2, ArrowLeft } from "lucide-react";

interface ArtworkDetail {
  id: string;
  title: string;
  width: number;
  height: number;
  previewUrl: string | null;
  authorName: string;
  likeCount: number;
  viewCount: number;
  isLiked: boolean;
  createdAt: string;
  style: string;
}

interface ArtworkDetailClientProps {
  artworkId: string;
}

export function ArtworkDetailClient({ artworkId }: ArtworkDetailClientProps) {
  const router = useRouter();
  const [artwork, setArtwork] = useState<ArtworkDetail | null>(null);
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    // TODO: Replace with real API call
    // fetch(`/api/artworks/${artworkId}`).then(r => r.json()).then(setArtwork);

    // Mock
    setArtwork({
      id: artworkId,
      title: `Pixel Art ${artworkId}`,
      width: 48,
      height: 48,
      previewUrl: null,
      authorName: "Artist",
      likeCount: 42,
      viewCount: 128,
      isLiked: false,
      createdAt: new Date().toISOString(),
      style: "cute",
    });
    setLikeCount(42);
  }, [artworkId]);

  const handleLike = useCallback(async () => {
    // TODO: Call POST/DELETE /api/artworks/:id/like
    setLiked((prev) => {
      setLikeCount((count) => (prev ? count - 1 : count + 1));
      return !prev;
    });
  }, []);

  const handleShare = useCallback(() => {
    const url = window.location.href;
    if (navigator.share) {
      navigator.share({ title: artwork?.title || "Pixel Art", url });
    } else {
      navigator.clipboard.writeText(url);
      setShareOpen(true);
      setTimeout(() => setShareOpen(false), 2000);
    }
  }, [artwork]);

  const handleCreateWithStyle = useCallback(() => {
    if (artwork) {
      router.push(`/create?style=${artwork.style}`);
    }
  }, [artwork, router]);

  if (!artwork) {
    return (
      <>
        <NavBar />
        <div className="min-h-screen flex items-center justify-center">
          <div className="h-6 w-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      </>
    );
  }

  return (
    <>
      <NavBar />
      <main className="min-h-screen py-8 px-4">
        <div className="max-w-3xl mx-auto">
          <button
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4"
            onClick={() => router.push("/gallery")}
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Gallery
          </button>

          {/* Artwork display */}
          <div className="rounded-lg border bg-card overflow-hidden">
            <div
              className="aspect-square bg-muted flex items-center justify-center max-h-[500px]"
              style={{ imageRendering: "pixelated" }}
            >
              {artwork.previewUrl ? (
                <img
                  src={artwork.previewUrl}
                  alt={artwork.title}
                  className="max-w-full max-h-full object-contain"
                  style={{ imageRendering: "pixelated" }}
                />
              ) : (
                <div className="text-6xl text-muted-foreground/20 font-mono">
                  {artwork.width}x{artwork.height}
                </div>
              )}
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h1 className="text-xl font-bold">{artwork.title}</h1>
                  <p className="text-sm text-muted-foreground">
                    by {artwork.authorName} &middot; {new Date(artwork.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span>{artwork.viewCount} views</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant={liked ? "default" : "outline"}
                  size="sm"
                  onClick={handleLike}
                >
                  <Heart className={`h-4 w-4 mr-1 ${liked ? "fill-current" : ""}`} />
                  {likeCount}
                </Button>

                <div className="relative">
                  <Button variant="outline" size="sm" onClick={handleShare}>
                    <Share2 className="h-4 w-4 mr-1" />
                    Share
                  </Button>
                  {shareOpen && (
                    <div className="absolute top-full mt-1 left-0 rounded bg-foreground text-background text-xs px-2 py-1 whitespace-nowrap">
                      Link copied!
                    </div>
                  )}
                </div>

                <Button variant="outline" size="sm" onClick={handleCreateWithStyle}>
                  <Wand2 className="h-4 w-4 mr-1" />
                  Create with this style
                </Button>
              </div>

              <div className="flex gap-4 text-xs text-muted-foreground">
                <span>Size: {artwork.width}x{artwork.height}</span>
                <span>Style: {artwork.style}</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
