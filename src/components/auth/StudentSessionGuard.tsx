"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

interface StudentSessionGuardProps {
  userId: string;
}

/**
 * Monitors the active single-device lock for the current student tab.
 * Checks on mount, window focus/visibility, 20s heartbeat, and Realtime
 * profile changes, forcing local logout on any device conflict or unlock.
 */
export function StudentSessionGuard({ userId }: StudentSessionGuardProps) {
  const router = useRouter();
  const redirectingRef = useRef(false);

  useEffect(() => {
    let active = true;

    async function forceLocalLogout() {
      if (!active || redirectingRef.current) return;
      redirectingRef.current = true;
      try {
        const supabase = createSupabaseBrowserClient();
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        // Proceed with login redirect regardless
      }
      router.replace("/login?error=multi-device-restricted");
      router.refresh();
    }

    async function verifyDeviceLock() {
      if (!active || redirectingRef.current) return;
      try {
        const res = await fetch("/api/auth/device-session", {
          method: "POST",
          cache: "no-store",
        });
        if (res.status === 409) {
          await forceLocalLogout();
        }
      } catch {
        // Ignore transient network drops; next heartbeat retries
      }
    }

    void verifyDeviceLock();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void verifyDeviceLock();
      }
    };
    const handleFocus = () => {
      void verifyDeviceLock();
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    const interval = window.setInterval(() => {
      void verifyDeviceLock();
    }, 20_000);

    let channelCleanup: (() => void) | null = null;
    if (isSupabaseConfigured() && userId && !userId.startsWith("demo-")) {
      const supabase = createSupabaseBrowserClient();
      const channel = supabase
        .channel(`student-device-lock-${userId}`)
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "profiles",
            filter: `id=eq.${userId}`,
          },
          () => {
            void verifyDeviceLock();
          }
        )
        .subscribe();

      channelCleanup = () => {
        void supabase.removeChannel(channel);
      };
    }

    return () => {
      active = false;
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(interval);
      channelCleanup?.();
    };
  }, [router, userId]);

  return null;
}
