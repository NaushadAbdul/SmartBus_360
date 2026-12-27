"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { ArrowRight, Bus, Phone, Users } from "lucide-react";
import type { BusLiveLocation, BusTripStatus, BusWithRelations } from "@/types/database";

export function StudentDashboardBusesCard({
  initialBuses,
}: {
  initialBuses: BusWithRelations[];
}) {
  const [buses, setBuses] = useState<BusWithRelations[]>(initialBuses);

  const refreshFleet = useCallback(async () => {
    const res = await fetch("/api/buses", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = (await res.json()) as { buses?: BusWithRelations[] };
    if (data.buses) setBuses(data.buses);
  }, []);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel("student-dashboard-buses")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bus_live_locations" },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldRow = payload.old as { bus_id?: string } | undefined;
            if (!oldRow?.bus_id) return;
            setBuses((prev) =>
              prev.map((b) => (b.id === oldRow.bus_id ? { ...b, live_location: null } : b))
            );
            return;
          }
          const row = payload.new as BusLiveLocation | undefined;
          if (!row?.bus_id) return;
          setBuses((prev) =>
            prev.map((b) => (b.id === row.bus_id ? { ...b, live_location: row } : b))
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "buses" },
        (payload) => {
          const row = payload.new as {
            id?: string;
            trip_status?: BusTripStatus;
            driver_phone?: string | null;
            route_name?: string;
          };
          if (!row?.id) return;
          setBuses((prev) => {
            if (!prev.some((b) => b.id === row.id)) {
              void refreshFleet();
              return prev;
            }
            return prev.map((b) => {
              if (b.id !== row.id) return b;
              const nextStatus = row.trip_status ?? b.trip_status;
              const stopped = nextStatus !== "ON_ROUTE";
              return {
                ...b,
                trip_status: nextStatus,
                driver_phone:
                  row.driver_phone !== undefined ? row.driver_phone : b.driver_phone,
                route_name: row.route_name ?? b.route_name,
                live_location: stopped ? null : b.live_location,
                boarded_count: stopped ? 0 : b.boarded_count,
              };
            });
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "attendance" },
        () => {
          void refreshFleet();
        }
      )
      .subscribe();

    const pollId = window.setInterval(() => {
      void refreshFleet();
    }, 10000);

    const onWake = () => {
      if (document.visibilityState === "visible") {
        void refreshFleet();
      }
    };
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);

    return () => {
      void supabase.removeChannel(channel);
      window.clearInterval(pollId);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [refreshFleet]);

  if (buses.length === 0) return null;

  const topBuses = [...buses]
    .sort((a, b) => {
      const aLive = a.trip_status === "ON_ROUTE" ? 1 : 0;
      const bLive = b.trip_status === "ON_ROUTE" ? 1 : 0;
      return bLive - aLive || (b.boarded_count ?? 0) - (a.boarded_count ?? 0);
    })
    .slice(0, 6);

  return (
    <div className="card-premium rounded-2xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bus className="w-5 h-5 text-teal-700" />
          <div>
            <h2 className="font-display font-bold text-base text-slate-900">
              Live Campus Buses &amp; Seat Availability
            </h2>
            <p className="text-xs text-slate-500">
              Updates automatically as drivers start GPS and boarding barcodes are scanned.
            </p>
          </div>
        </div>
        <Link
          href="/student/bus-tracker"
          className="btn-terracotta group inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold shrink-0 self-start sm:self-auto"
        >
          <span>Open Live Bus Map</span>
          <ArrowRight className="w-3.5 h-3.5 text-white transition-transform duration-200 group-hover:translate-x-1" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {topBuses.map((bus) => {
          const cap = bus.capacity ?? 50;
          const boarded = bus.boarded_count ?? 0;
          const pct = Math.min(100, Math.round((boarded / Math.max(1, cap)) * 100));
          const isFull = boarded >= cap;
          const isOnRoute = bus.trip_status === "ON_ROUTE";

          return (
            <Link
              key={bus.id}
              href="/student/bus-tracker"
              className="interactive-card rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-xs text-[#13294b]">
                  <Bus className="w-3.5 h-3.5 text-teal-700" />
                  {bus.bus_number}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isFull
                      ? "bg-rose-100 text-rose-800"
                      : isOnRoute
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {isFull ? "FULL" : isOnRoute ? "ON ROUTE" : bus.trip_status}
                </span>
              </div>
              <p className="text-xs font-medium text-slate-700 truncate">
                {bus.route_name}
              </p>
              {bus.driver_phone && (
                <p className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                  <Phone className="w-3 h-3 text-teal-700" />
                  {bus.driver_phone}
                </p>
              )}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="inline-flex items-center gap-1 text-slate-600">
                    <Users className="w-3 h-3 text-teal-700" />
                    {boarded} / {cap} students
                  </span>
                  <span
                    className={
                      isFull ? "text-rose-700 font-bold" : "text-teal-800 font-bold"
                    }
                  >
                    {isFull ? "0 left" : `${cap - boarded} seats`}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      isFull ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-teal-600"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
