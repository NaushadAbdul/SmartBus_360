"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { LeafletBusMap } from "@/components/bus/LeafletBusMap";
import {
  buildCollegeDirectionsUrl,
  calculateDistanceKm,
  CAMPUS_BUS_CORRIDORS,
  COLLEGE_CAMPUS,
  estimateEtaMinutes,
  formatDistance,
  getBusOriginForCode,
  getBusSignalHealth,
  parseBusCodeFromLabel,
  parseBusCodeFromRouteLabel,
} from "@/lib/utils/geo";
import {
  Bus,
  MapPin,
  Navigation,
  Clock,
  Gauge,
  Radio,
  Bell,
  BellOff,
  RefreshCw,
  AlertTriangle,
  Phone,
  Users,
} from "lucide-react";
import type { BusLiveLocation, BusTripStatus, BusWithRelations } from "@/types/database";

function playProximityChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Ignore autoplay restriction
  }
}

function getSeatBadge(boarded: number, capacity: number) {
  const ratio = capacity > 0 ? boarded / capacity : 0;
  if (boarded >= capacity) {
    return {
      label: "FULL",
      classes: "bg-rose-100 text-rose-800 border-rose-200",
      bar: "bg-rose-500",
    };
  }
  if (ratio >= 0.8) {
    return {
      label: "Filling Fast",
      classes: "bg-amber-100 text-amber-800 border-amber-200",
      bar: "bg-amber-500",
    };
  }
  return {
    label: "Seats Available",
    classes: "bg-emerald-100 text-emerald-800 border-emerald-200",
    bar: "bg-emerald-500",
  };
}

