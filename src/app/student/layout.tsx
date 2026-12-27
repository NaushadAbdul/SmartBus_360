import { requireRole } from "@/lib/auth/session";
import { getCollegeSettings } from "@/lib/data/settings";
import { DashboardShell, type NavItem } from "@/components/layout/DashboardShell";
import { StudentSessionGuard } from "@/components/auth/StudentSessionGuard";
import { TransportHelpWidget } from "@/components/support/TransportHelpWidget";

const STUDENT_NAV: NavItem[] = [
  { label: "Dashboard", href: "/student/dashboard", icon: "dashboard" },
  { label: "My Profile", href: "/student/profile", icon: "profile" },
  { label: "My Barcode", href: "/student/my-barcode", icon: "barcodes" },
  { label: "My Attendance", href: "/student/attendance", icon: "attendance" },
  { label: "Attendance Register", href: "/student/attendance/register", icon: "register" },
  { label: "Bus Tracker", href: "/student/bus-tracker", icon: "bus" },
  { label: "Reports", href: "/student/reports", icon: "reports" },
];

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const [profile, settings] = await Promise.all([
    requireRole(["STUDENT"]),
    getCollegeSettings(),
  ]);

  return (
    <DashboardShell
      profile={profile}
      collegeName={settings?.college_name || "Amrita Sai"}
      logoUrl={settings?.logo_url || "/amrita-sai-logo.webp"}
      portalLabel="Student Portal"
      navItems={STUDENT_NAV}
    >
      <StudentSessionGuard userId={profile.id} />
      {children}
      <TransportHelpWidget />
    </DashboardShell>
  );
}
