import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function AdminAttendanceRegisterPage() {
  redirect("/admin/bus-attendance");
}
