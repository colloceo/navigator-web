export const MAP_DARK_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#0B1220' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#54617A' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0B1220' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#1B2536' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#141C2B' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#0B1220' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#1C2740' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#08101C' }] },
];

export const MAP_LIGHT_STYLE: google.maps.MapTypeStyle[] = [];
