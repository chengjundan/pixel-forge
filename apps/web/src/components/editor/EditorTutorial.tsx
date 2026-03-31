"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

const TUTORIAL_KEY = "pf_tutorial_seen";

const STEPS = [
  {
    title: "Welcome to Pixel Editor!",
    content: "Here's a quick guide to help you get started.",
  },
  {
    title: "Tools",
    content: "B = Brush, G = Fill, I = Eyedropper, E = Eraser. Switch tools from the toolbar or use keyboard shortcuts.",
  },
  {
    title: "Navigate",
    content: "Scroll to zoom (1x-40x). Hold Space + drag or use middle mouse button to pan the canvas.",
  },
  {
    title: "Colors",
    content: "Select colors from the palette panel on the right. Each color has a unique code shown when zoomed in.",
  },
  {
    title: "Undo & Save",
    content: "Ctrl+Z to undo, Ctrl+Y to redo. Don't forget to save your work! You can also export as PNG, PDF, SVG, or JSON.",
  },
];

export function EditorTutorial() {
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const seen = localStorage.getItem(TUTORIAL_KEY);
    if (!seen) setVisible(true);
  }, []);

  const handleClose = useCallback(() => {
    setVisible(false);
    localStorage.setItem(TUTORIAL_KEY, "1");
  }, []);

  const handleNext = useCallback(() => {
    if (step < STEPS.length - 1) {
      setStep(step + 1);
    } else {
      handleClose();
    }
  }, [step, handleClose]);

  if (!visible) return null;

  const current = STEPS[step];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-sm rounded-lg border bg-card p-6 shadow-xl relative">
        <button
          className="absolute top-3 right-3 text-muted-foreground hover:text-foreground"
          onClick={handleClose}
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 mb-1">
          {STEPS.map((_, i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`}
            />
          ))}
        </div>

        <h3 className="text-lg font-bold mt-3">{current.title}</h3>
        <p className="text-sm text-muted-foreground mt-2 mb-4">{current.content}</p>

        <div className="flex justify-between">
          <Button variant="ghost" size="sm" onClick={handleClose}>
            Skip
          </Button>
          <Button size="sm" onClick={handleNext}>
            {step < STEPS.length - 1 ? "Next" : "Get Started"}
          </Button>
        </div>
      </div>
    </div>
  );
}
