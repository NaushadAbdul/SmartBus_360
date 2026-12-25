"use client";

import { useEffect, useRef, useState } from "react";
import { LeafletBusMap } from "@/components/bus/LeafletBusMap";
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
} from "lucide-react";
import type { BusLiveLocation, BusWithRelations, Profile } from "@/types/database";

interface StopDraft {
  stop_name: string;
  lat: string;
  lng: string;
  scheduled_time: string;
}

const SAMPLE_STOPS: StopDraft[] = [
  {
    stop_name: "Benz Circle, Vijayawada",
    lat: "16.497100",
    lng: "80.656200",
    scheduled_time: "07:45 AM",
  },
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
    stop_name: "Amrita Sai Campus Gate",
    lat: "16.612400",
    lng: "80.491800",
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
  const [busNumber, setBusNumber] = useState("");
  const [routeName, setRouteName] = useState("");
  const [vehicleRegNo, setVehicleRegNo] = useState("");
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
  const simTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (simTimerRef.current !== null) {
        window.clearInterval(simTimerRef.current);
      }
    };
  }, []);

  function handleMapClick(lat: number, lng: number) {
    // Fill the first empty stop lat/lng, or append a new stop draft cleanly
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
          bus_number: busNumber.trim().toUpperCase(),
          route_name: routeName.trim(),
          vehicle_reg_no: vehicleRegNo.trim() || null,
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

      setBuses((prev) => [...prev, json.bus!]);
      setSelectedBusId(json.bus.id);
      setBusNumber("");
      setRouteName("");
      setVehicleRegNo("");
      setDriverName("");
      setDriverPhone("");
      setDriverProfileId("");
      setStops([{ stop_name: "", lat: "", lng: "", scheduled_time: "" }]);
      setNotice(`Bus ${json.bus.bus_number} created with live GPS tracking & hardware key.`);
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
            { lat: 16.567, lng: 80.556 },
            { lat: 16.5892, lng: 80.5256 },
            { lat: 16.6124, lng: 80.4918 },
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
                ? { ...b, trip_status: "ON_ROUTE", live_location: liveLoc }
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
          in your Supabase SQL Editor, then refresh this page to create buses, stops, and
          track live GPS telemetry.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-slate-900">
          College Bus Fleet &amp; GPS Control
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Configure campus buses, drop route stops directly by clicking the map, and
          monitor live student-visible bus telemetry.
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
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Live Campus Fleet Map (Click anywhere on map to fill next Stop Lat/Lng)
          </p>
          {simulatingBusId && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 text-teal-800 px-3 py-1 text-xs font-bold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              Test Simulation Running
            </span>
          )}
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
        {/* Add Bus & Route Builder */}
        <form
          onSubmit={handleCreateBus}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-teal-700" />
              Register College Bus
            </h2>
            <button
              type="button"
              onClick={() => {
                if (!busNumber) setBusNumber("BUS-01");
                if (!routeName) setRouteName("Vijayawada Benz Circle → Amrita Sai Campus");
                setStops(SAMPLE_STOPS);
              }}
              className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
            >
              Load Sample Route
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Bus Number (e.g. BUS-01)"
              value={busNumber}
              onChange={(e) => setBusNumber(e.target.value)}
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase"
            />
            <input
              type="text"
              placeholder="Vehicle Reg (e.g. AP16TU1234)"
              value={vehicleRegNo}
              onChange={(e) => setVehicleRegNo(e.target.value)}
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase"
            />
          </div>

          <input
            type="text"
            required
            placeholder="Route Name (e.g. Benz Circle → Campus)"
            value={routeName}
            onChange={(e) => setRouteName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Driver Name"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <input
              type="text"
              placeholder="Driver Phone"
              value={driverPhone}
              onChange={(e) => setDriverPhone(e.target.value)}
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
              Assign Staff Account (Optional — lets them broadcast GPS)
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
                Route Stops ({stops.length})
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

            <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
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
                      placeholder="Time (08:00 AM)"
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
                      className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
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
            Create Bus &amp; Route
          </button>
        </form>

        {/* Fleet List */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
              <Bus className="w-4 h-4 text-teal-700" />
              Active Fleet ({buses.length})
            </h2>
            <span className="text-xs text-slate-500 font-mono">
              Webhook: /api/buses/telemetry
            </span>
          </div>

          {buses.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No buses registered yet. Add your first college bus on the left.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {buses.map((bus) => {
                const isSimulating = simulatingBusId === bus.id;
                return (
                  <div key={bus.id} className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="rounded-lg bg-[#13294b] text-white font-mono font-bold text-xs px-2.5 py-1">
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
                        </div>
                        <p className="text-xs text-slate-500 mt-1 flex flex-wrap gap-3">
                          <span>
                            <MapPin className="w-3 h-3 inline mr-1 text-teal-700" />
                            {bus.stops.length} stops
                          </span>
                          {bus.driver_name && <span>Driver: {bus.driver_name}</span>}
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
                            {copiedKeyId === bus.id ? "Key Copied" : "Copy GPS Key"}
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
