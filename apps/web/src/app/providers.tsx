"use client";

import React from "react";
import { ThemeProvider } from "@/components/shared/ThemeProvider";
import { ToastContainer } from "@/components/shared/ToastContainer";
import { ErrorBoundaryClient } from "@/components/shared/ErrorBoundaryClient";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <ErrorBoundaryClient>
        {children}
        <ToastContainer />
      </ErrorBoundaryClient>
    </ThemeProvider>
  );
}
