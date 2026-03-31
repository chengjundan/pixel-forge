"use client";

import Link from "next/link";
import { NavBar } from "@/components/NavBar";
import { Sparkles, Paintbrush, Download, Users } from "lucide-react";
import { Button } from "@/components/ui/button";

const FEATURES = [
  {
    icon: <Sparkles className="h-8 w-8 text-primary" />,
    title: "AI-Powered Generation",
    desc: "Upload any photo and our AI transforms it into anime-style pixel art — not a filter, a full creative re-interpretation.",
  },
  {
    icon: <Paintbrush className="h-8 w-8 text-primary" />,
    title: "Built-in Pixel Editor",
    desc: "Fine-tune every pixel with brush, fill, eyedropper, and eraser tools. Zoom in to see color codes on each cell.",
  },
  {
    icon: <Download className="h-8 w-8 text-primary" />,
    title: "Export Anywhere",
    desc: "Download as PNG, color-coded PDF sheet, SVG, or JSON. Perfect for bead art, cross-stitch, and pixel prints.",
  },
  {
    icon: <Users className="h-8 w-8 text-primary" />,
    title: "Community Gallery",
    desc: "Share your creations, browse what others have made, and get inspired by the community.",
  },
];

const EXAMPLE_SIZES = [32, 48, 64];

export default function HomePage() {
  return (
    <>
      <NavBar />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent dark:from-primary/10" />
        {/* Pixel grid decoration */}
        <div className="absolute inset-0 opacity-[0.03] dark:opacity-[0.06]" style={{
          backgroundImage: "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }} />

        <div className="relative max-w-4xl mx-auto px-4 py-24 sm:py-32 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border bg-card/80 backdrop-blur px-4 py-1.5 text-sm mb-6">
            <span className="inline-block w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            AI Pixel Art Generator
          </div>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-tight">
            Turn Photos Into
            <br />
            <span className="text-primary">Pixel Masterpieces</span>
          </h1>

          <p className="mt-6 max-w-xl mx-auto text-lg text-muted-foreground">
            Upload a photo, let AI generate anime-style pixel art, then fine-tune every pixel.
            Export as color-coded sheets for bead art, cross-stitch, and more.
          </p>

          <div className="flex items-center justify-center gap-4 mt-8">
            <Link href="/create">
              <Button size="lg" className="text-base px-8">
                <Sparkles className="h-4 w-4 mr-2" />
                Start Creating
              </Button>
            </Link>
            <Link href="/gallery">
              <Button variant="outline" size="lg" className="text-base px-8">
                Browse Gallery
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Example showcase */}
      <section className="py-16 px-4 border-t">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-2xl font-bold mb-2">See It In Action</h2>
          <p className="text-muted-foreground mb-8">From photo to pixel art in seconds</p>

          <div className="flex justify-center gap-6 flex-wrap">
            {EXAMPLE_SIZES.map((size) => (
              <div key={size} className="text-center">
                <div
                  className="w-32 h-32 sm:w-40 sm:h-40 rounded-lg border bg-muted flex items-center justify-center shadow-sm"
                  style={{ imageRendering: "pixelated" }}
                >
                  <span className="text-2xl text-muted-foreground/30 font-mono">{size}px</span>
                </div>
                <p className="text-xs text-muted-foreground mt-2">{size}x{size}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-16 px-4 bg-muted/30 dark:bg-muted/10 border-t">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-2xl font-bold text-center mb-10">Everything You Need</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex gap-4">
                <div className="flex-shrink-0 mt-1">{f.icon}</div>
                <div>
                  <h3 className="font-semibold mb-1">{f.title}</h3>
                  <p className="text-sm text-muted-foreground">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 px-4 border-t">
        <div className="max-w-xl mx-auto text-center">
          <h2 className="text-2xl font-bold mb-4">Ready to Create?</h2>
          <p className="text-muted-foreground mb-6">
            No account required. Upload a photo and get your pixel art in under 30 seconds.
          </p>
          <Link href="/create">
            <Button size="lg" className="text-base px-10">
              Start Now — It&apos;s Free
            </Button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-8 px-4 text-center text-xs text-muted-foreground">
        Pixel Forge &copy; {new Date().getFullYear()}. Made with AI + Canvas.
      </footer>
    </>
  );
}
