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
 * Edit a NON-TIME BASED task: title, description and a due date only.
 *
 * `PUT /Managment/{id}` is sent without a `dueTime`, which is how the RN app
 * clears the time slot when converting a timed task to a full-day one.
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

const toDateOnlyString = d => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const EditTaskNonTimeBased = ({ navigation, route }) => {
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
        }
      }
    }
  }, [task]);

  const onChangeDate = value => {
    if (!value) return;

    const [year, month, day] = value.split('-').map(Number);

    setDate(new Date(year, month - 1, day));
  };

  const EditNonTimeBasedData = async () => {
    if (!title.trim() || !description.trim()) {
      Alert.alert('Error', 'Please fill all fields');
      return;
    }

    if (!task?.id) {
      Alert.alert('Error', 'Task ID is missing');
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

      const response = await fetch(`${BASE_URL}/Managment/${task.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          dueDate: toDateOnlyString(date),
          isTimeBased: false,
        }),
      });

      console.log('Update Task Status:', response.status);

      let data;
      try {
        data = await response.json();
      } catch {
        data = null;
      }

      console.log('Update Task Response:', data);

      if (response.status === 401) {
        await AsyncStorage.removeItem('token');

        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      if (response.ok && data?.success) {
        Alert.alert('Success', data.message || 'Task updated successfully.', [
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
      console.log('Update Task Error:', error);

      Alert.alert('Error', error?.message || 'Server not reachable.');
    } finally {
      setLoading(false);
    }
  };

  const switchToTimeBased = () => {
    navigation.navigate('EditTaskTimeBased', {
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
    EditNonTimeBasedData();
  };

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
          <p className="mt-1 text-[13px] muted">Non-time based</p>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
      >
        {/* ============ Left ============ */}
        <div className="min-w-0 space-y-5">
          <section className="card space-y-5 p-5">
            <Field label="Task Title" htmlFor="entb-title">
              <TextInput
                id="entb-title"
                value={title}
                onChange={event => setTitle(event.target.value)}
                placeholder="Enter title"
              />
            </Field>

            <Field label="Description" htmlFor="entb-description">
              <TextArea
                id="entb-description"
                rows={4}
                value={description}
                onChange={event => setDescription(event.target.value)}
                placeholder="Enter description"
              />
            </Field>
          </section>

          <TaskTypePicker
            value="non"
            disabled={loading}
            onChange={next => {
              if (next === 'time') switchToTimeBased();
              if (next === 'location') switchToLocationBased();
            }}
          />
        </div>

        {/* ============ Right ============ */}
        <div className="space-y-5">
          <section className="card p-5">
            <h3 className="section-title mb-3">Due Date</h3>

            <Field label="Date" htmlFor="entb-date">
              <div className="relative">
                <Icon
                  name="calendar-outline"
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-accent"
                />
                <input
                  id="entb-date"
                  type="date"
                  value={toDateOnlyString(date)}
                  onChange={event => onChangeDate(event.target.value)}
                  className="field-input pl-10"
                />
              </div>
            </Field>

            <p className="mt-3 rounded-xl bg-slate-100 px-3.5 py-2.5 text-[12.5px] muted dark:bg-white/5">
              Saving without a time converts this into a full-day task.
            </p>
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

export default EditTaskNonTimeBased;
