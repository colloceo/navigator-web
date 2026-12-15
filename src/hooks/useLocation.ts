/** One position fix for a report, or null if the driver says no or it takes too long. Never blocks saving. */
export function currentPoint(timeoutMs = 6000): Promise<{ type: 'Point'; coordinates: [number, number] } | null> {
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ type: 'Point', coordinates: [pos.coords.longitude, pos.coords.latitude] }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 }
    );
  });
}
