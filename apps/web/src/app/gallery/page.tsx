"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { NavBar } from "@/components/NavBar";
import { Heart } from "lucide-react";

interface GalleryItem {
  id: string;
  title: string;
  width: number;
  height: number;
  previewUrl: string | null;
  authorName: string;
  likeCount: number;
  createdAt: string;
}

export default function GalleryPage() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const pageRef = useRef(1);
  const loadingRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const fetchItems = useCallback(async (pageNum: number) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    try {
      // TODO: Replace with real API call
      // const res = await fetch(`/api/gallery?page=${pageNum}&limit=12`);
      // const data = await res.json();

      // Mock data
      const mockItems: GalleryItem[] = Array.from({ length: 12 }, (_, i) => ({
        id: `gallery_${pageNum}_${i}`,
        title: `Pixel Art #${(pageNum - 1) * 12 + i + 1}`,
        width: [32, 48, 64][i % 3],
        height: [32, 48, 64][i % 3],
        previewUrl: null,
        authorName: ["Alice", "Bob", "Charlie", "Diana"][i % 4],
        likeCount: Math.floor(Math.random() * 100),
        createdAt: new Date(Date.now() - i * 3600000).toISOString(),
      }));

      if (pageNum >= 3) {
        setHasMore(false);
      }
      setItems((prev) => [...prev, ...mockItems]);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems(1);
  }, [fetchItems]);

  // Infinite scroll with Intersection Observer
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loadingRef.current) {
          pageRef.current += 1;
          fetchItems(pageRef.current);
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, fetchItems]);

  return (
    <>
      <NavBar />
      <main className="min-h-screen py-8 px-4">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-2xl font-bold mb-6">Gallery</h1>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {items.map((item) => (
              <Link
                key={item.id}
                href={`/gallery/${item.id}`}
                className="group rounded-lg border bg-card overflow-hidden shadow-sm hover:shadow-lg transition-all hover:-translate-y-1"
              >
                <div
                  className="aspect-square bg-muted flex items-center justify-center relative overflow-hidden"
                  style={{ imageRendering: "pixelated" }}
                >
                  {item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={item.title}
                      className="w-full h-full object-contain group-hover:scale-110 transition-transform"
                      style={{ imageRendering: "pixelated" }}
                    />
                  ) : (
                    <div className="text-3xl text-muted-foreground/20 font-mono">
                      {item.width}x{item.height}
                    </div>
                  )}
                  {/* Hover overlay */}
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-end">
                    <div className="w-full p-2 opacity-0 group-hover:opacity-100 transition-opacity bg-gradient-to-t from-black/60 to-transparent">
                      <p className="text-white text-xs truncate">{item.title}</p>
                    </div>
                  </div>
                </div>
                <div className="p-2 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground truncate">{item.authorName}</span>
                  <span className="text-xs text-muted-foreground flex items-center gap-0.5">
                    <Heart className="h-3 w-3" />
                    {item.likeCount}
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {/* Infinite scroll sentinel */}
          <div ref={sentinelRef} className="h-10 flex items-center justify-center mt-4">
            {loading && <div className="h-5 w-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />}
            {!hasMore && items.length > 0 && (
              <p className="text-sm text-muted-foreground">No more artworks</p>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
