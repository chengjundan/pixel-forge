"use client";

import React, { useEffect, useState } from "react";
import { Monitor } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export function MobileGuard({ children }: { children: React.ReactNode }) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  if (isMobile) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 p-8 text-center">
        <Monitor className="h-16 w-16 text-muted-foreground" />
        <h2 className="text-xl font-bold">Desktop Required</h2>
        <p className="text-muted-foreground max-w-sm">
          The pixel editor requires a desktop browser with keyboard and mouse for the best experience.
        </p>
        <Link href="/">
          <Button>Back to Home</Button>
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
