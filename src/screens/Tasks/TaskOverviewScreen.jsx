import { useCallback, useEffect, useState } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { BASE_URL } from '../../config/api';
import { useTheme } from '../../context/ThemeContext';
import { useCurrentLocation } from '../../context/LocationContext';
import OsmMap from '../../components/OsmMap';
import {
  distanceToTask,
  formatCoordinates,
  formatDistance,
  taskRadiusMeters,
} from '../../services/location';
import { Badge, Button, IconButton, Spinner } from '../../components/ui';

/**
 * Personal task detail.
 *
 * WEB PORT NOTE: the RN version rendered a `react-native-webview` containing
 * the HTML built by `services/osmMap.js`. On the web Leaflet runs natively,
 * so <OsmMap /> replaces both, and "open in maps" uses `window.open` instead
 * of `Linking.openURL`.
 *
 * On >= xl the page becomes a two-column layout: details on the left, the
 * saved place and its map on the right.
 */

const goToLogin = navigation => {
  navigation.reset({
    index: 0,
    routes: [
      {
        name: 'AuthStack',
        state: {
          routes: [{ name: 'Login' }],
        },
      },
    ],
  });
};

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const formatDate = value => {
  if (!value) {
    return null;
  }

  const parts = String(value).split('-');

  if (parts.length !== 3) {
    return String(value);
  }

  const year = parts[0];
  const month = MONTHS[Number(parts[1]) - 1] || parts[1];
  const day = Number(parts[2]);

  return `${day} ${month} ${year}`;
};

const formatTime = value => {
  if (!value) {
    return null;
  }

  return String(value).slice(0, 5);
};

