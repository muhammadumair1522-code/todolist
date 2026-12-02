import { useCallback, useEffect, useState } from 'react';

import Icon from '../lib/Icon';
import { Alert } from '../lib/alert';

import { useTheme } from '../context/ThemeContext';
import { useLocation } from '../context/LocationContext';
import { getJson } from '../services/locationApi';
import {
  PERMISSION_BLOCKED,
  distanceToTask,
  formatCoordinates,
  formatDistance,
  isSecureContext,
  openAppSettings,
  taskRadiusMeters,
} from '../services/location';
import { Spinner, Switch } from './ui';

const timeAgo = timestamp => {
  if (!timestamp) {
    return 'never';
  }

  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));

  if (seconds < 60) {
    return `${seconds}s ago`;
  }

  return `${Math.round(seconds / 60)} min ago`;
};

/**
 * Settings panel: shows the live position, what the server last received,
 * and the distance to the nearest saved place - which doubles as the way to
 * test the 200 m alert by watching the number fall as you walk.
 *
 * WEB PORT NOTE: `openAppSettings()` cannot open browser settings from a
 * page, so the blocked-permission row shows the instructions in a dialog.
 */
const LiveLocationCard = () => {
  useTheme();

  const {
    position,
    permission,
    error,
    trackingEnabled,
    setTracking,
    lastUploadAt,
    uploadError,
    syncNow,
  } = useLocation();

  const [nearest, setNearest] = useState(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const data = await getJson('/Task/geofences');
        const targets = Array.isArray(data?.data) ? data.data : [];

        if (cancelled) {
          return;
        }

        let best = null;

        targets.forEach(task => {
          const distance = distanceToTask(position, task);

          if (distance === null) {
            return;
          }

          if (!best || distance < best.distance) {
            best = {
              title: task.title || 'Task',
              distance,
              radius: taskRadiusMeters(task),
            };
          }
        });

        setNearest(best);
      } catch {
        /* not signed in yet, or offline - the card just shows placeholders */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [position]);

  const handleToggle = useCallback(value => setTracking(value), [setTracking]);

  const handleSync = useCallback(async () => {
    setSyncing(true);

    try {
      await syncNow();
    } finally {
      setSyncing(false);
    }
  }, [syncNow]);

  const tracking = trackingEnabled && permission !== PERMISSION_BLOCKED;

  const rows = [
    {
      label: 'Coordinates',
      value: position
        ? formatCoordinates(position.latitude, position.longitude)
        : 'waiting for GPS...',
    },
    {
      label: 'Accuracy',
      value: position ? `\u00B1 ${Math.round(position.accuracy)} m` : '--',
    },
    { label: 'Last server sync', value: timeAgo(lastUploadAt) },
    {
      label: 'Nearest saved place',
      value: nearest
        ? `${nearest.title} \u2014 ${formatDistance(nearest.distance)} (alert at ${nearest.radius} m)`
        : 'none saved yet',
      highlight: Boolean(nearest && nearest.distance <= nearest.radius),
    },
  ];

  return (
    <section className="card p-5">
      <div className="flex items-center gap-2.5">
        <Icon name="navigate-circle-outline" size={20} className="text-accent" />

        <h3 className="flex-1 text-[15px] font-bold text-slate-900 dark:text-slate-50">
          Live Location
        </h3>

        <Switch
          value={tracking}
          onValueChange={handleToggle}
          label="Share live location"
        />
      </div>

      <p className="mt-1.5 text-[13px] muted">
        {tracking
          ? 'Your position is shared with the server while this tab is open.'
          : 'Location sharing is switched off.'}
      </p>

      <dl className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 dark:divide-white/5 dark:border-white/10">
        {rows.map(row => (
          <div
            key={row.label}
            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
          >
            <dt className="text-[12.5px] muted">{row.label}</dt>
            <dd
              className={`text-right text-[12.5px] font-semibold ${
                row.highlight
                  ? 'text-success'
                  : 'text-slate-800 dark:text-slate-100'
              }`}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>

      {tracking ? (
        <button
          type="button"
          onClick={handleSync}
          disabled={syncing}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-accent px-4 py-2.5 text-[13px] font-semibold text-accent transition hover:bg-accent/10 disabled:opacity-60"
        >
          {syncing ? (
            <Spinner size={16} />
          ) : (
            <>
              <Icon name="cloud-upload-outline" size={17} />
              Send my location to the server now
            </>
          )}
        </button>
      ) : null}

      {permission === PERMISSION_BLOCKED ? (
        <button
          type="button"
          onClick={() =>
            Alert.alert('Location blocked', openAppSettings(), [{ text: 'Got it' }])
          }
          className="mt-3 flex w-full items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-left dark:bg-red-500/10"
        >
          <Icon name="warning-outline" size={15} className="mt-0.5 text-danger" />
          <span className="text-[12.5px] font-medium text-red-700 dark:text-red-300">
            Location permission is blocked. Click to see how to re-enable it.
          </span>
        </button>
      ) : null}

      {!isSecureContext() ? (
        <p className="mt-3 flex items-start gap-2 text-[12.5px] font-medium text-amber-700 dark:text-amber-400">
          <Icon name="alert-circle-outline" size={15} className="mt-0.5" />
          Browsers only expose location over HTTPS (or localhost). Serve this
          app securely to use place reminders.
        </p>
      ) : null}

      {error && permission !== PERMISSION_BLOCKED ? (
        <p className="mt-3 text-[12.5px] font-medium text-danger">{error}</p>
      ) : null}

      {uploadError ? (
        <p className="mt-2 text-[12.5px] font-medium text-danger">
          Server sync: {uploadError}
        </p>
      ) : null}
    </section>
  );
};

export default LiveLocationCard;
