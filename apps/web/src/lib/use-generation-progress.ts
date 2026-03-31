"use client";

import { useEffect, useRef, useState } from "react";
import type { GenerateStep, ProgressMessage } from "@pixel-forge/shared";

export interface GenerationState {
  step: GenerateStep;
  progress: number;
  artworkId: string | null;
  error: string | null;
  connected: boolean;
}

const STEP_LABELS: Record<GenerateStep, string> = {
  analyzing: "Analyzing image content...",
  generating: "Generating anime style...",
  pixelizing: "Creating pixel art...",
  encoding: "Encoding colors & palette...",
  complete: "Done!",
};

export { STEP_LABELS };

/** Max reconnection attempts before giving up */
const MAX_RECONNECT_ATTEMPTS = 5;
/** Base delay for exponential backoff (ms) */
const BASE_RECONNECT_DELAY = 1000;

export function useGenerationProgress(taskId: string): GenerationState {
  const [state, setState] = useState<GenerationState>({
    step: "analyzing",
    progress: 0,
    artworkId: null,
    error: null,
    connected: false,
  });
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const unmountedRef = useRef(false);

  useEffect(() => {
    unmountedRef.current = false;

    function connect() {
      if (unmountedRef.current) return;

      const wsUrl = `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws/generate/${taskId}`;

      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          reconnectAttemptRef.current = 0;
          setState((s) => ({ ...s, connected: true, error: null }));
        };

        ws.onmessage = (event) => {
          try {
            const msg: ProgressMessage = JSON.parse(event.data);
            if (msg.event === "progress" && msg.data.step && msg.data.progress != null) {
              setState((s) => ({
                ...s,
                step: msg.data.step!,
                progress: msg.data.progress!,
              }));
            } else if (msg.event === "complete" && msg.data.artworkId) {
              setState((s) => ({
                ...s,
                step: "complete",
                progress: 100,
                artworkId: msg.data.artworkId!,
              }));
            } else if (msg.event === "error") {
              setState((s) => ({
                ...s,
                error: msg.data.error || "Generation failed",
              }));
            }
          } catch {
            // ignore malformed messages
          }
        };

        ws.onerror = () => {
          setState((s) => ({ ...s, error: "Connection error" }));
        };

        ws.onclose = () => {
          setState((s) => ({ ...s, connected: false }));

          // Don't reconnect if task is already complete or component unmounted
          if (unmountedRef.current) return;
          const currentState = state;
          if (currentState.step === "complete" || currentState.error) return;

          // Reconnect with exponential backoff
          if (reconnectAttemptRef.current < MAX_RECONNECT_ATTEMPTS) {
            const delay = BASE_RECONNECT_DELAY * Math.pow(2, reconnectAttemptRef.current);
            reconnectAttemptRef.current++;
            reconnectTimerRef.current = setTimeout(connect, delay);
          } else {
            setState((s) => ({ ...s, error: "Connection lost. Please refresh the page." }));
          }
        };
      } catch {
        setState((s) => ({ ...s, connected: false }));
      }
    }

    connect();

    return () => {
      unmountedRef.current = true;
      clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [taskId]); // eslint-disable-line react-hooks/exhaustive-deps

  return state;
}
