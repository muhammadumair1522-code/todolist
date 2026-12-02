import AsyncStorage from '../lib/storage';

import { BASE_URL } from '../config/api';
import { navigate } from '../navigation/navigationRef';

/**
 * Time-based reminder engine.
 *
 * WEB PORT NOTE
 * -------------
 * react-native-push-notification is replaced by the Web Notifications API.
 * Browsers have no "schedule this notification for later" primitive, so
 * scheduled notifications are held as setTimeout handles for the lifetime of
 * the page (notifications therefore only fire while a tab is open - the same
 * practical limit the in-app watchdog below already had).
 *
 * Everything else is ported unchanged, INCLUDING the two overlapping engines:
 * the OS-level scheduled notification AND the 20-second watchdog that pushes
 * the ReminderAlarmScreen. Both were present in the RN app and the brief is
 * to preserve behaviour exactly, so both are kept here.
 */

const ADVANCE_MINUTES = 30; // popup this many minutes before the task
const DUE_GRACE_MINUTES = 15; // still pop "it's time" if we were late
const REFRESH_MS = 5 * 60 * 1000; // refetch tasks every 5 minutes
const WATCHDOG_MS = 20 * 1000; // check the clock every 20 seconds

const FIRED_KEY = '@reminder_fired_v1';

// Browsers throttle very long timers, and a timeout beyond ~24.8 days
// overflows setTimeout's 32-bit delay. Only arm notifications inside this
// horizon; the 5-minute refetch re-arms anything that comes into range.
const SCHEDULE_HORIZON_MS = 6 * 60 * 60 * 1000;

let firedMap = null; // { [taskId]: { advance: ts, due: ts } }
let firedLoaded = false;
let refreshTimer = null;
let watchdogTimer = null;
let cachedTasks = [];
let configured = false;
let scheduledTimeouts = [];

const isFinished = task =>
  Boolean(task?.isCompleted) ||
  ['done', 'completed'].includes(String(task?.status || '').toLowerCase());

const dueDateOf = task => {
  if (!task?.dueDate || !task?.dueTime) {
    return null;
  }

  const time = String(task.dueTime).slice(0, 5);
  const date = new Date(`${task.dueDate}T${time}:00`);

  return isNaN(date.getTime()) ? null : date;
};

const slimTask = task => ({
  id: task.id,
  title: task.title,
  description: task.description,
  dueDate: task.dueDate,
  dueTime: task.dueTime,
  isTimeBased: task.isTimeBased,
  status: task.status,
  isCompleted: task.isCompleted,
  createdByName: task.createdByName,
});

const formatTime12 = (date, task) => {
  const time = String(task?.dueTime || '').slice(0, 5);
  if (!time) {
    return '';
  }

  const [h, m] = time.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
};

const loadFired = async () => {
  if (firedLoaded) {
    return firedMap || {};
  }

  try {
    const raw = await AsyncStorage.getItem(FIRED_KEY);
    firedMap = raw ? JSON.parse(raw) : {};

    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    Object.keys(firedMap).forEach(id => {
      const entry = firedMap[id] || {};
      if ((entry.advance || 0) < cutoff && (entry.due || 0) < cutoff) {
        delete firedMap[id];
      }
    });
  } catch (error) {
    console.log('Reminder fired-map load error:', error);
    firedMap = {};
  }

  firedLoaded = true;
  return firedMap;
};

const saveFired = async () => {
  try {
    await AsyncStorage.setItem(FIRED_KEY, JSON.stringify(firedMap || {}));
  } catch (error) {
    console.log('Reminder fired-map save error:', error);
  }
};

const hasFired = async (taskId, kind) => {
  const map = await loadFired();
  return Boolean(map[taskId] && map[taskId][kind]);
};

const markFired = async (taskId, kind) => {
  const map = await loadFired();
  map[taskId] = map[taskId] || {};
  map[taskId][kind] = Date.now();
  await saveFired();
};

export const onTaskSnoozed = async taskId => {
  const map = await loadFired();

  if (map[taskId]) {
    delete map[taskId].due;
    await saveFired();
  }
};

/* ------------------------------------------------------------------ */
/* Web Notifications                                                   */
/* ------------------------------------------------------------------ */

export const notificationsSupported = () =>
  typeof window !== 'undefined' && 'Notification' in window;

export const notificationPermission = () =>
  notificationsSupported() ? Notification.permission : 'unsupported';

/** Ask the browser for notification permission (requires a user gesture in
 *  Safari; Chrome/Firefox allow it on load but may auto-deny). */
export const requestNotificationPermission = async () => {
  if (!notificationsSupported()) {
    return 'unsupported';
  }

  if (Notification.permission !== 'default') {
    return Notification.permission;
  }

  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
};

const ensureConfigured = () => {
  if (configured) {
    return;
  }
  configured = true;

  try {
    // RN called PushNotification.configure() + createChannel() here and asked
    // for POST_NOTIFICATIONS on Android 13+. On the web the equivalent is a
    // single permission request; notification "channels" do not exist.
    requestNotificationPermission();
  } catch (error) {
    console.log('Reminder notification setup error:', error);
  }
};

const cancelAllLocalNotifications = () => {
  scheduledTimeouts.forEach(clearTimeout);
  scheduledTimeouts = [];
};

/**
 * The RN `onNotification` handler navigated to ReminderAlarmScreen when the
 * user tapped a notification. Same thing here via the click event.
 */
