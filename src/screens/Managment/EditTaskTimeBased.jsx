import { useState, useEffect } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { BASE_URL } from '../../config/api';
import { useTheme } from '../../context/ThemeContext';
import {
  Button,
  Field,
  IconButton,
  TaskTypePicker,
  TextArea,
  TextInput,
} from '../../components/ui';

/**
 * Edit a TIME BASED task.
 *
 * Note the payload difference from the Add screen, preserved as-is: the
 * update sends `dueTime` as HH:MM (no seconds) while creation sends
 * HH:MM:SS. The task is carried across when switching task type so nothing
 * typed is lost.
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

const EditTaskTimeBased = ({ navigation, route }) => {
  useTheme();

  const task = route?.params?.task;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date());

  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (task) {
      setTitle(task.title || '');
      setDescription(task.description || '');

      if (task.dueDate) {
        const parsedDate = new Date(task.dueDate);

        if (!isNaN(parsedDate.getTime())) {
          setDate(parsedDate);
        } else {
          setDate(new Date());
        }
      } else {
        setDate(new Date());
      }
    }
  }, [task]);

  const onChangeDate = value => {
    if (!value) return;

    const [year, month, day] = value.split('-').map(Number);

    const newDate = new Date(date);

    newDate.setFullYear(year);
    newDate.setMonth(month - 1);
    newDate.setDate(day);

    setDate(newDate);
  };

  const onChangeTime = value => {
    if (!value) return;

    const [hours, minutes] = value.split(':').map(Number);

    const newDate = new Date(date);

    newDate.setHours(hours);
    newDate.setMinutes(minutes);
    newDate.setSeconds(0);
    newDate.setMilliseconds(0);

    setDate(newDate);
  };

  const EditTimeBasedData = async () => {
    if (!task?.id) {
      Alert.alert('Error', 'Task information is missing.');
      return;
    }

    if (!title.trim() || !description.trim()) {
      Alert.alert('Error', 'Please fill all fields.');
      return;
    }

    try {
      setLoading(true);

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);

        return;
      }

      const dueDate =
        date.getFullYear() +
        '-' +
        String(date.getMonth() + 1).padStart(2, '0') +
        '-' +
        String(date.getDate()).padStart(2, '0');

      const dueTime =
        String(date.getHours()).padStart(2, '0') +
        ':' +
        String(date.getMinutes()).padStart(2, '0');

      const url = `${BASE_URL}/Managment/${task.id}`;

      console.log('Update Task URL:', url);

      const response = await fetch(url, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          dueDate: dueDate,
          dueTime: dueTime,
          isTimeBased: true,
        }),
      });

      let data;

      try {
        data = await response.json();
      } catch {
        data = null;
      }

      console.log('Update Time Task Status:', response.status);
      console.log('Update Time Task Response:', data);

      if (response.status === 401) {
        await AsyncStorage.removeItem('token');

        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);

        return;
      }

      if (response.ok && data?.success) {
        Alert.alert('Updated', data.message || 'Task updated successfully.', [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);

        return;
      }

      Alert.alert(
        'Error',
        data?.message ||
          data?.error ||
          `Failed to update task. Status: ${response.status}`,
      );
    } catch (error) {
      console.log('Update Time Task Error:', error);

      if (
        error?.message?.includes('Network request failed') ||
        error instanceof TypeError
      ) {
        Alert.alert(
          'Connection Error',
          'Unable to connect to the server. Please check your API URL and network connection.',
        );
      } else {
        Alert.alert('Error', error?.message || 'Server not reachable.');
      }
    } finally {
      setLoading(false);
    }
  };

  const switchToNonTimeBased = () => {
    navigation.navigate('EditTaskNonTimeBased', {
      task: {
        ...task,
        title,
        description,
        dueDate: date.toISOString(),
      },
    });
  };

  const switchToLocationBased = () => {
    navigation.navigate('EditTaskLocationBased', {
      task: {
        ...task,
        title,
        description,
      },
    });
  };

  const onSubmit = event => {
    event.preventDefault();
    EditTimeBasedData();
  };

  const dateValue =
    date.getFullYear() +
    '-' +
    String(date.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(date.getDate()).padStart(2, '0');

  const timeValue =
    String(date.getHours()).padStart(2, '0') +
    ':' +
    String(date.getMinutes()).padStart(2, '0');

  return (
    <div className="page max-w-5xl">
      {/* ---------------- Header ---------------- */}
      <div className="mb-6 flex items-center gap-3">
        <IconButton
          icon="arrow-back"
          label="Go back"
          onClick={() => navigation.goBack()}
        />

        <div>
          <h1 className="page-title">Edit Task</h1>
          <p className="mt-1 text-[13px] muted">Time based</p>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
      >
        {/* ============ Left ============ */}
        <div className="min-w-0 space-y-5">
          <section className="card space-y-5 p-5">
            <Field label="Task Title" htmlFor="ett-title">
              <TextInput
                id="ett-title"
                value={title}
                onChange={event => setTitle(event.target.value)}
                placeholder="Enter title"
              />
            </Field>

            <Field label="Description" htmlFor="ett-description">
              <TextArea
                id="ett-description"
                rows={4}
                value={description}
                onChange={event => setDescription(event.target.value)}
                placeholder="Enter description"
              />
            </Field>
          </section>

          <TaskTypePicker
            value="time"
            disabled={loading}
            onChange={next => {
              if (next === 'non') switchToNonTimeBased();
              if (next === 'location') switchToLocationBased();
            }}
          />
        </div>

        {/* ============ Right ============ */}
        <div className="space-y-5">
          <section className="card p-5">
            <h3 className="section-title mb-3">Date &amp; Time</h3>

            <div className="space-y-4">
              <Field label="Due Date" htmlFor="ett-date">
                <div className="relative">
                  <Icon
                    name="calendar-outline"
                    size={18}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-accent"
                  />
                  <input
                    id="ett-date"
                    type="date"
                    value={dateValue}
                    onChange={event => onChangeDate(event.target.value)}
                    className="field-input pl-10"
                  />
                </div>
              </Field>

              <Field label="Due Time" htmlFor="ett-time">
                <div className="relative">
                  <Icon
                    name="time-outline"
                    size={18}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-accent"
                  />
                  <input
                    id="ett-time"
                    type="time"
                    value={timeValue}
                    onChange={event => onChangeTime(event.target.value)}
                    className="field-input pl-10"
                  />
                </div>
              </Field>
            </div>
          </section>

          <div className="flex gap-3">
            <Button
              type="button"
              variant="secondary"
              disabled={loading}
              onClick={() => navigation.goBack()}
              className="flex-1 py-3 uppercase tracking-wide"
            >
              Cancel
            </Button>

            <Button
              type="submit"
              loading={loading}
              disabled={loading}
              className="flex-1 py-3 uppercase tracking-wide"
            >
              Save Changes
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default EditTaskTimeBased;
