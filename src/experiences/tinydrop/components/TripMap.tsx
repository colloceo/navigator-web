import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { LocateFixed } from 'lucide-react';
import type { TdStop, TdTrip } from '../api';

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

function stopIcon(stop: TdStop, current: boolean) {
  if (stop.stop_type === 'school') {
    return L.divIcon({
      className: '',
      html: `<div style="width:34px;height:34px;border-radius:8px;background:#0B6B47;border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font:800 14px Archivo,system-ui;box-shadow:0 2px 6px rgba(0,0,0,.35)">S</div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });
  }
  const done = stop.status === 'completed' || stop.status === 'skipped';
  const size = current ? 40 : 28;
  const bg = done ? '#0B6B47' : current ? '#F5B800' : '#ffffff';
  const fg = done ? '#fff' : '#000';
  const label = done ? '&#10003;' : String(stop.sequence);
  return L.divIcon({
    className: '',
    html: `<div style="width:${size}px;height:${size}px;border-radius:999px;background:${bg};border:${current ? 3 : 2}px solid #000;display:flex;align-items:center;justify-content:center;color:${fg};font:800 ${current ? 16 : 13}px Archivo,system-ui;box-shadow:0 2px 6px rgba(0,0,0,.35)">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

const busIcon = L.divIcon({
  className: '',
  html: `<svg width="44" height="32" viewBox="0 0 28 20" style="filter:drop-shadow(0 3px 5px rgba(0,0,0,.4))"><rect x="0.75" y="0.75" width="26.5" height="14.5" rx="3" fill="#F5B800" stroke="#000" stroke-width="1.5"/><rect x="3" y="3" width="22" height="5" rx="1" fill="#000"/><rect x="0.75" y="10" width="26.5" height="2.5" fill="#000"/><circle cx="7" cy="17" r="2.6" fill="#000"/><circle cx="21" cy="17" r="2.6" fill="#000"/></svg>`,
  iconSize: [44, 32],
  iconAnchor: [22, 16],
});

/** The trip on a map: road-snapped route, numbered stops (done in green, current in yellow), school, and the bus. */
export function TripMap({ trip, position, className = '' }: { trip: TdTrip; position: { lat: number; lng: number } | null; className?: string }) {
  const node = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<L.LayerGroup | null>(null);
  const bus = useRef<L.Marker | null>(null);
  const fitted = useRef(false);
  const overview = useRef<[number, number][]>([]);
  const touched = useRef(false);

  const route = useMemo(() => (trip.route_geometry?.coordinates ?? []).map(([lng, lat]) => [lat, lng] as [number, number]), [trip.route_geometry]);
  const current = trip.stops.find((s) => s.is_current);

  useEffect(() => {
    if (!node.current || map.current) return;
    const m = L.map(node.current, { zoomControl: false, attributionControl: true }).setView([-1.2921, 36.8219], 13);
    L.tileLayer(TILES, { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(m);
    layers.current = L.layerGroup().addTo(m);
    map.current = m;
    // Once the driver pans the map, stop re-framing it for them.
    m.on('dragstart', () => {
      touched.current = true;
    });
    // The container settles after styles load and the sheet layout changes: keep the trip framed.
    const observer = new ResizeObserver(() => {
      m.invalidateSize();
      if (!touched.current && overview.current.length > 1) m.fitBounds(L.latLngBounds(overview.current), { padding: [28, 28], maxZoom: 16 });
    });
    observer.observe(node.current);
    return () => {
      observer.disconnect();
      m.remove();
      map.current = null;
      bus.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    const group = layers.current;
    if (!m || !group) return;
    group.clearLayers();
    if (route.length > 1) {
      L.polyline(route, { color: '#000', weight: 8, opacity: 0.85, lineCap: 'round', lineJoin: 'round' }).addTo(group);
      L.polyline(route, { color: '#F5B800', weight: 4, lineCap: 'round', lineJoin: 'round' }).addTo(group);
    }
    trip.stops.forEach((s) => {
      if (s.lat == null || s.lng == null) return;
      L.marker([s.lat, s.lng], { icon: stopIcon(s, s.uuid === current?.uuid), zIndexOffset: s.uuid === current?.uuid ? 400 : 100, keyboard: false }).addTo(group);
    });
    if (!fitted.current) {
      const pts: [number, number][] = [...route, ...trip.stops.filter((s) => s.lat != null).map((s) => [s.lat!, s.lng!] as [number, number])];
      overview.current = pts;
      if (pts.length > 1) {
        fitted.current = true;
        // Wait for the container's final size, or the fit is computed for a zero-height map.
        requestAnimationFrame(() => {
          if (map.current !== m) return; // left the screen before the frame
          m.invalidateSize();
          m.fitBounds(L.latLngBounds(pts), { padding: [28, 28], maxZoom: 16 });
        });
      }
    }
  }, [route, trip.stops, current?.uuid]);

  useEffect(() => {
    const m = map.current;
    if (!m || !position) return;
    if (bus.current) bus.current.setLatLng([position.lat, position.lng]);
    else bus.current = L.marker([position.lat, position.lng], { icon: busIcon, zIndexOffset: 800, keyboard: false }).addTo(m);
  }, [position?.lat, position?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const follow = () => {
    const m = map.current;
    if (!m) return;
    const pts: [number, number][] = [];
    if (position) pts.push([position.lat, position.lng]);
    if (current?.lat != null) pts.push([current.lat, current.lng!]);
    if (pts.length === 2) m.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 17 });
    else if (pts.length === 1) m.setView(pts[0], 16);
  };

  return (
    // `isolate` keeps Leaflet's own z-indexes (400+) below sheets and banners.
    <div className={`relative isolate ${className}`}>
      <div ref={node} className="h-full w-full" role="region" aria-label="Map of the trip" />
      <button type="button" onClick={follow} aria-label="Show the bus and the next stop" className="absolute bottom-3 right-3 z-[400] flex h-12 w-12 items-center justify-center rounded-xl border border-black bg-accent text-black shadow-lg">
        <LocateFixed className="h-6 w-6" />
      </button>
    </div>
  );
}
