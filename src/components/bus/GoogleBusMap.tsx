"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Bus, ExternalLink, Layers, MapPin, Navigation } from "lucide-react";
import {
  buildCollegeDirectionsUrl,
  calculateDistanceKm,
  COLLEGE_CAMPUS,
  getBusOriginForCode,
  parseBusCodeFromLabel,
} from "@/lib/utils/geo";
import type { BusWithRelations } from "@/types/database";

const DEFAULT_CAMPUS_CENTER = {
  lat: COLLEGE_CAMPUS.lat,
  lng: COLLEGE_CAMPUS.lng,
};

export interface PreviewRouteOrigin {
  label: string;
  lat: number;
  lng: number;
  busNumber?: string;
}

interface GoogleBusMapProps {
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

// Lightweight typings for Google Maps JS API loaded dynamically
interface GMapsLatLng {
  lat: () => number;
  lng: () => number;
}

interface GMapsLatLngLiteral {
  lat: number;
  lng: number;
}

interface GMapsMapMouseEvent {
  latLng?: GMapsLatLng | null;
}

interface GMapsMap {
  setCenter: (center: GMapsLatLngLiteral) => void;
  setZoom: (zoom: number) => void;
  fitBounds: (bounds: GMapsLatLngBounds, padding?: number) => void;
  addListener: (
    eventName: string,
    handler: (event: GMapsMapMouseEvent) => void
  ) => void;
}

interface GMapsLatLngBounds {
  extend: (point: GMapsLatLngLiteral) => void;
}

interface GMapsPolyline {
  setMap: (map: GMapsMap | null) => void;
}

interface GMapsInfoWindow {
  setContent: (html: string) => void;
  setPosition: (pos: GMapsLatLngLiteral) => void;
  open: (opts: { map: GMapsMap }) => void;
  close: () => void;
}

interface GMapsProjection {
  fromLatLngToDivPixel: (latLng: GMapsLatLng) => { x: number; y: number } | null;
}

interface GMapsOverlayViewInstance {
  setMap: (map: GMapsMap | null) => void;
  getPanes: () => { overlayMouseTarget: HTMLElement } | null;
  getProjection: () => GMapsProjection | null;
  onAdd?(): void;
  draw?(): void;
  onRemove?(): void;
}

interface GMapsOverlayViewCtor {
  new (): GMapsOverlayViewInstance;
  prototype: GMapsOverlayViewInstance;
}

interface GMapsNamespace {
  Map: new (
    container: HTMLElement,
    opts: {
      center: GMapsLatLngLiteral;
      zoom: number;
      mapTypeControl?: boolean;
      streetViewControl?: boolean;
      fullscreenControl?: boolean;
      gestureHandling?: string;
    }
  ) => GMapsMap;
  LatLng: new (lat: number, lng: number) => GMapsLatLng;
  LatLngBounds: new () => GMapsLatLngBounds;
  Polyline: new (opts: {
    path: GMapsLatLngLiteral[];
    geodesic?: boolean;
    strokeColor: string;
    strokeOpacity: number;
    strokeWeight: number;
    icons?: Array<{
      icon: { path: string; strokeOpacity: number; scale: number };
      offset: string;
      repeat: string;
    }>;
    map?: GMapsMap;
  }) => GMapsPolyline;
  InfoWindow: new () => GMapsInfoWindow;
  OverlayView: GMapsOverlayViewCtor;
  event: {
    clearInstanceListeners: (instance: unknown) => void;
  };
}

declare global {
  interface Window {
    google?: {
      maps?: GMapsNamespace;
    };
  }
}

let googleMapsLoadPromise: Promise<GMapsNamespace | null> | null = null;

function loadGoogleMapsSdk(apiKey: string): Promise<GMapsNamespace | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (googleMapsLoadPromise) return googleMapsLoadPromise;

  googleMapsLoadPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-smartbus-gmaps="true"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(window.google?.maps ?? null), {
        once: true,
      });
      existing.addEventListener("error", () => resolve(null), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&v=weekly`;
    script.async = true;
    script.defer = true;
    script.dataset.smartbusGmaps = "true";
    script.onload = () => resolve(window.google?.maps ?? null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });

  return googleMapsLoadPromise;
}

function createHtmlMarkerOverlay(
  gmaps: GMapsNamespace,
  map: GMapsMap,
  position: GMapsLatLngLiteral,
  html: string,
  zIndex: number,
  onClick?: () => void
): GMapsOverlayViewInstance {
  class HtmlMarker extends gmaps.OverlayView {
    private div: HTMLDivElement | null = null;

    override onAdd() {
      const div = document.createElement("div");
      div.style.position = "absolute";
      div.style.zIndex = String(zIndex);
      div.style.cursor = onClick ? "pointer" : "default";
      div.innerHTML = html;
      if (onClick) {
        div.addEventListener("click", (ev) => {
          ev.stopPropagation();
          onClick();
        });
      }
      this.div = div;
      const panes = this.getPanes();
      panes?.overlayMouseTarget.appendChild(div);
    }

    override draw() {
      if (!this.div) return;
      const proj = this.getProjection();
      if (!proj) return;
      const pt = proj.fromLatLngToDivPixel(new gmaps.LatLng(position.lat, position.lng));
      if (!pt) return;
      this.div.style.left = `${pt.x}px`;
      this.div.style.top = `${pt.y}px`;
    }

    override onRemove() {
      if (this.div?.parentNode) {
        this.div.parentNode.removeChild(this.div);
      }
      this.div = null;
    }
  }

  const overlay = new HtmlMarker();
  overlay.setMap(map);
  return overlay;
}

export function GoogleBusMap({
  buses,
  selectedBusId,
  studentLocation,
  previewOrigin,
  focusSelected = true,
  heightClass = "h-[380px] sm:h-[460px]",
  onSelectBus,
  onMapClick,
}: GoogleBusMapProps) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? "";

  if (apiKey) {
    return (
      <GoogleMapsSdkCanvas
        apiKey={apiKey}
        buses={buses}
        selectedBusId={selectedBusId}
        studentLocation={studentLocation}
        previewOrigin={previewOrigin}
        focusSelected={focusSelected}
        heightClass={heightClass}
        onSelectBus={onSelectBus}
        onMapClick={onMapClick}
      />
    );
  }

  return (
    <GoogleMapsEmbedCanvas
      buses={buses}
      selectedBusId={selectedBusId}
      previewOrigin={previewOrigin}
      focusSelected={focusSelected}
      heightClass={heightClass}
      onSelectBus={onSelectBus}
    />
  );
}

function GoogleMapsSdkCanvas({
  apiKey,
  buses,
  selectedBusId,
  studentLocation,
  previewOrigin,
  focusSelected = true,
  heightClass = "h-[380px] sm:h-[460px]",
  onSelectBus,
  onMapClick,
}: GoogleBusMapProps & { apiKey: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<GMapsMap | null>(null);
  const gmapsRef = useRef<GMapsNamespace | null>(null);
  const overlaysRef = useRef<GMapsOverlayViewInstance[]>([]);
  const polylinesRef = useRef<GMapsPolyline[]>([]);
  const infoWindowRef = useRef<GMapsInfoWindow | null>(null);
  const hasFittedRef = useRef(false);
  const lastLiveSigRef = useRef("");
  const onMapClickRef = useRef(onMapClick);
  const onSelectBusRef = useRef(onSelectBus);
  const [sdkReady, setSdkReady] = useState(false);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
    onSelectBusRef.current = onSelectBus;
  }, [onMapClick, onSelectBus]);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!containerRef.current || mapRef.current) return;
      const gmaps = await loadGoogleMapsSdk(apiKey);
      if (!active || !containerRef.current || !gmaps) return;

      gmapsRef.current = gmaps;
      const map = new gmaps.Map(containerRef.current, {
        center: DEFAULT_CAMPUS_CENTER,
        zoom: 12,
        mapTypeControl: true,
        streetViewControl: false,
        fullscreenControl: true,
        gestureHandling: "greedy",
      });
      infoWindowRef.current = new gmaps.InfoWindow();
      map.addListener("click", (e: GMapsMapMouseEvent) => {
        if (onMapClickRef.current && e.latLng) {
          onMapClickRef.current(
            Number(e.latLng.lat().toFixed(6)),
            Number(e.latLng.lng().toFixed(6))
          );
        }
      });

      mapRef.current = map;
      setSdkReady(true);
    }
    void init();

    return () => {
      active = false;
      hasFittedRef.current = false;
      overlaysRef.current.forEach((o) => o.setMap(null));
      polylinesRef.current.forEach((p) => p.setMap(null));
      overlaysRef.current = [];
      polylinesRef.current = [];
      if (mapRef.current && gmapsRef.current) {
        gmapsRef.current.event.clearInstanceListeners(mapRef.current);
      }
      mapRef.current = null;
    };
  }, [apiKey]);

  useEffect(() => {
    const gmaps = gmapsRef.current;
    const map = mapRef.current;
    if (!sdkReady || !gmaps || !map) return;

    overlaysRef.current.forEach((o) => o.setMap(null));
    polylinesRef.current.forEach((p) => p.setMap(null));
    overlaysRef.current = [];
    polylinesRef.current = [];

    const openPopup = (pos: GMapsLatLngLiteral, html: string) => {
      if (!infoWindowRef.current) return;
      infoWindowRef.current.setContent(html);
      infoWindowRef.current.setPosition(pos);
      infoWindowRef.current.open({ map });
    };

    const boundsPoints: GMapsLatLngLiteral[] = [DEFAULT_CAMPUS_CENTER];

    // College Destination Pin
    overlaysRef.current.push(
      createHtmlMarkerOverlay(
        gmaps,
        map,
        DEFAULT_CAMPUS_CENTER,
        `<div style="display:inline-flex;align-items:center;gap:6px;padding:4px 11px 4px 5px;border-radius:9999px;background:#0b192c;color:#fff;border:2px solid #2dd4bf;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.38);transform:translate(-50%,-50%);">
          <img src="/amrita-sai-logo.webp" alt="Amrita Sai" style="width:20px;height:20px;border-radius:9999px;object-fit:cover;background:#fff;flex-shrink:0;" />
          <span>AMRITA SAI COLLEGE</span>
        </div>`,
        200,
        () =>
          openPopup(
            DEFAULT_CAMPUS_CENTER,
            `<div style="font-family:sans-serif;font-size:12px;max-width:240px;">
              <strong>${COLLEGE_CAMPUS.name}</strong><br/>
              ${COLLEGE_CAMPUS.place}<br/>
              <a href="${COLLEGE_CAMPUS.googleMapsUrl}" target="_blank" rel="noopener noreferrer" style="color:#0f766e;font-weight:700;text-decoration:underline;display:inline-block;margin-top:4px;">Open in Google Maps &rarr;</a>
            </div>`
          )
      )
    );

    if (previewOrigin) {
      const originPoint = { lat: previewOrigin.lat, lng: previewOrigin.lng };
      boundsPoints.push(originPoint);

      polylinesRef.current.push(
        new gmaps.Polyline({
          path: [originPoint, DEFAULT_CAMPUS_CENTER],
          geodesic: true,
          strokeColor: "#0f766e",
          strokeOpacity: 0,
          strokeWeight: 3.5,
          icons: [
            {
              icon: { path: "M 0,-1 0,1", strokeOpacity: 0.85, scale: 3 },
              offset: "0",
              repeat: "14px",
            },
          ],
          map,
        })
      );

      overlaysRef.current.push(
        createHtmlMarkerOverlay(
          gmaps,
          map,
          originPoint,
          `<div style="display:inline-flex;align-items:center;gap:6px;padding:4px 11px 4px 5px;border-radius:9999px;background:#0f766e;color:#fff;border:2px solid #fff;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.38);transform:translate(-50%,-50%);">
            <span style="display:inline-flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.22);border-radius:9999px;padding:3px;">${BUS_SVG}</span>
            <span>${previewOrigin.busNumber ? `${previewOrigin.busNumber} • ` : ""}${previewOrigin.label}</span>
          </div>`,
          450,
          () =>
            openPopup(
              originPoint,
              `<div style="font-family:sans-serif;font-size:12px;">
                <strong>${previewOrigin.busNumber ? `${previewOrigin.busNumber} — ` : ""}${previewOrigin.label}</strong><br/>
                Route to Amrita Sai College, Paritala<br/>
                <a href="${buildCollegeDirectionsUrl(previewOrigin.lat, previewOrigin.lng)}" target="_blank" rel="noopener noreferrer" style="color:#0f766e;font-weight:700;text-decoration:underline;display:inline-block;margin-top:4px;">Directions to College &rarr;</a>
              </div>`
            )
        )
      );
    }

    const visibleBuses =
      focusSelected && selectedBusId
        ? buses.filter((b) => b.id === selectedBusId)
        : buses;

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

      if (bus.start_lat && bus.start_lng) {
        const startPos = { lat: bus.start_lat, lng: bus.start_lng };
        boundsPoints.push(startPos);
        overlaysRef.current.push(
          createHtmlMarkerOverlay(
            gmaps,
            map,
            startPos,
            `<div style="padding:2px 7px;border-radius:9999px;background:#0f766e;color:#fff;border:2px solid #fff;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.3);transform:translate(-50%,-50%);">START</div>`,
            300
          )
        );
        if (bus.live_location) {
          polylinesRef.current.push(
            new gmaps.Polyline({
              path: [
                startPos,
                { lat: bus.live_location.lat, lng: bus.live_location.lng },
              ],
              strokeColor: "#0d9488",
              strokeOpacity: 0.85,
              strokeWeight: 3.5,
              map,
            })
          );
        }
      }

      if (sortedStops.length > 1) {
        polylinesRef.current.push(
          new gmaps.Polyline({
            path: sortedStops.map((s) => ({ lat: s.lat, lng: s.lng })),
            strokeColor: bus.id === selectedBusId ? "#0f766e" : "#64748b",
            strokeOpacity: 0.78,
            strokeWeight: bus.id === selectedBusId ? 4 : 2.5,
            map,
          })
        );
      }

      for (const stop of sortedStops) {
        const stopPos = { lat: stop.lat, lng: stop.lng };
        boundsPoints.push(stopPos);
        overlaysRef.current.push(
          createHtmlMarkerOverlay(
            gmaps,
            map,
            stopPos,
            `<div style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:#0f172a;color:#fff;border:2px solid #14b8a6;font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.35);transform:translate(-50%,-50%);">${stop.stop_order}</div>`,
            350,
            () =>
              openPopup(
                stopPos,
                `<div style="font-family:sans-serif;font-size:12px;">
                  <strong>Stop ${stop.stop_order}: ${stop.stop_name}</strong><br/>
                  ${stop.scheduled_time ? `Scheduled: ${stop.scheduled_time}<br/>` : ""}
                  <span style="color:#64748b">${bus.bus_number}</span>
                </div>`
              )
          )
        );
      }

      if (bus.live_location) {
        const loc = bus.live_location;
        const locPos = { lat: loc.lat, lng: loc.lng };
        boundsPoints.push(locPos);
        const isLive = bus.trip_status === "ON_ROUTE";

        if (isLive) {
          polylinesRef.current.push(
            new gmaps.Polyline({
              path: [locPos, DEFAULT_CAMPUS_CENTER],
              geodesic: true,
              strokeColor:
                bus.id === selectedBusId || visibleBuses.length === 1
                  ? "#0284c7"
                  : "#64748b",
              strokeOpacity: 0,
              strokeWeight:
                bus.id === selectedBusId || visibleBuses.length === 1 ? 4 : 2,
              icons: [
                {
                  icon: { path: "M 0,-1 0,1", strokeOpacity: 0.85, scale: 3 },
                  offset: "0",
                  repeat: "12px",
                },
              ],
              map,
            })
          );
        }

        const capacity = bus.capacity ?? 50;
        const boarded = bus.boarded_count ?? 0;
        const isFull = boarded >= capacity;
        const badgeBg = !isLive ? "#334155" : isFull ? "#dc2626" : "#0d9488";

        overlaysRef.current.push(
          createHtmlMarkerOverlay(
            gmaps,
            map,
            locPos,
            `<div style="display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:9999px;background:${badgeBg};color:#fff;border:2.5px solid #fff;font-size:12px;font-weight:800;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,0.42);transform:translate(-50%,-50%);">
              <span style="display:inline-flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.2);border-radius:9999px;padding:3px;">${BUS_SVG}</span>
              <span>${bus.bus_number}</span>
              <span style="background:rgba(0,0,0,0.28);padding:1px 6px;border-radius:9999px;font-size:10px;">${boarded}/${capacity}</span>
            </div>`,
            600,
            () => {
              onSelectBusRef.current?.(bus.id);
              openPopup(
                locPos,
                `<div style="font-family:sans-serif;font-size:12px;min-width:185px;">
                  <strong style="font-size:13px;">${bus.bus_number} — ${bus.route_name}</strong><br/>
                  Students Onboard: <strong>${boarded} / ${capacity}</strong><br/>
                  Status: <strong>${bus.trip_status.replace("_", " ")}</strong><br/>
                  Speed: <strong>${Math.round(loc.speed_kmh)} km/h</strong><br/>
                  ${bus.driver_phone ? `Driver: ${bus.driver_phone}<br/>` : ""}
                  Updated: ${new Date(loc.updated_at).toLocaleTimeString()}
                </div>`
              );
            }
          )
        );
      }
    }

    if (studentLocation) {
      boundsPoints.push(studentLocation);
      overlaysRef.current.push(
        createHtmlMarkerOverlay(
          gmaps,
          map,
          studentLocation,
          `<div style="width:16px;height:16px;border-radius:9999px;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 4px rgba(37,99,235,0.28);transform:translate(-50%,-50%);"></div>`,
          500,
          () => openPopup(studentLocation, "<strong>Your Current Location</strong>")
        )
      );
    }

    if (boundsPoints.length > 0 && !hasFittedRef.current) {
      if (boundsPoints.length === 1) {
        map.setCenter(boundsPoints[0]);
        map.setZoom(14);
      } else {
        const bounds = new gmaps.LatLngBounds();
        boundsPoints.forEach((pt) => bounds.extend(pt));
        map.fitBounds(bounds, 48);
      }
      hasFittedRef.current = true;
    }
  }, [buses, focusSelected, previewOrigin, sdkReady, selectedBusId, studentLocation]);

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