const showNotification = ({ title, message, task, isAdvance }) => {
  if (!notificationsSupported() || Notification.permission !== 'granted') {
    return;
  }

  try {
    const notification = new Notification(title, {
      body: message,
      tag: `task-${task.id}-${isAdvance ? 'advance' : 'due'}`,
      icon: '/logo.png',
      requireInteraction: true,
    });

    notification.onclick = () => {
      window.focus();
      notification.close();

      if (task?.id) {
        navigate('ReminderAlarmScreen', { task, isAdvance });
      }
    };
  } catch (error) {
    console.log('Reminder notification error:', error);
  }
};

const scheduleAt = (date, payload) => {
  const delay = date.getTime() - Date.now();

  if (delay <= 0 || delay > SCHEDULE_HORIZON_MS) {
    return;
  }

  const handle = setTimeout(() => showNotification(payload), delay);

  scheduledTimeouts.push(handle);
};

const scheduleNotifications = tasks => {
  ensureConfigured();

  try {
    cancelAllLocalNotifications();
  } catch (error) {
    console.log('Reminder cancel error:', error);
    return;
  }

  const now = Date.now();

  tasks.forEach(task => {
    if (!task?.id || !task?.isTimeBased || isFinished(task)) {
      return;
    }

    const dueAt = dueDateOf(task);
    if (!dueAt) {
      return;
    }

    const time = formatTime12(dueAt, task);
    const title = task.title || 'Task';

    const advanceAt = new Date(dueAt.getTime() - ADVANCE_MINUTES * 60000);
    if (advanceAt.getTime() > now) {
      scheduleAt(advanceAt, {
        title: '\u23F0 Task Reminder',
        message: `"${title}" is due at ${time}. Perform this task in 30 minutes.`,
        task: slimTask(task),
        isAdvance: true,
      });
    }

    if (dueAt.getTime() > now) {
      scheduleAt(dueAt, {
        title: '\uD83D\uDD14 Task Time!',
        message: `It's time to perform "${title}"!`,
        task: slimTask(task),
        isAdvance: false,
      });
    }
  });
};

/**
 * Group time-based tasks that are assigned to the current user.
 * GET /Task/personal skips every task with a GroupId, so a group task the user
 * was picked for never reached this engine. We read each group the user is in
 * and keep only the tasks whose assignedTo is the current user.
 */
const fetchAssignedGroupTimeTasks = async (token, myId) => {
  if (!token || !myId) {
    return [];
  }

  const headers = {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };

  try {
    const groupsResponse = await fetch(`${BASE_URL}/Task/groups`, {
      method: 'GET',
      headers,
    });

    if (!groupsResponse.ok) {
      return [];
    }

    const groupsData = await groupsResponse.json();
    const groups = Array.isArray(groupsData?.data) ? groupsData.data : [];

    const lists = await Promise.all(
      groups.map(async group => {
        try {
          const response = await fetch(
            `${BASE_URL}/Task/group?groupId=${encodeURIComponent(group.id)}&isTimeBased=true`,
            { method: 'GET', headers },
          );

          if (!response.ok) {
            return [];
          }

          const data = await response.json();
          return Array.isArray(data?.data) ? data.data : [];
        } catch {
          return [];
        }
      }),
    );

    return lists
      .flat()
      .filter(task => Number(task?.assignedTo) === Number(myId));
  } catch (error) {
    console.log('Reminder group fetch error:', error);
    return [];
  }
};

const fetchSelfTimeTasks = async () => {
  try {
    const token = await AsyncStorage.getItem('token');
    if (!token) {
      return;
    }

    const myId = await AsyncStorage.getItem('userId');

    const response = await fetch(
      `${BASE_URL}/Task/personal?tab=&isTimeBased=true`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (response.status === 401 || !response.ok) {
      return;
    }

    const data = await response.json();
    const personal = Array.isArray(data?.data) ? data.data : [];

    // Personal tasks first, then group tasks assigned to me (no duplicates).
    const groupAssigned = await fetchAssignedGroupTimeTasks(token, myId);
    const seen = new Set();
    const list = [];

    [...personal, ...groupAssigned].forEach(task => {
      const key = String(task?.id);
      if (!task?.id || seen.has(key)) {
        return;
      }
      seen.add(key);
      list.push(task);
    });

    cachedTasks = list;

    scheduleNotifications(list);
  } catch (error) {
    console.log('Reminder fetch error:', error);
  }
};

const tick = async () => {
  const now = Date.now();

  for (const task of cachedTasks) {
    if (!task?.id || !task?.isTimeBased || isFinished(task)) {
      continue;
    }

    const dueAt = dueDateOf(task);
    if (!dueAt) {
      continue;
    }

    const diff = dueAt.getTime() - now;

    if (
      diff >= 0 &&
      diff <= ADVANCE_MINUTES * 60000 &&
      !(await hasFired(task.id, 'advance'))
    ) {
      await markFired(task.id, 'advance');
      navigate('ReminderAlarmScreen', { task, isAdvance: true });
      return; // one popup per tick
    }

    if (
      diff < 0 &&
      -diff <= DUE_GRACE_MINUTES * 60000 &&
      !(await hasFired(task.id, 'due'))
    ) {
      await markFired(task.id, 'due');
      navigate('ReminderAlarmScreen', { task, isAdvance: false });
      return;
    }
  }
};

export const startSelfTaskReminders = () => {
  ensureConfigured();

  fetchSelfTimeTasks().then(() => tick());

  refreshTimer = setInterval(fetchSelfTimeTasks, REFRESH_MS);
  watchdogTimer = setInterval(tick, WATCHDOG_MS);

  return () => {
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
    if (watchdogTimer) {
      clearInterval(watchdogTimer);
      watchdogTimer = null;
    }
    cancelAllLocalNotifications();
  };
};
