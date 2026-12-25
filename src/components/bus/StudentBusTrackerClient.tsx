"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { LeafletBusMap } from "@/components/bus/LeafletBusMap";
import {
  calculateDistanceKm,
  estimateEtaMinutes,
  formatDistance,
  getSignalAgeSeconds,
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

export function StudentBusTrackerClient({
  initialSchemaReady,
  initialBuses,
}: {
  initialSchemaReady: boolean;
  initialBuses: BusWithRelations[];
}) {
  const [schemaReady, setSchemaReady] = useState(initialSchemaReady);
  const [buses, setBuses] = useState<BusWithRelations[]>(initialBuses);
  const [selectedBusId, setSelectedBusId] = useState<string>(
    initialBuses[0]?.id ?? ""
  );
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

  const selectedBus = useMemo(
    () => buses.find((b) => b.id === selectedBusId) ?? buses[0] ?? null,
    [buses, selectedBusId]
  );

  // Tick every 5s so live signal age ("4s ago") updates accurately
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
      setSelectedBusId((prev) =>
        data.buses.some((b) => b.id === prev) ? prev : data.buses[0]?.id ?? ""
      );
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Subscribe to Supabase Realtime live GPS + bus status changes (+ 15s fallback poll)
  useEffect(() => {
    if (!schemaReady) return;
    const supabase = createSupabaseBrowserClient();

    const channel = supabase
      .channel("student-bus-live-feed")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bus_live_locations" },
        (payload) => {
          const row = payload.new as BusLiveLocation | undefined;
          if (!row?.bus_id) return;
          setBuses((prev) =>
            prev.map((bus) =>
              bus.id === row.bus_id ? { ...bus, live_location: row } : bus
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "buses" },
        (payload) => {
          const row = payload.new as {
            id?: string;
            trip_status?: BusTripStatus;
            is_active?: boolean;
          };
          if (!row?.id) return;
          setBuses((prev) =>
            prev.map((bus) =>
              bus.id === row.id
                ? {
                    ...bus,
                    trip_status: row.trip_status ?? bus.trip_status,
                    is_active: row.is_active ?? bus.is_active,
                  }
                : bus
            )
          );
        }
      )
      .subscribe();

    const fallbackPoll = window.setInterval(() => {
      void refreshFleet();
    }, 15000);

    return () => {
      void supabase.removeChannel(channel);
      window.clearInterval(fallbackPoll);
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
    const lastStop = selectedBus?.stops[selectedBus.stops.length - 1];
    if (lastStop) {
      return { label: lastStop.stop_name, lat: lastStop.lat, lng: lastStop.lng };
    }
    return null;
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

  const withinProximity = Boolean(
    proximityAlertEnabled &&
      distanceAndEta &&
      selectedBus?.trip_status === "ON_ROUTE" &&
      distanceAndEta.km <= 1.0
  );

  // Proximity alert sound effect (plays once per bus/stop pairing when within 1 km)
  useEffect(() => {
    if (!withinProximity || !selectedBus) return;
    const key = `${selectedBus.id}:${selectedStopId || "gps"}`;
    if (alertFiredKeyRef.current !== key) {
      alertFiredKeyRef.current = key;
      playProximityChime();
    }
  }, [selectedBus, selectedStopId, withinProximity]);

  const signalAgeSec = useMemo(() => {
    void nowTick;
    return getSignalAgeSeconds(selectedBus?.live_location?.updated_at);
  }, [nowTick, selectedBus?.live_location?.updated_at]);

  const signalFresh = signalAgeSec !== null && signalAgeSec <= 35;

  if (!schemaReady) {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-900 space-y-2">
        <div className="flex items-center gap-2 font-display font-bold text-lg">
          <AlertTriangle className="w-5 h-5 text-amber-600" />
          Bus GPS Tracking Setup Pending
        </div>
        <p className="text-sm">
          Run the database migration{" "}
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
            Live College Bus GPS Tracker
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time campus bus coordinates, route stops, and estimated arrival time.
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

      {buses.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Bus className="w-10 h-10 text-slate-400 mx-auto" />
          <h2 className="font-display font-bold text-lg text-slate-900">
            No Active College Buses Configured
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            College transport administrators have not added active bus routes yet. Check
            back once routes are published in Admin → Bus Tracking.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Fleet List + Live Stats + Map */}
          <div className="lg:col-span-8 space-y-4">
            {/* Bus Picker Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {buses.map((bus) => {
                const isSelected = selectedBus?.id === bus.id && !showAllBuses;
                return (
                  <button
                    key={bus.id}
                    type="button"
                    onClick={() => {
                      setShowAllBuses(false);
                      setSelectedBusId(bus.id);
                      setSelectedStopId("");
                    }}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? "border-[#13294b] bg-[#13294b] text-white shadow-xs"
                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-800"
                    }`}
                  >
                    <Bus className="w-3.5 h-3.5 text-teal-400" />
                    <span>{bus.bus_number}</span>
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

              {buses.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowAllBuses((v) => !v)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                    showAllBuses
                      ? "border-teal-600 bg-teal-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  All Buses ({buses.length})
                </button>
              )}
            </div>

            <LeafletBusMap
              buses={buses}
              selectedBusId={selectedBus?.id}
              studentLocation={studentLocation}
              focusSelected={!showAllBuses}
              onSelectBus={(id) => {
                setSelectedBusId(id);
                setShowAllBuses(false);
              }}
            />

            {/* Selected Bus Live Telemetry Cards */}
            {selectedBus && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-slate-500 flex items-center gap-1">
                    <Radio className="w-3.5 h-3.5 text-teal-600" />
                    GPS Signal
                  </p>
                  <p className="font-display font-bold text-sm text-slate-900 mt-1">
                    {signalAgeSec === null
                      ? "No Signal Yet"
                      : signalFresh
                        ? `Live (${signalAgeSec}s ago)`
                        : `Last: ${Math.round(signalAgeSec / 60)}m ago`}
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

                <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-slate-500 flex items-center gap-1">
                    <Bus className="w-3.5 h-3.5 text-teal-600" />
                    Trip Status
                  </p>
                  <p className="font-display font-bold text-sm text-slate-900 mt-1">
                    {selectedBus.trip_status.replace("_", " ")}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Right: Route Info & Stops */}
          {selectedBus && (
            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-4">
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
                <h2 className="font-display font-bold text-base text-slate-900 mt-2">
                  {selectedBus.route_name}
                </h2>
                {selectedBus.driver_name && (
                  <p className="text-xs text-slate-600 mt-1 flex items-center gap-2 flex-wrap">
                    <span>Driver: {selectedBus.driver_name}</span>
                    {selectedBus.driver_phone && (
                      <a
                        href={`tel:${selectedBus.driver_phone}`}
                        className="inline-flex items-center gap-1 text-teal-700 font-semibold hover:underline"
                      >
                        <Phone className="w-3 h-3" />
                        {selectedBus.driver_phone}
                      </a>
                    )}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-xs uppercase tracking-wider text-slate-500">
                    Route Stops ({selectedBus.stops.length})
                  </h3>
                  {selectedStopId && (
                    <button
                      type="button"
                      onClick={() => setSelectedStopId("")}
                      className="text-xs text-teal-700 font-semibold hover:underline cursor-pointer"
                    >
                      Clear target
                    </button>
                  )}
                </div>

                {selectedBus.stops.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No fixed stops added for this route yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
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
                          className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                            isTarget
                              ? "border-teal-500 bg-teal-50/70"
                              : "border-slate-100 bg-slate-50 hover:bg-slate-100"
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="w-6 h-6 rounded-full bg-[#13294b] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {stop.stop_order}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate">
                                {stop.stop_name}
                              </p>
                              <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                <MapPin className="w-3 h-3 text-teal-600" />
                                {stop.scheduled_time || "Scheduled stop"}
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
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