function GoogleMapsEmbedCanvas({
  buses,
  selectedBusId,
  previewOrigin,
  focusSelected = true,
  heightClass = "h-[380px] sm:h-[460px]",
  onSelectBus,
}: Omit<GoogleBusMapProps, "onMapClick" | "studentLocation">) {
  const [satellite, setSatellite] = useState(false);

  const selectedBus = useMemo(() => {
    if (selectedBusId) {
      return buses.find((b) => b.id === selectedBusId) ?? null;
    }
    return (
      buses.find((b) => b.trip_status === "ON_ROUTE" && b.live_location) ??
      buses.find((b) => Boolean(b.live_location)) ??
      buses[0] ??
      null
    );
  }, [buses, selectedBusId]);

  const activeOrigin = useMemo(() => {
    if (selectedBus?.live_location) {
      return {
        lat: Number(selectedBus.live_location.lat.toFixed(4)),
        lng: Number(selectedBus.live_location.lng.toFixed(4)),
        label: `${selectedBus.bus_number} Live GPS`,
        isLive: selectedBus.trip_status === "ON_ROUTE",
      };
    }
    if (previewOrigin) {
      return {
        lat: Number(previewOrigin.lat.toFixed(4)),
        lng: Number(previewOrigin.lng.toFixed(4)),
        label: previewOrigin.busNumber
          ? `${previewOrigin.busNumber} • ${previewOrigin.label}`
          : previewOrigin.label,
        isLive: false,
      };
    }
    if (selectedBus) {
      const sortedStops = [...(selectedBus.stops ?? [])].sort(
        (a, b) => a.stop_order - b.stop_order
      );
      if (sortedStops.length > 0) {
        return {
          lat: Number(sortedStops[0].lat.toFixed(4)),
          lng: Number(sortedStops[0].lng.toFixed(4)),
          label: `${selectedBus.bus_number} • ${sortedStops[0].stop_name}`,
          isLive: false,
        };
      }
      const code = parseBusCodeFromLabel(selectedBus.bus_number, selectedBus.bus_code);
      const rosterOrigin = getBusOriginForCode(code);
      if (rosterOrigin) {
        return {
          lat: rosterOrigin.lat,
          lng: rosterOrigin.lng,
          label: `${rosterOrigin.busNumber} • ${rosterOrigin.label}`,
          isLive: false,
        };
      }
    }
    return null;
  }, [previewOrigin, selectedBus]);

  const mapTypeParam = satellite ? "k" : "m";
  const collegeDestinationQuery = encodeURIComponent(
    `${COLLEGE_CAMPUS.name}, Bathinapadu, Paritala, Andhra Pradesh 521180`
  );

  const embedUrl = useMemo(() => {
    if (activeOrigin) {
      const distKm = calculateDistanceKm(
        activeOrigin.lat,
        activeOrigin.lng,
        COLLEGE_CAMPUS.lat,
        COLLEGE_CAMPUS.lng
      );
      if (distKm >= 0.08) {
        return `https://maps.google.com/maps?saddr=${activeOrigin.lat},${activeOrigin.lng}&daddr=${collegeDestinationQuery}&t=${mapTypeParam}&ie=UTF8&output=embed`;
      }
    }
    return `https://maps.google.com/maps?q=${collegeDestinationQuery}&t=${mapTypeParam}&z=16&ie=UTF8&output=embed`;
  }, [activeOrigin, collegeDestinationQuery, mapTypeParam]);

  const externalGoogleUrl = useMemo(
    () =>
      activeOrigin
        ? buildCollegeDirectionsUrl(activeOrigin.lat, activeOrigin.lng)
        : COLLEGE_CAMPUS.googleMapsUrl,
    [activeOrigin]
  );

  const liveBuses = useMemo(
    () => buses.filter((b) => b.trip_status === "ON_ROUTE" && Boolean(b.live_location)),
    [buses]
  );

  return (
    <div
      className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 bg-slate-100`}
    >
      <iframe
        title="SmartBus 360 Google Map"
        src={embedUrl}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        className="w-full h-full border-0"
      />

      {/* Top Overlay Badges */}
      <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2 z-10">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0b192c]/95 text-white border border-teal-400/70 px-2.5 py-1 text-[11px] font-bold shadow-md backdrop-blur-xs">
            <Image
              src="/amrita-sai-logo.webp"
              alt="Amrita Sai"
              width={18}
              height={18}
              className="rounded-full object-cover bg-white"
            />
            <span>AMRITA SAI COLLEGE</span>
          </div>

          {selectedBus && (
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold text-white shadow-md backdrop-blur-xs ${
                selectedBus.trip_status === "ON_ROUTE"
                  ? "bg-teal-600/95 border border-teal-200/70"
                  : "bg-slate-800/90 border border-slate-600"
              }`}
            >
              <Bus className="w-3.5 h-3.5" />
              <span>{selectedBus.bus_number}</span>
              <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[10px] font-mono">
                {selectedBus.boarded_count ?? 0}/{selectedBus.capacity ?? 50}
              </span>
              {selectedBus.live_location && (
                <span className="text-[10px] font-mono opacity-90">
                  {Math.round(selectedBus.live_location.speed_kmh)} km/h
                </span>
              )}
            </div>
          )}

          {!focusSelected && liveBuses.length > 1 && onSelectBus && (
            <div className="flex flex-wrap items-center gap-1">
              {liveBuses.slice(0, 4).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBus(b.id)}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold shadow cursor-pointer border ${
                    b.id === selectedBus?.id
                      ? "bg-[#df6130] text-white border-white"
                      : "bg-white/95 text-slate-800 border-slate-300 hover:bg-teal-50"
                  }`}
                >
                  {b.bus_number} ({b.boarded_count ?? 0}/{b.capacity ?? 50})
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSatellite((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full bg-white/95 hover:bg-white text-slate-800 border border-slate-300 px-2.5 py-1 text-[11px] font-bold shadow-md cursor-pointer"
          >
            <Layers className="w-3 h-3 text-teal-700" />
            {satellite ? "Street Map" : "Satellite"}
          </button>
          <a
            href={externalGoogleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-full bg-[#173f35]/95 hover:bg-[#173f35] text-white border border-teal-300/60 px-2.5 py-1 text-[11px] font-bold shadow-md"
          >
            {activeOrigin ? (
              <Navigation className="w-3 h-3 text-teal-300" />
            ) : (
              <MapPin className="w-3 h-3 text-teal-300" />
            )}
            <span>Google Maps</span>
            <ExternalLink className="w-2.5 h-2.5 opacity-80" />
          </a>
        </div>
      </div>
    </div>
  );
}
