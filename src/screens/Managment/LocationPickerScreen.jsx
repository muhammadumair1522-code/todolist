import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';

import { useTheme } from '../../context/ThemeContext';
import { useLocation } from '../../context/LocationContext';
import {
  DEFAULT_GEOFENCE_RADIUS_METERS,
  GEOFENCE_RADIUS_OPTIONS,
  formatCoordinates,
} from '../../services/location';
import { getPickerDraft, setPickedLocation } from '../../services/locationPicker';
import { Button, Spinner } from '../../components/ui';

const FALLBACK_CENTER = { latitude: 33.6844, longitude: 73.0479 };

/**
 * True only for a real coordinate pair.
 *
 * The explicit null checks are the important part. A draft for a brand new
 * task carries latitude: null, and Number(null) is 0 - so a plain
 * isFinite(Number(x)) test would accept it and hand the map 0,0, which is
 * the middle of the ocean. That was the blank blue map.
 */
const isPoint = point =>
  point !== null &&
  point !== undefined &&
  point.latitude !== null &&
  point.latitude !== undefined &&
  point.longitude !== null &&
  point.longitude !== undefined &&
  Number.isFinite(Number(point.latitude)) &&
  Number.isFinite(Number(point.longitude));

/**
 * A point we are willing to call "a place the user chose". Same as isPoint,
 * except that 0,0 is rejected - it is real ocean, and it is also what the
 * buggy build wrote into the database when someone tapped USE THIS PLACE on
 * that blank screen. Treating it as unset means such a task now opens on
 * somewhere sensible instead of on the water again.
 */
const isPlace = point =>
  isPoint(point) &&
  !(Number(point.latitude) === 0 && Number(point.longitude) === 0);

/**
 * Full-screen map for choosing the place a task is tied to.
 *
 * The pin stays fixed at the centre and the user drags the map underneath it,
 * which is easier to aim than grabbing a small marker and works with no GPS.
 *
 * WEB PORT NOTE: the RN screen shipped a 250-line HTML document into a
 * WebView, loaded Leaflet from three fallback CDNs, and talked to it over
 * `postMessage` / `injectJavaScript`. On the web Leaflet is a direct import,
 * so the WebView, the CDN fallback chain, the message protocol and the
 * "check the phone has internet" fatal state all disappear. The interaction,
 * the radius options, the 0,0 guards and the hand-off through
 * services/locationPicker are identical.
 */
