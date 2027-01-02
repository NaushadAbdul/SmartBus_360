"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LeafletBusMap } from "@/components/bus/LeafletBusMap";
import {
  enqueueOfflineGpsPoint,
  getQueuedGpsPoints,
  removeQueuedGpsPoints,
} from "@/lib/bus/offline-gps-queue";
import {
  buildCollegeDirectionsUrl,
  CAMPUS_BUS_CORRIDORS,
  getBusOriginForCode,
  getBusRouteForCode,
  parseBusCodeFromRouteLabel,
} from "@/lib/utils/geo";
import {
  Bus,
  Radio,
  Square,
  MapPin,
  Gauge,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Navigation,
  Phone,
  Users,
  WifiOff,
} from "lucide-react";
import type { BusLiveLocation, BusWithRelations } from "@/types/database";

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

const BUS_NUMBERS = Array.from({ length: 33 }, (_, i) => i + 1);

export function DriverGpsBroadcasterClient({
  initialSchemaReady,
  initialBuses,
  currentUserId,
}: {
  initialSchemaReady: boolean;
  initialBuses: BusWithRelations[];
  currentUserId: string;
}) {
  const [buses, setBuses] = useState<BusWithRelations[]>(initialBuses);

  const defaultBusCode = useMemo(() => {
    const assigned = initialBuses.find((b) => b.driver_profile_id === currentUserId);
    if (assigned?.bus_code) return assigned.bus_code;
    const numMatch = assigned?.bus_number.match(/\d+/);
    if (numMatch) return Math.min(33, Math.max(1, Number(numMatch[0])));
    return 3;
  }, [currentUserId, initialBuses]);

  const [selectedBusCode, setSelectedBusCode] = useState<number>(defaultBusCode);
  const [driverPhone, setDriverPhone] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return window.localStorage.getItem("campusscan_driver_phone") || "";
    }
    return "";
  });
  const [routeName, setRouteName] = useState<string>(() => {
    const match = initialBuses.find(
      (b) =>
        b.bus_code === defaultBusCode ||
        b.bus_number === `BUS-${String(defaultBusCode).padStart(2, "0")}`
    );
    return getBusRouteForCode(defaultBusCode, match?.route_name);
  });
  const [broadcasting, setBroadcasting] = useState(false);
  const [startingGps, setStartingGps] = useState(false);
  const [pingsSent, setPingsSent] = useState(0);
  const [lastCoords, setLastCoords] = useState<{
    lat: number;
    lng: number;
    speedKmh: number;
    accuracy: number | null;
    updatedAt: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [endingTrip, setEndingTrip] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [queuedCount, setQueuedCount] = useState(0);
  const flushingQueueRef = useRef(false);

  const watchIdRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const lastPingAtRef = useRef(0);
  const firstPingSentRef = useRef(false);
  const broadcastActiveRef = useRef(false);
  const tripGenerationRef = useRef(0);
  const pingAbortRef = useRef<AbortController | null>(null);
  const selectedBusCodeRef = useRef(selectedBusCode);
  const driverPhoneRef = useRef(driverPhone);
  const routeNameRef = useRef(routeName);

  useEffect(() => {
    selectedBusCodeRef.current = selectedBusCode;
  }, [selectedBusCode]);

  function handleSelectBusCode(num: number) {
    setSelectedBusCode(num);
    const match = buses.find(
      (b) =>
        b.bus_code === num ||
        b.bus_number === `BUS-${String(num).padStart(2, "0")}`
    );
    setRouteName(getBusRouteForCode(num, match?.route_name));
    if (match?.driver_phone && !driverPhone) {
      setDriverPhone(match.driver_phone);
    }
  }

  function handleSelectRoute(nextRoute: string) {
    setRouteName(nextRoute);
    const parsedNum = parseBusCodeFromRouteLabel(nextRoute);
    if (parsedNum !== null) {
      setSelectedBusCode(parsedNum);
      const match = buses.find(
        (b) =>
          b.bus_code === parsedNum ||
          b.bus_number === `BUS-${String(parsedNum).padStart(2, "0")}`
      );
      if (match?.driver_phone && !driverPhone) {
        setDriverPhone(match.driver_phone);
      }
    }
  }

  useEffect(() => {
    driverPhoneRef.current = driverPhone;
    if (typeof window !== "undefined" && driverPhone.trim()) {
      window.localStorage.setItem("campusscan_driver_phone", driverPhone.trim());
    }
  }, [driverPhone]);

  useEffect(() => {
    routeNameRef.current = routeName;
  }, [routeName]);

  const activeBus = useMemo(
    () =>
      buses.find(
        (b) =>
          b.bus_code === selectedBusCode ||
          b.bus_number === `BUS-${String(selectedBusCode).padStart(2, "0")}`
      ) ?? null,
    [buses, selectedBusCode]
  );

  const previewOrigin = useMemo(
    () => getBusOriginForCode(selectedBusCode),
    [selectedBusCode]
  );

  const directionsUrl = useMemo(
    () =>
      buildCollegeDirectionsUrl(
        lastCoords?.lat ?? activeBus?.live_location?.lat ?? previewOrigin?.lat,
        lastCoords?.lng ?? activeBus?.live_location?.lng ?? previewOrigin?.lng
      ),
    [activeBus?.live_location?.lat, activeBus?.live_location?.lng, lastCoords?.lat, lastCoords?.lng, previewOrigin?.lat, previewOrigin?.lng]
  );

  const stopBroadcastOnly = useCallback(async () => {
    broadcastActiveRef.current = false;
    tripGenerationRef.current += 1;
    firstPingSentRef.current = false;
    if (pingAbortRef.current) {
      pingAbortRef.current.abort();
      pingAbortRef.current = null;
    }
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (wakeLockRef.current) {
      await wakeLockRef.current.release().catch(() => null);
      wakeLockRef.current = null;
    }
    setBroadcasting(false);
    setStartingGps(false);
  }, []);

  const flushOfflineQueue = useCallback(async () => {
    if (flushingQueueRef.current) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    const queued = await getQueuedGpsPoints();
    setQueuedCount(queued.length);
    if (queued.length === 0) return;

    flushingQueueRef.current = true;
    try {
      // Group queued points by bus_code cleanly
      const byBus = new Map<number, typeof queued>();
      for (const item of queued) {
        const list = byBus.get(item.bus_code) ?? [];
        list.push(item);
        byBus.set(item.bus_code, list);
      }

      for (const [code, points] of byBus.entries()) {
        const first = points[0];
        const res = await fetch("/api/buses/location", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "BATCH_PING",
            bus_code: code,
            driver_phone: first.driver_phone || driverPhoneRef.current.trim() || null,
            route_name: first.route_name || routeNameRef.current.trim() || null,
            points: points.map((p) => ({
              is_trip_start: p.is_trip_start,
              lat: p.lat,
              lng: p.lng,
              speed_kmh: p.speed_kmh,
              heading: p.heading,
              accuracy_m: p.accuracy_m,
              recorded_at: p.recorded_at,
            })),
          }),
        });

        if (res.ok) {
          const json = (await res.json()) as {
            bus_id?: string;
            live_location?: BusLiveLocation;
            flushed_count?: number;
          };
          const remaining = await removeQueuedGpsPoints(points.map((p) => p.id));
          setQueuedCount(remaining);
          setPingsSent((c) => c + (json.flushed_count ?? points.length));
          if (json.live_location && json.bus_id) {
            const liveLoc = json.live_location;
            const returnedId = json.bus_id;
            setBuses((prev) =>
              prev.map((b) =>
                b.id === returnedId
                  ? {
                      ...b,
                      trip_status: "ON_ROUTE",
                      live_location: liveLoc,
                      recent_trail: [
                        ...(b.recent_trail ?? []),
                        ...points.map((pt) => ({
                          lat: pt.lat,
                          lng: pt.lng,
                          recorded_at: pt.recorded_at,
                        })),
                      ],
                    }
                  : b
              )
            );
          }
        }
      }
    } catch {
      // Remain queued until next online event or ping
    } finally {
      flushingQueueRef.current = false;
    }
  }, []);

  useEffect(() => {
    void getQueuedGpsPoints().then((items) => setQueuedCount(items.length));
    const handleOnline = () => {
      setIsOnline(true);
      void flushOfflineQueue();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [flushOfflineQueue]);

  useEffect(() => {
    return () => {
      void stopBroadcastOnly();
    };
  }, [stopBroadcastOnly]);

  const sendLocationPing = useCallback(
    async (pos: GeolocationPosition, isStart = false) => {
      if (!broadcastActiveRef.current) return;
      const activeGen = tripGenerationRef.current;
      const now = Date.now();
      if (!isStart && now - lastPingAtRef.current < 3500) return;
      lastPingAtRef.current = now;

      const speedKmh =
        pos.coords.speed !== null && pos.coords.speed >= 0
          ? Number((pos.coords.speed * 3.6).toFixed(1))
          : 0;
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      const recordedAt = new Date().toISOString();
      const wasStart = isStart || !firstPingSentRef.current;

      const queueCurrentPoint = async () => {
        const count = await enqueueOfflineGpsPoint({
          bus_code: selectedBusCodeRef.current,
          driver_phone: driverPhoneRef.current.trim() || null,
          route_name: routeNameRef.current.trim() || null,
          is_trip_start: wasStart,
          lat,
          lng,
          speed_kmh: speedKmh,
          heading:
            pos.coords.heading !== null && !Number.isNaN(pos.coords.heading)
              ? pos.coords.heading
              : null,
          accuracy_m: pos.coords.accuracy ?? null,
          recorded_at: recordedAt,
        });
        firstPingSentRef.current = true;
        setQueuedCount(count);
        setStartingGps(false);
        setError(null);
        setLastCoords({
          lat,
          lng,
          speedKmh,
          accuracy: pos.coords.accuracy ?? null,
          updatedAt: recordedAt,
        });
      };

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setIsOnline(false);
        await queueCurrentPoint();
        return;
      }

      const controller = new AbortController();
      pingAbortRef.current = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 7000);

      try {
        const res = await fetch("/api/buses/location", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            bus_code: selectedBusCodeRef.current,
            driver_phone: driverPhoneRef.current.trim() || null,
            route_name: routeNameRef.current.trim() || null,
            is_trip_start: wasStart,
            lat,
            lng,
            speed_kmh: speedKmh,
            heading:
              pos.coords.heading !== null && !Number.isNaN(pos.coords.heading)
                ? pos.coords.heading
                : null,
            accuracy_m: pos.coords.accuracy ?? null,
            trip_status: "ON_ROUTE",
          }),
        });
        window.clearTimeout(timeoutId);

        if (!broadcastActiveRef.current || tripGenerationRef.current !== activeGen) {
          return;
        }
        if (res.status >= 500) {
          await queueCurrentPoint();
          return;
        }

        const json = (await res.json()) as {
          ok?: boolean;
          bus_id?: string;
          bus_number?: string;
          error?: string;
          live_location?: BusLiveLocation;
        };

        if (!res.ok) {
          setError(json.error || "Failed to send GPS update.");
          setStartingGps(false);
          return;
        }

        setIsOnline(true);
        firstPingSentRef.current = true;
        setStartingGps(false);
        setError(null);
        setPingsSent((c) => c + 1);
        setLastCoords({
          lat,
          lng,
          speedKmh,
          accuracy: pos.coords.accuracy ?? null,
          updatedAt: json.live_location?.updated_at ?? recordedAt,
        });

        // Flush any buffered offline dead-zone coordinates immediately on reconnect
        void flushOfflineQueue();

        if (json.live_location && json.bus_id) {
          const liveLoc = json.live_location;
          const returnedId = json.bus_id;
          setBuses((prev) => {
            const exists = prev.some((b) => b.id === returnedId);
            if (!exists) {
              return [
                ...prev,
                {
                  id: returnedId,
                  bus_number:
                    json.bus_number || `BUS-${String(selectedBusCodeRef.current).padStart(2, "0")}`,
                  bus_code: selectedBusCodeRef.current,
                  route_name: routeNameRef.current,
                  vehicle_reg_no: null,
                  driver_name: null,
                  driver_phone: driverPhoneRef.current.trim() || null,
                  driver_profile_id: null,
                  capacity: 50,
                  start_lat: lat,
                  start_lng: lng,
                  trip_status: "ON_ROUTE",
                  is_active: true,
                  created_at: recordedAt,
                  updated_at: recordedAt,
                  stops: [],
                  live_location: liveLoc,
                  boarded_count: 0,
                  recent_trail: [{ lat, lng, recorded_at: recordedAt }],
                },
              ];
            }
            return prev.map((b) =>
              b.id === returnedId
                ? {
                    ...b,
                    trip_status: "ON_ROUTE",
                    driver_phone: driverPhoneRef.current.trim() || b.driver_phone,
                    route_name: routeNameRef.current || b.route_name,
                    start_lat: wasStart ? lat : b.start_lat,
                    start_lng: wasStart ? lng : b.start_lng,
                    live_location: liveLoc,
                    recent_trail: [
                      ...(wasStart ? [] : (b.recent_trail ?? [])),
                      { lat, lng, recorded_at: recordedAt },
                    ],
                    boarded_count:
                      wasStart && b.trip_status !== "ON_ROUTE" ? 0 : b.boarded_count,
                  }
                : b
            );
          });
        }
      } catch {
        window.clearTimeout(timeoutId);
        if (!broadcastActiveRef.current || tripGenerationRef.current !== activeGen) {
          return;
        }
        await queueCurrentPoint();
      }
    },
    [flushOfflineQueue]
  );

  async function handleStartBroadcast() {
    const cleanPhone = driverPhone.trim();
    if (!cleanPhone || cleanPhone.length < 7) {
      setError("Please enter Driver Phone Number first.");
      return;
    }
    if (!navigator.geolocation) {
      setError("Browser GPS unavailable. Allow Location permission & use HTTPS.");
      return;
    }

    setError(null);
    setStartingGps(true);
    lastPingAtRef.current = 0;
    firstPingSentRef.current = false;
    broadcastActiveRef.current = true;
    tripGenerationRef.current += 1;

    const navWithWakeLock = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
    };
    if (navWithWakeLock.wakeLock) {
      try {
        wakeLockRef.current = await navWithWakeLock.wakeLock.request("screen");
      } catch {
        // Ignore wake lock errors
      }
    }

    setBroadcasting(true);

    // Capture exact initial starting location immediately where driver pressed START
    navigator.geolocation.getCurrentPosition(
      (pos) => void sendLocationPing(pos, true),
      () => null,
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => void sendLocationPing(pos, false),
      (geoErr) => {
        setError(`GPS Error: ${geoErr.message}`);
        setStartingGps(false);
        if (geoErr.code === 1) {
          void stopBroadcastOnly();
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2000,
        timeout: 15000,
      }
    );
  }

  async function handleEndTrip() {
    setEndingTrip(true);
    await stopBroadcastOnly();
    try {
      await fetch("/api/buses/location", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "END_TRIP",
          bus_code: selectedBusCode,
          trip_status: "REACHED",
        }),
      });
      setBuses((prev) =>
        prev.map((b) =>
          b.bus_code === selectedBusCode ||
          b.bus_number === `BUS-${String(selectedBusCode).padStart(2, "0")}`
            ? {
                ...b,
                trip_status: "REACHED",
                live_location: null,
                start_lat: null,
                start_lng: null,
                boarded_count: 0,
              }
            : b
        )
      );
      setLastCoords(null);
    } finally {
      setEndingTrip(false);
    }
  }

  if (!initialSchemaReady) {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-900 space-y-2">
        <div className="flex items-center gap-2 font-display font-bold text-lg">
          <AlertTriangle className="w-5 h-5 text-amber-600" />
          Bus GPS Tracking Setup Pending
        </div>
        <p className="text-sm">
          Ask an administrator to run{" "}
          <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">
            supabase/migrations/004_bus_tracking.sql
          </code>{" "}
          and{" "}
          <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">
            005_bus_boarding_and_presets.sql
          </code>{" "}
          in Supabase SQL Editor.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            Driver Bus GPS (Bus 1 – 33)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tap your Bus Number, enter your Phone Number, and press{" "}
            <strong>START BUS</strong> from your exact starting point.
          </p>
        </div>
        {activeBus && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-bold text-teal-900 self-start">
            <Users className="w-4 h-4 text-teal-700" />
            <span>
              Onboard Today: {activeBus.boarded_count ?? 0} / {activeBus.capacity ?? 50}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
          {/* Step 1: Simple 1-33 Bus Number Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                1. Tap Bus Number (1 – 33)
              </label>
              <span className="font-mono font-extrabold text-sm text-[#13294b]">
                BUS-{String(selectedBusCode).padStart(2, "0")}
              </span>
            </div>
            <div className="grid grid-cols-6 sm:grid-cols-7 gap-1.5 max-h-44 overflow-y-auto p-1 bg-slate-50 rounded-xl border border-slate-200">
              {BUS_NUMBERS.map((num) => {
                const isSelected = selectedBusCode === num;
                const busMatch = buses.find(
                  (b) =>
                    b.bus_code === num ||
                    b.bus_number === `BUS-${String(num).padStart(2, "0")}`
                );
                const isOnRoute = busMatch?.trip_status === "ON_ROUTE";
                return (
                  <button
                    key={num}
                    type="button"
                    disabled={broadcasting}
                    onClick={() => handleSelectBusCode(num)}
                    className={`relative rounded-lg py-2 font-mono font-bold text-sm transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#13294b] text-white shadow-xs"
                        : "bg-white hover:bg-teal-50 text-slate-800 border border-slate-200"
                    }`}
                  >
                    {num}
                    {isOnRoute && (
                      <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Driver Phone Number ONLY (no number plate) */}
          <div>
            <label
              htmlFor="driver-phone"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              2. Driver Phone Number
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="driver-phone"
                type="tel"
                inputMode="numeric"
                disabled={broadcasting}
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                placeholder="Enter 10-digit mobile number"
                className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-3 text-base font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* Optional Corridor Selection */}
          <div>
            <label
              htmlFor="driver-route"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              Route Towards College (Paritala)
            </label>
            <select
              id="driver-route"
              disabled={broadcasting}
              value={routeName}
              onChange={(e) => handleSelectRoute(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800"
            >
              {CAMPUS_BUS_CORRIDORS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              {!CAMPUS_BUS_CORRIDORS.includes(routeName) && (
                <option value={routeName}>{routeName}</option>
              )}
            </select>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Step 3: Big One-Tap Start / Stop */}
          {!broadcasting ? (
            <button
              type="button"
              disabled={startingGps}
              onClick={() => void handleStartBroadcast()}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-70 text-white font-extrabold py-4 px-5 text-base cursor-pointer shadow-md"
            >
              {startingGps ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Radio className="w-5 h-5" />
              )}
              {startingGps ? "Getting Exact Location..." : "3. START BUS LOCATION"}
            </button>
          ) : (
            <button
              type="button"
              disabled={endingTrip}
              onClick={() => void handleEndTrip()}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold py-4 px-5 text-base cursor-pointer shadow-md"
            >
              {endingTrip ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Square className="w-5 h-5" />
              )}
              STOP BUS TRIP
            </button>
          )}

          {(!isOnline || queuedCount > 0) && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 text-xs text-amber-900 flex items-start gap-2">
              <WifiOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  {!isOnline
                    ? "Offline / Dead Zone Mode Active"
                    : "Reconnected — Syncing Route Trail"}
                </p>
                <p className="mt-0.5">
                  {queuedCount} GPS point(s) safely queued offline in browser storage.
                  Points flush automatically as soon as mobile data returns.
                </p>
              </div>
            </div>
          )}

          <div
            className={`rounded-xl border p-4 space-y-2 text-xs ${
              broadcasting
                ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                : "border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            <div className="flex items-center justify-between font-bold">
              <span className="inline-flex items-center gap-1.5">
                {broadcasting ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 animate-pulse" />
                ) : (
                  <Bus className="w-4 h-4 text-slate-500" />
                )}
                {broadcasting ? "LIVE LOCATION SHARING ON" : "READY TO START"}
              </span>
              <span className="font-mono">{pingsSent} updates</span>
            </div>

            {lastCoords ? (
              <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-teal-700" />
                  {lastCoords.lat}, {lastCoords.lng}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Gauge className="w-3.5 h-3.5 text-teal-700" />
                  {lastCoords.speedKmh} km/h
                </span>
                <span className="inline-flex items-center gap-1">
                  <Navigation className="w-3.5 h-3.5 text-teal-700" />
                  {lastCoords.accuracy ? `±${Math.round(lastCoords.accuracy)}m` : "GPS locked"}
                </span>
                <span>{new Date(lastCoords.updatedAt).toLocaleTimeString()}</span>
              </div>
            ) : (
              <p className="text-slate-600 leading-relaxed">
                Keep this browser tab open in the phone holder (Screen Wake Lock keeps the
                screen awake). To track when the phone screen is completely locked, install
                the free <strong>Traccar Client</strong> Android app pointed at{" "}
                <code className="font-mono">/api/buses/telemetry</code>.
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-slate-800 truncate">
              {routeName} &rarr; Amrita Sai Institute of Science and Technology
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
          <LeafletBusMap
            buses={buses}
            selectedBusId={activeBus?.id}
            previewOrigin={previewOrigin}
            focusSelected
            heightClass="h-[380px] sm:h-[480px]"
          />
        </div>
      </div>
    </div>
  );
}
