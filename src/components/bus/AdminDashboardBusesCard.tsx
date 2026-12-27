"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { LeafletBusMap } from "@/components/bus/LeafletBusMap";
import {
  calculateDistanceKm,
  COLLEGE_CAMPUS,
  estimateEtaMinutes,
  formatDistance,
  getSignalAgeSeconds,
} from "@/lib/utils/geo";
import {
  ArrowRight,
  Bus,
  Gauge,
  MapPin,
  Phone,
  Radio,
  RefreshCw,
  Users,
} from "lucide-react";
import type { BusLiveLocation, BusTripStatus, BusWithRelations } from "@/types/database";

export function AdminDashboardBusesCard({
  initialSchemaReady,
  initialBuses,
  manageHref = "/admin/buses",
  manageLabel = "Manage Fleet",
}: {
  initialSchemaReady: boolean;
  initialBuses: BusWithRelations[];
  manageHref?: string;
  manageLabel?: string;
}) {
  const [buses, setBuses] = useState<BusWithRelations[]>(initialBuses);
  const [filterMode, setFilterMode] = useState<"ALL" | "LIVE">("ALL");
  const [selectedBusId, setSelectedBusId] = useState<string>(() => {
    const liveOne = initialBuses.find((b) => b.trip_status === "ON_ROUTE");
    return liveOne?.id ?? initialBuses[0]?.id ?? "";
  });
  const [refreshing, setRefreshing] = useState(false);
  const userPickedBusRef = useRef(false);

  const refreshFleet = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/buses", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const data = (await res.json()) as { buses?: BusWithRelations[] };
      if (!data.buses) return;
      const nextBuses = data.buses;
      setBuses(nextBuses);
      setSelectedBusId((prev) => {
        if (userPickedBusRef.current && nextBuses.some((b) => b.id === prev)) {
          return prev;
        }
        const liveOne = nextBuses.find((b) => b.trip_status === "ON_ROUTE");
        return (
          liveOne?.id ?? (nextBuses.some((b) => b.id === prev) ? prev : nextBuses[0]?.id ?? "")
        );
      });
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!initialSchemaReady) return;
    const supabase = createSupabaseBrowserClient();

    const channel = supabase
      .channel("admin-dashboard-buses")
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
          if (!userPickedBusRef.current) {
            setSelectedBusId(row.bus_id);
          }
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
            start_lat?: number | null;
            start_lng?: number | null;
            is_active?: boolean;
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
                start_lat: stopped
                  ? null
                  : row.start_lat !== undefined
                    ? row.start_lat
                    : b.start_lat,
                start_lng: stopped
                  ? null
                  : row.start_lng !== undefined
                    ? row.start_lng
                    : b.start_lng,
                live_location: stopped ? null : b.live_location,
                boarded_count: stopped ? 0 : b.boarded_count,
                is_active: row.is_active ?? b.is_active,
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
  }, [initialSchemaReady, refreshFleet]);

  const sortedBuses = useMemo(() => {
    const base =
      filterMode === "LIVE"
        ? buses.filter((b) => b.trip_status === "ON_ROUTE")
        : buses;
    return [...base].sort((a, b) => {
      const aLive = a.trip_status === "ON_ROUTE" ? 1 : 0;
      const bLive = b.trip_status === "ON_ROUTE" ? 1 : 0;
      return (
        bLive - aLive ||
        (b.boarded_count ?? 0) - (a.boarded_count ?? 0) ||
        a.bus_number.localeCompare(b.bus_number)
      );
    });
  }, [buses, filterMode]);

  const liveCount = useMemo(
    () => buses.filter((b) => b.trip_status === "ON_ROUTE").length,
    [buses]
  );

  const selectedBus = useMemo(
    () =>
      sortedBuses.find((b) => b.id === selectedBusId) ??
      sortedBuses[0] ??
      buses[0] ??
      null,
    [buses, selectedBusId, sortedBuses]
  );

  if (!initialSchemaReady) {
    return null;
  }

  return (
    <div className="card-premium rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="p-2.5 rounded-xl bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-200/80 text-teal-700 shrink-0 shadow-xs">
            <Bus className="w-5 h-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-bold text-base sm:text-lg text-slate-900">
                Live Campus Bus Tracker
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                  liveCount > 0
                    ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                    : "bg-slate-100 text-slate-600 border-slate-200"
                }`}
              >
                {liveCount > 0 ? (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                ) : (
                  <Radio className="w-3 h-3" />
                )}
                {liveCount} Live ON ROUTE
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Track driver GPS locations, speed, ETA to Amrita Sai Campus, and live onboard seat counts in real time.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setFilterMode("ALL")}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                filterMode === "ALL"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              All Buses ({buses.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("LIVE")}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                filterMode === "LIVE"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Live Only ({liveCount})
            </button>
          </div>

          <button
            type="button"
            onClick={() => void refreshFleet()}
            className="btn-ivory group inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 transition-transform duration-300 group-hover:rotate-90 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <Link
            href={manageHref}
            className="btn-terracotta group inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
          >
            <span>{manageLabel}</span>
            <ArrowRight className="w-3.5 h-3.5 text-white transition-transform duration-200 group-hover:translate-x-1" />
          </Link>
        </div>
      </div>

      {buses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
          No active college buses found yet. Add buses in{" "}
          <Link href="/admin/buses" className="font-semibold text-teal-700 underline">
            Bus Tracking
          </Link>{" "}
          or have a driver start a trip.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Interactive Live Map */}
          <div className="xl:col-span-7 space-y-2.5">
            <div className="rounded-2xl overflow-hidden border border-slate-200">
              <LeafletBusMap
                buses={sortedBuses.length > 0 ? sortedBuses : buses}
                selectedBusId={selectedBus?.id ?? null}
                focusSelected={true}
                heightClass="h-[320px] sm:h-[360px]"
                onSelectBus={(id) => {
                  userPickedBusRef.current = true;
                  setSelectedBusId(id);
                }}
              />
            </div>

            {selectedBus && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#13294b]">
                      {selectedBus.bus_number}
                    </span>
                    <span className="text-slate-600 font-medium truncate">
                      {selectedBus.route_name}
                    </span>
                  </div>
                  {selectedBus.live_location ? (
                    <p className="text-slate-500 flex flex-wrap items-center gap-3 font-mono text-[11px]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-teal-700" />
                        {selectedBus.live_location.lat.toFixed(4)},{" "}
                        {selectedBus.live_location.lng.toFixed(4)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Gauge className="w-3 h-3 text-teal-700" />
                        {Math.round(selectedBus.live_location.speed_kmh)} km/h
                      </span>
                      <span>
                        {formatDistance(
                          calculateDistanceKm(
                            selectedBus.live_location.lat,
                            selectedBus.live_location.lng,
                            COLLEGE_CAMPUS.lat,
                            COLLEGE_CAMPUS.lng
                          )
                        )}{" "}
                        to campus (~
                        {estimateEtaMinutes(
                          calculateDistanceKm(
                            selectedBus.live_location.lat,
                            selectedBus.live_location.lng,
                            COLLEGE_CAMPUS.lat,
                            COLLEGE_CAMPUS.lng
                          ),
                          selectedBus.live_location.speed_kmh
                        )}{" "}
                        min) • {getSignalAgeSeconds(selectedBus.live_location.updated_at)}s ago
                      </span>
                    </p>
                  ) : (
                    <p className="text-slate-400 text-[11px]">
                      Waiting for driver to start live GPS broadcast.
                    </p>
                  )}
                </div>

                <div className="inline-flex items-center gap-2 font-mono font-bold text-slate-800 shrink-0">
                  <Users className="w-3.5 h-3.5 text-teal-700" />
                  {selectedBus.boarded_count ?? 0} / {selectedBus.capacity ?? 50}
                </div>
              </div>
            )}
          </div>

          {/* Live Fleet List */}
          <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
            {sortedBuses.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                No buses currently ON ROUTE.
              </p>
            ) : (
              sortedBuses.map((bus) => {
                const cap = bus.capacity ?? 50;
                const boarded = bus.boarded_count ?? 0;
                const pct = Math.min(100, Math.round((boarded / Math.max(1, cap)) * 100));
                const isSelected = selectedBus?.id === bus.id;
                const isOnRoute = bus.trip_status === "ON_ROUTE";
                const isFull = boarded >= cap;

                return (
                  <button
                    key={bus.id}
                    type="button"
                    onClick={() => {
                      userPickedBusRef.current = true;
                      setSelectedBusId(bus.id);
                    }}
                    className={`interactive-card w-full text-left rounded-xl border p-3.5 space-y-2 cursor-pointer ${
                      isSelected
                        ? "border-[#df6130] bg-orange-50/40 ring-2 ring-[#df6130]/20"
                        : "border-slate-200 bg-slate-50/70 hover:bg-white"
                    }`}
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

                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-teal-700" />
                        {boarded} / {cap}
                      </span>
                      {bus.driver_phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3 text-teal-700" />
                          {bus.driver_phone}
                        </span>
                      )}
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isFull ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-teal-600"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
