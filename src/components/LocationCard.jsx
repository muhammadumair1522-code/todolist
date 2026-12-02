import { useCallback } from 'react';

import Icon from '../lib/Icon';
import { Alert } from '../lib/alert';

import { useTheme } from '../context/ThemeContext';
import { useCurrentLocation } from '../context/LocationContext';
import { setPickerDraft } from '../services/locationPicker';
import {
  DEFAULT_GEOFENCE_RADIUS_METERS,
  GEOFENCE_RADIUS_OPTIONS,
  PERMISSION_BLOCKED,
  formatCoordinates,
  openAppSettings,
} from '../services/location';
import OsmMap from './OsmMap';
import { Spinner } from './ui';

/**
 * "Reminder place" card, shared by the Add and Edit task screens.
 *
 * value:    { latitude, longitude, geofenceRadiusMeters, geofenceEnabled }
 * onChange: (patch) => void
 *
 * WEB PORT NOTE: the card now shows a small live Leaflet preview of the saved
 * place, which the RN version could not do without a WebView. Everything else
 * - capture, pick-on-map hand-off through services/locationPicker, radius
 * chips, remove - behaves exactly as before.
 */
const LocationCard = ({ value = {}, onChange, navigation }) => {
  useTheme();

  const { position, permission, capturing, capture, error } =
    useCurrentLocation();

  const latitude = value.latitude ?? null;
  const longitude = value.longitude ?? null;
  const hasPlace = latitude !== null && longitude !== null;

  const radius = value.geofenceRadiusMeters || DEFAULT_GEOFENCE_RADIUS_METERS;

  const enabled = value.geofenceEnabled !== false && hasPlace;

  const latestAccuracy = hasPlace
    ? (value.accuracy ?? position?.accuracy ?? null)
    : null;

  const handleCapture = useCallback(async () => {
    const fix = await capture();

    if (!fix) {
      return;
    }

    onChange?.({
      latitude: fix.latitude,
      longitude: fix.longitude,
      accuracy: fix.accuracy,
      geofenceRadiusMeters: radius,
      geofenceEnabled: true,
    });
  }, [capture, onChange, radius]);

  const handlePickOnMap = useCallback(() => {
    if (!navigation) {
      return;
    }

    setPickerDraft({
      latitude,
      longitude,
      geofenceRadiusMeters: radius,
    });

    navigation.navigate('LocationPickerScreen');
  }, [latitude, longitude, navigation, radius]);

  const handleRemove = useCallback(() => {
    onChange?.({
      latitude: null,
      longitude: null,
      accuracy: null,
      geofenceRadiusMeters: radius,
      geofenceEnabled: false,
    });
  }, [onChange, radius]);

  const handleRadius = useCallback(
    nextRadius => {
      onChange?.({
        geofenceRadiusMeters: nextRadius,
        geofenceEnabled: hasPlace,
      });
    },
    [hasPlace, onChange],
  );

  const showSettingsHelp = () =>
    Alert.alert('Location blocked', openAppSettings(), [{ text: 'Got it' }]);

  return (
    <section className="card p-5">
      <div className="flex items-center gap-2.5">
        <Icon name="location-outline" size={20} className="text-accent" />

        <h3 className="flex-1 text-[15px] font-bold text-slate-900 dark:text-slate-50">
          Reminder Place
        </h3>

        {hasPlace ? (
          <span className="chip bg-accent/15 text-accent-dark dark:text-accent-light">
            {radius} m
          </span>
        ) : null}
      </div>

      <p className="mt-1.5 text-[13px] muted">
        {hasPlace
          ? enabled
            ? `You'll be reminded when you come back within ${radius} m of this place.`
            : 'Place saved, but the reminder is switched off.'
          : 'Drop a pin on the map, or use your current location.'}
      </p>

      {hasPlace ? (
        <>
          {/* Live preview of the saved place. */}
          <div className="mt-4 h-40 overflow-hidden rounded-xl border border-slate-200 dark:border-white/10 sm:h-48">
            <OsmMap
              latitude={latitude}
              longitude={longitude}
              radius={radius}
              zoom={15}
              showUser={Boolean(position)}
              userLatitude={position?.latitude ?? null}
              userLongitude={position?.longitude ?? null}
            />
          </div>

          <div className="mt-3 flex items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 dark:border-white/10">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-slate-800 dark:text-slate-100">
                {formatCoordinates(latitude, longitude)}
              </p>
              <p className="truncate text-[11.5px] muted">
                {value.source === 'map'
                  ? 'pinned on the map'
                  : latestAccuracy
                    ? `accurate to about ${Math.round(latestAccuracy)} m`
                    : 'saved location'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleRemove}
              aria-label="Remove saved place"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-danger transition hover:bg-red-50 dark:hover:bg-red-500/10"
            >
              <Icon name="close-circle-outline" size={22} />
            </button>
          </div>

          {/* Radius choices - only meaningful once a place exists. */}
          <div className="mt-3 flex flex-wrap gap-2">
            {GEOFENCE_RADIUS_OPTIONS.map(option => {
              const selected = option === radius;

              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => handleRadius(option)}
                  className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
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
        </>
      ) : null}

      {/* Primary: place the pin yourself. Works even without a GPS fix. */}
      {navigation ? (
        <button
          type="button"
          onClick={handlePickOnMap}
          disabled={capturing}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-accent-dark disabled:opacity-60"
        >
          <Icon name="map-outline" size={17} />
          {hasPlace ? 'Change place on map' : 'Pick place on map'}
        </button>
      ) : null}

      {/* Secondary: use the GPS fix. */}
      <button
        type="button"
        onClick={
          permission === PERMISSION_BLOCKED ? showSettingsHelp : handleCapture
        }
        disabled={capturing}
        className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-accent px-4 py-2.5 text-[13px] font-semibold text-accent transition hover:bg-accent/10 disabled:opacity-60"
      >
        {capturing ? (
          <Spinner size={16} />
        ) : (
          <>
            <Icon
              name={
                permission === PERMISSION_BLOCKED
                  ? 'settings-outline'
                  : 'navigate-outline'
              }
              size={17}
            />
            {permission === PERMISSION_BLOCKED
              ? 'How to unblock location'
              : hasPlace
                ? 'Update to where I am now'
                : 'Use my current location'}
          </>
        )}
      </button>

      {!hasPlace && error ? (
        <p className="mt-3 text-[12.5px] font-medium text-danger">{error}</p>
      ) : null}

      {!hasPlace && !error && permission === PERMISSION_BLOCKED ? (
        <p className="mt-3 text-[12.5px] font-medium text-danger">
          Location permission is blocked. Enable it in your browser&apos;s site
          settings, then come back to this screen.
        </p>
      ) : null}
    </section>
  );
};

export default LocationCard;
