"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/auth-store";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { User, LogOut } from "lucide-react";

export function NavBar() {
  const user = useAuthStore((s) => s.user);
  const openDialog = useAuthStore((s) => s.openDialog);
  const logout = useAuthStore((s) => s.logout);
  const restoreSession = useAuthStore((s) => s.restoreSession);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  return (
    <>
      <nav className="border-b bg-card px-4 py-2 flex items-center gap-4">
        <Link href="/" className="font-bold text-lg">Pixel Forge</Link>
        <Link href="/create" className="text-sm text-muted-foreground hover:text-foreground transition-colors hidden sm:inline">
          Create
        </Link>
        <Link href="/gallery" className="text-sm text-muted-foreground hover:text-foreground transition-colors hidden sm:inline">
          Gallery
        </Link>
        <Link href="/my-artworks" className="text-sm text-muted-foreground hover:text-foreground transition-colors hidden sm:inline">
          My Artworks
        </Link>

        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          {user ? (
            <>
              <span className="text-sm text-muted-foreground items-center gap-1 hidden sm:flex">
                <User className="h-3 w-3" />
                {user.nickname}
              </span>
              <Button variant="ghost" size="sm" onClick={logout}>
                <LogOut className="h-3 w-3 sm:mr-1" />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => openDialog("login")}>
              Sign In
            </Button>
          )}
        </div>
      </nav>
      <AuthDialog />
    </>
  );
}
