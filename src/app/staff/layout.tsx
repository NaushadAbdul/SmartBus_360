import { requireRole } from "@/lib/auth/session";
import { getCollegeSettings } from "@/lib/data/settings";
import { DashboardShell, type NavItem } from "@/components/layout/DashboardShell";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const [profile, settings] = await Promise.all([
    requireRole(["STAFF", "ADMIN"]),
    getCollegeSettings(),
  ]);

  const perms = profile.staff_permissions;
  const navItems: NavItem[] = [
    { label: "Dashboard", href: "/staff/dashboard", icon: "dashboard" },
    { label: "Bus Tracker", href: "/staff/live-buses", icon: "bus" },
    { label: "Bus Attendance Sheet", href: "/staff/bus-attendance", icon: "register" },
  ];
  if (profile.role === "ADMIN" || perms?.can_scan) {
    navItems.push({ label: "Scan Attendance", href: "/staff/scan-attendance", icon: "scan" });
  }
  if (profile.role === "ADMIN" || perms?.can_view_attendance) {
    navItems.push({ label: "Attendance Records", href: "/staff/attendance", icon: "attendance" });
  }

  return (
    <DashboardShell
      profile={profile}
      collegeName={settings?.college_name || "Amrita Sai"}
      logoUrl={settings?.logo_url || "/amrita-sai-logo.webp"}
      portalLabel="Authorized Staff Portal"
      navItems={navItems}
    >
      {children}
    </DashboardShell>
  );
}
