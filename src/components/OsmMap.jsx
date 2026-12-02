import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

/**
 * OpenStreetMap / Leaflet map.
 *
 * WEB PORT NOTE
 * -------------
 * The RN app had no native map component; it rendered `services/osmMap.js`
 * (a 255-line HTML string containing a Leaflet page) inside a react-native
 * WebView. On the web that indirection disappears - Leaflet runs natively -
 * so this component replaces both the WebView and the HTML generator, while
 * keeping the same visuals: an OSM tile layer, a pin, and an optional
 * translucent geofence circle.
 *
 * Props
 *   latitude, longitude  - centre + marker position
 *   radius               - geofence radius in metres (draws a circle)
 *   accuracyRadius       - GPS accuracy halo in metres
 *   zoom                 - initial zoom
 *   draggable            - let the user drag the pin (the picker screen)
 *   onChange({lat,lng})  - fired when the pin moves or the map is clicked
 *   showUser             - draw a second dot at the user's live position
 *   userLatitude/Longitude
 *
 * Tiles are fetched from tile.openstreetmap.org, so the map needs an internet
 * connection. In an offline/sandboxed preview the controls still work but the
 * tiles render as a flat grey background.
 */

// Leaflet's default marker icons are resolved by URL relative to the CSS,
// which breaks under bundlers. Build the pin as a DivIcon instead so there is
// no asset resolution at all.
const pinIcon = (color = '#0EA5E9') =>
  L.divIcon({
    className: '',
    iconSize: [28, 40],
    iconAnchor: [14, 38],
    popupAnchor: [0, -34],
    html: `
      <svg width="28" height="40" viewBox="0 0 28 40" xmlns="http://www.w3.org/2000/svg">
        <path d="M14 0C6.3 0 0 6.3 0 14c0 10 14 26 14 26s14-16 14-26C28 6.3 21.7 0 14 0z"
              fill="${color}" stroke="#ffffff" stroke-width="2"/>
        <circle cx="14" cy="14" r="5" fill="#ffffff"/>
      </svg>`,
  });

const userIcon = L.divIcon({
  className: '',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
  html: `
    <span style="display:block;width:18px;height:18px;border-radius:9999px;
                 background:#2563EB;border:3px solid #ffffff;
                 box-shadow:0 0 0 1px rgba(0,0,0,.25);"></span>`,
});

export default function OsmMap({
  latitude,
  longitude,
  radius = null,
  accuracyRadius = null,
  zoom = 16,
  draggable = false,
  onChange,
  showUser = false,
  userLatitude = null,
  userLongitude = null,
  className = '',
  style,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const accuracyRef = useRef(null);
  const userRef = useRef(null);
  const onChangeRef = useRef(onChange);

  onChangeRef.current = onChange;

  const hasPosition =
    Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude));

  /* ---- create the map once ---- */
  useEffect(() => {
    if (mapRef.current || !containerRef.current) return undefined;

    const start = hasPosition
      ? [Number(latitude), Number(longitude)]
      : [33.6844, 73.0479]; // Islamabad - a sane default before the first fix

    const map = L.map(containerRef.current, {
      center: start,
      zoom,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const marker = L.marker(start, {
      icon: pinIcon(),
      draggable,
      keyboard: true,
      title: 'Task location',
    }).addTo(map);

    if (draggable) {
      marker.on('dragend', () => {
        const { lat, lng } = marker.getLatLng();
        onChangeRef.current?.({ latitude: lat, longitude: lng });
      });

      map.on('click', event => {
        marker.setLatLng(event.latlng);
        onChangeRef.current?.({
          latitude: event.latlng.lat,
          longitude: event.latlng.lng,
        });
      });
    }

    mapRef.current = map;
    markerRef.current = marker;

    // The container is often sized by flexbox after mount; nudge Leaflet.
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(containerRef.current);

    setTimeout(() => map.invalidateSize(), 60);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
      accuracyRef.current = null;
      userRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---- follow position changes ---- */
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;

    if (!map || !marker || !hasPosition) return;

    const next = [Number(latitude), Number(longitude)];

    marker.setLatLng(next);
    map.setView(next, map.getZoom() || zoom, { animate: true });
  }, [latitude, longitude, hasPosition, zoom]);

  /* ---- geofence circle ---- */
  useEffect(() => {
    const map = mapRef.current;

    if (!map || !hasPosition) return;

    const center = [Number(latitude), Number(longitude)];

    if (radius && Number(radius) > 0) {
      if (circleRef.current) {
        circleRef.current.setLatLng(center).setRadius(Number(radius));
      } else {
        circleRef.current = L.circle(center, {
          radius: Number(radius),
          color: '#0EA5E9',
          weight: 2,
          fillColor: '#0EA5E9',
          fillOpacity: 0.15,
        }).addTo(map);
      }
    } else if (circleRef.current) {
      circleRef.current.remove();
      circleRef.current = null;
    }
  }, [radius, latitude, longitude, hasPosition]);

  /* ---- accuracy halo ---- */
  useEffect(() => {
    const map = mapRef.current;

    if (!map || !hasPosition) return;

    const center = [Number(latitude), Number(longitude)];

    if (accuracyRadius && Number(accuracyRadius) > 0) {
      if (accuracyRef.current) {
        accuracyRef.current.setLatLng(center).setRadius(Number(accuracyRadius));
      } else {
        accuracyRef.current = L.circle(center, {
          radius: Number(accuracyRadius),
          color: '#2563EB',
          weight: 1,
          opacity: 0.4,
          fillColor: '#2563EB',
          fillOpacity: 0.08,
        }).addTo(map);
      }
    } else if (accuracyRef.current) {
      accuracyRef.current.remove();
      accuracyRef.current = null;
    }
  }, [accuracyRadius, latitude, longitude, hasPosition]);

  /* ---- the user's own live dot ---- */
  useEffect(() => {
    const map = mapRef.current;

    if (!map) return;

    const canShow =
      showUser &&
      Number.isFinite(Number(userLatitude)) &&
      Number.isFinite(Number(userLongitude));

    if (canShow) {
      const point = [Number(userLatitude), Number(userLongitude)];

      if (userRef.current) userRef.current.setLatLng(point);
      else
        userRef.current = L.marker(point, {
          icon: userIcon,
          interactive: false,
          zIndexOffset: -100,
        }).addTo(map);
    } else if (userRef.current) {
      userRef.current.remove();
      userRef.current = null;
    }
  }, [showUser, userLatitude, userLongitude]);

  return (
    <div
      ref={containerRef}
      className={`h-full w-full ${className}`}
      style={style}
      role="application"
      aria-label="Map"
    />
  );
}
