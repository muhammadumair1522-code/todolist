import { useState, useCallback, useEffect, useMemo } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { useTheme } from '../../context/ThemeContext';
import { useFocusEffect } from '../../navigation/hooks';
import { BASE_URL } from '../../config/api';
import { startSelfTaskReminders } from '../../utils/reminderScheduler';
import {
  Badge,
  Button,
  CardSkeletonGrid,
  EmptyState,
  Fab,
  SegmentedTabs,
} from '../../components/ui';

/**
 * Personal dashboard - the app's home screen.
 *
 * All behaviour is preserved 1:1 from the RN screen:
 *   - the four tabs (ALL / TODAY / PENDING / UPCOMING) map to `?tab=`
 *   - the three modes (time / non / location) map to `?isTimeBased=` plus a
 *     client-side geofence filter for 'location'
 *   - the clash detector raises one alert per colliding pair on every fetch
 *   - the 60-second watchdog pushes ReminderAlarmScreen at T-5 and T-0
 *   - `startSelfTaskReminders()` is started here, exactly as before
 *
 * The 5-item bottom bar that lived at the end of this file now lives in
 * AppShell, so it is not duplicated here. The task list is a responsive card
 * grid instead of a single column, and the category chips became a wrapped
 * chip row that no longer needs horizontal scrolling on desktop.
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

const isLocationBasedTask = task => {
  return (
    task?.latitude !== null &&
    task?.latitude !== undefined &&
    task?.longitude !== null &&
    task?.longitude !== undefined &&
    task?.geofenceEnabled !== false
  );
};

const MODES = [
  { value: 'time', label: 'Time Based', icon: 'time-outline' },
  { value: 'non', label: 'Non Time Based', icon: 'list-outline' },
  { value: 'location', label: 'Location Based', icon: 'location-outline' },
];

const HomeDashboard = ({ navigation, route }) => {
  const { isDark } = useTheme();

  const [selectedTab, setSelectedTab] = useState('ALL');
  const [selectedMode, setSelectedMode] = useState('time');
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [groups, setGroups] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Seeded by the top-bar search field in AppShell (web-only affordance).
  const searchQuery = String(route?.params?.q || '').trim().toLowerCase();

  const fetchUnreadCount = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        return;
      }

      const response = await fetch(`${BASE_URL}/Notification/unread-count`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        return;
      }

      const text = await response.text();

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = {};
      }

      setUnreadCount(Number(data?.count) || 0);
    } catch (error) {
      console.log('Unread Count Error:', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchUnreadCount();
    }, [fetchUnreadCount]),
  );

  const tabs = ['ALL', 'TODAY', 'PENDING', 'UPCOMING'];

  const getToken = useCallback(async () => {
    const token = await AsyncStorage.getItem('token');

    if (!token) {
      Alert.alert(
        'Session Expired',
        'Your session has expired. Please login again.',
        [
          {
            text: 'OK',
            onPress: () => goToLogin(navigation),
          },
        ],
      );

      return null;
    }

    return token;
  }, [navigation]);

  const fetchGroups = useCallback(async () => {
    try {
      const token = await getToken();

      if (!token) {
        return;
      }

      const response = await fetch(`${BASE_URL}/Task/groups`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      console.log('Fetch Groups Response:', data);

      if (response.status === 401) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      if (!response.ok) {
        throw new Error(data?.message || 'Failed to fetch groups');
      }

      if (data?.success) {
        const groupList = Array.isArray(data.data) ? data.data : [];

        const formattedGroups = groupList
          .filter(group => group && group.name)
          .map(group => ({
            id: group.id ?? group.groupId ?? null,
            name: String(group.name).toUpperCase(),
          }));

        setGroups(formattedGroups);

        console.log('Formatted Groups:', formattedGroups);
      } else {
        setGroups([]);
      }
    } catch (error) {
      console.log('Fetch Groups Error:', error);
      setGroups([]);
    }
  }, [getToken, navigation]);

  const fetchTasks = useCallback(async () => {
    try {
      setLoading(true);

      const token = await getToken();

      if (!token) {
        return;
      }

      const isTimeBased = selectedMode === 'time';

      const tabParam = selectedTab === 'ALL' ? '' : selectedTab.toLowerCase();

      const query =
        `/Task/personal?tab=${encodeURIComponent(tabParam)}` +
        `&isTimeBased=${isTimeBased}`;

      console.log('Home Dashboard Fetch:', `${BASE_URL}${query}`);

      const response = await fetch(`${BASE_URL}${query}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      console.log('Home Dashboard Response:', data);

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
        throw new Error(data?.message || 'Failed to fetch dashboard tasks.');
      }

      const fetchedTasks = Array.isArray(data.data) ? data.data : [];

      const dashboardTasks = fetchedTasks.filter(
        task =>
          task && task.status !== 'Done' && task.status !== 'Cancelled',
      );

      const visibleTasks =
        selectedMode === 'location'
          ? dashboardTasks.filter(task => isLocationBasedTask(task))
          : dashboardTasks;

      setTasks(visibleTasks);

      console.log('Dashboard Tasks Count:', visibleTasks.length);

      if (isTimeBased) {
        const timeMap = {};

        visibleTasks.forEach(task => {
          if (
            !task.dueDate ||
            !task.dueTime ||
            task.status === 'Done' ||
            task.status === 'Cancelled'
          ) {
            return;
          }

          const key = `${task.dueDate}_${task.dueTime}`;

          if (!timeMap[key]) {
            timeMap[key] = task;
          } else {
            const task1 = timeMap[key];
            const task2 = task;

            Alert.alert(
              '\u26A0\uFE0F Task Clash Detected!',
              `"${task1.title}" and "${task2.title}" are scheduled at the same time (${task.dueDate} ${task.dueTime}).`,
              [
                {
                  text: 'View Clash',
                  onPress: () =>
                    navigation.navigate('ClashTaskScreen', { task1, task2 }),
                },
                { text: 'Dismiss', style: 'cancel' },
              ],
            );
          }
        });
      }
    } catch (error) {
      console.log('Home Dashboard Fetch Error:', error);

      Alert.alert('Error', error?.message || 'Failed to fetch dashboard tasks.');
    } finally {
      setLoading(false);
    }
  }, [getToken, selectedMode, selectedTab, navigation]);

  useFocusEffect(
    useCallback(() => {
      fetchGroups();
      fetchTasks();
    }, [fetchGroups, fetchTasks]),
  );

  useEffect(() => {
    return startSelfTaskReminders();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      tasks.forEach(task => {
        if (
          !task.dueDate ||
          !task.dueTime ||
          task.isCompleted ||
          !task.isTimeBased
        ) {
          return;
        }

        const taskDateTimeStr = `${task.dueDate}T${task.dueTime}:00`;

        const taskDate = new Date(taskDateTimeStr);

        const nowTime = new Date();

        const diffMs = taskDate.getTime() - nowTime.getTime();

        const diffMins = Math.round(diffMs / 60000);

        if (diffMins === 0 || diffMins === 5) {
          navigation.navigate('ReminderAlarmScreen', {
            task,
            isAdvance: diffMins === 5,
          });
        }
      });
    }, 60000);

    return () => clearInterval(interval);
  }, [tasks, navigation]);

  const handleMarkDone = async task => {
    try {
      const token = await getToken();

      if (!token) {
        return;
      }

      const response = await fetch(`${BASE_URL}/Task/${task.id}/done`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      console.log('Mark Done Response:', data);

      if (response.status === 401) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to mark task as done');
      }

      Alert.alert(
        '\u2705 Task Completed!',
        `"${task.title}" has been marked as done.`,
      );

      fetchTasks();
    } catch (error) {
      console.log('Mark Done Error:', error);

      Alert.alert('Error', error?.message || 'Failed to mark task as done');
    }
  };

  const handleDeleteTask = async taskId => {
    Alert.alert('Delete Task', 'Are you sure you want to delete this task?', [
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

            const response = await fetch(`${BASE_URL}/Task/task/${taskId}`, {
              method: 'DELETE',
              headers: {
                Accept: 'application/json',
                Authorization: `Bearer ${token}`,
              },
            });

            const data = await response.json();

            console.log('Delete Task Response:', data);

            if (response.status === 401) {
              Alert.alert('Session Expired', 'Please login again.', [
                { text: 'OK', onPress: () => goToLogin(navigation) },
              ]);
              return;
            }

            if (!response.ok || !data?.success) {
              throw new Error(data?.message || 'Failed to delete task');
            }

            Alert.alert(
              'Success',
              data?.message || 'Task deleted successfully',
            );

            fetchTasks();
          } catch (error) {
            console.log('Delete Task Error:', error);

            Alert.alert('Error', error?.message || 'Failed to delete task');
          }
        },
      },
    ]);
  };

  const handleCategory = group => {
    if (!group || !group.name) {
      return;
    }

    console.log('Opening GroupDashboard:', group);

    navigation.navigate('GroupDashboard', {
      groupId: group.id,
      groupName: group.name,
    });
  };

  const handleEdit = task => {
    const isLocationBased = isLocationBasedTask(task);

    if (isLocationBased) {
      navigation.navigate('EditTaskLocationBased', { task });

      return;
    }

    if (selectedMode === 'time') {
      navigation.navigate('EditTaskTimeBased', { task });
    } else {
      navigation.navigate('EditTaskNonTimeBased', { task });
    }
  };

  const handleAdd = () => {
    if (selectedMode === 'location') {
      navigation.navigate('AddTaskLocationBased');
    } else if (selectedMode === 'non') {
      navigation.navigate('AddTaskNonTimeBased');
    } else {
      navigation.navigate('AddTaskTimeBased');
    }
  };

  const filteredTasks = useMemo(() => {
    if (!searchQuery) return tasks;

    return tasks.filter(task =>
      `${task?.title || ''} ${task?.description || ''}`
        .toLowerCase()
        .includes(searchQuery),
    );
  }, [tasks, searchQuery]);

  const modeIcon =
    selectedMode === 'time'
      ? 'time-outline'
      : selectedMode === 'location'
        ? 'location-outline'
        : 'list-outline';

  return (
    <div className="page">
      {/* ---------------- Header ---------------- */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-title">To-Do List</h1>
          <p className="mt-1 text-[13px] muted">
            Your personal tasks, grouped by how they remind you.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            icon="notifications-outline"
            onClick={() => navigation.navigate('NotificationScreen')}
          >
            Notifications
            {unreadCount > 0 ? (
              <span className="ml-1 grid h-5 min-w-[20px] place-items-center rounded-full bg-danger px-1 text-[10.5px] font-bold text-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            ) : null}
          </Button>

          <Button icon="add" onClick={handleAdd} className="hidden sm:inline-flex">
            New Task
          </Button>
        </div>
      </div>

      {/* ---------------- Filters ---------------- */}
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <SegmentedTabs
          options={tabs}
          value={selectedTab}
          onChange={setSelectedTab}
          className="lg:w-auto"
        />

        <div
          role="radiogroup"
          aria-label="Reminder type"
          className="flex flex-wrap gap-2"
        >
          {MODES.map(mode => {
            const active = selectedMode === mode.value;

            return (
              <button
                key={mode.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelectedMode(mode.value)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-[13px] font-semibold transition ${
                  active
                    ? 'border-accent bg-accent/10 text-accent'
                    : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'
                }`}
              >
                <span
                  className={`grid h-4 w-4 place-items-center rounded-full border-2 ${
                    active ? 'border-accent' : 'border-slate-400'
                  }`}
                >
                  {active ? (
                    <span className="h-2 w-2 rounded-full bg-accent" />
                  ) : null}
                </span>

                <Icon name={mode.icon} size={15} />
                {mode.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ---------------- Category chips ---------------- */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => console.log('SELF category selected')}
          className="rounded-full bg-accent px-4 py-1.5 text-[12.5px] font-bold text-white shadow-sm"
        >
          SELF
        </button>

        {groups.map(group => (
          <button
            key={group.id !== null ? `group-${group.id}` : `group-${group.name}`}
            type="button"
            onClick={() => handleCategory(group)}
            className="rounded-full border border-slate-300 bg-white px-4 py-1.5 text-[12.5px] font-bold text-slate-600 transition hover:border-accent hover:text-accent dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
          >
            {group.name}
          </button>
        ))}

        <button
          type="button"
          onClick={() => navigation.navigate('CreateGroup')}
          aria-label="Create group"
          title="Create group"
          className="grid h-8 w-8 place-items-center rounded-full bg-slate-700 text-white transition hover:bg-slate-900 dark:bg-white/15 dark:hover:bg-white/25"
        >
          <Icon name="add" size={18} />
        </button>
      </div>

      {/* ---------------- List header ---------------- */}
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="section-title">SELF</h2>

        <p className="text-[12.5px] muted">
          {filteredTasks.length}{' '}
          {filteredTasks.length === 1 ? 'task' : 'tasks'}
          {searchQuery ? ` matching "${route?.params?.q}"` : ''}
        </p>
      </div>

      {/* ---------------- Tasks ---------------- */}
      {loading ? (
        <CardSkeletonGrid count={6} />
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon="checkmark-done-circle-outline"
          title="No tasks found"
          message="You have no pending items in this view."
          action={
            <Button icon="add" onClick={handleAdd}>
              Create a task
            </Button>
          }
        />
      ) : (
        <ul className="card-grid list-none p-0">
          {filteredTasks.map(task => (
            <li key={task.id}>
              <article
                className={`card group flex h-full flex-col p-4 transition hover:-translate-y-0.5 hover:shadow-card-hover ${
                  task.isCompleted ? 'opacity-75' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    navigation.navigate('TaskOverviewScreen', { task })
                  }
                  className="flex flex-1 items-start gap-3 text-left"
                >
                  <span
                    className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border"
                    style={{
                      backgroundColor: isDark ? '#0F172A' : '#F1F5F9',
                      borderColor: isDark ? '#38BDF8' : '#0284C7',
                      color: isDark ? '#38BDF8' : '#0284C7',
                    }}
                  >
                    <Icon name={modeIcon} size={18} />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span
                      className={`line-clamp-2-safe block text-[14.5px] font-bold leading-snug text-slate-900 dark:text-slate-50 ${
                        task.isCompleted ? 'line-through' : ''
                      }`}
                    >
                      {task.title}
                    </span>

                    <span className="mt-1 block text-[12.5px] muted">
                      {task.dueDate
                        ? `${task.dueDate} ${task.dueTime || ''}`.trim()
                        : isLocationBasedTask(task)
                          ? 'Location Based'
                          : 'No Due Date'}
                    </span>

                    {task.isCompleted ? (
                      <Badge tone="success" icon="checkmark-circle" className="mt-2">
                        Completed
                      </Badge>
                    ) : null}
                  </span>
                </button>

                <div className="mt-3 flex items-center justify-end gap-1 border-t border-slate-100 pt-3 dark:border-white/5">
                  <button
                    type="button"
                    onClick={event => {
                      event.stopPropagation();
                      handleEdit(task);
                    }}
                    aria-label={`Edit ${task.title}`}
                    title="Edit"
                    className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-accent dark:text-slate-400 dark:hover:bg-white/10"
                  >
                    <Icon name="create-outline" size={18} />
                  </button>

                  <button
                    type="button"
                    onClick={event => {
                      event.stopPropagation();
                      handleDeleteTask(task.id);
                    }}
                    aria-label={`Delete ${task.title}`}
                    title="Delete"
                    className="grid h-8 w-8 place-items-center rounded-lg text-danger transition hover:bg-red-50 dark:hover:bg-red-500/10"
                  >
                    <Icon name="trash-outline" size={18} />
                  </button>

                  <button
                    type="button"
                    onClick={event => {
                      event.stopPropagation();

                      if (!task.isCompleted) {
                        handleMarkDone(task);
                      }
                    }}
                    aria-label={
                      task.isCompleted ? 'Completed' : `Mark ${task.title} done`
                    }
                    title={task.isCompleted ? 'Completed' : 'Mark as done'}
                    className={`grid h-7 w-7 place-items-center rounded-full border-2 transition ${
                      task.isCompleted
                        ? 'border-success bg-success text-white'
                        : 'border-slate-300 text-transparent hover:border-success hover:bg-success/10 dark:border-white/20'
                    }`}
                  >
                    <Icon name="checkmark" size={14} />
                  </button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}

      <Fab icon="add" label="Add task" onClick={handleAdd} />
    </div>
  );
};

export default HomeDashboard;
