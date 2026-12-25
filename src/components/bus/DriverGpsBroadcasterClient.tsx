"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LeafletBusMap } from "@/components/bus/LeafletBusMap";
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
} from "lucide-react";
import type { BusLiveLocation, BusWithRelations } from "@/types/database";

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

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
  const assignedBus =
    buses.find((b) => b.driver_profile_id === currentUserId) ?? buses[0] ?? null;
  const [selectedBusId, setSelectedBusId] = useState<string>(assignedBus?.id ?? "");
  const [broadcasting, setBroadcasting] = useState(false);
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

  const watchIdRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const lastPingAtRef = useRef(0);
  const selectedBusIdRef = useRef(selectedBusId);

  useEffect(() => {
    selectedBusIdRef.current = selectedBusId;
  }, [selectedBusId]);

  const stopBroadcastOnly = useCallback(async () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (wakeLockRef.current) {
      await wakeLockRef.current.release().catch(() => null);
      wakeLockRef.current = null;
    }
    setBroadcasting(false);
  }, []);

  useEffect(() => {
    return () => {
      void stopBroadcastOnly();
    };
  }, [stopBroadcastOnly]);

  const sendLocationPing = useCallback(
    async (pos: GeolocationPosition) => {
      const busId = selectedBusIdRef.current;
      if (!busId) return;

      const now = Date.now();
      if (now - lastPingAtRef.current < 3500) return;
      lastPingAtRef.current = now;

      const speedKmh =
        pos.coords.speed !== null && pos.coords.speed >= 0
          ? Number((pos.coords.speed * 3.6).toFixed(1))
          : 0;
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));

      try {
        const res = await fetch("/api/buses/location", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bus_id: busId,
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
        const json = (await res.json()) as {
          ok?: boolean;
          error?: string;
          live_location?: BusLiveLocation;
        };

        if (!res.ok) {
          setError(json.error || "Failed to send GPS update.");
          return;
        }

        setError(null);
        setPingsSent((c) => c + 1);
        setLastCoords({
          lat,
          lng,
          speedKmh,
          accuracy: pos.coords.accuracy ?? null,
          updatedAt: json.live_location?.updated_at ?? new Date().toISOString(),
        });

        if (json.live_location) {
          const liveLoc = json.live_location;
          setBuses((prev) =>
            prev.map((b) =>
              b.id === busId
                ? { ...b, trip_status: "ON_ROUTE", live_location: liveLoc }
                : b
            )
          );
        }
      } catch {
        setError("Network error while broadcasting GPS coordinates.");
      }
    },
    []
  );

  async function handleStartBroadcast() {
    if (!selectedBusId) {
      setError("Select a bus first.");
      return;
    }
    if (!navigator.geolocation) {
      setError("Browser Geolocation API unavailable. Ensure HTTPS is enabled.");
      return;
    }

    setError(null);
    lastPingAtRef.current = 0;

    // Request screen wake lock so mounted driver phones stay active
    const navWithWakeLock = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
    };
    if (navWithWakeLock.wakeLock) {
      try {
        wakeLockRef.current = await navWithWakeLock.wakeLock.request("screen");
      } catch {
        // Ignore if battery saver blocks wake lock
      }
    }

    setBroadcasting(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => void sendLocationPing(pos),
      (geoErr) => {
        setError(`GPS Error: ${geoErr.message}`);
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
      if (selectedBusId) {
        await fetch("/api/buses/location", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "END_TRIP",
            bus_id: selectedBusId,
            trip_status: "REACHED",
          }),
        });
        setBuses((prev) =>
          prev.map((b) =>
            b.id === selectedBusId ? { ...b, trip_status: "REACHED" } : b
          )
        );
      }
    } finally {
      setEndingTrip(false);
    }
  }

  const activeBus = buses.find((b) => b.id === selectedBusId) ?? buses[0] ?? null;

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
          in Supabase SQL Editor.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-slate-900">
          Bus Driver Live GPS Broadcaster
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Stream live bus coordinates every 4 seconds so students can track arrival on
          their portal map.
        </p>
      </div>

      {buses.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          No active buses found. Ask an administrator to register buses in Admin → Bus
          Tracking.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Select College Bus
              </label>
              <select
                value={selectedBusId}
                disabled={broadcasting}
                onChange={(e) => setSelectedBusId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900"
              >
                {buses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bus_number} — {b.route_name}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              {!broadcasting ? (
                <button
                  type="button"
                  onClick={() => void handleStartBroadcast()}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 text-sm cursor-pointer shadow-sm"
                >
                  <Radio className="w-4 h-4" />
                  Start Live GPS Trip
                </button>
              ) : (
                <button
                  type="button"
                  disabled={endingTrip}
                  onClick={() => void handleEndTrip()}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold py-3.5 px-4 text-sm cursor-pointer shadow-sm"
                >
                  {endingTrip ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Square className="w-4 h-4" />
                  )}
                  End Trip &amp; Stop GPS
                </button>
              )}
            </div>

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
                  {broadcasting ? "LIVE BROADCAST ACTIVE" : "STANDBY"}
                </span>
                <span className="font-mono">{pingsSent} pings sent</span>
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
                    Accuracy: {lastCoords.accuracy ? `±${Math.round(lastCoords.accuracy)}m` : "—"}
                  </span>
                  <span>
                    Last: {new Date(lastCoords.updatedAt).toLocaleTimeString()}
                  </span>
                </div>
              ) : (
                <p className="text-slate-500">
                  Keep this page visible on your mounted phone during the trip for
                  uninterrupted GPS streaming.
                </p>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <LeafletBusMap
              buses={buses}
              selectedBusId={activeBus?.id}
              focusSelected
              heightClass="h-[380px] sm:h-[440px]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
