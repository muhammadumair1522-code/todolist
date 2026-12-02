import { useState, useEffect, useCallback } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { BASE_URL } from '../../config/api';
import { useTheme } from '../../context/ThemeContext';
import { Button, LoadingState, IconButton } from '../../components/ui';

/**
 * Schedule clash resolver.
 *
 * Two tasks sit side by side (stacked on mobile, columns on >= lg with the
 * "VS" divider between them) and the user marks one or both done.
 *
 * Note: `GET /Task/clashes` returns a BARE ARRAY, not the usual
 * `{ success, data }` envelope - `Array.isArray(data) ? data[0] : null` is
 * ported as-is because that is what the endpoint actually sends.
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

const ClashTaskScreen = ({ navigation, route }) => {
  const { isDark } = useTheme();

  const [t1, setT1] = useState(route?.params?.task1 || {});
  const [t2, setT2] = useState(route?.params?.task2 || {});
  const [loadingClash, setLoadingClash] = useState(
    !route?.params?.task1 || !route?.params?.task2,
  );

  const [task1Checked, setTask1Checked] = useState(false);
  const [task2Checked, setTask2Checked] = useState(false);
  const [resolving, setResolving] = useState(false);

  const fetchClashes = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      const response = await fetch(`${BASE_URL}/Task/clashes`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        if (response.status === 401) {
          Alert.alert('Session Expired', 'Please login again.', [
            { text: 'OK', onPress: () => goToLogin(navigation) },
          ]);
          return;
        }
        throw new Error(data?.message || 'Failed to load clashing tasks.');
      }

      const firstGroup = Array.isArray(data) ? data[0] : null;
      const clashTasks = firstGroup?.tasks || [];

      if (clashTasks.length < 2) {
        Alert.alert('No Clashes', 'There are no clashing tasks right now.', [
          { text: 'OK', onPress: () => navigation.navigate('HomeDashboard') },
        ]);
        return;
      }

      setT1(clashTasks[0]);
      setT2(clashTasks[1]);
    } catch (err) {
      console.log('Error fetching clashes:', err);
      Alert.alert('Error', err?.message || 'Failed to load clashing tasks.');
    } finally {
      setLoadingClash(false);
    }
  }, [navigation]);

  useEffect(() => {
    if (!route?.params?.task1 || !route?.params?.task2) {
      fetchClashes();
    }
  }, [route?.params?.task1, route?.params?.task2, fetchClashes]);

  const markTaskDone = async (taskId, token) => {
    if (!taskId) {
      throw new Error('Task ID is missing.');
    }

    const response = await fetch(`${BASE_URL}/Task/${taskId}/done`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    console.log(`Mark Task ${taskId} Done Response:`, data);

    if (!response.ok) {
      if (response.status === 401) {
        const error = new Error('Session expired. Please login again.');
        error.status = 401;
        throw error;
      }
      const error = new Error(
        data?.message || `Failed to mark task as done. (${response.status})`,
      );
      error.status = response.status;
      throw error;
    }

    return data || { success: true };
  };

  const resolveClash = async () => {
    if (!task1Checked && !task2Checked) {
      Alert.alert('Select a Task', 'Please select at least one task to resolve.');
      return;
    }

    if ((task1Checked && !t1.id) || (task2Checked && !t2.id)) {
      Alert.alert(
        'Error',
        'One of the selected tasks is missing an ID and cannot be resolved.',
      );
      return;
    }

    try {
      setResolving(true);

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      if (task1Checked) {
        await markTaskDone(t1.id, token);
      }

      if (task2Checked) {
        await markTaskDone(t2.id, token);
      }

      const resolvedNames = [task1Checked && t1.title, task2Checked && t2.title]
        .filter(Boolean)
        .join(' & ');

      Alert.alert('\u2705 Clash Resolved!', `"${resolvedNames}" marked as done.`, [
        { text: 'OK', onPress: () => navigation.navigate('HomeDashboard') },
      ]);
    } catch (err) {
      console.log('Error resolving clash:', err);

      if (err?.status === 401) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
      } else {
        Alert.alert('Error', err?.message || 'Failed to resolve tasks.');
      }
    } finally {
      setResolving(false);
    }
  };

  const markBothDone = async () => {
    if (!t1.id || !t2.id) {
      Alert.alert('Error', 'Both tasks must have a valid ID to resolve.');
      return;
    }

    try {
      setResolving(true);

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      await markTaskDone(t1.id, token);
      await markTaskDone(t2.id, token);

      setTask1Checked(true);
      setTask2Checked(true);

      Alert.alert(
        '\u2705 Both Tasks Resolved!',
        'Both clashing tasks marked as done.',
        [{ text: 'OK', onPress: () => navigation.navigate('HomeDashboard') }],
      );
    } catch (err) {
      console.log('Error marking both tasks done:', err);

      if (err?.status === 401) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
      } else {
        Alert.alert('Error', err?.message || 'Failed to resolve tasks.');
      }
    } finally {
      setResolving(false);
    }
  };

  const renderTaskCard = (task, checked, setChecked, label) => (
    <button
      type="button"
      onClick={() => setChecked(!checked)}
      disabled={resolving}
      aria-pressed={checked}
      className={`flex w-full flex-1 items-start gap-3.5 rounded-2xl border-2 p-4 text-left transition disabled:opacity-60 ${
        checked
          ? 'border-success bg-emerald-50 dark:bg-emerald-500/10'
          : 'border-slate-200 bg-white hover:border-accent dark:border-white/10 dark:bg-app-card-dark'
      }`}
    >
      <span
        className="mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-xl"
        style={{
          backgroundColor: checked
            ? 'rgba(22,163,74,0.12)'
            : 'rgba(2,132,199,0.10)',
          color: checked ? '#16A34A' : '#0284C7',
        }}
      >
        <Icon name="time-outline" size={20} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
          {label}
        </span>

        <span className="line-clamp-2-safe block text-[15px] font-bold leading-snug text-slate-900 dark:text-slate-50">
          {task.title || 'Unknown Task'}
        </span>

        <span className="mt-2 flex items-center gap-1.5 text-[12.5px] muted">
          <Icon name="calendar-outline" size={13} />
          {task.dueDate
            ? `${task.dueDate} ${task.dueTime || ''}`
            : 'No Due Date'}
        </span>

        {task.groupName ? (
          <span className="mt-1 flex items-center gap-1.5 text-[12.5px] font-medium text-accent">
            <Icon name="people-outline" size={13} />
            <span className="truncate">{task.groupName}</span>
          </span>
        ) : null}
      </span>

      <span
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition ${
          checked
            ? 'border-success bg-success text-white'
            : 'border-slate-300 text-transparent dark:border-white/20'
        }`}
      >
        <Icon name="checkmark-bold" size={14} />
      </span>
    </button>
  );

  if (loadingClash) {
    return (
      <div className="page">
        <LoadingState label="Detecting schedule clashes..." />
      </div>
    );
  }

  return (
    <div className="page max-w-4xl">
      {/* ---------------- Header ---------------- */}
      <div
        className="mb-6 flex items-center gap-3 rounded-2xl px-4 py-3.5 text-white shadow-card"
        style={{
          background: isDark
            ? 'linear-gradient(135deg,#7F1D1D 0%,#B91C1C 100%)'
            : 'linear-gradient(135deg,#DC2626 0%,#EF4444 100%)',
        }}
      >
        <button
          type="button"
          onClick={() => navigation.goBack()}
          disabled={resolving}
          aria-label="Go back"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 transition hover:bg-white/25 disabled:opacity-50"
        >
          <Icon name="arrow-back" size={20} />
        </button>

        <div className="flex flex-1 items-center gap-2">
          <Icon name="warning-outline" size={18} />
          <h1 className="text-[15px] font-extrabold uppercase tracking-wide">
            Schedule Clash
          </h1>
        </div>

        <IconButton
          icon="notifications-outline"
          label="Notifications"
          onClick={() => navigation.navigate('NotificationScreen')}
          className="text-white hover:bg-white/20 dark:text-white"
        />
      </div>

      {/* ---------------- Warning banner ---------------- */}
      <div className="mb-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 dark:border-red-500/20 dark:bg-red-500/10">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-red-100 text-danger dark:bg-red-500/20">
          <Icon name="alert-circle" size={22} />
        </span>

        <p className="text-[13.5px] font-medium leading-relaxed text-red-800 dark:text-red-300">
          These tasks are scheduled at the exact same time and require your
          resolution!
        </p>
      </div>

      {/* ---------------- Clash time chip ---------------- */}
      <div className="mb-5 flex justify-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-white px-4 py-2 text-[12.5px] font-bold text-danger shadow-sm dark:border-red-500/20 dark:bg-app-card-dark">
          <Icon name="time" size={14} />
          Clash Time: {t1.dueDate || 'N/A'} {t1.dueTime || ''}
        </span>
      </div>

      {/* ---------------- The two tasks ---------------- */}
      <div className="flex flex-col items-stretch gap-4 lg:flex-row">
        {renderTaskCard(t1, task1Checked, setTask1Checked, 'Task 1')}

        <div className="flex items-center justify-center gap-3 lg:flex-col">
          <span className="h-px flex-1 bg-slate-300 dark:bg-white/10 lg:h-auto lg:w-px lg:flex-1" />

          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-800 text-[12px] font-extrabold text-white dark:bg-white/15">
            VS
          </span>

          <span className="h-px flex-1 bg-slate-300 dark:bg-white/10 lg:h-auto lg:w-px lg:flex-1" />
        </div>

        {renderTaskCard(t2, task2Checked, setTask2Checked, 'Task 2')}
      </div>

      <p className="mt-5 text-center text-[12.5px] muted">
        Select a task card, then choose your resolution strategy below.
      </p>

      {/* ---------------- Actions ---------------- */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Button
          icon="checkmark-done-circle"
          loading={resolving}
          onClick={resolveClash}
          className="flex-1 py-3 uppercase tracking-wide"
        >
          Resolve Selected
        </Button>

        <Button
          variant="secondary"
          icon="double-checkmark"
          loading={resolving}
          onClick={markBothDone}
          className="flex-1 py-3 uppercase tracking-wide"
        >
          Mark Both As Done
        </Button>

        <Button
          variant="ghost"
          disabled={resolving}
          onClick={() => navigation.goBack()}
          className="py-3 uppercase tracking-wide"
        >
          Dismiss
        </Button>
      </div>

      {/* Screen-local quick links from the RN floating bar. The History entry
          still targets the unregistered TimeBasedHistoryScreen - preserved. */}
      <div className="mt-8 grid grid-cols-4 gap-1 rounded-2xl border border-slate-200 p-2 dark:border-white/5">
        {[
          {
            label: 'Home',
            icon: 'grid-outline',
            onClick: () => navigation.navigate('HomeDashboard'),
          },
          {
            label: 'Add Member',
            icon: 'person-add-outline',
            onClick: () => navigation.navigate('AddMember'),
          },
          {
            label: 'History',
            icon: 'time-outline',
            onClick: () => navigation.navigate('TimeBasedHistoryScreen'),
          },
          {
            label: 'Settings',
            icon: 'settings-outline',
            onClick: () => navigation.navigate('SettingScreen'),
          },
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
  );
};

export default ClashTaskScreen;