export function StudentBusTrackerClient({
  initialSchemaReady,
  initialBuses,
}: {
  initialSchemaReady: boolean;
  initialBuses: BusWithRelations[];
}) {
  const [schemaReady, setSchemaReady] = useState(initialSchemaReady);
  const [buses, setBuses] = useState<BusWithRelations[]>(initialBuses);
  const [corridorFilter, setCorridorFilter] = useState<string>("ALL");

  const defaultSelected = useMemo(() => {
    const liveOne = initialBuses.find((b) => b.trip_status === "ON_ROUTE");
    return liveOne?.id ?? initialBuses[0]?.id ?? "";
  }, [initialBuses]);

  const [selectedBusId, setSelectedBusId] = useState<string>(defaultSelected);
  const [showAllBuses, setShowAllBuses] = useState(false);
  const [selectedStopId, setSelectedStopId] = useState<string>("");
  const [studentLocation, setStudentLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [locatingStudent, setLocatingStudent] = useState(false);
  const [proximityAlertEnabled, setProximityAlertEnabled] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const watchRef = useRef<number | null>(null);
  const alertFiredKeyRef = useRef<string | null>(null);
  const userPickedBusRef = useRef(false);

  const filteredBuses = useMemo(() => {
    const targetBusCode =
      corridorFilter === "ALL" ? null : parseBusCodeFromRouteLabel(corridorFilter);
    const list =
      corridorFilter === "ALL"
        ? buses
        : buses.filter(
            (b) =>
              b.route_name.toLowerCase().includes(corridorFilter.toLowerCase()) ||
              (targetBusCode !== null &&
                (b.bus_code === targetBusCode ||
                  b.bus_number === `BUS-${String(targetBusCode).padStart(2, "0")}`))
          );

    return [...list].sort((a, b) => {
      const aLive = a.trip_status === "ON_ROUTE" ? 1 : 0;
      const bLive = b.trip_status === "ON_ROUTE" ? 1 : 0;
      if (bLive !== aLive) return bLive - aLive;
      return a.bus_number.localeCompare(b.bus_number);
    });
  }, [buses, corridorFilter]);

  const selectedBus = useMemo(
    () =>
      filteredBuses.find((b) => b.id === selectedBusId) ??
      filteredBuses[0] ??
      buses[0] ??
      null,
    [buses, filteredBuses, selectedBusId]
  );

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, []);

  const refreshFleet = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/buses", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        schemaReady: boolean;
        buses: BusWithRelations[];
      };
      setSchemaReady(data.schemaReady);
      setBuses(data.buses);
      setSelectedBusId((prev) => {
        if (userPickedBusRef.current && data.buses.some((b) => b.id === prev)) {
          return prev;
        }
        const liveBus = data.buses.find((b) => b.trip_status === "ON_ROUTE");
        return liveBus?.id ?? (data.buses.some((b) => b.id === prev) ? prev : data.buses[0]?.id ?? "");
      });
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Live updates via Supabase Realtime on GPS coordinates, bus status, AND barcode boarding attendance
  useEffect(() => {
    if (!schemaReady) return;
    const supabase = createSupabaseBrowserClient();

    const channel = supabase
      .channel("student-bus-live-feed")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bus_live_locations" },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldRow = payload.old as { bus_id?: string } | undefined;
            if (!oldRow?.bus_id) return;
            setBuses((prev) =>
              prev.map((bus) =>
                bus.id === oldRow.bus_id ? { ...bus, live_location: null } : bus
              )
            );
            return;
          }
          const row = payload.new as BusLiveLocation | undefined;
          if (!row?.bus_id) return;
          setBuses((prev) =>
            prev.map((bus) =>
              bus.id === row.bus_id ? { ...bus, live_location: row } : bus
            )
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
            return prev.map((bus) => {
              if (bus.id !== row.id) return bus;
              const nextStatus = row.trip_status ?? bus.trip_status;
              const stopped = nextStatus !== "ON_ROUTE";
              return {
                ...bus,
                trip_status: nextStatus,
                driver_phone:
                  row.driver_phone !== undefined ? row.driver_phone : bus.driver_phone,
                route_name: row.route_name ?? bus.route_name,
                start_lat: stopped
                  ? null
                  : row.start_lat !== undefined
                    ? row.start_lat
                    : bus.start_lat,
                start_lng: stopped
                  ? null
                  : row.start_lng !== undefined
                    ? row.start_lng
                    : bus.start_lng,
                live_location: stopped ? null : bus.live_location,
                boarded_count: stopped ? 0 : bus.boarded_count,
                is_active: row.is_active ?? bus.is_active,
              };
            });
          });
          if (row.trip_status === "ON_ROUTE" && !userPickedBusRef.current) {
            setSelectedBusId(row.id);
          }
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

    const fallbackPoll = window.setInterval(() => {
      void refreshFleet();
    }, 8000);

    const onWake = () => {
      if (document.visibilityState === "visible") {
        void refreshFleet();
      }
    };
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);

    return () => {
      void supabase.removeChannel(channel);
      window.clearInterval(fallbackPoll);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [refreshFleet, schemaReady]);

  useEffect(() => {
    return () => {
      if (watchRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchRef.current);
      }
    };
  }, []);

  function toggleStudentGps() {
    if (studentLocation) {
      if (watchRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchRef.current);
        watchRef.current = null;
      }
      setStudentLocation(null);
      return;
    }

    if (!navigator.geolocation) return;
    setLocatingStudent(true);
    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setStudentLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLocatingStudent(false);
      },
      () => {
        setLocatingStudent(false);
      },
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
  }

  const targetPoint = useMemo(() => {
    if (selectedStopId && selectedBus) {
      const stop = selectedBus.stops.find((s) => s.id === selectedStopId);
      if (stop) {
        return { label: stop.stop_name, lat: stop.lat, lng: stop.lng };
      }
    }
    if (studentLocation) {
      return { label: "Your Location", lat: studentLocation.lat, lng: studentLocation.lng };
    }
    return {
      label: COLLEGE_CAMPUS.place,
      lat: COLLEGE_CAMPUS.lat,
      lng: COLLEGE_CAMPUS.lng,
    };
  }, [selectedBus, selectedStopId, studentLocation]);

  const distanceAndEta = useMemo(() => {
    if (!selectedBus?.live_location || !targetPoint) return null;
    const km = calculateDistanceKm(
      selectedBus.live_location.lat,
      selectedBus.live_location.lng,
      targetPoint.lat,
      targetPoint.lng
    );
    const eta = estimateEtaMinutes(km, selectedBus.live_location.speed_kmh);
    return { km, eta, label: targetPoint.label };
  }, [selectedBus, targetPoint]);

  const previewOrigin = useMemo(() => {
    if (selectedStopId && selectedBus) {
      const stop = selectedBus.stops.find((s) => s.id === selectedStopId);
      if (stop) {
        return {
          label: stop.stop_name,
          lat: stop.lat,
          lng: stop.lng,
          busNumber: selectedBus.bus_number,
        };
      }
    }
    if (!selectedBus) return null;
    const busCode = parseBusCodeFromLabel(selectedBus.bus_number, selectedBus.bus_code);
    return getBusOriginForCode(busCode);
  }, [selectedBus, selectedStopId]);

  const directionsUrl = useMemo(
    () =>
      buildCollegeDirectionsUrl(
        selectedBus?.live_location?.lat ?? previewOrigin?.lat,
        selectedBus?.live_location?.lng ?? previewOrigin?.lng
      ),
    [previewOrigin?.lat, previewOrigin?.lng, selectedBus?.live_location?.lat, selectedBus?.live_location?.lng]
  );

  const withinProximity = Boolean(
    proximityAlertEnabled &&
      distanceAndEta &&
      selectedBus?.trip_status === "ON_ROUTE" &&
      distanceAndEta.km <= 1.0
  );

  useEffect(() => {
    if (!withinProximity || !selectedBus) return;
    const key = `${selectedBus.id}:${selectedStopId || "gps"}`;
    if (alertFiredKeyRef.current !== key) {
      alertFiredKeyRef.current = key;
      playProximityChime();
    }
  }, [selectedBus, selectedStopId, withinProximity]);

  const signalHealth = useMemo(() => {
    void nowTick;
    return getBusSignalHealth({
      updatedAt: selectedBus?.live_location?.updated_at,
      lat: selectedBus?.live_location?.lat,
      lng: selectedBus?.live_location?.lng,
      speedKmh: selectedBus?.live_location?.speed_kmh,
      busNumber: selectedBus?.bus_number,
      busCode: selectedBus?.bus_code,
      routeName: selectedBus?.route_name,
      stops: selectedBus?.stops,
      nowMs: nowTick,
    });
  }, [nowTick, selectedBus]);

  if (!schemaReady) {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-900 space-y-2">
        <div className="flex items-center gap-2 font-display font-bold text-lg">
          <AlertTriangle className="w-5 h-5 text-amber-600" />
          Bus GPS Tracking Setup Pending
        </div>
        <p className="text-sm">
          Run{" "}
          <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">
            supabase/migrations/004_bus_tracking.sql
          </code>{" "}
          in Supabase SQL Editor to activate live college bus tracking.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            Live College Bus GPS &amp; Seat Availability
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Compare buses on your route — live onboard student counts update automatically
            when boarding barcodes are scanned.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleStudentGps}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              studentLocation
                ? "border-blue-300 bg-blue-50 text-blue-800"
                : "border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            {locatingStudent
              ? "Locating..."
              : studentLocation
                ? "My Location On"
                : "Show My Location"}
          </button>

          <button
            type="button"
            onClick={() => setProximityAlertEnabled((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              proximityAlertEnabled
                ? "border-teal-300 bg-teal-50 text-teal-800"
                : "border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
            }`}
          >
            {proximityAlertEnabled ? (
              <Bell className="w-3.5 h-3.5" />
            ) : (
              <BellOff className="w-3.5 h-3.5" />
            )}
            1 km Alert {proximityAlertEnabled ? "On" : "Off"}
          </button>

          <button
            type="button"
            onClick={() => void refreshFleet()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Sync
          </button>
        </div>
      </div>

      {/* Route Filter Bar (Lets students filter & compare buses by route) */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCorridorFilter("ALL")}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            corridorFilter === "ALL"
              ? "bg-[#13294b] text-white"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          All Routes ({buses.length})
        </button>
        <select
          aria-label="Filter buses by route"
          value={corridorFilter}
          onChange={(e) => setCorridorFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 max-w-full sm:min-w-[260px]"
        >
          <option value="ALL">Select Bus Route (All Routes)</option>
          {CAMPUS_BUS_CORRIDORS.map((corridor) => (
            <option key={corridor} value={corridor}>
              {corridor}
            </option>
          ))}
        </select>
      </div>

      {withinProximity && distanceAndEta && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-3.5 text-sm text-emerald-900 flex items-center gap-3">
          <Bell className="w-5 h-5 text-emerald-600 shrink-0 animate-bounce" />
          <span>
            <strong>{selectedBus?.bus_number}</strong> is approaching{" "}
            <strong>{distanceAndEta.label}</strong> ({formatDistance(distanceAndEta.km)}{" "}
            away • ~{distanceAndEta.eta} min).
          </span>
        </div>
      )}

      {filteredBuses.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Bus className="w-10 h-10 text-slate-400 mx-auto" />
          <h2 className="font-display font-bold text-lg text-slate-900">
            No Buses Matching Corridor
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Try switching the corridor filter to All Corridors or wait for a bus driver to
            start live location.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Live Map + Telemetry */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex flex-wrap items-center gap-2 max-h-28 overflow-y-auto">
                {filteredBuses.map((bus) => {
                  const isSelected = selectedBus?.id === bus.id && !showAllBuses;
                  const cap = bus.capacity ?? 50;
                  const boarded = bus.boarded_count ?? 0;
                  return (
                    <button
                      key={bus.id}
                      type="button"
                      onClick={() => {
                        userPickedBusRef.current = true;
                        setShowAllBuses(false);
                        setSelectedBusId(bus.id);
                        setSelectedStopId("");
                      }}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        isSelected
                          ? "border-[#13294b] bg-[#13294b] text-white shadow-xs"
                          : "border-slate-200 bg-white hover:bg-slate-50 text-slate-800"
                      }`}
                    >
                      <Bus className="w-3.5 h-3.5 text-teal-400" />
                      <span>{bus.bus_number}</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                          isSelected
                            ? "bg-white/15 text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {boarded}/{cap}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full ${
                          bus.trip_status === "ON_ROUTE"
                            ? "bg-emerald-400"
                            : "bg-slate-300"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {filteredBuses.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowAllBuses((v) => !v)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer shrink-0 ${
                    showAllBuses
                      ? "border-teal-600 bg-teal-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  All Buses ({filteredBuses.length})
                </button>
              )}
            </div>

            <LeafletBusMap
              buses={filteredBuses}
              selectedBusId={selectedBus?.id}
              studentLocation={studentLocation}
              previewOrigin={!showAllBuses ? previewOrigin : null}
              focusSelected={!showAllBuses}
              onSelectBus={(id) => {
                setSelectedBusId(id);
                setShowAllBuses(false);
              }}
            />

            {selectedBus?.trip_status === "ON_ROUTE" &&
              (signalHealth.tier === "DEAD_ZONE" || signalHealth.tier === "STALE") && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex items-start gap-2.5">
                  <span className="mt-0.5 inline-block h-2.5 w-2.5 rounded-full bg-amber-500 shrink-0" />
                  <div>
                    <p className="font-bold text-amber-900">
                      {signalHealth.badgeText} — Bus GPS temporarily paused in weak signal
                    </p>
                    <p className="mt-0.5 text-amber-800">{signalHealth.detailMessage}</p>
                  </div>
                </div>
              )}

            {selectedBus && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-slate-800 truncate">
                  {previewOrigin
                    ? `${previewOrigin.busNumber ? `${previewOrigin.busNumber} • ` : ""}${previewOrigin.label}`
                    : selectedBus.route_name}{" "}
                  &rarr; Amrita Sai College (Paritala)
                </span>
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-teal-50 border border-teal-200 px-2.5 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-100 shrink-0"
                >
                  <MapPin className="w-3 h-3" />
                  Bus &rarr; College in Google Maps
                </a>
              </div>
            )}

            {selectedBus && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-slate-500 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-teal-600" />
                    Students Onboard
                  </p>
                  <p className="font-display font-bold text-sm text-slate-900 mt-1">
                    {selectedBus.boarded_count ?? 0} / {selectedBus.capacity ?? 50}
                  </p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-slate-500 flex items-center gap-1">
                    <Radio className="w-3.5 h-3.5 text-teal-600" />
                    GPS Signal
                  </p>
                  <p className="font-display font-bold text-sm text-slate-900 mt-1 flex items-center gap-1.5">
                    <span
                      className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                        signalHealth.tier === "LIVE"
                          ? "bg-emerald-500"
                          : signalHealth.tier === "DEAD_ZONE"
                            ? "bg-amber-500"
                            : "bg-slate-400"
                      }`}
                    />
                    <span className="truncate">{signalHealth.badgeText}</span>
                  </p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-slate-500 flex items-center gap-1">
                    <Gauge className="w-3.5 h-3.5 text-teal-600" />
                    Speed
                  </p>
                  <p className="font-display font-bold text-sm text-slate-900 mt-1">
                    {selectedBus.live_location
                      ? `${Math.round(selectedBus.live_location.speed_kmh)} km/h`
                      : "—"}
                  </p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-teal-600" />
                    Estimated ETA
                  </p>
                  <p className="font-display font-bold text-sm text-slate-900 mt-1">
                    {distanceAndEta
                      ? `~${distanceAndEta.eta} min (${formatDistance(distanceAndEta.km)})`
                      : "—"}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Right: Same-Route Bus Occupancy Comparison + Selected Bus Details */}
          <div className="lg:col-span-4 space-y-4">
            {/* Compare Buses & Seat Crowd Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm text-slate-900">
                  Seat Occupancy ({corridorFilter === "ALL" ? "All Buses" : corridorFilter})
                </h2>
                <span className="text-[11px] font-mono text-slate-500">
                  Resets 12:00 AM IST
                </span>
              </div>
              <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                {filteredBuses.map((bus) => {
                  const cap = bus.capacity ?? 50;
                  const boarded = bus.boarded_count ?? 0;
                  const pct = Math.min(100, Math.round((boarded / Math.max(1, cap)) * 100));
                  const badge = getSeatBadge(boarded, cap);
                  const active = selectedBus?.id === bus.id;
                  return (
                    <button
                      key={bus.id}
                      type="button"
                      onClick={() => {
                        userPickedBusRef.current = true;
                        setShowAllBuses(false);
                        setSelectedBusId(bus.id);
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                        active
                          ? "border-teal-500 bg-teal-50/50"
                          : "border-slate-100 bg-slate-50 hover:bg-slate-100"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-xs text-slate-900">
                          {bus.bus_number}
                          {bus.trip_status === "ON_ROUTE" && (
                            <span className="ml-1.5 text-[10px] font-sans text-emerald-700 font-bold">
                              • LIVE
                            </span>
                          )}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.classes}`}
                        >
                          {boarded}/{cap} • {badge.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">{bus.route_name}</p>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${badge.bar}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedBus && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-[#13294b] text-white font-mono font-bold text-xs px-2.5 py-1">
                      {selectedBus.bus_number}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        selectedBus.trip_status === "ON_ROUTE"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {selectedBus.trip_status.replace("_", " ")}
                    </span>
                  </div>
                  <h2 className="font-display font-bold text-sm text-slate-900 mt-2">
                    {selectedBus.route_name}
                  </h2>
                  {selectedBus.driver_phone && (
                    <p className="text-xs text-slate-600 mt-1 flex items-center gap-2">
                      <span>Driver Contact:</span>
                      <a
                        href={`tel:${selectedBus.driver_phone}`}
                        className="inline-flex items-center gap-1 text-teal-700 font-semibold hover:underline"
                      >
                        <Phone className="w-3 h-3" />
                        {selectedBus.driver_phone}
                      </a>
                    </p>
                  )}
                </div>

                {selectedBus.stops.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="font-display font-bold text-xs uppercase tracking-wider text-slate-500">
                      Stops ({selectedBus.stops.length})
                    </h3>
                    <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                      {selectedBus.stops.map((stop) => {
                        const stopDist = selectedBus.live_location
                          ? calculateDistanceKm(
                              selectedBus.live_location.lat,
                              selectedBus.live_location.lng,
                              stop.lat,
                              stop.lng
                            )
                          : null;
                        const isTarget = selectedStopId === stop.id;
                        return (
                          <button
                            key={stop.id}
                            type="button"
                            onClick={() => setSelectedStopId(stop.id)}
                            className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                              isTarget
                                ? "border-teal-500 bg-teal-50/70"
                                : "border-slate-100 bg-slate-50 hover:bg-slate-100"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-5 h-5 rounded-full bg-[#13294b] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                                {stop.stop_order}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  {stop.stop_name}
                                </p>
                                <p className="text-[10px] text-slate-500 flex items-center gap-1">
                                  <MapPin className="w-2.5 h-2.5 text-teal-600" />
                                  {stop.scheduled_time || "Stop"}
                                </p>
                              </div>
                            </div>
                            {stopDist !== null && (
                              <span className="text-[11px] font-mono font-semibold text-teal-800 shrink-0">
                                {formatDistance(stopDist)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
