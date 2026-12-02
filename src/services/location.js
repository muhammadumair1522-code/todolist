/**
 * The ONLY file that talks to the geolocation provider.
 *
 * Everything else in the app uses the helpers below, so swapping the
 * underlying source (or mocking it in tests) means changing this file alone.
 *
 * WEB PORT NOTE
 * -------------
 * @react-native-community/geolocation is a near-copy of the W3C Geolocation
 * API, so this file ports almost 1:1: `navigator.geolocation` provides
 * getCurrentPosition / watchPosition / clearWatch with the same callback
 * signature, the same `coords` shape and the same error codes (1 = denied,
 * 2 = unavailable, 3 = timeout).
 *
 * The two genuine differences:
 *   - Permissions: Android's PermissionsAndroid is replaced by the Permissions
 *     API (`navigator.permissions.query({ name: 'geolocation' })`). Browsers
 *     cannot prompt on demand without a position request, so
 *     requestLocationPermission() triggers a real one-shot fix to surface the
 *     prompt, exactly as the RN version prompted.
 *   - `openAppSettings()` cannot exist on the web - a page may not open browser
 *     settings - so it shows guidance instead (see the Alert call site).
 *
 * Geolocation requires a secure context: it works on https:// and on
 * http://localhost, but NOT on a plain http:// LAN address.
 */

export const DEFAULT_GEOFENCE_RADIUS_METERS = 200;

export const GEOFENCE_RADIUS_OPTIONS = [100, 200, 500];

export const GOOD_ACCURACY_METERS = 100;

export const ARRIVAL_HYSTERESIS_METERS = 50;

const WATCH_MAXIMUM_AGE_MS = 15000;
const WATCH_TIMEOUT_MS = 30000;

export const UPLOAD_MIN_DISTANCE_METERS = 100;
export const UPLOAD_MIN_INTERVAL_MS = 2 * 60 * 1000;

export const PERMISSION_GRANTED = 'granted';
export const PERMISSION_DENIED = 'denied';
export const PERMISSION_BLOCKED = 'blocked';

/** Is the Geolocation API usable at all here? */
export const isGeolocationSupported = () =>
  typeof navigator !== 'undefined' && 'geolocation' in navigator;

/**
 * Geolocation only works in a secure context. Surfaced so the settings screen
 * can explain why tracking is unavailable over plain http on a LAN IP.
 */
export const isSecureContext = () =>
  typeof window !== 'undefined' &&
  (window.isSecureContext ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1');

/** Check permission WITHOUT prompting. */
export const hasLocationPermission = async () => {
  if (!isGeolocationSupported()) {
    return false;
  }

  try {
    if (!navigator.permissions?.query) {
      // Safari < 16 has no Permissions API for geolocation. Assume we may ask.
      return false;
    }

    const status = await navigator.permissions.query({ name: 'geolocation' });

    return status.state === 'granted';
  } catch {
    return false;
  }
};

/** Prompt for permission. Returns granted | denied | blocked. */
export const requestLocationPermission = async () => {
  if (!isGeolocationSupported()) {
    return PERMISSION_BLOCKED;
  }

  if (await hasLocationPermission()) {
    return PERMISSION_GRANTED;
  }

  // If the user has already permanently refused, the state is 'denied' and the
  // browser will not re-prompt - that is the web equivalent of NEVER_ASK_AGAIN.
  try {
    const status = await navigator.permissions?.query({ name: 'geolocation' });

    if (status?.state === 'denied') {
      return PERMISSION_BLOCKED;
    }
  } catch {
    /* no Permissions API - fall through and just ask */
  }

  // The only way to raise the browser prompt is to actually request a fix.
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(
      () => resolve(PERMISSION_GRANTED),
      error => {
        if (error?.code === 1) {
          resolve(PERMISSION_BLOCKED);
        } else {
          resolve(PERMISSION_DENIED);
        }
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 120000 },
    );
  });
};

/**
 * RN opened the OS app-settings page here. A web page cannot do that, so we
 * return the guidance text and let the caller display it.
 */
export const openAppSettings = () => {
  return (
    'Location is blocked for this site.\n\n' +
    'Click the padlock (or the location icon) in your browser\u2019s address ' +
    'bar, set Location to "Allow", then reload the page.'
  );
};

export const LOCATION_BLOCKED_HELP = openAppSettings();

const toLocationError = rawError => {
  const code = rawError?.code;

  let message = 'Could not read your location.';

  if (code === 1) {
    message = 'Location permission was denied.';
  } else if (code === 2) {
    message = 'Location is unavailable. Is GPS turned on?';
  } else if (code === 3) {
    message =
      'No GPS fix yet. Step outside or near a window and try again - ' +
      'or place the pin on the map instead.';
  }

  const error = new Error(message);
  error.code = code;

  return error;
};

const normalizePosition = raw => ({
  latitude: Number(raw?.coords?.latitude),
  longitude: Number(raw?.coords?.longitude),
  accuracy: Number(raw?.coords?.accuracy ?? 0),
  timestamp: Number(raw?.timestamp ?? Date.now()),
  mocked: raw?.mocked === true,
});

