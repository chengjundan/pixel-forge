"use client";

import React from "react";
import { useToastStore, type Toast } from "@/stores/toast-store";
import { X, CheckCircle, AlertCircle, Info } from "lucide-react";

const iconMap: Record<Toast["type"], React.ReactNode> = {
  success: <CheckCircle className="h-4 w-4 text-green-500" />,
  error: <AlertCircle className="h-4 w-4 text-destructive" />,
  info: <Info className="h-4 w-4 text-primary" />,
};

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const removeToast = useToastStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="flex items-center gap-2 rounded-lg border bg-card px-4 py-3 shadow-lg animate-in slide-in-from-right"
        >
          {iconMap[toast.type]}
          <p className="text-sm flex-1">{toast.message}</p>
          <button
            className="text-muted-foreground hover:text-foreground"
            onClick={() => removeToast(toast.id)}
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ))}
    </div>
  );
}
