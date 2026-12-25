"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type { BusWithRelations } from "@/types/database";

const DEFAULT_CAMPUS_CENTER: [number, number] = [16.5882, 80.5256];

interface LeafletBusMapProps {
  buses: BusWithRelations[];
  selectedBusId?: string | null;
  studentLocation?: { lat: number; lng: number } | null;
  focusSelected?: boolean;
  heightClass?: string;
  onSelectBus?: (busId: string) => void;
  onMapClick?: (lat: number, lng: number) => void;
}

export function LeafletBusMap({
  buses,
  selectedBusId,
  studentLocation,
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
  const onMapClickRef = useRef(onMapClick);
  const onSelectBusRef = useRef(onSelectBus);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
    onSelectBusRef.current = onSelectBus;
  }, [onMapClick, onSelectBus]);

  // Initialize Leaflet map once on client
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

  // Re-render markers, polylines, stops & student pin whenever data changes
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!L || !map || !group) return;

    group.clearLayers();
    const boundsPoints: [number, number][] = [];

    const visibleBuses =
      focusSelected && selectedBusId
        ? buses.filter((b) => b.id === selectedBusId)
        : buses;

    for (const bus of visibleBuses) {
      const sortedStops = [...(bus.stops ?? [])].sort(
        (a, b) => a.stop_order - b.stop_order
      );

      if (sortedStops.length > 1) {
        const lineCoords = sortedStops.map((s) => [s.lat, s.lng] as [number, number]);
        L.polyline(lineCoords, {
          color: bus.id === selectedBusId ? "#0f766e" : "#64748b",
          weight: bus.id === selectedBusId ? 4 : 2.5,
          opacity: 0.78,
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
        const badgeBg = isLive ? "#0d9488" : "#334155";
        const pulseDot = isLive
          ? `<span style="width:8px;height:8px;border-radius:9999px;background:#bef264;display:inline-block;margin-right:4px;"></span>`
          : "";

        const busIcon = L.divIcon({
          className: "",
          html: `<div style="display:inline-flex;align-items:center;padding:5px 10px;border-radius:9999px;background:${badgeBg};color:#fff;border:2px solid #fff;font-size:12px;font-weight:800;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,0.35);transform:translate(-50%,-50%);">
            ${pulseDot}${bus.bus_number}
          </div>`,
          iconSize: [0, 0],
        });

        const marker = L.marker([loc.lat, loc.lng], { icon: busIcon, zIndexOffset: 500 })
          .bindPopup(
            `<div style="font-family:sans-serif;font-size:12px;min-width:170px;">
              <strong style="font-size:13px;">${bus.bus_number} — ${bus.route_name}</strong><br/>
              Status: <strong>${bus.trip_status.replace("_", " ")}</strong><br/>
              Speed: <strong>${Math.round(loc.speed_kmh)} km/h</strong><br/>
              Updated: ${new Date(loc.updated_at).toLocaleTimeString()}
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
        zIndexOffset: 400,
      })
        .bindPopup("<strong>Your Current Location</strong>")
        .addTo(group);
    }

    if (boundsPoints.length > 0 && !hasFittedRef.current) {
      if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 14);
      } else {
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [40, 40], maxZoom: 15 });
      }
      hasFittedRef.current = true;
    }
  }, [buses, focusSelected, selectedBusId, studentLocation]);

  // Re-fit bounds smoothly when switching selected bus
  useEffect(() => {
    hasFittedRef.current = false;
  }, [selectedBusId, focusSelected]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 z-0`}
    />
  );
}
