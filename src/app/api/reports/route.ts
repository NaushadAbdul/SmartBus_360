import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/session";
import { getISTDateString } from "@/lib/utils/ist-date";
import { getReportsSummary } from "@/lib/data/reports";

export async function GET(request: NextRequest) {
  const auth = await requireApiRole(["ADMIN", "STAFF"], "can_view_reports");
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = request.nextUrl;
  const year = Number(searchParams.get("year")) || Number(getISTDateString().slice(0, 4));
  const departmentId = searchParams.get("department_id") || "";
  const classYear = searchParams.get("class_year") || "";
  const section = searchParams.get("section") || "";
  const threshold = Number(searchParams.get("threshold")) || 75;

  const summary = await getReportsSummary({
    year,
    departmentId,
    classYear,
    section,
    threshold,
  });

  return NextResponse.json(summary);
}
