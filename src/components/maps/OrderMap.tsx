import React, { useEffect, useMemo } from 'react';
import { APIProvider, Map, Marker, useMap } from '@vis.gl/react-google-maps';
import { config } from '../../utils/config';
import { useAppearance } from '../../contexts/AppearanceContext';
import { MAP_DARK_STYLE, MAP_LIGHT_STYLE } from '../../theme/mapStyle';
import { decodePolyline } from '../../utils/polyline';

type LatLng = { lat: number; lng: number };

type OrderMapProps = {
  /** Every stop in order: pickup, waypoints, dropoff. */
  stops: LatLng[];
  driver?: LatLng | null;
  encodedPolyline?: string | null;
  heightClass?: string;
};

function RouteOverlay({ points, isDark }: { points: LatLng[]; isDark: boolean }) {
  const map = useMap();

  useEffect(() => {
    if (!map || points.length < 2 || typeof google === 'undefined') return;

    const casing = new google.maps.Polyline({
      path: points,
      geodesic: true,
      strokeColor: isDark ? '#080B12' : '#FFFFFF',
      strokeOpacity: 0.9,
      strokeWeight: 7,
      map,
    });

    const line = new google.maps.Polyline({
      path: points,
      geodesic: true,
      strokeColor: isDark ? '#00E5FF' : '#0092A8',
      strokeOpacity: 1,
      strokeWeight: 4,
      map,
    });

    const bounds = new google.maps.LatLngBounds();
    points.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, 48);

    return () => {
      casing.setMap(null);
      line.setMap(null);
    };
  }, [map, points, isDark]);

  return null;
}

export const OrderMap: React.FC<OrderMapProps> = ({
  stops,
  driver,
  encodedPolyline,
  heightClass = 'h-72 lg:h-full min-h-[320px]',
}) => {
  const { isDark } = useAppearance();
  const apiKey = config('GOOGLE_MAPS_API_KEY', '') as string;

  const polylinePoints = useMemo(() => {
    if (!encodedPolyline) return [];
    try {
      return decodePolyline(encodedPolyline);
    } catch {
      return [];
    }
  }, [encodedPolyline]);

  const allPoints = useMemo(() => {
    const pts: LatLng[] = [...polylinePoints];
    // Without a road geometry, join the stops with straight lines so the order of stops is still clear.
    if (!pts.length) pts.push(...stops);
    if (driver) pts.push(driver);
    return pts;
  }, [polylinePoints, stops, driver]);

  const defaultCenter: LatLng = stops[0] ?? driver ?? { lat: -1.286389, lng: 36.817223 };

  if (!apiKey) {
    return (
      <div className={`w-full ${heightClass} flex items-center justify-center bg-card px-6 text-center text-sm text-muted`}>
        Map unavailable: no Google Maps key is set for this site.
      </div>
    );
  }

  return (
    <div className={`w-full ${heightClass} overflow-hidden`}>
      <APIProvider apiKey={apiKey}>
        <Map
          key={isDark ? 'dark' : 'light'}
          defaultCenter={defaultCenter}
          defaultZoom={12}
          styles={isDark ? MAP_DARK_STYLE : MAP_LIGHT_STYLE}
          disableDefaultUI={true}
          zoomControl={true}
          gestureHandling="greedy"
          className="w-full h-full"
        >
          {allPoints.length >= 2 && <RouteOverlay points={allPoints} isDark={isDark} />}
          {stops.map((stop, i) => (
            <Marker key={i} position={stop} title={i === 0 ? 'Pickup' : i === stops.length - 1 ? 'Drop-off' : `Stop ${i + 1}`} label={String(i + 1)} />
          ))}
          {driver && <Marker position={driver} title="You" label="★" />}
        </Map>
      </APIProvider>
    </div>
  );
};
