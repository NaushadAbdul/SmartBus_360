import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/session";
import {
  getBusDirectorySummaries,
  getIndividualBusAttendanceSheet,
} from "@/lib/data/bus-attendance";
import { getISTDateString } from "@/lib/utils/ist-date";
import { tracedApiHandler } from "@/lib/observability/telemetry";

export async function GET(request: NextRequest) {
  return tracedApiHandler("api.bus_attendance.get", request, async () => {
    const auth = await requireApiRole(["ADMIN", "STAFF"]);
    if ("errorResponse" in auth) return auth.errorResponse;

    const { searchParams } = request.nextUrl;
    const rawDate = searchParams.get("date");
    const dateIST =
      rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getISTDateString();

    const buses = await getBusDirectorySummaries();
    const rawBus = Number(searchParams.get("busNumber"));
    const selectedBusNum =
      Number.isInteger(rawBus) && rawBus >= 1 && rawBus <= 99
        ? rawBus
        : buses[0]?.busNumber ?? 3;

    const sheet = await getIndividualBusAttendanceSheet({
      busNumber: selectedBusNum,
      dateIST,
    });

    return NextResponse.json(
      { buses, sheet },
      { headers: { "Cache-Control": "no-store" } }
    );
  });
}
