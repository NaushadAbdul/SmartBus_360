import { requireRole } from "@/lib/auth/session";
import { getCollegeSettings } from "@/lib/data/settings";
import { DashboardShell, type NavItem } from "@/components/layout/DashboardShell";

const DRIVER_NAV: NavItem[] = [
  { label: "Bus GPS Broadcaster", href: "/driver/bus-tracker", icon: "bus" },
];

export default async function DriverLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [profile, settings] = await Promise.all([
    requireRole(["DRIVER", "ADMIN"]),
    getCollegeSettings(),
  ]);

  return (
    <DashboardShell
      profile={profile}
      collegeName={settings?.college_name || "Amrita Sai"}
      logoUrl={settings?.logo_url || "/amrita-sai-logo.webp"}
      portalLabel="Bus Driver Portal"
      navItems={DRIVER_NAV}
    >
      {children}
    </DashboardShell>
  );
}