const LocationPickerScreen = ({ navigation, route }) => {
  const { isDark } = useTheme();
  const { position, refresh } = useLocation();

  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const circleRef = useRef(null);
  const userMarkerRef = useRef(null);

  const draftRef = useRef(route?.params?.draft || getPickerDraft() || null);
  const draft = draftRef.current;

  const start = isPlace(draft)
    ? draft
    : isPlace(position)
      ? position
      : FALLBACK_CENTER;

  const startLatitude = Number(start.latitude);
  const startLongitude = Number(start.longitude);

  const autoLocateRef = useRef(!isPlace(draft) && !isPlace(position));
  const autoLocateDoneRef = useRef(false);

  const draggedRef = useRef(false);
  const locatedRef = useRef(false);

  const [radius, setRadius] = useState(
    draft?.geofenceRadiusMeters || DEFAULT_GEOFENCE_RADIUS_METERS,
  );

  const [center, setCenter] = useState({
    latitude: startLatitude,
    longitude: startLongitude,
  });

  const [mapReady, setMapReady] = useState(false);
  const [tileWarning, setTileWarning] = useState(false);

  /* ---------------- Map bootstrap ---------------- */
  useEffect(() => {
    if (!containerRef.current || mapRef.current) {
      return undefined;
    }

    const initialRadius =
      draft?.geofenceRadiusMeters || DEFAULT_GEOFENCE_RADIUS_METERS;

    const zoom = initialRadius <= 100 ? 17 : initialRadius <= 220 ? 16 : 15;

    const map = L.map(containerRef.current, {
      zoomControl: true,
      attributionControl: true,
      fadeAnimation: true,
    }).setView([startLatitude, startLongitude], zoom);

    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    });

    let tileErrors = 0;

    tiles.on('load', () => setTileWarning(false));

    tiles.on('tileerror', () => {
      tileErrors += 1;

      if (tileErrors === 4) {
        setTileWarning(true);
      }
    });

    tiles.addTo(map);

    const circle = L.circle(map.getCenter(), {
      radius: initialRadius,
      color: '#0EA5E9',
      weight: 2,
      fillColor: '#0EA5E9',
      fillOpacity: 0.15,
    }).addTo(map);

    map.on('move', () => circle.setLatLng(map.getCenter()));

    map.on('dragstart', () => {
      draggedRef.current = true;
    });

    map.on('moveend', () => {
      const point = map.getCenter();
      setCenter({ latitude: point.lat, longitude: point.lng });
    });

    mapRef.current = map;
    circleRef.current = circle;

    // The container is laid out before the map exists, so force a resize
    // pass once the browser has painted it.
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(containerRef.current);

    requestAnimationFrame(() => {
      map.invalidateSize();
      setMapReady(true);
    });

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      circleRef.current = null;
      userMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------- Auto locate on first open ---------------- */
  useEffect(() => {
    if (!autoLocateRef.current || autoLocateDoneRef.current) {
      return;
    }

    autoLocateDoneRef.current = true;

    refresh().catch(() => {});
  }, [refresh]);

  /* ---------------- Follow the GPS fix ---------------- */
  useEffect(() => {
    const map = mapRef.current;

    if (!isPlace(position) || !mapReady || !map) {
      return;
    }

    const latLng = [Number(position.latitude), Number(position.longitude)];

    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng(latLng);
    } else {
      userMarkerRef.current = L.circleMarker(latLng, {
        radius: 7,
        color: '#ffffff',
        weight: 2,
        fillColor: '#22C55E',
        fillOpacity: 1,
      }).addTo(map);
    }

    if (!autoLocateRef.current || locatedRef.current || draggedRef.current) {
      return;
    }

    locatedRef.current = true;

    setCenter({
      latitude: Number(position.latitude),
      longitude: Number(position.longitude),
    });

    map.setView(latLng, map.getZoom(), { animate: true });
  }, [position, mapReady]);

  const handleRadius = useCallback(nextRadius => {
    setRadius(nextRadius);
    circleRef.current?.setRadius(nextRadius);
  }, []);

  const handleRecenter = useCallback(async () => {
    const map = mapRef.current;

    if (isPlace(position)) {
      setCenter({
        latitude: Number(position.latitude),
        longitude: Number(position.longitude),
      });

      map?.setView(
        [Number(position.latitude), Number(position.longitude)],
        map.getZoom(),
        { animate: true },
      );

      return;
    }

    const fix = await refresh().catch(() => null);

    if (isPlace(fix)) {
      setCenter({
        latitude: Number(fix.latitude),
        longitude: Number(fix.longitude),
      });

      map?.setView(
        [Number(fix.latitude), Number(fix.longitude)],
        map.getZoom(),
        { animate: true },
      );

      return;
    }

    Alert.alert(
      'No GPS fix yet',
      'Your browser has not found your position yet. Drag the map to the place you want instead.',
    );
  }, [position, refresh]);

  const handleConfirm = useCallback(() => {
    if (!isPoint(center)) {
      return;
    }

    setPickedLocation({
      latitude: Number(center.latitude),
      longitude: Number(center.longitude),
      accuracy: isPlace(position) ? position.accuracy : null,
      geofenceRadiusMeters: radius,
      geofenceEnabled: true,
      source: 'map',
    });

    navigation.goBack();
  }, [center, navigation, position, radius]);

  const canConfirm = mapReady && isPoint(center);

  return (
    <div className="flex h-[100dvh] flex-col bg-slate-50 dark:bg-app-bg-dark">
      {/* ---------------- Header ---------------- */}
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-3 dark:border-white/5 dark:bg-app-card-dark sm:px-5">
        <button
          type="button"
          onClick={() => navigation.goBack()}
          aria-label="Go back"
          className="grid h-9 w-9 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
        >
          <Icon name="arrow-back" size={24} />
        </button>

        <h1 className="text-[15px] font-bold text-slate-900 dark:text-slate-50">
          Pick the place
        </h1>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* ---------------- Map ---------------- */}
        <div className="relative min-h-[45vh] flex-1">
          <div
            ref={containerRef}
            className={`absolute inset-0 ${isDark ? 'leaflet-dark' : ''}`}
          />

          {/* The pin the user is positioning. Fixed at the centre with its
              tip on the middle point, so the map pans underneath it. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 -translate-y-full drop-shadow-lg"
          >
            <svg width="38" height="50" viewBox="0 0 24 32">
              <path
                d="M12 0C5.4 0 0 5.4 0 12c0 8.4 12 20 12 20s12-11.6 12-20c0-6.6-5.4-12-12-12z"
                fill="#0EA5E9"
              />
              <circle cx="12" cy="12" r="4.5" fill="#ffffff" />
            </svg>
          </div>

          {!mapReady ? (
            <div className="pointer-events-none absolute inset-0 z-[600] grid place-items-center bg-slate-100/80 dark:bg-slate-900/60">
              <div className="flex flex-col items-center gap-2 text-accent">
                <Spinner size={22} />
                <p className="text-[12.5px] font-medium muted">Loading map...</p>
              </div>
            </div>
          ) : null}

          {tileWarning ? (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 z-[500] flex items-center justify-center gap-1.5 rounded-lg bg-white/90 px-3 py-1.5 text-[11.5px] font-medium text-slate-600 shadow dark:bg-slate-900/90 dark:text-slate-300">
              <Icon name="cloud-offline-outline" size={14} />
              Map tiles are not loading - check your internet connection
            </div>
          ) : null}

          <button
            type="button"
            onClick={handleRecenter}
            aria-label="Centre on my location"
            title="Centre on my location"
            className="absolute right-3 top-3 z-[500] grid h-11 w-11 place-items-center rounded-full bg-white text-accent shadow-lg transition hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700"
          >
            <Icon name="navigate" size={20} />
          </button>
        </div>

        {/* ---------------- Controls ---------------- */}
        <aside className="shrink-0 border-t border-slate-200 bg-white p-4 dark:border-white/5 dark:bg-app-card-dark sm:p-5 lg:w-[360px] lg:overflow-y-auto lg:border-l lg:border-t-0">
          <p className="text-[13px] muted">
            Drag the map so the pin sits on the place you want.
          </p>

          <p className="mt-2 font-mono text-[14px] font-semibold text-slate-900 dark:text-slate-50">
            {isPoint(center)
              ? formatCoordinates(center.latitude, center.longitude)
              : 'Locating you...'}
          </p>

          <fieldset className="mt-4">
            <legend className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Alert radius
            </legend>

            <div className="flex flex-wrap gap-2">
              {GEOFENCE_RADIUS_OPTIONS.map(option => {
                const selected = option === radius;

                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => handleRadius(option)}
                    aria-pressed={selected}
                    className={`rounded-full border px-4 py-1.5 text-[12.5px] font-semibold transition ${
                      selected
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-slate-300 text-slate-500 hover:border-accent dark:border-white/10 dark:text-slate-400'
                    }`}
                  >
                    {option} m
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-5 flex gap-3">
            <Button
              variant="secondary"
              onClick={() => navigation.goBack()}
              className="flex-1 py-3 uppercase tracking-wide"
            >
              Cancel
            </Button>

            <Button
              onClick={handleConfirm}
              disabled={!canConfirm}
              className="flex-1 py-3 uppercase tracking-wide"
            >
              Use This Place
            </Button>
          </div>

          <p className="mt-4 text-center text-[11px] text-slate-400">
            Map data &copy; OpenStreetMap contributors
          </p>
        </aside>
      </div>
    </div>
  );
};

export default LocationPickerScreen;
