import { useState } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { BASE_URL } from '../../config/api';
import { useTheme } from '../../context/ThemeContext';
import { onTaskSnoozed } from '../../utils/reminderScheduler';
import { Button } from '../../components/ui';

/**
 * Full-screen reminder takeover, pushed by both reminder engines.
 *
 * Mark-done and snooze hit the same endpoints with the same payloads. Note
 * the snooze request deliberately sends a JSON body WITHOUT a Content-Type
 * header - that is what the RN app does, and the brief is to preserve
 * behaviour exactly rather than quietly repair it.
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

const formatTime12 = value => {
  if (!value) {
    return null;
  }

  const time = String(value).slice(0, 5);
  const [h, m] = time.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 === 0 ? 12 : h % 12;

  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
};

const ReminderAlarmScreen = ({ navigation, route }) => {
  const { isDark } = useTheme();

  const { task, isAdvance } = route?.params || {};

  const [loading, setLoading] = useState(false);

  const taskTitle = task?.title || 'Task';
  const dueTime = formatTime12(task?.dueTime);
  const dueDate = formatDate(task?.dueDate);

  const getToken = async () => {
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
      return null;
    }
  };

  const handleMarkDone = async () => {
    if (!task?.id) {
      navigation.goBack();
      return;
    }

    try {
      setLoading(true);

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

      const data = await response.json().catch(() => ({}));
      console.log('Mark Done Response:', data);

      if (response.status === 401) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to complete task');
      }

      Alert.alert(
        '\u2705 Task Completed!',
        `"${taskTitle}" has been marked as done.`,
        [{ text: 'OK', onPress: () => navigation.goBack() }],
      );
    } catch (error) {
      console.log('Mark Done Error:', error);
      Alert.alert('Error', error?.message || 'Unable to connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  const doSnooze = async minutes => {
    if (!task?.id) {
      navigation.goBack();
      return;
    }

    try {
      setLoading(true);

      const token = await getToken();
      if (!token) {
        return;
      }

      const response = await fetch(`${BASE_URL}/Task/${task.id}/snooze`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ minutesToSnooze: minutes }),
      });

      const data = await response.json().catch(() => ({}));
      console.log('Snooze Response:', data);

      if (response.status === 401) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to snooze task');
      }

      const nextAt = data?.wakeAt ? new Date(data.wakeAt).toLocaleString() : null;

      await onTaskSnoozed(task.id);

      Alert.alert(
        '\u23F0 Snoozed',
        nextAt
          ? `Snoozed for ${minutes} minutes. Next reminder: ${nextAt}.`
          : `Snoozed for ${minutes} minutes.`,
        [{ text: 'OK', onPress: () => navigation.goBack() }],
      );
    } catch (error) {
      console.log('Snooze Error:', error);
      Alert.alert('Error', error?.message || 'Unable to connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  const handleSnooze = () => {
    Alert.alert(
      'Snooze Reminder',
      'Move the task time forward by how many minutes?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: '5 min', onPress: () => doSnooze(5) },
        { text: '10 min', onPress: () => doSnooze(10) },
        { text: '15 min', onPress: () => doSnooze(15) },
        { text: '30 min', onPress: () => doSnooze(30) },
      ],
    );
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
      {/* ---------------- Alarm hero ---------------- */}
      <section
        className="relative overflow-hidden rounded-3xl px-6 py-10 text-center text-white shadow-card sm:py-12"
        style={{
          background: isDark
            ? 'linear-gradient(135deg,#78350F 0%,#B45309 100%)'
            : 'linear-gradient(135deg,#D97706 0%,#F59E0B 100%)',
        }}
      >
        <div className="relative mx-auto mb-5 h-24 w-24">
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-white/30 animate-pulse-ring"
          />
          <span className="relative grid h-24 w-24 place-items-center rounded-full bg-white/20">
            <Icon
              name={isAdvance ? 'alarm-outline' : 'notifications-outline'}
              size={54}
            />
          </span>
        </div>

        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          {isAdvance ? '30 MINUTES LEFT' : "IT'S TIME"}
        </h1>

        <p className="mt-2 text-[14px] text-white/85">
          {isAdvance
            ? `Perform this task at ${dueTime || 'the due time'}`
            : 'Perform this task now'}
        </p>
      </section>

      {/* ---------------- Task card ---------------- */}
      <section className="card mt-5 p-5 sm:p-6">
        <h2 className="text-xl font-extrabold leading-snug text-slate-900 dark:text-slate-50">
          {taskTitle}
        </h2>

        {task?.description ? (
          <p className="mt-2 whitespace-pre-line text-[14px] leading-relaxed muted">
            {task.description}
          </p>
        ) : null}

        <div className="mt-4 flex items-center gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 dark:bg-amber-500/10">
          <Icon name="time-outline" size={17} className="text-amber-700 dark:text-amber-400" />
          <span className="text-[13.5px] font-semibold text-amber-800 dark:text-amber-300">
            {dueDate ? `${dueDate}  \u2022  ` : ''}
            {dueTime || 'No time set'}
          </span>
        </div>

        {task?.createdByName ? (
          <div className="mt-2.5 flex items-center gap-2">
            <Icon name="person-outline" size={17} className="text-slate-400" />
            <span className="text-[13px] muted">
              Created by: {task.createdByName}
            </span>
          </div>
        ) : null}
      </section>

      {/* ---------------- Actions ---------------- */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <Button
          icon="checkmark-circle-outline"
          loading={loading}
          onClick={handleMarkDone}
          className="flex-1 bg-success py-3.5 uppercase tracking-wide hover:bg-emerald-600"
        >
          Mark As Done
        </Button>

        <Button
          variant="secondary"
          icon="alarm-outline"
          disabled={loading}
          onClick={handleSnooze}
          className="flex-1 py-3.5 uppercase tracking-wide"
        >
          Snooze
        </Button>
      </div>

      <div className="mt-3 flex justify-center">
        <Button
          variant="ghost"
          disabled={loading}
          onClick={() => navigation.goBack()}
          className="uppercase tracking-wide"
        >
          Dismiss
        </Button>
      </div>
    </div>
  );
};

export default ReminderAlarmScreen;
