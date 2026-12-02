import { useState } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { BASE_URL } from '../../config/api';
import { useTheme } from '../../context/ThemeContext';
import { Badge, Button, IconButton } from '../../components/ui';

/**
 * Group task detail: pick it up, ignore it, or delete it.
 *
 * NOTE: `DeleteTask` calls `DELETE /api/Task/{id}`. That route does not exist
 * on the backend - the real one is `DELETE /api/Task/task/{id}` - so the call
 * 404s and the user sees "Failed to delete task". This is preserved verbatim
 * per the brief; it is documented in the code review rather than fixed here.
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

const TaskGroupOverviewScreen = ({ navigation, route }) => {
  useTheme();

  const { task } = route?.params || {};

  const taskTitle = task?.title || 'Group Task';

  const alreadyPicked =
    String(task?.status || '').toLowerCase() === 'done' ||
    String(task?.status || '').toLowerCase() === 'completed' ||
    Boolean(task?.isCompleted) ||
    (task?.assignedTo !== null && task?.assignedTo !== undefined);

  const [picked, setPicked] = useState(alreadyPicked);
  const [loading, setLoading] = useState(false);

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
      console.log('Token Error:', error);
      return null;
    }
  };

  const PickTaskByMe = async () => {
    if (!task?.id) {
      Alert.alert('Error', 'Task ID is missing.');
      return;
    }

    try {
      setLoading(true);

      const token = await getToken();

      if (!token) {
        return;
      }

      const response = await fetch(`${BASE_URL}/Task/${task.id}/pick`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      let data = {};

      try {
        data = await response.json();
      } catch {
        data = {};
      }

      console.log('Pick Task Response:', data);

      if (response.status === 401) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);

        return;
      }

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to pick task');
      }

      setPicked(true);

      Alert.alert(
        '\u2705 Task Picked!',
        `"${task.title || 'Task'}" has been picked. Other group members have been notified.`,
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
      console.log('Pick Task Error:', error);

      Alert.alert('Error', error?.message || 'Unable to connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  const IgnoreTaskByMe = async () => {
    if (!task?.id) {
      Alert.alert('Error', 'Task ID is missing.');
      return;
    }

    try {
      setLoading(true);

      const token = await getToken();

      if (!token) {
        return;
      }

      const response = await fetch(`${BASE_URL}/Task/${task.id}/ignore`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      let data = {};

      try {
        data = await response.json();
      } catch {
        data = {};
      }

      console.log('Ignore Task Response:', data);

      if (response.status === 401) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);

        return;
      }

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to ignore task');
      }

      Alert.alert(
        'Task Ignored',
        `"${task.title || 'Task'}" has been ignored. Other group members have been notified.`,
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
      console.log('Ignore Task Error:', error);

      Alert.alert('Error', error?.message || 'Unable to connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  const DeleteTask = async () => {
    if (!task?.id) {
      Alert.alert('Error', 'Task ID is missing.');
      return;
    }

    Alert.alert('Delete Task', 'Are you sure you want to delete this task?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            setLoading(true);

            const token = await getToken();

            if (!token) {
              return;
            }

            const response = await fetch(`${BASE_URL}/Task/${task.id}`, {
              method: 'DELETE',
              headers: {
                Accept: 'application/json',
                Authorization: `Bearer ${token}`,
              },
            });

            let data = {};

            try {
              data = await response.json();
            } catch {
              data = {};
            }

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
              '\u2705 Deleted!',
              `"${task.title || 'Task'}" has been deleted successfully.`,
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
            console.log('Delete Task Error:', error);

            Alert.alert(
              'Error',
              error?.message || 'Unable to connect to the server.',
            );
          } finally {
            setLoading(false);
          }
        },
      },
    ]);
  };

  const isDone =
    String(task?.status || '').toLowerCase() === 'done' ||
    String(task?.status || '').toLowerCase() === 'completed' ||
    Boolean(task?.isCompleted);

  const statusLabel = isDone ? 'Completed' : picked ? 'Picked' : 'Pending';

  const statusTone = isDone ? 'success' : picked ? 'accent' : 'warning';

  return (
    <div className="page max-w-3xl">
      {/* ---------------- Header ---------------- */}
      <div className="mb-6 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <IconButton
            icon="arrow-back"
            label="Go back"
            onClick={() => navigation.goBack()}
          />
          <h1 className="page-title truncate">{taskTitle}</h1>
        </div>

        <IconButton
          icon="trash-outline"
          label="Delete task"
          onClick={DeleteTask}
          disabled={loading}
          className="text-danger hover:bg-red-50 dark:hover:bg-red-500/10"
        />
      </div>

      {/* ---------------- Hero ---------------- */}
      <section className="card flex flex-col items-center p-6 text-center sm:p-8">
        <span className="mb-4 grid h-20 w-20 place-items-center rounded-2xl bg-accent/10 text-accent">
          <Icon name="document-text-outline" size={38} />
        </span>

        <h2 className="text-xl font-extrabold leading-snug tracking-tight text-slate-900 dark:text-slate-50 sm:text-2xl">
          {taskTitle}
        </h2>

        <p className="mt-1.5 text-[13px] muted">
          {task?.createdByName
            ? `Created by: ${task.createdByName}`
            : 'Group Task'}
        </p>

        <Badge tone={statusTone} className="mt-4 px-3.5 py-1.5 text-[12px]">
          {statusLabel}
        </Badge>
      </section>

      {/* ---------------- Pick / ignore ---------------- */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <Button
          loading={loading}
          disabled={loading || picked}
          onClick={PickTaskByMe}
          className="flex-1 py-3.5 uppercase tracking-wide"
        >
          {picked ? '\u2713 Already Picked' : 'Pick'}
          {!picked && !loading ? <Icon name="checkmark" size={18} /> : null}
        </Button>

        <Button
          variant="secondary"
          disabled={loading}
          onClick={IgnoreTaskByMe}
          className="flex-1 py-3.5 uppercase tracking-wide"
        >
          Ignore
          <Icon name="close" size={18} />
        </Button>
      </div>

      {/* ---------------- Description ---------------- */}
      <section className="card mt-5 p-5 sm:p-6">
        <h3 className="mb-3 flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-slate-50">
          <Icon name="clipboard-outline" size={20} className="text-accent" />
          Task Description
        </h3>

        <p className="whitespace-pre-line text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
          {task?.description || 'No description available for this task.'}
        </p>

        {task?.dueDate ? (
          <div className="mt-4 flex items-center gap-2 text-[13px] muted">
            <Icon name="calendar-outline" size={16} />
            {task.dueDate}
            {task?.dueTime ? `  \u2022  ${String(task.dueTime).slice(0, 5)}` : ''}
          </div>
        ) : null}

        {task?.assignedToName ? (
          <div className="mt-2 flex items-center gap-2 text-[13px] muted">
            <Icon name="person-outline" size={16} />
            Picked by: {task.assignedToName}
          </div>
        ) : null}
      </section>

      {/* ---------------- Delete ---------------- */}
      <Button
        variant="secondary"
        icon="trash-outline"
        disabled={loading}
        onClick={DeleteTask}
        className="mt-5 w-full border-danger/40 py-3.5 uppercase tracking-wide text-danger hover:bg-red-50 dark:hover:bg-red-500/10"
      >
        Delete Task
      </Button>

      {/* Screen-local quick links from the RN bottom bar. History still
          targets the unregistered TimeBasedHistoryScreen - preserved. */}
      <div className="mt-8 grid grid-cols-4 gap-1 rounded-2xl border border-slate-200 p-2 dark:border-white/5">
        {[
          {
            label: 'Home',
            icon: 'home-outline',
            onClick: () => navigation.navigate('HomeDashboard'),
          },
          {
            label: 'Contacts',
            icon: 'people-outline',
            onClick: () => navigation.navigate('ContactScreen'),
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

export default TaskGroupOverviewScreen;
