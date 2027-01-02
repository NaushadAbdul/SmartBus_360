"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { LeafletBusMap } from "@/components/bus/LeafletBusMap";
import { CAMPUS_BUS_CORRIDORS, COLLEGE_CAMPUS } from "@/lib/utils/geo";
import {
  Bus,
  Plus,
  Trash2,
  MapPin,
  Copy,
  Play,
  Square,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Radio,
  Users,
  RefreshCw,
} from "lucide-react";
import type { BusLiveLocation, BusTripStatus, BusWithRelations, Profile } from "@/types/database";

interface StopDraft {
  stop_name: string;
  lat: string;
  lng: string;
  scheduled_time: string;
}

const SAMPLE_STOPS: StopDraft[] = [
  {
    stop_name: "Gollapudi Bypass",
    lat: "16.544600",
    lng: "80.588100",
    scheduled_time: "08:05 AM",
  },
  {
    stop_name: "Ibrahimpatnam Junction",
    lat: "16.589200",
    lng: "80.525600",
    scheduled_time: "08:25 AM",
  },
  {
    stop_name: "Amrita Sai Campus, Paritala",
    lat: String(COLLEGE_CAMPUS.lat),
    lng: String(COLLEGE_CAMPUS.lng),
    scheduled_time: "08:40 AM",
  },
];

