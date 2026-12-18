import { useEffect, useMemo, useRef } from 'react';
import { APIProvider, ControlPosition, Map, MapControl, Marker, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { useAppearance } from '../../contexts/AppearanceContext';
import { MAP_DARK_STYLE, MAP_LIGHT_STYLE } from '../../theme/mapStyle';
import { config } from '../../utils/config';
import { decodePolyline } from '../../utils/polyline';
import type { LatLng } from '../../utils/route';

type Props = {
  /** Every stop in order: pickup, waypoints, drop-off. */
  stops: LatLng[];
  /** Index of the stop the driver is heading to; earlier stops are drawn as done. */
  currentStop?: number;
  driver?: LatLng | null;
  /** Console-defined vehicle SVG/icon URL for the driver marker. */
  driverIcon?: string | null;
  /** Live compass heading (degrees) to rotate the vehicle icon. */
  driverHeading?: number | null;
  /** Road geometry, when known. Otherwise stops are joined with straight lines. */
  path?: LatLng[] | null;
  /** Shown over the map when none of the stops has a location. */
  emptyNote?: string;
  encodedPolyline?: string | null;
  /** The map re-fits only when this changes, so it doesn't jump on every GPS fix. */
  fitKey?: string;
  heightClass?: string;
  /** Pixels covered by something floating over the map's right side; fitting keeps the route clear of it. */
  coveredRight?: number;
};

function Overlay({ points, fitPoints, fitKey, isDark, coveredRight }: { points: LatLng[]; fitPoints: LatLng[]; fitKey: string; isDark: boolean; coveredRight: number }) {
  const map = useMap();
  const fitted = useRef<string | null>(null);

  useEffect(() => {
    if (!map || points.length < 2 || typeof google === 'undefined') return;
    const casing = new google.maps.Polyline({ path: points, strokeColor: isDark ? '#080B12' : '#FFFFFF', strokeOpacity: 0.9, strokeWeight: 8, map });
    const line = new google.maps.Polyline({ path: points, strokeColor: isDark ? '#00E5FF' : '#0092A8', strokeOpacity: 1, strokeWeight: 5, map });
    return () => {
      casing.setMap(null);
      line.setMap(null);
    };
  }, [map, points, isDark]);

  useEffect(() => {
    if (!map || fitted.current === fitKey || fitPoints.length === 0 || typeof google === 'undefined') return;
    fitted.current = fitKey;
    fit(map, fitPoints, coveredRight);
  }, [map, fitKey, fitPoints, coveredRight]);

  return null;
}

function fit(map: google.maps.Map, pts: LatLng[], coveredRight = 0) {
  if (pts.length === 1) {
    map.setCenter(pts[0]);
    map.setZoom(15);
    if (coveredRight) map.panBy(coveredRight / 2, 0);
    return;
  }
  const bounds = new google.maps.LatLngBounds();
  pts.forEach((p) => bounds.extend(p));
  map.fitBounds(bounds, { top: 56, bottom: 56, left: 56, right: 56 + coveredRight });
}

/** Rotatable HTML vehicle icon overlay on Google Maps (requires no mapId). */
function VehicleOverlayMarker({ position, iconUrl, heading }: { position: LatLng; iconUrl: string; heading: number }) {
  const map = useMap();
  const overlayRef = useRef<{
    overlay: google.maps.OverlayView;
    update: (pos: LatLng, icon: string, rot: number) => void;
  } | null>(null);

  useEffect(() => {
    if (!map || typeof google === 'undefined') return;
    let currentPos = position;
    let currentIcon = iconUrl;
    let currentRot = heading;
    let container: HTMLDivElement | null = null;
    let img: HTMLImageElement | null = null;

    class VehicleOverlay extends google.maps.OverlayView {
      onAdd() {
        container = document.createElement('div');
        container.title = 'You';
        container.style.position = 'absolute';
        container.style.width = '40px';
        container.style.height = '40px';
        container.style.borderRadius = '9999px';
        container.style.background = 'rgba(255,255,255,0.96)';
        container.style.border = '2.5px solid #0092A8';
        container.style.boxShadow = '0 3px 10px rgba(0,0,0,0.35)';
        container.style.display = 'flex';
        container.style.alignItems = 'center';
        container.style.justifyContent = 'center';
        container.style.transform = 'translate(-50%, -50%)';
        container.style.pointerEvents = 'none';
        container.style.zIndex = '999';

        img = document.createElement('img');
        img.src = currentIcon;
        img.alt = 'Vehicle';
        img.style.width = '28px';
        img.style.height = '28px';
        img.style.objectFit = 'contain';
        img.style.transform = `rotate(${currentRot}deg)`;
        img.style.transition = 'transform 0.25s ease';
        container.appendChild(img);

        const panes = this.getPanes();
        panes?.overlayMouseTarget.appendChild(container);
      }

      draw() {
        if (!container) return;
        const projection = this.getProjection();
        if (!projection) return;
        const pt = projection.fromLatLngToDivPixel(new google.maps.LatLng(currentPos.lat, currentPos.lng));
        if (pt) {
          container.style.left = `${pt.x}px`;
          container.style.top = `${pt.y}px`;
        }
        if (img) {
          if (img.src !== currentIcon) img.src = currentIcon;
          img.style.transform = `rotate(${currentRot}deg)`;
        }
      }

      onRemove() {
        if (container?.parentNode) {
          container.parentNode.removeChild(container);
        }
        container = null;
        img = null;
      }
    }

    const overlay = new VehicleOverlay();
    overlay.setMap(map);
    overlayRef.current = {
      overlay,
      update: (pos, icon, rot) => {
        currentPos = pos;
        currentIcon = icon;
        currentRot = rot;
        overlay.draw();
      },
    };

    return () => {
      overlay.setMap(null);
      overlayRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  useEffect(() => {
    overlayRef.current?.update(position, iconUrl, heading);
  }, [position.lat, position.lng, iconUrl, heading]);

  return null;
}

/** `google.maps` exists before the core library (SymbolPath) loads, so wait for it. */
function DriverMarker({ position, isDark, iconUrl, heading }: { position: LatLng; isDark: boolean; iconUrl?: string | null; heading?: number | null }) {
  const core = useMapsLibrary('core');
  if (iconUrl) {
    return <VehicleOverlayMarker position={position} iconUrl={iconUrl} heading={Number(heading) || 0} />;
  }
  if (!core) return null;
  return (
    <Marker
      position={position}
      title="You"
      zIndex={999}
      icon={{ path: core.SymbolPath.CIRCLE, scale: 8, fillColor: isDark ? '#00E5FF' : '#0092A8', fillOpacity: 1, strokeColor: '#ffffff', strokeWeight: 3 }}
    />
  );
}

const CONTROL_BTN = 'flex h-10 w-10 items-center justify-center text-ink2 transition-colors hover:bg-card hover:text-ink';

/** Themed controls in the bottom-right corner: fit-route, and zoom on desktop (phones pinch). */
function MapControls({ points, coveredRight }: { points: LatLng[]; coveredRight: number }) {
  const map = useMap();
  const zoomBy = (delta: number) => map && map.setZoom((map.getZoom() ?? 13) + delta);
  return (
    <MapControl position={ControlPosition.RIGHT_BOTTOM}>
      <div className="mb-3 mr-3 flex flex-col items-end gap-2">
        {points.length > 0 && (
          <button
            type="button"
            onClick={() => map && fit(map, points, coveredRight)}
            aria-label="Show the whole route"
            title="Show the whole route"
            className={`${CONTROL_BTN} rounded-xl border border-line bg-sheet shadow-md`}
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        )}
        <div className="hidden flex-col overflow-hidden rounded-xl border border-line bg-sheet shadow-md lg:flex">
          <button type="button" onClick={() => zoomBy(1)} aria-label="Zoom in" title="Zoom in" className={CONTROL_BTN}>
            <Plus className="h-4 w-4" />
          </button>
          <span className="mx-2 h-px bg-line" aria-hidden="true" />
          <button type="button" onClick={() => zoomBy(-1)} aria-label="Zoom out" title="Zoom out" className={CONTROL_BTN}>
            <Minus className="h-4 w-4" />
          </button>
        </div>
      </div>
    </MapControl>
  );
}

export function OrderMap({ stops, currentStop = 0, driver, driverIcon, driverHeading, path, encodedPolyline, fitKey, heightClass = 'h-72', emptyNote, coveredRight = 0 }: Props) {
  const { isDark } = useAppearance();
  const apiKey = config('GOOGLE_MAPS_API_KEY', '') as string;

  const line = useMemo(() => {
    if (path && path.length > 1) return path;
    // A server route is only meaningful when the stops have real locations. Stops saved without
    // coordinates (0,0) still get a "route" snapped to some far-away road, which drew a bogus line.
    if (encodedPolyline && stops.length >= 2) {
      try {
        return decodePolyline(encodedPolyline);
      } catch {
        /* fall through */
      }
    }
    return stops.length >= 2 ? stops : [];
  }, [path, encodedPolyline, stops]);

  const fitPoints = useMemo(() => [...stops, ...(driver ? [driver] : [])], [stops, driver]);
  const key = `${fitKey ?? stops.map((s) => `${s.lat},${s.lng}`).join('|')}:${coveredRight}`;

  if (!apiKey) {
    return (
      <div className={`w-full ${heightClass} flex items-center justify-center bg-card px-6 text-center text-sm text-muted`}>
        Map unavailable: no Google Maps key is set for this site.
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClass} overflow-hidden`}>
      <APIProvider apiKey={apiKey}>
        <Map
          key={isDark ? 'dark' : 'light'}
          defaultCenter={stops[0] ?? driver ?? { lat: -1.286389, lng: 36.817223 }}
          defaultZoom={13}
          styles={isDark ? MAP_DARK_STYLE : MAP_LIGHT_STYLE}
          disableDefaultUI
          gestureHandling="greedy"
          className="h-full w-full"
        >
          <Overlay points={line} fitPoints={fitPoints} fitKey={key} isDark={isDark} coveredRight={coveredRight} />
          {stops.map((stop, i) => (
            <Marker
              key={i}
              position={stop}
              title={i === 0 ? 'Pickup' : i === stops.length - 1 ? 'Drop-off' : `Stop ${i + 1}`}
              label={{ text: String(i + 1), color: '#ffffff', fontWeight: '700' }}
              opacity={i < currentStop ? 0.45 : 1}
            />
          ))}
          {driver && <DriverMarker position={driver} isDark={isDark} iconUrl={driverIcon} heading={driverHeading} />}
          <MapControls points={fitPoints} coveredRight={coveredRight} />
        </Map>
      </APIProvider>
      {stops.length === 0 && emptyNote && (
        <p className="pointer-events-none absolute inset-x-0 top-1/3 mx-auto w-fit max-w-[80%] rounded-lg bg-sheet/95 px-3 py-2 text-center text-xs text-ink2 shadow">
          {emptyNote}
        </p>
      )}
    </div>
  );
}
