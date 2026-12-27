import { requireRole } from "@/lib/auth/session";
import { getCollegeSettings } from "@/lib/data/settings";
import { DashboardShell, type NavItem } from "@/components/layout/DashboardShell";

const ADMIN_NAV: NavItem[] = [
  { label: "Dashboard", href: "/admin/dashboard", icon: "dashboard" },
  { label: "Student Management", href: "/admin/students", icon: "students" },
  { label: "Add Student", href: "/admin/students/add", icon: "add-student" },
  { label: "Barcode Management", href: "/admin/barcodes", icon: "barcodes" },
  { label: "Scan Attendance", href: "/admin/scan-attendance", icon: "scan" },
  { label: "Attendance Management", href: "/admin/attendance", icon: "attendance" },
  { label: "Attendance Register", href: "/admin/attendance/register", icon: "register" },
  { label: "Bus Attendance Sheet", href: "/admin/bus-attendance", icon: "bus" },
  { label: "Academic Calendar", href: "/admin/academic-calendar", icon: "calendar" },
  { label: "Reports & Analytics", href: "/admin/reports", icon: "reports" },
  { label: "Bus Tracking", href: "/admin/buses", icon: "bus" },
  { label: "Staff Management", href: "/admin/staff", icon: "staff" },
  { label: "Settings", href: "/admin/settings", icon: "settings" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [profile, settings] = await Promise.all([
    requireRole(["ADMIN"]),
    getCollegeSettings(),
  ]);

  return (
    <DashboardShell
      profile={profile}
      collegeName={settings?.college_name || "Amrita Sai"}
      logoUrl={settings?.logo_url || "/amrita-sai-logo.webp"}
      portalLabel="Admin Control Center"
      navItems={ADMIN_NAV}
    >
      {children}
    </DashboardShell>
  );
}
