import { create } from "zustand";

interface User {
  id: string;
  email: string;
  nickname: string;
  avatarUrl?: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  dialogOpen: boolean;
  dialogMode: "login" | "register";

  openDialog: (mode?: "login" | "register") => void;
  closeDialog: () => void;
  setDialogMode: (mode: "login" | "register") => void;

  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, nickname: string) => Promise<void>;
  loginWithOAuth: (provider: "google" | "github") => void;
  logout: () => void;
  restoreSession: () => void;
}

const TOKEN_KEY = "pf_token";
const USER_KEY = "pf_user";

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  loading: false,
  dialogOpen: false,
  dialogMode: "login",

  openDialog: (mode = "login") => set({ dialogOpen: true, dialogMode: mode }),
  closeDialog: () => set({ dialogOpen: false }),
  setDialogMode: (mode) => set({ dialogMode: mode }),

  login: async (email, password) => {
    set({ loading: true });
    try {
      // TODO: Replace with real API call
      // const res = await fetch("/api/auth/login", {
      //   method: "POST",
      //   headers: { "Content-Type": "application/json" },
      //   body: JSON.stringify({ email, password }),
      // });
      // const data = await res.json();

      // Mock login
      const mockUser: User = {
        id: `user_${Date.now()}`,
        email,
        nickname: email.split("@")[0],
      };
      const mockToken = `mock_token_${Date.now()}`;

      localStorage.setItem(TOKEN_KEY, mockToken);
      localStorage.setItem(USER_KEY, JSON.stringify(mockUser));
      set({ user: mockUser, token: mockToken, dialogOpen: false });
    } finally {
      set({ loading: false });
    }
  },

  register: async (email, password, nickname) => {
    set({ loading: true });
    try {
      // TODO: Replace with real API call
      const mockUser: User = {
        id: `user_${Date.now()}`,
        email,
        nickname,
      };
      const mockToken = `mock_token_${Date.now()}`;

      localStorage.setItem(TOKEN_KEY, mockToken);
      localStorage.setItem(USER_KEY, JSON.stringify(mockUser));
      set({ user: mockUser, token: mockToken, dialogOpen: false });
    } finally {
      set({ loading: false });
    }
  },

  loginWithOAuth: (provider) => {
    // TODO: Redirect to OAuth flow
    // window.location.href = `/api/auth/${provider}`;
    console.log(`OAuth login with ${provider}`);
  },

  logout: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    set({ user: null, token: null });
  },

  restoreSession: () => {
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const userStr = localStorage.getItem(USER_KEY);
      if (token && userStr) {
        const parsed = JSON.parse(userStr);
        // Validate shape before trusting stored data
        if (
          typeof parsed === "object" && parsed !== null &&
          typeof parsed.id === "string" &&
          typeof parsed.email === "string" &&
          typeof parsed.nickname === "string"
        ) {
          set({ user: parsed as User, token });
        } else {
          // Stored data is corrupted — clear it
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
        }
      }
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    }
  },
}));
