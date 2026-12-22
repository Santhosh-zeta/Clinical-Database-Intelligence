'use client';

import { useMemo } from 'react';
import { MapPinOff } from 'lucide-react';
import { STATUS_META, statusOf, type Ambulance } from './shared';

const W = 800;
const H = 380;
const PAD = 48;
const KM_PER_DEG_LAT = 111.32;

type Point = { id: string; x: number; y: number; vehicle: Ambulance };

/**
 * A self-contained schematic map: vehicles are projected (equirectangular, cos-latitude corrected)
 * into the SVG, with the hospital at the fleet's centroid. No tiles, no API keys.
 */
export function FleetMap({ vehicles, selected, onSelect }: { vehicles: Ambulance[]; selected: string | null; onSelect: (id: string | null) => void }) {
  const layout = useMemo(() => project(vehicles), [vehicles]);

  if (!layout) {
    return (
      <div className="flex h-72 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border text-sm text-muted-foreground">
        <MapPinOff className="size-5" />
        No vehicles are reporting a GPS position yet.
      </div>
    );
  }

  const { points, hospital, kmPerPx } = layout;
  const scaleKm = niceDistance(kmPerPx * 140);
  const scalePx = scaleKm / kmPerPx;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none rounded-lg" role="img" aria-label="Map of ambulance positions relative to the hospital">
      <defs>
        <pattern id="fleet-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="var(--border)" strokeWidth="1" />
        </pattern>
        <radialGradient id="fleet-glow">
          <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.16" />
          <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width={W} height={H} fill="var(--muted)" />
      <rect width={W} height={H} fill="url(#fleet-grid)" opacity="0.7" />
      <circle cx={hospital.x} cy={hospital.y} r={180} fill="url(#fleet-glow)" />
      {[1, 2, 3].map((k) => (
        <circle key={k} cx={hospital.x} cy={hospital.y} r={scalePx * k} fill="none" stroke="var(--border)" strokeDasharray="4 6" strokeWidth="1.2" />
      ))}

      {/* Inbound routes */}
      {points
        .filter((p) => statusOf(p.vehicle) === 'en_route')
        .map((p) => (
          <line key={`route-${p.id}`} x1={p.x} y1={p.y} x2={hospital.x} y2={hospital.y} stroke="var(--danger)" strokeWidth="1.5" strokeDasharray="6 5" opacity="0.6" />
        ))}

      {/* Hospital */}
      <g transform={`translate(${hospital.x} ${hospital.y})`}>
        <rect x={-14} y={-14} width={28} height={28} rx={7} fill="var(--primary)" stroke="var(--card)" strokeWidth="3" />
        <path d="M -6 0 H 6 M 0 -6 V 6" stroke="var(--primary-foreground)" strokeWidth="3" strokeLinecap="round" />
        <text y={30} textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--foreground)">
          Hospital
        </text>
      </g>

      {/* Vehicles */}
      {points.map((p) => {
        const status = STATUS_META[statusOf(p.vehicle)];
        const active = selected === p.id;
        return (
          <g
            key={p.id}
            transform={`translate(${p.x} ${p.y})`}
            className="cursor-pointer outline-none"
            onClick={() => onSelect(active ? null : p.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(active ? null : p.id);
              }
            }}
            tabIndex={0}
            role="button"
            aria-label={`${p.vehicle.call_sign}, ${status.label}`}
            aria-pressed={active}
          >
            <title>{`${p.vehicle.call_sign} · ${status.label}${p.vehicle.eta_minutes != null ? ` · ETA ${p.vehicle.eta_minutes} min` : ''}`}</title>
            {active && <circle r={17} fill={status.color} opacity="0.2" />}
            {statusOf(p.vehicle) === 'en_route' && (
              <circle r={9} fill="none" stroke={status.color} strokeWidth="2" opacity="0.6">
                <animate attributeName="r" from="9" to="20" dur="1.6s" repeatCount="indefinite" />
                <animate attributeName="opacity" from="0.6" to="0" dur="1.6s" repeatCount="indefinite" />
              </circle>
            )}
            <circle r={active ? 9 : 7.5} fill={status.color} stroke="var(--card)" strokeWidth="2.5" />
            <g transform="translate(0 -16)">
              <rect
                x={-(p.vehicle.call_sign.length * 3.6 + 7)}
                y={-9}
                width={p.vehicle.call_sign.length * 7.2 + 14}
                height={17}
                rx={5}
                fill="var(--card)"
                stroke={active ? status.color : 'var(--border)'}
              />
              <text textAnchor="middle" y={3.5} fontSize="10.5" fontWeight="600" fill="var(--foreground)" className="font-mono">
                {p.vehicle.call_sign}
              </text>
            </g>
          </g>
        );
      })}

      {/* Scale bar */}
      <g transform={`translate(${PAD - 24} ${H - 22})`}>
        <path d={`M 0 -5 V 0 H ${scalePx} V -5`} fill="none" stroke="var(--muted-foreground)" strokeWidth="1.5" />
        <text x={scalePx + 8} y={0} fontSize="10.5" fill="var(--muted-foreground)">
          {scaleKm < 1 ? `${Math.round(scaleKm * 1000)} m` : `${scaleKm} km`}
        </text>
      </g>
      <g transform={`translate(${W - 28} 30)`} fill="var(--muted-foreground)">
        <path d="M 0 -12 L 5 4 L 0 1 L -5 4 Z" />
        <text y={18} textAnchor="middle" fontSize="10" fontWeight="600">
          N
        </text>
      </g>
    </svg>
  );
}

function project(vehicles: Ambulance[]) {
  const located = vehicles.filter((v) => v.lat != null && v.lng != null).map((v) => ({ v, lat: Number(v.lat), lng: Number(v.lng) }));
  if (!located.length) return null;

  const hLat = located.reduce((s, p) => s + p.lat, 0) / located.length;
  const hLng = located.reduce((s, p) => s + p.lng, 0) / located.length;
  const k = Math.cos((hLat * Math.PI) / 180);

  // Work in local kilometres around the hospital.
  const local = located.map((p) => ({ v: p.v, x: (p.lng - hLng) * k * KM_PER_DEG_LAT, y: (hLat - p.lat) * KM_PER_DEG_LAT }));
  const extentX = Math.max(1, ...local.map((p) => Math.abs(p.x)));
  const extentY = Math.max(1, ...local.map((p) => Math.abs(p.y)));
  const pxPerKm = Math.min((W / 2 - PAD) / extentX, (H / 2 - PAD) / extentY);

  const points: Point[] = local.map((p) => ({ id: p.v.id, vehicle: p.v, x: W / 2 + p.x * pxPerKm, y: H / 2 + p.y * pxPerKm }));
  return { points, hospital: { x: W / 2, y: H / 2 }, kmPerPx: 1 / pxPerKm };
}

function niceDistance(km: number) {
  const steps = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100];
  return steps.find((s) => s >= km) ?? Math.ceil(km / 100) * 100;
}