const TaskOverviewScreen = ({ navigation, route }) => {
  const { position } = useCurrentLocation();
  useTheme();

  const routeTask = route?.params?.task || {};

  const [task, setTask] = useState(routeTask);

  const [completed, setCompleted] = useState(
    Boolean(routeTask?.isCompleted) ||
      String(routeTask?.status || '').toLowerCase() === 'done',
  );

  // Deep links carry only the id in the URL, so fall back to it.
  const taskId = routeTask?.id ?? route?.params?.taskId ?? null;

  const [detailLoading, setDetailLoading] = useState(Boolean(taskId));

  useEffect(() => {
    let cancelled = false;

    const loadDetail = async () => {
      if (!taskId) {
        setDetailLoading(false);
        return;
      }

      const token = await AsyncStorage.getItem('token');

      if (!token || cancelled) {
        setDetailLoading(false);
        return;
      }

      try {
        const response = await fetch(`${BASE_URL}/Task/task/${taskId}`, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });

        let data = null;

        try {
          const text = await response.text();
          data = text ? JSON.parse(text) : null;
        } catch {
          data = null;
        }

        if (cancelled) {
          return;
        }

        if (response.ok && data?.success && data?.data) {
          setTask(previous => ({ ...previous, ...data.data }));
          setCompleted(
            Boolean(data.data.isCompleted) ||
              String(data.data.status || '').toLowerCase() === 'done',
          );
        }
      } catch (error) {
        console.log('Task Detail Fetch Error:', error);
      } finally {
        if (!cancelled) {
          setDetailLoading(false);
        }
      }
    };

    loadDetail();

    return () => {
      cancelled = true;
    };
  }, [taskId]);

  const rawLatitude = task?.latitude ?? task?.Latitude ?? null;
  const rawLongitude = task?.longitude ?? task?.Longitude ?? null;

  const latitude = Number(rawLatitude);
  const longitude = Number(rawLongitude);

  const hasPlace =
    rawLatitude !== null &&
    rawLongitude !== null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    !(latitude === 0 && longitude === 0);

  const radiusMeters = taskRadiusMeters(task);
  const geofenceOn = hasPlace && task?.geofenceEnabled !== false;

  const hasTimeInfo = Boolean(task?.dueDate || task?.dueTime);

  const taskTypeLabel =
    hasPlace && !hasTimeInfo
      ? 'LOCATION BASED'
      : task?.isTimeBased || hasTimeInfo
        ? 'TIME BASED'
        : 'NON TIME BASED';

  const distanceFromMe =
    hasPlace && position ? distanceToTask(position, task) : null;

  const openInMaps = useCallback(() => {
    if (!hasPlace) {
      return;
    }

    const url =
      `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}` +
      `#map=17/${latitude}/${longitude}`;

    const opened = window.open(url, '_blank', 'noopener,noreferrer');

    if (!opened) {
      Alert.alert('Error', 'Could not open the map.');
    }
  }, [hasPlace, latitude, longitude]);

  const getToken = async () => {
    try {
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert(
          'Session Expired',
          'Your session has expired. Please login again.',
          [{ text: 'OK', onPress: () => goToLogin(navigation) }],
        );

        return null;
      }

      return token;
    } catch (error) {
      console.log('Get Token Error:', error);

      Alert.alert('Error', 'Unable to get your login session.');

      return null;
    }
  };

  const getResponseData = async response => {
    try {
      const text = await response.text();

      if (!text) {
        return {};
      }

      return JSON.parse(text);
    } catch (error) {
      console.log('Response JSON Error:', error);
      return {};
    }
  };

  const MarkAsDone = async () => {
    if (completed) {
      return;
    }

    if (!task?.id) {
      Alert.alert('Error', 'Task ID is missing.');
      return;
    }

    const token = await getToken();

    if (!token) {
      return;
    }

    try {
      const response = await fetch(`${BASE_URL}/Task/${task.id}/done`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await getResponseData(response);

      console.log('Mark As Done Response:', data);

      if (response.status === 401) {
        Alert.alert(
          'Session Expired',
          'Your session has expired. Please login again.',
          [{ text: 'OK', onPress: () => goToLogin(navigation) }],
        );

        return;
      }

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to mark task as done.');
      }

      setCompleted(true);
      setTask(previous => ({
        ...previous,
        status: 'Done',
        isCompleted: true,
      }));

      Alert.alert('Success', data?.message || 'Task marked as done.', [
        { text: 'OK' },
      ]);
    } catch (error) {
      console.log('MarkAsDone Error:', error);

      Alert.alert('Error', error?.message || 'Unable to connect to the server.');
    }
  };

  const DeleteTask = () => {
    if (!task?.id) {
      Alert.alert('Error', 'Task ID is missing.');
      return;
    }

    Alert.alert(
      'Delete Task',
      'Are you sure you want to delete this task? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await getToken();

              if (!token) {
                return;
              }

              const response = await fetch(`${BASE_URL}/Task/task/${task.id}`, {
                method: 'DELETE',
                headers: {
                  Accept: 'application/json',
                  Authorization: `Bearer ${token}`,
                },
              });

              const data = await getResponseData(response);

              console.log('Delete Task Response:', data);

              if (response.status === 401) {
                Alert.alert(
                  'Session Expired',
                  'Your session has expired. Please login again.',
                  [{ text: 'OK', onPress: () => goToLogin(navigation) }],
                );

                return;
              }

              if (!response.ok || !data?.success) {
                throw new Error(data?.message || 'Failed to delete task');
              }

              Alert.alert(
                'Success',
                data?.message || 'Task deleted successfully.',
                [
                  {
                    text: 'OK',
                    onPress: () => {
                      navigation.goBack();
                    },
                  },
                ],
              );
            } catch (error) {
              console.log('DeleteTask Error:', error);

              Alert.alert(
                'Error',
                error?.message || 'Unable to connect to the server.',
              );
            }
          },
        },
      ],
    );
  };

  const handleForward = () => {
    if (!task?.id) {
      Alert.alert('Error', 'Task ID is missing.');
      return;
    }

    navigation.navigate('ForwardTaskTo', {
      taskId: task.id,
      task: task,
    });
  };

  const statusLabel = completed
    ? 'COMPLETED'
    : String(task?.status || '').toLowerCase() === 'snoozed'
      ? 'SNOOZED'
      : 'PENDING';

  const statusTone =
    statusLabel === 'COMPLETED'
      ? 'success'
      : statusLabel === 'SNOOZED'
        ? 'warning'
        : 'accent';

  const DetailRow = ({ icon, label, value }) => (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent">
        <Icon name={icon} size={16} />
      </span>

      <span className="min-w-0">
        <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <span className="block truncate text-[13.5px] font-semibold text-slate-800 dark:text-slate-100">
          {value}
        </span>
      </span>
    </div>
  );

  return (
    <div className="page">
      {/* ---------------- Header ---------------- */}
      <div className="mb-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <IconButton
            icon="chevron-back"
            label="Go back"
            onClick={() => navigation.goBack()}
          />
          <h1 className="page-title">Task Overview</h1>
        </div>

        <IconButton
          icon="trash-outline"
          label="Delete task"
          onClick={DeleteTask}
          className="text-danger hover:bg-red-50 dark:hover:bg-red-500/10"
        />
      </div>

      <div
        className={`grid grid-cols-1 gap-6 ${
          hasPlace ? 'xl:grid-cols-[minmax(0,1fr)_400px]' : ''
        }`}
      >
        {/* ============ Details ============ */}
        <div className="min-w-0 space-y-5">
          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Badge tone={statusTone}>{statusLabel}</Badge>

              <Badge
                tone={hasPlace && !hasTimeInfo ? 'accent' : 'purple'}
                icon={
                  hasPlace && !hasTimeInfo
                    ? 'location-outline'
                    : task?.isTimeBased || hasTimeInfo
                      ? 'time-outline'
                      : 'list-outline'
                }
              >
                {taskTypeLabel}
              </Badge>

              {detailLoading ? <Spinner size={14} className="text-slate-400" /> : null}
            </div>

            <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900 dark:text-slate-50">
              {task?.title || 'Untitled Task'}
            </h2>

            <hr className="my-5 border-slate-200 dark:border-white/5" />

            <h3 className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              Description
            </h3>
            <p className="whitespace-pre-line text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
              {task?.description || 'No description provided for this task.'}
            </p>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <DetailRow
                icon="person-outline"
                label="From"
                value={
                  task?.createdByName ||
                  task?.from ||
                  task?.fromUserName ||
                  'Me'
                }
              />

              <DetailRow
                icon="person-circle-outline"
                label="To"
                value={task?.assignedToName || 'Me'}
              />

              {hasTimeInfo ? (
                <>
                  <DetailRow
                    icon="calendar-outline"
                    label="Date"
                    value={formatDate(task?.dueDate) || 'N/A'}
                  />

                  <DetailRow
                    icon="time-outline"
                    label="Time"
                    value={formatTime(task?.dueTime) || 'N/A'}
                  />
                </>
              ) : null}
            </div>
          </section>

          {/* ---------------- Actions ---------------- */}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              icon={
                completed ? 'checkmark-circle' : 'checkmark-done-circle-outline'
              }
              onClick={MarkAsDone}
              disabled={completed}
              className={`flex-1 py-3.5 uppercase tracking-wide ${
                completed ? '' : 'bg-success hover:bg-emerald-600'
              }`}
            >
              {completed ? 'Already Completed' : 'Mark As Completed'}
            </Button>

            <Button
              variant="secondary"
              onClick={handleForward}
              className="flex-1 py-3.5 uppercase tracking-wide"
            >
              Forward To
              <Icon name="arrow-forward" size={18} />
            </Button>
          </div>

          {/* Screen-local quick links from the RN bottom bar. The History
              entry still targets the unregistered TimeBasedHistoryScreen. */}
          <div className="grid grid-cols-4 gap-1 rounded-2xl border border-slate-200 p-2 dark:border-white/5">
            {[
              // {
              //   label: 'Home',
              //   icon: 'home-outline',
              //   onClick: () => navigation.navigate('HomeDashboard'),
              // },
              // {
              //   label: 'Contacts',
              //   icon: 'people-outline',
              //   onClick: () => navigation.navigate('ContactScreen'),
              // },
              // {
              //   label: 'History',
              //   icon: 'time-outline',
              //   onClick: () => navigation.navigate('TimeBasedHistoryScreen'),
              // },
              // {
              //   label: 'Settings',
              //   icon: 'settings-outline',
              //   onClick: () => navigation.navigate('SettingScreen'),
              // },
            ].map(link => (
              <button
                key={link.label}
                type="button"
                onClick={link.onClick}
                className="flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5"
              >
                <Icon name={link.icon} size={20} />
                <span className="text-[11px] font-semibold">{link.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* ============ Saved place ============ */}
        {hasPlace ? (
          <aside className="card overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 pt-4">
              <h3 className="flex items-center gap-1.5 text-[12.5px] font-extrabold uppercase tracking-wider text-accent-dark dark:text-accent-light">
                <Icon name="location" size={16} />
                Saved Place
              </h3>

              <Badge
                tone={geofenceOn ? 'success' : 'danger'}
                icon={geofenceOn ? 'notifications' : 'notifications-off'}
              >
                {geofenceOn ? 'REMINDER ON' : 'REMINDER OFF'}
              </Badge>
            </div>

            {/* Map preview */}
            <div className="relative mt-3 h-56 sm:h-64">
              <OsmMap
                latitude={latitude}
                longitude={longitude}
                radius={radiusMeters}
                showUser={Boolean(position)}
                userLatitude={position?.latitude ?? null}
                userLongitude={position?.longitude ?? null}
                zoom={16}
              />

              <button
                type="button"
                onClick={openInMaps}
                className="absolute bottom-3 right-3 z-[400] inline-flex items-center gap-1.5 rounded-full bg-slate-900/80 px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-wide text-white backdrop-blur-sm transition hover:bg-slate-900"
              >
                <Icon name="expand-outline" size={12} />
                Open Map
              </button>
            </div>

            <div className="space-y-3.5 p-4">
              {distanceFromMe !== null ? (
                <div className="flex items-center gap-2 rounded-xl bg-accent/10 px-3 py-2.5">
                  <Icon name="walk-outline" size={15} className="text-accent" />
                  <span className="text-[12.5px] font-semibold text-accent-dark dark:text-accent-light">
                    You are {formatDistance(distanceFromMe)} away from this place
                  </span>
                </div>
              ) : null}

              <DetailRow
                icon="pin-outline"
                label="Coordinates"
                value={formatCoordinates(latitude, longitude)}
              />

              <DetailRow
                icon="radio-outline"
                label="Alert Radius"
                value={`Remind me within ${formatDistance(radiusMeters)}`}
              />

              <DetailRow
                icon="notifications-outline"
                label="Place Reminder"
                value={
                  geofenceOn
                    ? 'Alerts when you arrive near this place'
                    : 'Arrival alerts are turned off'
                }
              />

              <Button
                variant="secondary"
                icon="map-outline"
                onClick={openInMaps}
                className="w-full uppercase tracking-wide"
              >
                Open in Maps
              </Button>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
};

export default TaskOverviewScreen;
