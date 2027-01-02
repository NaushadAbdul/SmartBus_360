"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import {
  buildCollegeDirectionsUrl,
  COLLEGE_CAMPUS,
  getBusSignalHealth,
} from "@/lib/utils/geo";
import type { BusWithRelations } from "@/types/database";

const DEFAULT_CAMPUS_CENTER: [number, number] = [
  COLLEGE_CAMPUS.lat,
  COLLEGE_CAMPUS.lng,
];

export interface PreviewRouteOrigin {
  label: string;
  lat: number;
  lng: number;
  busNumber?: string;
}

interface LeafletBusMapProps {
  buses: BusWithRelations[];
  selectedBusId?: string | null;
  studentLocation?: { lat: number; lng: number } | null;
  previewOrigin?: PreviewRouteOrigin | null;
  focusSelected?: boolean;
  heightClass?: string;
  onSelectBus?: (busId: string) => void;
  onMapClick?: (lat: number, lng: number) => void;
}

const BUS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>`;

export function LeafletBusMap({
  buses,
  selectedBusId,
  studentLocation,
  previewOrigin,
  focusSelected = true,
  heightClass = "h-[380px] sm:h-[460px]",
  onSelectBus,
  onMapClick,
}: LeafletBusMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerGroupRef = useRef<import("leaflet").LayerGroup | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const hasFittedRef = useRef(false);
  const lastLiveSigRef = useRef("");
  const onMapClickRef = useRef(onMapClick);
  const onSelectBusRef = useRef(onSelectBus);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    onMapClickRef.current = onMapClick;
    onSelectBusRef.current = onSelectBus;
  }, [onMapClick, onSelectBus]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = await import("leaflet");
      if (!active || !containerRef.current) return;

      leafletRef.current = L;
      const map = L.map(containerRef.current, {
        center: DEFAULT_CAMPUS_CENTER,
        zoom: 12,
        zoomControl: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;

      map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
        if (onMapClickRef.current) {
          onMapClickRef.current(
            Number(e.latlng.lat.toFixed(6)),
            Number(e.latlng.lng.toFixed(6))
          );
        }
      });
    }

    void initMap();

    return () => {
      active = false;
      hasFittedRef.current = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!L || !map || !group) return;

    group.clearLayers();
    const boundsPoints: [number, number][] = [DEFAULT_CAMPUS_CENTER];

    // College Destination Pin: Amrita Sai Institute of Science and Technology, Paritala
    const campusIcon = L.divIcon({
      className: "",
      html: `<div style="display:inline-flex;align-items:center;gap:6px;padding:4px 11px 4px 5px;border-radius:9999px;background:#0b192c;color:#fff;border:2px solid #2dd4bf;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.38);transform:translate(-50%,-50%);">
        <img src="/amrita-sai-logo.webp" alt="Amrita Sai" style="width:20px;height:20px;border-radius:9999px;object-fit:cover;background:#fff;flex-shrink:0;" />
        <span>AMRITA SAI COLLEGE</span>
      </div>`,
      iconSize: [0, 0],
    });
    L.marker(DEFAULT_CAMPUS_CENTER, { icon: campusIcon, zIndexOffset: 200 })
      .bindPopup(
        `<div style="font-family:sans-serif;font-size:12px;max-width:240px;">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
            <img src="/amrita-sai-logo.webp" alt="Amrita Sai Logo" style="width:28px;height:28px;border-radius:9999px;object-fit:cover;border:1px solid #cbd5e1;" />
            <strong>${COLLEGE_CAMPUS.name}</strong>
          </div>
          ${COLLEGE_CAMPUS.place}<br/>
          <a href="${COLLEGE_CAMPUS.googleMapsUrl}" target="_blank" rel="noopener noreferrer" style="color:#0f766e;font-weight:700;text-decoration:underline;display:inline-block;margin-top:4px;">Open Directions &rarr;</a>
        </div>`
      )
      .addTo(group);

    // Draw selected stop/bus origin pin and direct path to Amrita Sai College when clicked/selected
    if (previewOrigin) {
      const originPoint: [number, number] = [previewOrigin.lat, previewOrigin.lng];
      boundsPoints.push(originPoint);

      L.polyline([originPoint, DEFAULT_CAMPUS_CENTER], {
        color: "#0f766e",
        weight: 3.5,
        opacity: 0.78,
        dashArray: "7 6",
      }).addTo(group);

      const previewIcon = L.divIcon({
        className: "",
        html: `<div style="display:inline-flex;align-items:center;gap:6px;padding:4px 11px 4px 5px;border-radius:9999px;background:#0f766e;color:#fff;border:2px solid #fff;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.38);transform:translate(-50%,-50%);">
          <span style="display:inline-flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.22);border-radius:9999px;padding:3px;">${BUS_SVG}</span>
          <span>${previewOrigin.busNumber ? `${previewOrigin.busNumber} • ` : ""}${previewOrigin.label}</span>
        </div>`,
        iconSize: [0, 0],
      });
      L.marker(originPoint, { icon: previewIcon, zIndexOffset: 450 })
        .bindPopup(
          `<div style="font-family:sans-serif;font-size:12px;">
            <strong>${previewOrigin.busNumber ? `${previewOrigin.busNumber} — ` : ""}${previewOrigin.label}</strong><br/>
            Route to Amrita Sai College, Paritala<br/>
            <a href="${buildCollegeDirectionsUrl(previewOrigin.lat, previewOrigin.lng)}" target="_blank" rel="noopener noreferrer" style="color:#0f766e;font-weight:700;text-decoration:underline;display:inline-block;margin-top:4px;">Route Details &rarr;</a>
          </div>`
        )
        .addTo(group);
    }

    const visibleBuses =
      focusSelected && selectedBusId
        ? buses.filter((b) => b.id === selectedBusId)
        : buses;

    // Re-fit bounds automatically whenever a bus transitions from offline -> live GPS
    const liveSig = visibleBuses
      .filter((b) => Boolean(b.live_location))
      .map((b) => b.id)
      .sort()
      .join(",");
    if (liveSig && liveSig !== lastLiveSigRef.current) {
      hasFittedRef.current = false;
    }
    lastLiveSigRef.current = liveSig;

    for (const bus of visibleBuses) {
      const sortedStops = [...(bus.stops ?? [])].sort(
        (a, b) => a.stop_order - b.stop_order
      );

      // Draw driver exact start marker & GPS breadcrumb trail (including offline batch-flushed coordinates)
      if (bus.start_lat && bus.start_lng) {
        boundsPoints.push([bus.start_lat, bus.start_lng]);
        const startIcon = L.divIcon({
          className: "",
          html: `<div style="padding:2px 7px;border-radius:9999px;background:#0f766e;color:#fff;border:2px solid #fff;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.3);transform:translate(-50%,-50%);">START</div>`,
          iconSize: [0, 0],
        });
        L.marker([bus.start_lat, bus.start_lng], { icon: startIcon })
          .bindPopup(`<strong>${bus.bus_number} Trip Start Point</strong>`)
          .addTo(group);

        const trailCoords: [number, number][] = [[bus.start_lat, bus.start_lng]];
        for (const pt of bus.recent_trail ?? []) {
          trailCoords.push([pt.lat, pt.lng]);
          boundsPoints.push([pt.lat, pt.lng]);
        }
        if (bus.live_location) {
          trailCoords.push([bus.live_location.lat, bus.live_location.lng]);
        }

        if (trailCoords.length > 1) {
          L.polyline(trailCoords, {
            color: "#0d9488",
            weight: 3.5,
            opacity: 0.85,
          }).addTo(group);
        }
      }

      if (sortedStops.length > 1) {
        const lineCoords = sortedStops.map((s) => [s.lat, s.lng] as [number, number]);
        L.polyline(lineCoords, {
          color: bus.id === selectedBusId ? "#0f766e" : "#64748b",
          weight: bus.id === selectedBusId ? 4 : 2.5,
          opacity: 0.72,
          dashArray: bus.trip_status === "ON_ROUTE" ? undefined : "6 6",
        }).addTo(group);
      }

      for (const stop of sortedStops) {
        boundsPoints.push([stop.lat, stop.lng]);
        const stopIcon = L.divIcon({
          className: "",
          html: `<div style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:#0f172a;color:#fff;border:2px solid #14b8a6;font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.35)">${stop.stop_order}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });
        L.marker([stop.lat, stop.lng], { icon: stopIcon })
          .bindPopup(
            `<div style="font-family:sans-serif;font-size:12px;">
              <strong>Stop ${stop.stop_order}: ${stop.stop_name}</strong><br/>
              ${stop.scheduled_time ? `Scheduled: ${stop.scheduled_time}<br/>` : ""}
              <span style="color:#64748b">${bus.bus_number}</span>
            </div>`
          )
          .addTo(group);
      }

      if (bus.live_location) {
        const loc = bus.live_location;
        boundsPoints.push([loc.lat, loc.lng]);
        const isLive = bus.trip_status === "ON_ROUTE";

        // Draw projected route line from last confirmed bus location to Amrita Sai College
        if (isLive) {
          L.polyline([[loc.lat, loc.lng], DEFAULT_CAMPUS_CENTER], {
            color: bus.id === selectedBusId || visibleBuses.length === 1 ? "#0284c7" : "#64748b",
            weight: bus.id === selectedBusId || visibleBuses.length === 1 ? 4 : 2,
            opacity: 0.72,
            dashArray: "6 6",
          }).addTo(group);
        }

        const signal = getBusSignalHealth({
          updatedAt: loc.updated_at,
          lat: loc.lat,
          lng: loc.lng,
          speedKmh: loc.speed_kmh,
          busNumber: bus.bus_number,
          busCode: bus.bus_code,
          routeName: bus.route_name,
          stops: bus.stops,
          nowMs: nowTick,
        });

        const capacity = bus.capacity ?? 50;
        const boarded = bus.boarded_count ?? 0;
        const isFull = boarded >= capacity;

        // Green = Live (<30s), Amber = Passing Dead Zone (30s–10m), Slate = >10m
        const badgeBg = !isLive
          ? "#334155"
          : signal.tier === "DEAD_ZONE"
            ? "#d97706"
            : signal.tier === "STALE"
              ? "#475569"
              : isFull
                ? "#dc2626"
                : "#059669";

        const statusPill = !isLive
          ? "IDLE"
          : signal.tier === "LIVE"
            ? "LIVE"
            : signal.tier === "DEAD_ZONE"
              ? "DEAD ZONE"
              : "WEAK";

        const busIcon = L.divIcon({
          className: "",
          html: `<div style="display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:9999px;background:${badgeBg};color:#fff;border:2.5px solid #fff;font-size:12px;font-weight:800;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,0.42);transform:translate(-50%,-50%);">
            <span style="display:inline-flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.2);border-radius:9999px;padding:3px;">${BUS_SVG}</span>
            <span>${bus.bus_number}</span>
            <span style="background:rgba(0,0,0,0.28);padding:1px 6px;border-radius:9999px;font-size:10px;">${boarded}/${capacity}</span>
            <span style="background:rgba(255,255,255,0.22);padding:1px 5px;border-radius:9999px;font-size:9px;letter-spacing:0.04em;">${statusPill}</span>
          </div>`,
          iconSize: [0, 0],
        });

        const marker = L.marker([loc.lat, loc.lng], { icon: busIcon, zIndexOffset: 600 })
          .bindPopup(
            `<div style="font-family:sans-serif;font-size:12px;min-width:210px;">
              <strong style="font-size:13px;">${bus.bus_number} — ${bus.route_name}</strong><br/>
              <span style="display:inline-block;margin:4px 0;padding:2px 7px;border-radius:9999px;font-size:10px;font-weight:700;background:${
                signal.tier === "LIVE"
                  ? "#dcfce7;color:#166534"
                  : signal.tier === "DEAD_ZONE"
                    ? "#fef3c7;color:#92400e"
                    : "#f1f5f9;color:#334155"
              };">${signal.badgeText}</span><br/>
              ${
                signal.tier !== "LIVE"
                  ? `<span style="color:#92400e;font-weight:600;">${signal.detailMessage}</span><br/>`
                  : ""
              }
              Students Onboard: <strong>${boarded} / ${capacity}</strong><br/>
              Speed: <strong>${Math.round(loc.speed_kmh)} km/h</strong><br/>
              ${bus.driver_phone ? `Driver: ${bus.driver_phone}<br/>` : ""}
              Last Ping: ${signal.lastSeenTime || new Date(loc.updated_at).toLocaleTimeString()}
            </div>`
          )
          .addTo(group);

        marker.on("click", () => {
          onSelectBusRef.current?.(bus.id);
        });
      }
    }

    if (studentLocation) {
      boundsPoints.push([studentLocation.lat, studentLocation.lng]);
      const studentIcon = L.divIcon({
        className: "",
        html: `<div style="width:16px;height:16px;border-radius:9999px;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 4px rgba(37,99,235,0.28);transform:translate(-50%,-50%);"></div>`,
        iconSize: [0, 0],
      });
      L.marker([studentLocation.lat, studentLocation.lng], {
        icon: studentIcon,
        zIndexOffset: 500,
      })
        .bindPopup("<strong>Your Current Location</strong>")
        .addTo(group);
    }

    if (boundsPoints.length > 0 && !hasFittedRef.current) {
      if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 13);
      } else {
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [42, 42], maxZoom: 15 });
      }
      hasFittedRef.current = true;
    }
  }, [buses, focusSelected, nowTick, previewOrigin, selectedBusId, studentLocation]);

  useEffect(() => {
    hasFittedRef.current = false;
  }, [
    selectedBusId,
    focusSelected,
    previewOrigin?.lat,
    previewOrigin?.lng,
    previewOrigin?.label,
  ]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 z-0`}
    />
  );
}
