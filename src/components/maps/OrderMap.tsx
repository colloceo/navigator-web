import { useEffect, useMemo, useRef } from 'react';
import { APIProvider, ControlPosition, Map, MapControl, Marker, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { Maximize2 } from 'lucide-react';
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
  /** Road geometry, when known. Otherwise stops are joined with straight lines. */
  path?: LatLng[] | null;
  /** Shown over the map when none of the stops has a location. */
  emptyNote?: string;
  encodedPolyline?: string | null;
  /** The map re-fits only when this changes, so it doesn't jump on every GPS fix. */
  fitKey?: string;
  heightClass?: string;
};

function Overlay({ points, fitPoints, fitKey, isDark }: { points: LatLng[]; fitPoints: LatLng[]; fitKey: string; isDark: boolean }) {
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
    fit(map, fitPoints);
  }, [map, fitKey, fitPoints]);

  return null;
}

function fit(map: google.maps.Map, pts: LatLng[]) {
  if (pts.length === 1) {
    map.setCenter(pts[0]);
    map.setZoom(15);
    return;
  }
  const bounds = new google.maps.LatLngBounds();
  pts.forEach((p) => bounds.extend(p));
  map.fitBounds(bounds, 56);
}

/** `google.maps` exists before the core library (SymbolPath) loads, so wait for it. */
function DriverMarker({ position, isDark }: { position: LatLng; isDark: boolean }) {
  const core = useMapsLibrary('core');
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

function FitButton({ points }: { points: LatLng[] }) {
  const map = useMap();
  if (!points.length) return null;
  // Styled like Google's zoom buttons, which it sits above.
  return (
    <MapControl position={ControlPosition.RIGHT_BOTTOM}>
      <button
        type="button"
        onClick={() => map && fit(map, points)}
        aria-label="Show the whole route"
        title="Show the whole route"
        className="mx-2.5 mb-2 flex h-10 w-10 items-center justify-center rounded-sm bg-white text-[#666] shadow-[0_1px_4px_-1px_rgba(0,0,0,0.3)] hover:text-[#333]"
      >
        <Maximize2 className="h-4 w-4" />
      </button>
    </MapControl>
  );
}

export function OrderMap({ stops, currentStop = 0, driver, path, encodedPolyline, fitKey, heightClass = 'h-72', emptyNote }: Props) {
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
  const key = fitKey ?? stops.map((s) => `${s.lat},${s.lng}`).join('|');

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
          zoomControl
          gestureHandling="greedy"
          className="h-full w-full"
        >
          <Overlay points={line} fitPoints={fitPoints} fitKey={key} isDark={isDark} />
          {stops.map((stop, i) => (
            <Marker
              key={i}
              position={stop}
              title={i === 0 ? 'Pickup' : i === stops.length - 1 ? 'Drop-off' : `Stop ${i + 1}`}
              label={{ text: String(i + 1), color: '#ffffff', fontWeight: '700' }}
              opacity={i < currentStop ? 0.45 : 1}
            />
          ))}
          {driver && <DriverMarker position={driver} isDark={isDark} />}
          <FitButton points={fitPoints} />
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