/** One-shot position fix. */
export const getCurrentPosition = ({
  highAccuracy = true,
  timeout = 15000,
  maximumAge = 0,
} = {}) =>
  new Promise((resolve, reject) => {
    if (!isGeolocationSupported()) {
      reject(new Error('This browser does not support location services.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      raw => {
        const position = normalizePosition(raw);

        if (
          !Number.isFinite(position.latitude) ||
          !Number.isFinite(position.longitude)
        ) {
          reject(new Error('Received an invalid location fix.'));
          return;
        }

        resolve(position);
      },
      raw => reject(toLocationError(raw)),
      {
        enableHighAccuracy: highAccuracy,
        timeout,
        maximumAge,
      },
    );
  });

/**
 * The position getter the UI should use.
 *
 * Asking for a fresh, high-accuracy fix on a cold start indoors can take a
 * minute or more - which is what produced "Timed out while waiting for a GPS
 * fix". This gets a usable answer fast and upgrades it if it can:
 *
 *   1. a quick network/cached fix (near-instant, may be coarse)
 *   2. a real GPS fix (accurate, slower) - attempted while we already have
 *      something to show, and kept only if it is better
 *
 * onProvisional(fix) fires as soon as step 1 succeeds, so the UI can show a
 * position straight away rather than waiting.
 */
export const getReliablePosition = async ({ onProvisional } = {}) => {
  let best = null;

  try {
    const quick = await getCurrentPosition({
      highAccuracy: false,
      timeout: 8000,
      maximumAge: 120000,
    });

    best = quick;

    if (onProvisional) {
      onProvisional(quick);
    }

    if (quick.accuracy > 0 && quick.accuracy <= GOOD_ACCURACY_METERS) {
      return quick;
    }
  } catch {
    /* keep going - the accurate attempt below may still succeed */
  }

  try {
    const accurate = await getCurrentPosition({
      highAccuracy: true,
      timeout: 25000,
      maximumAge: 30000,
    });

    if (!best || accurate.accuracy <= best.accuracy) {
      best = accurate;
    }
  } catch (accurateFailure) {
    if (!best) {
      throw accurateFailure;
    }
  }

  return best;
};

/** Is a fix good enough to use without asking for more? */
export const isGoodFix = fix =>
  Boolean(fix) && fix.accuracy > 0 && fix.accuracy <= GOOD_ACCURACY_METERS;

/** Is a live position recent enough to reuse instead of re-requesting? */
export const isFreshFix = (fix, maxAgeMs = 60000) =>
  Boolean(fix) && Boolean(fix.timestamp) && Date.now() - fix.timestamp < maxAgeMs;

/**
 * Continuous updates while the page is open.
 * Returns a watch id to pass to clearPositionWatch().
 *
 * RN's `interval` / `fastestInterval` / `distanceFilter` options are Android
 * specific and have no web equivalent; the browser decides its own cadence,
 * so we only pass the standard options.
 */
export const watchPosition = (onPosition, onError) => {
  if (!isGeolocationSupported()) {
    onError?.(new Error('This browser does not support location services.'));
    return null;
  }

  return navigator.geolocation.watchPosition(
    raw => {
      const position = normalizePosition(raw);

      if (
        Number.isFinite(position.latitude) &&
        Number.isFinite(position.longitude)
      ) {
        onPosition(position);
      }
    },
    raw => {
      if (onError) {
        onError(toLocationError(raw));
      }
    },
    {
      enableHighAccuracy: true,
      maximumAge: WATCH_MAXIMUM_AGE_MS,
      timeout: WATCH_TIMEOUT_MS,
    },
  );
};

export const clearPositionWatch = watchId => {
  if (watchId !== null && watchId !== undefined) {
    navigator.geolocation.clearWatch(watchId);
  }
};

const EARTH_RADIUS_METERS = 6371000;
const toRadians = degrees => (degrees * Math.PI) / 180;

/** Great-circle distance between two points, in metres. */
export const haversineMeters = (lat1, lon1, lat2, lon2) => {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(a)));
};

/** Read latitude/longitude off a task, whichever casing the API used. */
export const taskCoordinates = task => {
  if (!task) {
    return null;
  }

  const latitude = Number(task.latitude ?? task.Latitude);
  const longitude = Number(task.longitude ?? task.Longitude);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  return { latitude, longitude };
};

/** Distance from a position to a task's saved place, or null if it has none. */
export const distanceToTask = (position, task) => {
  const target = taskCoordinates(task);

  if (!position || !target) {
    return null;
  }

  return haversineMeters(
    position.latitude,
    position.longitude,
    target.latitude,
    target.longitude,
  );
};

export const taskRadiusMeters = task =>
  Number(task?.geofenceRadiusMeters ?? task?.GeofenceRadiusMeters) ||
  DEFAULT_GEOFENCE_RADIUS_METERS;

/** "48 m" / "1.2 km" - for alerts and the settings screen. */
export const formatDistance = meters => {
  if (meters === null || meters === undefined || !Number.isFinite(meters)) {
    return '';
  }

  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }

  return `${(meters / 1000).toFixed(1)} km`;
};

export const formatCoordinates = (latitude, longitude) => {
  if (!Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude))) {
    return '';
  }

  return `${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}`;
};
