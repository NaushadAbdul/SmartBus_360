"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  UserPlus,
  QrCode,
  ScanLine,
  ClipboardCheck,
  CalendarDays,
  BarChart3,
  UserCog,
  Settings,
  LogOut,
  Menu,
  X,
  Table2,
  UserCircle,
  FileText,
  ShieldCheck,
  Bus,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils/cn";
import { PageTransition } from "./PageTransition";
import type { Profile } from "@/types/database";

export interface NavItem {
  label: string;
  href: string;
  icon:
    | "dashboard"
    | "students"
    | "add-student"
    | "barcodes"
    | "scan"
    | "attendance"
    | "register"
    | "calendar"
    | "reports"
    | "staff"
    | "settings"
    | "profile"
    | "bus";
}

const ICONS = {
  dashboard: LayoutDashboard,
  students: Users,
  "add-student": UserPlus,
  barcodes: QrCode,
  scan: ScanLine,
  attendance: ClipboardCheck,
  register: Table2,
  calendar: CalendarDays,
  reports: BarChart3,
  staff: UserCog,
  settings: Settings,
  profile: UserCircle,
  bus: Bus,
};

interface DashboardShellProps {
  profile: Profile;
  collegeName: string;
  logoUrl?: string | null;
  portalLabel: string;
  navItems: NavItem[];
  children: React.ReactNode;
}

export function DashboardShell({
  profile,
  collegeName,
  logoUrl,
  portalLabel,
  navItems,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Proceed to login redirect regardless
    }
    router.push("/login");
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0b192c] text-slate-100">
      <div className="px-5 py-5 border-b border-white/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoUrl || "/amrita-sai-logo.webp"}
              alt={collegeName}
              className="w-10 h-10 rounded-full object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display font-bold text-sm text-white truncate">
                {collegeName}
              </p>
              <p className="text-[11px] font-medium text-teal-300 uppercase tracking-wider">
                {portalLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {(() => {
          const activeHref =
            navItems
              .filter(
                (item) =>
                  pathname === item.href || pathname.startsWith(item.href + "/")
              )
              .sort((a, b) => b.href.length - a.href.length)[0]?.href ?? null;

          return navItems.map((item) => {
            const Icon = ICONS[item.icon] ?? FileText;
            const isActive = item.href === activeHref;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors",
                  isActive
                    ? "bg-teal-500 text-slate-950 font-semibold shadow-sm"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          });
        })()}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-2">
        <div className="px-3 py-2.5 rounded-xl bg-white/5 border border-white/10">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0" />
            <p className="text-xs font-semibold text-white truncate">{profile.full_name}</p>
          </div>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">{profile.email}</p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>{loggingOut ? "Signing out..." : "Logout"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f4f6f9] overflow-x-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 no-print">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile slide-over */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                {portalLabel}
              </p>
              <p className="text-sm font-display font-bold text-slate-900 truncate">
                {collegeName}
              </p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto print-full-width">
          <PageTransition>{children}</PageTransition>
        </main>
      </div>
    </div>
  );
}
