"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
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
      await fetch("/api/auth/logout", { method: "POST" });
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // Proceed to login redirect regardless
    }
    router.push("/login");
    router.refresh();
  }

  const sidebarContent = (
    <div className="relative flex flex-col h-full bg-[#12332b] text-slate-100 overflow-hidden">
      <div
        className="pointer-events-none absolute -top-24 -left-16 w-60 h-60 rounded-full opacity-20 blur-3xl"
        style={{ background: "radial-gradient(circle, #df6130 0%, transparent 70%)" }}
      />

      <div className="relative z-10 px-5 py-5 border-b border-white/10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-0.5 rounded-full bg-white/25 shrink-0 shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoUrl || "/amrita-sai-logo.webp"}
                alt={collegeName}
                className="w-10 h-10 rounded-full object-contain bg-white shrink-0"
              />
            </div>
            <div className="min-w-0">
              <p className="font-display font-extrabold text-sm tracking-tight text-white truncate">
                SMARTBUS<span className="text-[#ffb08f]">-360</span>
              </p>
              <p className="text-[11px] font-medium text-emerald-100/80 truncate">
                {collegeName}
              </p>
              <p className="text-[10px] font-semibold text-[#ffb08f] uppercase tracking-widest mt-0.5">
                {portalLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-emerald-100/70 hover:text-white hover:bg-white/10"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <nav className="relative z-10 flex-1 overflow-y-auto px-3 py-4 space-y-1">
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
                  "group relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 active:scale-[0.98]",
                  isActive
                    ? "text-white font-bold"
                    : "text-emerald-100/85 hover:bg-white/[0.08] hover:text-white hover:translate-x-1"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="portal-sidebar-active-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#df6130] to-[#c95122] shadow-[0_8px_20px_-6px_rgba(223,97,48,0.65)]"
                  />
                )}
                <Icon
                  className={cn(
                    "relative z-10 w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110",
                    isActive ? "text-white" : "text-emerald-200/75 group-hover:text-[#ffb08f]"
                  )}
                />
                <span className="relative z-10 truncate">{item.label}</span>
              </Link>
            );
          });
        })()}
      </nav>

      <div className="relative z-10 p-3 border-t border-white/10 space-y-2 bg-[#0e2822]">
        <div className="px-3.5 py-2.5 rounded-xl bg-white/[0.07] border border-white/10">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#ffb08f] shrink-0" />
              <p className="text-xs font-semibold text-white truncate">{profile.full_name}</p>
            </div>
            <span className="rounded-md bg-[#df6130]/20 border border-[#df6130]/40 px-1.5 py-0.5 text-[9px] font-mono font-bold text-[#ffb08f] shrink-0">
              {profile.role}
            </span>
          </div>
          <p className="text-[11px] text-emerald-100/70 truncate mt-0.5">{profile.email}</p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="group w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-200 hover:bg-rose-500/20 hover:text-white transition-all active:scale-[0.98] cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5" />
          <span>{loggingOut ? "Signing out..." : "Logout"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex bg-transparent overflow-x-hidden">
        {/* Desktop sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 border-r border-[#e5e2d9] no-print">
          <div className="sticky top-0 h-screen">{sidebarContent}</div>
        </aside>

        {/* Mobile slide-over with smooth spring animation */}
        <AnimatePresence>
          {mobileOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex no-print">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="fixed inset-0 bg-[#0f2922]/60 backdrop-blur-xs"
                onClick={() => setMobileOpen(false)}
              />
              <motion.aside
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", stiffness: 360, damping: 34 }}
                className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl"
              >
                {sidebarContent}
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Main area */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="sticky top-0 z-30 bg-[#faf9f6]/90 backdrop-blur-md border-b border-[#e5e2d9] px-4 sm:px-6 py-3 flex items-center justify-between gap-4 no-print">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2.5 rounded-xl border border-[#e5e2d9] bg-white text-[#161b22] hover:bg-[#f2f0ea] active:scale-95 transition-all cursor-pointer"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#df6130]">
                  {portalLabel}
                </p>
                <p className="text-sm font-display font-extrabold text-[#173f35] truncate">
                  SMARTBUS<span className="text-[#df6130]">-360</span>{" "}
                  <span className="font-medium text-xs text-slate-500">
                    • {collegeName}
                  </span>
                </p>
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-2 rounded-full border border-[#e5e2d9] bg-white px-3 py-1.5 text-xs shadow-2xs hover:border-[#df6130]/40 transition-colors">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="font-medium text-slate-700 truncate max-w-[180px]">
                {profile.full_name}
              </span>
              <span className="rounded-full bg-[#173f35] text-white px-2.5 py-0.5 text-[10px] font-mono font-bold">
                {profile.role}
              </span>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto print-full-width">
            <PageTransition>{children}</PageTransition>
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
