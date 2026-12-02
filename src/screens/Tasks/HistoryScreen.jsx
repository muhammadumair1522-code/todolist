import { useState, useCallback } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { useTheme } from '../../context/ThemeContext';
import { useFocusEffect } from '../../navigation/hooks';
import { BASE_URL } from '../../config/api';
import {
  Badge,
  CardSkeletonGrid,
  EmptyState,
  IconButton,
  SegmentedTabs,
} from '../../components/ui';

/**
 * Task history, split into PENDING / DONE / UPCOMING sections.
 *
 * The three type toggles (time / non / location) drive both the query string
 * and the client-side `filterForTabList` fallback that runs when the API
 * response carries location metadata. Ported unchanged.
 *
 * On desktop the three sections sit side by side as columns; below `lg` they
 * stack in the original order.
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

const formatPlaceLine = item => {
  const radius = Number(item?.geofenceRadiusMeters) || 200;

  const radiusText =
    radius >= 1000
      ? `${(radius / 1000).toFixed(1)} km`
      : `${Math.round(radius)} m`;

  return `Saved place \u2022 within ${radiusText}`;
};

const filterForTabList = (list, type, hasLocationInfo) => {
  if (!hasLocationInfo) {
    return list;
  }

  return list.filter(item => {
    const looksLocation =
      item?.isLocationBased === true ||
      (item?.isLocationBased === undefined && item?.latitude != null);

    const looksTime = item?.isTimeBased === true;

    if (type === 'location') {
      return looksLocation;
    }

    if (type === 'non') {
      return !looksLocation && !looksTime;
    }

    return looksTime;
  });
};

const HistoryScreen = ({ navigation, route }) => {
  const { isDark } = useTheme();

  const initialType =
    route?.params?.initialType ||
    (route?.name === 'NonTimeBasedHistoryScreen' ? 'non' : 'time');

  const [type, setType] = useState(initialType);

  const [pendingTasks, setPendingTasks] = useState([]);
  const [completedTasks, setCompletedTasks] = useState([]);
  const [upcomingTasks, setUpcomingTasks] = useState([]);

  const [loading, setLoading] = useState(false);

  const getToken = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);

        return null;
      }

      return token;
    } catch (error) {
      console.log('Get Token Error:', error);

      Alert.alert('Error', 'Unable to read your login session.');

      return null;
    }
  }, [navigation]);

  const fetchHistory = useCallback(async () => {
    try {
      setLoading(true);

      const token = await getToken();

      if (!token) {
        return;
      }

      const isTimeBased = type === 'time';

      const locationBasedFilter =
        type === 'location'
          ? '&locationBased=true'
          : type === 'non'
            ? '&locationBased=false'
            : '';

      const query =
        `/Task/history?isTimeBased=${isTimeBased}` + locationBasedFilter;

      const url = `${BASE_URL}${query}`;

      console.log('Fetching Task History:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const responseText = await response.text();

      let data = {};

      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch (parseError) {
        console.log('History JSON Parse Error:', parseError);

        throw new Error(`Invalid server response. Status: ${response.status}`);
      }

      if (response.status === 401) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);

        return;
      }

      if (!response.ok) {
        throw new Error(
          data?.message || `Request failed with status ${response.status}`,
        );
      }

      if (!data?.success) {
        setPendingTasks([]);
        setCompletedTasks([]);
        setUpcomingTasks([]);

        console.log(
          'Fetch History Failed:',
          data?.message || 'Failed to fetch task history.',
        );

        return;
      }

      const historyData = data?.data || {};

      const pending = Array.isArray(historyData.pending)
        ? historyData.pending
        : [];

      const done = Array.isArray(historyData.done) ? historyData.done : [];

      const upcoming = Array.isArray(historyData.upcoming)
        ? historyData.upcoming
        : [];

      const allItems = [...pending, ...done, ...upcoming];

      const hasLocationInfo = allItems.some(
        item =>
          item?.isLocationBased !== undefined || item?.latitude !== undefined,
      );

      setPendingTasks(filterForTabList(pending, type, hasLocationInfo));
      setCompletedTasks(filterForTabList(done, type, hasLocationInfo));
      setUpcomingTasks(filterForTabList(upcoming, type, hasLocationInfo));

      console.log('Pending Tasks:', pending.length);
      console.log('Completed Tasks:', done.length);
      console.log('Upcoming Tasks:', upcoming.length);
    } catch (error) {
      console.log('Fetch History Error:', error);

      setPendingTasks([]);
      setCompletedTasks([]);
      setUpcomingTasks([]);

      Alert.alert('Error', error?.message || 'Failed to fetch task history.');
    } finally {
      setLoading(false);
    }
  }, [getToken, type, navigation]);

  useFocusEffect(
    useCallback(() => {
      fetchHistory();
    }, [fetchHistory]),
  );

  const formatDate = (dueDate, dueTime) => {
    if (!dueDate) {
      return 'No Due Date';
    }

    let formattedDate = dueDate;

    try {
      const date = new Date(dueDate);

      if (!Number.isNaN(date.getTime())) {
        formattedDate = date.toLocaleDateString();
      }
    } catch {
      formattedDate = dueDate;
    }

    if (dueTime) {
      return `${formattedDate} \u2022 ${dueTime}`;
    }

    return formattedDate;
  };

  const renderTask = (item, index, completedStatus = false, accentColor) => {
    const hasPlace = item?.latitude != null || item?.isLocationBased;

    const hasWhen = item?.dueDate != null || item?.dueTime != null;

    const showPlace = hasPlace && !hasWhen;

    return (
      <li key={`${item.id || 'task'}-${index}`}>
        <button
          type="button"
          onClick={() =>
            navigation.navigate('TaskOverviewScreen', { task: item })
          }
          className="card-interactive relative flex w-full items-start gap-3 overflow-hidden p-3.5 pl-4"
        >
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-1"
            style={{ backgroundColor: accentColor }}
          />

          <span
            className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl"
            style={{ backgroundColor: `${accentColor}1F`, color: accentColor }}
          >
            <Icon
              name={
                completedStatus
                  ? 'checkmark'
                  : showPlace
                    ? 'location-outline'
                    : type === 'time'
                      ? 'time-outline'
                      : 'list-outline'
              }
              size={18}
            />
          </span>

          <span className="min-w-0 flex-1 text-left">
            <span
              className={`line-clamp-2-safe block text-[14px] font-bold leading-snug text-slate-900 dark:text-slate-50 ${
                completedStatus ? 'line-through opacity-70' : ''
              }`}
            >
              {item.title || 'Untitled Task'}
            </span>

            {item.description ? (
              <span className="mt-0.5 block truncate text-[12.5px] muted">
                {item.description}
              </span>
            ) : null}

            <span className="mt-1.5 flex items-center gap-1.5 text-[12px] muted">
              <Icon
                name={showPlace ? 'location-outline' : 'calendar-outline'}
                size={12}
              />
              {showPlace
                ? formatPlaceLine(item)
                : formatDate(item.dueDate, item.dueTime)}
            </span>

            {!completedStatus && item.status === 'Snoozed' ? (
              <Badge tone="warning" className="mt-2">
                Snoozed
              </Badge>
            ) : null}

            {completedStatus ? (
              <Badge tone="success" className="mt-2">
                &#10003; Done
              </Badge>
            ) : null}
          </span>

          <Icon
            name="chevron-forward"
            size={18}
            className="mt-2 shrink-0 text-slate-400"
          />
        </button>
      </li>
    );
  };

  const renderSection = (title, items, accentColor) => {
    if (items.length === 0) return null;

    return (
      <section className="min-w-0">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-4 w-1 rounded-full"
              style={{ backgroundColor: accentColor }}
            />
            <h2
              className="text-[12.5px] font-extrabold uppercase tracking-wider"
              style={{ color: accentColor }}
            >
              {title}
            </h2>
          </div>

          <span
            className="grid h-6 min-w-[24px] place-items-center rounded-full px-1.5 text-[11.5px] font-bold"
            style={{ backgroundColor: `${accentColor}1F`, color: accentColor }}
          >
            {items.length}
          </span>
        </div>

        <ul className="list-none space-y-2.5 p-0">
          {items.map((item, index) =>
            renderTask(item, index, title === 'DONE', accentColor),
          )}
        </ul>
      </section>
    );
  };

  const totalTasks =
    pendingTasks.length + completedTasks.length + upcomingTasks.length;

  const toggleOptions = [
    { value: 'time', label: 'Time Based' },
    { value: 'non', label: 'Non Time Based' },
    { value: 'location', label: 'Location Based' },
  ];

  return (
    <div className="page">
      {/* ---------------- Header ---------------- */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <IconButton
            icon="arrow-back"
            label="Go back"
            onClick={() => navigation.goBack()}
            className="mt-1"
          />

          <div>
            <h1 className="page-title">Task History</h1>
            <p className="mt-1 text-[13px] muted">
              {totalTasks} {totalTasks === 1 ? 'entry' : 'entries'} in this view
            </p>
          </div>
        </div>

        <SegmentedTabs
          options={toggleOptions}
          value={type}
          onChange={next => {
            if (type !== next) setType(next);
          }}
        />
      </div>

      {/* ---------------- Sections ---------------- */}
      {loading ? (
        <CardSkeletonGrid count={6} />
      ) : totalTasks === 0 ? (
        <EmptyState
          icon={
            type === 'location'
              ? 'location-outline'
              : type === 'time'
                ? 'time-outline'
                : 'list-outline'
          }
          title="There is no task history"
          message={
            type === 'location'
              ? 'No location based tasks yet. Tasks with a saved place will appear here.'
              : type === 'time'
                ? 'No time based tasks yet. Tasks with a due date and time will appear here.'
                : 'No non time based tasks yet. Tasks without a due date and time will appear here.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {renderSection('PENDING', pendingTasks, '#F59E0B')}
          {renderSection('DONE', completedTasks, '#10B981')}
          {renderSection(
            'UPCOMING / TODAY',
            upcomingTasks,
            isDark ? '#60A5FA' : '#3B82F6',
          )}
        </div>
      )}
    </div>
  );
};

export default HistoryScreen;
