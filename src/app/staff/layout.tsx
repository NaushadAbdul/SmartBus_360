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
  ];
  if (profile.role === "ADMIN" || perms?.can_scan) {
    navItems.push({ label: "Scan Attendance", href: "/staff/scan-attendance", icon: "scan" });
  }
  if (profile.role === "ADMIN" || perms?.can_view_attendance) {
    navItems.push({ label: "Attendance Records", href: "/staff/attendance", icon: "attendance" });
  }
  if (profile.role === "ADMIN" || perms?.can_broadcast_bus) {
    navItems.push({ label: "Bus GPS Broadcaster", href: "/staff/bus-tracker", icon: "bus" });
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