export function AdminBusManagementClient({
  initialSchemaReady,
  initialBuses,
  staffProfiles,
}: {
  initialSchemaReady: boolean;
  initialBuses: BusWithRelations[];
  staffProfiles: Pick<Profile, "id" | "full_name" | "email">[];
}) {
  const [buses, setBuses] = useState<BusWithRelations[]>(initialBuses);
  const [selectedBusId, setSelectedBusId] = useState<string>(initialBuses[0]?.id ?? "");
  const [busCodeNum, setBusCodeNum] = useState("1");
  const [routeName, setRouteName] = useState<string>(CAMPUS_BUS_CORRIDORS[0]);
  const [capacity, setCapacity] = useState("50");
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [driverProfileId, setDriverProfileId] = useState("");
  const [stops, setStops] = useState<StopDraft[]>([
    { stop_name: "", lat: "", lng: "", scheduled_time: "" },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [simulatingBusId, setSimulatingBusId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const simTimerRef = useRef<number | null>(null);

  const sortedBuses = useMemo(() => {
    return [...buses].sort((a, b) => {
      const aLive = a.trip_status === "ON_ROUTE" ? 1 : 0;
      const bLive = b.trip_status === "ON_ROUTE" ? 1 : 0;
      if (bLive !== aLive) return bLive - aLive;
      return a.bus_number.localeCompare(b.bus_number);
    });
  }, [buses]);

  const refreshFleet = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/buses", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { buses?: BusWithRelations[] };
      if (data.buses) setBuses(data.buses);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!initialSchemaReady) return;
    const supabase = createSupabaseBrowserClient();

    const channel = supabase
      .channel("admin-bus-live-feed")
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
      window.clearInterval(fallbackPoll);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [initialSchemaReady, refreshFleet]);

  useEffect(() => {
    return () => {
      if (simTimerRef.current !== null) {
        window.clearInterval(simTimerRef.current);
      }
    };
  }, []);

  function handleMapClick(lat: number, lng: number) {
    setStops((prev) => {
      const emptyIdx = prev.findIndex((s) => !s.lat.trim() || !s.lng.trim());
      if (emptyIdx >= 0) {
        return prev.map((s, i) =>
          i === emptyIdx ? { ...s, lat: String(lat), lng: String(lng) } : s
        );
      }
      return [
        ...prev,
        {
          stop_name: `Stop ${prev.length + 1}`,
          lat: String(lat),
          lng: String(lng),
          scheduled_time: "",
        },
      ];
    });
    setNotice(`Captured map coordinates (${lat}, ${lng}) into Stop builder.`);
  }

  async function handleCreateBus(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const numVal = Number(busCodeNum);
      const busNumLabel =
        Number.isInteger(numVal) && numVal >= 1 && numVal <= 99
          ? `BUS-${String(numVal).padStart(2, "0")}`
          : busCodeNum.trim().toUpperCase();

      const validStops = stops
        .filter((s) => s.stop_name.trim() && s.lat.trim() && s.lng.trim())
        .map((s, idx) => ({
          stop_name: s.stop_name.trim(),
          stop_order: idx + 1,
          lat: Number(s.lat),
          lng: Number(s.lng),
          scheduled_time: s.scheduled_time.trim() || null,
        }));

      const res = await fetch("/api/buses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bus_number: busNumLabel,
          bus_code: Number.isInteger(numVal) && numVal >= 1 && numVal <= 99 ? numVal : null,
          route_name: routeName.trim(),
          capacity: Number(capacity) || 50,
          driver_name: driverName.trim() || null,
          driver_phone: driverPhone.trim() || null,
          driver_profile_id: driverProfileId || null,
          stops: validStops,
        }),
      });
      const json = (await res.json()) as {
        bus?: BusWithRelations;
        error?: string;
      };
      if (!res.ok || !json.bus) {
        setError(json.error || "Failed to add bus.");
        return;
      }

      const created: BusWithRelations = {
        ...json.bus,
        boarded_count: json.bus.boarded_count ?? 0,
      };
      setBuses((prev) => [...prev, created]);
      setSelectedBusId(created.id);
      setDriverName("");
      setDriverPhone("");
      setDriverProfileId("");
      setStops([{ stop_name: "", lat: "", lng: "", scheduled_time: "" }]);
      setNotice(`Bus ${created.bus_number} registered cleanly.`);
    } catch {
      setError("Network error while creating bus.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteBus(busId: string, label: string) {
    if (simulatingBusId === busId && simTimerRef.current !== null) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
      setSimulatingBusId(null);
    }
    const res = await fetch(`/api/buses/${busId}`, { method: "DELETE" });
    if (res.ok) {
      setBuses((prev) => prev.filter((b) => b.id !== busId));
      setNotice(`Removed bus ${label}.`);
    }
  }

  function stopSimulation() {
    if (simTimerRef.current !== null) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    setSimulatingBusId(null);
  }

  async function toggleSimulateBus(bus: BusWithRelations) {
    if (simulatingBusId === bus.id) {
      stopSimulation();
      return;
    }
    stopSimulation();

    const points =
      bus.stops.length > 0
        ? bus.stops.map((s) => ({ lat: s.lat, lng: s.lng }))
        : [
            { lat: 16.5446, lng: 80.5881 },
            { lat: 16.5892, lng: 80.5256 },
            { lat: COLLEGE_CAMPUS.lat, lng: COLLEGE_CAMPUS.lng },
          ];

    let step = 0;
    setSimulatingBusId(bus.id);
    setSelectedBusId(bus.id);

    const pushPoint = async () => {
      const curr = points[step % points.length];
      const next = points[(step + 1) % points.length];
      const subProgress = (step % 3) / 3;
      const lat = Number((curr.lat + (next.lat - curr.lat) * subProgress).toFixed(6));
      const lng = Number((curr.lng + (next.lng - curr.lng) * subProgress).toFixed(6));
      step += 1;

      const res = await fetch("/api/buses/location", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bus_id: bus.id,
          lat,
          lng,
          speed_kmh: 42,
          is_trip_start: step === 1,
          trip_status: "ON_ROUTE",
          source: "ADMIN_SIM",
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { live_location?: BusLiveLocation };
        if (json.live_location) {
          const liveLoc = json.live_location;
          setBuses((prev) =>
            prev.map((b) =>
              b.id === bus.id
                ? {
                    ...b,
                    trip_status: "ON_ROUTE",
                    start_lat: step === 1 ? lat : b.start_lat,
                    start_lng: step === 1 ? lng : b.start_lng,
                    live_location: liveLoc,
                  }
                : b
            )
          );
        }
      }
    };

    await pushPoint();
    simTimerRef.current = window.setInterval(() => {
      void pushPoint();
    }, 2500);
  }

  async function copyDeviceKey(bus: BusWithRelations) {
    if (!bus.device_key) return;
    await navigator.clipboard.writeText(bus.device_key);
    setCopiedKeyId(bus.id);
    setTimeout(() => setCopiedKeyId(null), 1500);
  }

  if (!initialSchemaReady) {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-900 space-y-2">
        <div className="flex items-center gap-2 font-display font-bold text-lg">
          <AlertTriangle className="w-5 h-5 text-amber-600" />
          Run Bus Tracking Migration First
        </div>
        <p className="text-sm">
          Execute{" "}
          <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">
            supabase/migrations/004_bus_tracking.sql
          </code>{" "}
          and{" "}
          <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">
            supabase/migrations/005_bus_boarding_and_presets.sql
          </code>{" "}
          in Supabase SQL Editor, then refresh this page.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-slate-900">
          College Bus Fleet (1 – 33) &amp; Live Occupancy
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {COLLEGE_CAMPUS.name}, {COLLEGE_CAMPUS.place} • Student onboard counts update
          automatically as bus incharges scan barcodes.
        </p>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-sm text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Live Fleet Map */}
      <div className="space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Live Campus Fleet Map (Real-Time Sync • Click map to add stop coordinates)
          </p>
          <div className="flex items-center gap-2">
            {simulatingBusId && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 text-teal-800 px-3 py-1 text-xs font-bold">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                Test Simulation Running
              </span>
            )}
            <button
              type="button"
              onClick={() => void refreshFleet()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Sync
            </button>
          </div>
        </div>
        <LeafletBusMap
          buses={buses}
          selectedBusId={selectedBusId}
          focusSelected={false}
          heightClass="h-[360px]"
          onSelectBus={(id) => setSelectedBusId(id)}
          onMapClick={handleMapClick}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Add Bus Form (No Number Plate Required) */}
        <form
          onSubmit={handleCreateBus}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-teal-700" />
              Add / Configure Bus
            </h2>
            <button
              type="button"
              onClick={() => setStops(SAMPLE_STOPS)}
              className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
            >
              Load Sample Stops
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                Bus Number (1–33)
              </label>
              <input
                type="number"
                min={1}
                max={99}
                required
                value={busCodeNum}
                onChange={(e) => setBusCodeNum(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                Seat Capacity
              </label>
              <input
                type="number"
                min={10}
                max={120}
                required
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
              Route Corridor
            </label>
            <input
              type="text"
              list="corridor-options"
              required
              value={routeName}
              onChange={(e) => setRouteName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <datalist id="corridor-options">
              {CAMPUS_BUS_CORRIDORS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Driver Name (Optional)"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <input
              type="tel"
              placeholder="Driver Phone Number"
              value={driverPhone}
              onChange={(e) => setDriverPhone(e.target.value)}
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
              Assign Driver / Staff Account (Optional)
            </label>
            <select
              value={driverProfileId}
              onChange={(e) => setDriverProfileId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
              <option value="">Any Admin / Bus-Permitted Staff</option>
              {staffProfiles.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.email})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase text-slate-500">
                Optional Fixed Stops ({stops.length})
              </p>
              <button
                type="button"
                onClick={() =>
                  setStops((prev) => [
                    ...prev,
                    { stop_name: "", lat: "", lng: "", scheduled_time: "" },
                  ])
                }
                className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
              >
                + Add Stop
              </button>
            </div>

            <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
              {stops.map((stop, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-500">#{idx + 1}</span>
                    <input
                      type="text"
                      placeholder="Stop Name"
                      value={stop.stop_name}
                      onChange={(e) =>
                        setStops((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, stop_name: e.target.value } : item
                          )
                        )
                      }
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="08:00 AM"
                      value={stop.scheduled_time}
                      onChange={(e) =>
                        setStops((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, scheduled_time: e.target.value }
                              : item
                          )
                        )
                      }
                      className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Lat (click map)"
                      value={stop.lat}
                      onChange={(e) =>
                        setStops((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, lat: e.target.value } : item
                          )
                        )
                      }
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                    />
                    <input
                      type="text"
                      placeholder="Lng (click map)"
                      value={stop.lng}
                      onChange={(e) =>
                        setStops((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, lng: e.target.value } : item
                          )
                        )
                      }
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] text-white font-semibold py-2.5 text-sm cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Bus className="w-4 h-4" />
            )}
            Save Bus Route
          </button>
        </form>

        {/* Fleet List */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
              <Bus className="w-4 h-4 text-teal-700" />
              Active Fleet ({buses.length})
            </h2>
            <span className="text-xs text-slate-500 font-mono">
              Background GPS Webhook: /api/buses/telemetry
            </span>
          </div>

          {buses.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No buses registered yet. Run migration 005 to pre-load Buses 1–33 or add one
              on the left.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
              {sortedBuses.map((bus) => {
                const isSimulating = simulatingBusId === bus.id;
                const cap = bus.capacity ?? 50;
                const boarded = bus.boarded_count ?? 0;
                return (
                  <div key={bus.id} className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#13294b] text-white font-mono font-bold text-xs px-2.5 py-1">
                            <Bus className="w-3.5 h-3.5 text-teal-300" />
                            {bus.bus_number}
                          </span>
                          <span className="font-semibold text-slate-900 text-sm">
                            {bus.route_name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              bus.trip_status === "ON_ROUTE"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {bus.trip_status}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-bold text-teal-900">
                            <Users className="w-3 h-3 text-teal-700" />
                            {boarded}/{cap} onboard
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 flex flex-wrap gap-3">
                          <span>
                            <MapPin className="w-3 h-3 inline mr-1 text-teal-700" />
                            {bus.stops.length} stops
                          </span>
                          {bus.driver_phone && (
                            <span className="font-mono">Ph: {bus.driver_phone}</span>
                          )}
                          {bus.live_location && (
                            <span className="font-mono text-teal-700">
                              Live: {bus.live_location.lat.toFixed(4)},{" "}
                              {bus.live_location.lng.toFixed(4)} (
                              {Math.round(bus.live_location.speed_kmh)} km/h)
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void toggleSimulateBus(bus)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                            isSimulating
                              ? "bg-amber-500 text-white"
                              : "bg-teal-50 border border-teal-200 text-teal-800 hover:bg-teal-100"
                          }`}
                        >
                          {isSimulating ? (
                            <Square className="w-3 h-3" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                          {isSimulating ? "Stop Test" : "Test Live GPS"}
                        </button>

                        {bus.device_key && (
                          <button
                            type="button"
                            onClick={() => void copyDeviceKey(bus)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            <Copy className="w-3 h-3 text-teal-700" />
                            {copiedKeyId === bus.id ? "Copied" : "GPS Key"}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleDeleteBus(bus.id, bus.bus_number)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          aria-label={`Delete ${bus.bus_number}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
