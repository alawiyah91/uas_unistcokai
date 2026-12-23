"use client";

import { useEffect, useMemo } from "react";
import L from "leaflet";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";

import "leaflet/dist/leaflet.css";

import { PRIORITY_LABELS, type PriorityLevel } from "@/lib/constants";
import type { VisitRouteItem } from "@/lib/routing/types";
import { formatNumber } from "@/lib/utils";

const DEPOT_COLOR = "#0f172a";
const STOP_COLOR = "#2249eb";
const VISITED_COLOR = "#10b981";

function createDepotIcon() {
  return L.divIcon({
    className: "unistock-marker",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:11px;background:${DEPOT_COLOR};color:#ffd43b;font:800 13px/1 ui-sans-serif,system-ui,sans-serif;border:2px solid #ffffff;box-shadow:0 6px 16px rgba(15,23,42,.35);">D</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -18],
  });
}

function createStopIcon(order: number, visited: boolean) {
  const background = visited ? VISITED_COLOR : STOP_COLOR;
  return L.divIcon({
    className: "unistock-marker",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:${background};color:#ffffff;font:800 12px/1 ui-sans-serif,system-ui,sans-serif;border:2px solid #ffffff;box-shadow:0 6px 14px rgba(15,23,42,.3);">${order}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
  });
}

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 15);
      return;
    }
    map.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
  }, [map, points]);

  return null;
}

/** Peta Leaflet: depot, toko bernomor sesuai urutan kunjungan, dan polyline rute. */
export default function RouteMapCanvas({ route }: { route: VisitRouteItem }) {
  const depotPosition: [number, number] = [
    route.depot.latitude,
    route.depot.longitude,
  ];

  const forwardPositions = useMemo<[number, number][]>(
    () => [
      [route.depot.latitude, route.depot.longitude],
      ...route.stops.map(
        (stop) => [stop.latitude, stop.longitude] as [number, number],
      ),
    ],
    [route.depot.latitude, route.depot.longitude, route.stops],
  );

  // Leg kembali ke depot: toko terakhir -> depot (digambar putus-putus).
  const returnPositions = useMemo<[number, number][]>(() => {
    const lastStop = route.stops[route.stops.length - 1];
    return [
      lastStop
        ? [lastStop.latitude, lastStop.longitude]
        : [route.depot.latitude, route.depot.longitude],
      [route.depot.latitude, route.depot.longitude],
    ];
  }, [route.depot.latitude, route.depot.longitude, route.stops]);

  return (
    <MapContainer
      center={depotPosition}
      zoom={13}
      scrollWheelZoom={false}
      className="h-[440px] w-full sm:h-[520px]"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <FitBounds points={forwardPositions} />

      {/* Jalur utama depot -> toko 1 -> ... -> toko terakhir */}
      <Polyline
        positions={forwardPositions}
        pathOptions={{ color: STOP_COLOR, weight: 4, opacity: 0.85 }}
      />
      {/* Jalur kembali ke depot */}
      {route.stops.length > 1 ? (
        <Polyline
          positions={returnPositions}
          pathOptions={{
            color: STOP_COLOR,
            weight: 3,
            opacity: 0.45,
            dashArray: "6 8",
          }}
        />
      ) : null}

      <Marker position={depotPosition} icon={createDepotIcon()}>
        <Popup>
          <div className="min-w-44">
            <p className="text-[10px] font-bold tracking-wide text-brand-600 uppercase">
              Depot · awal &amp; akhir rute
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900">
              {route.depot.name}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {route.depot.address}
            </p>
          </div>
        </Popup>
      </Marker>

      {route.stops.map((stop) => (
        <Marker
          key={`${stop.id}-${stop.isVisited}`}
          position={[stop.latitude, stop.longitude]}
          icon={createStopIcon(stop.visitOrder, stop.isVisited)}
        >
          <Popup>
            <div className="min-w-48">
              <p className="font-mono text-[10px] text-slate-400">
                {stop.storeCode} · urutan ke-{stop.visitOrder}
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {stop.storeName}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {stop.address}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                <span className="rounded-full bg-brand-50 px-2 py-0.5 text-brand-700">
                  {formatNumber(stop.distanceFromPrevKm, 2)} km dari titik sebelumnya
                </span>
                {stop.storePriority ? (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                    {PRIORITY_LABELS[stop.storePriority as PriorityLevel] ??
                      stop.storePriority}
                  </span>
                ) : null}
                <span
                  className={
                    stop.isVisited
                      ? "rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700"
                      : "rounded-full bg-slate-100 px-2 py-0.5 text-slate-500"
                  }
                >
                  {stop.isVisited ? "Sudah dikunjungi" : "Belum dikunjungi"}
                </span>
              </div>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
