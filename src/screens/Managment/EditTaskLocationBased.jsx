import { useCallback, useState } from 'react';

import { Alert } from '../../lib/alert';

import { useFocusEffect } from '../../navigation/hooks';
import { useTheme } from '../../context/ThemeContext';
import { putJson } from '../../services/locationApi';
import LocationCard from '../../components/LocationCard';
import { takePickedLocation } from '../../services/locationPicker';
import { DEFAULT_GEOFENCE_RADIUS_METERS } from '../../services/location';
import {
  Button,
  Field,
  IconButton,
  TaskTypePicker,
  TextArea,
  TextInput,
} from '../../components/ui';

/**
 * Edit a LOCATION BASED task.
 *
 * Same three-radio family as the Add screens. Carries the task through from
 * whichever screen the user arrived from, so nothing typed is lost when
 * switching between task types.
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

const EditTaskLocationBased = ({ navigation, route }) => {
  useTheme();

  const task = route?.params?.task;

  const [title, setTitle] = useState(task?.title || '');
  const [description, setDescription] = useState(task?.description || '');
  const [loading, setLoading] = useState(false);

  const [geofence, setGeofence] = useState({
    latitude: task?.latitude ?? task?.Latitude ?? null,
    longitude: task?.longitude ?? task?.Longitude ?? null,
    accuracy: null,
    geofenceRadiusMeters:
      task?.geofenceRadiusMeters ??
      task?.GeofenceRadiusMeters ??
      DEFAULT_GEOFENCE_RADIUS_METERS,
    geofenceEnabled: task?.geofenceEnabled ?? task?.GeofenceEnabled ?? true,
  });

  const hasPlace = geofence.latitude !== null && geofence.longitude !== null;

  useFocusEffect(
    useCallback(() => {
      const picked = takePickedLocation();

      if (picked) {
        setGeofence(current => ({ ...current, ...picked }));
      }
    }, []),
  );

  const carriedTask = {
    ...task,
    title,
    description,
  };

  const switchToTimeBased = () => {
    navigation.navigate('EditTaskTimeBased', { task: carriedTask });
  };

  const switchToNonTimeBased = () => {
    navigation.navigate('EditTaskNonTimeBased', { task: carriedTask });
  };

  const saveTask = async () => {
    if (!task?.id) {
      Alert.alert('Error', 'This task could not be loaded.');
      return;
    }

    if (!title.trim()) {
      Alert.alert('Missing Title', 'Please enter a task title.');
      return;
    }

    if (!description.trim()) {
      Alert.alert('Missing Description', 'Please enter a task description.');
      return;
    }

    if (!hasPlace) {
      Alert.alert(
        'Set a Reminder Place',
        'Tap "Use my current location" so the task knows where to remind you.',
      );
      return;
    }

    try {
      setLoading(true);

      const data = await putJson(`/Managment/${task.id}`, {
        title: title.trim(),
        description: description.trim(),

        dueDate: null,
        dueTime: null,
        isTimeBased: false,

        latitude: geofence.latitude,
        longitude: geofence.longitude,
        geofenceRadiusMeters: geofence.geofenceRadiusMeters,
        geofenceEnabled: geofence.geofenceEnabled && hasPlace,
      });

      if (!data?.success) {
        throw new Error(data?.message || 'Failed to update task.');
      }

      Alert.alert('Updated', data.message || 'Task updated successfully.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (error) {
      if (error?.isSessionExpired) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      if (error?.kind === 'network') {
        Alert.alert('Connection Error', 'Could not reach the server.');
        return;
      }

      Alert.alert('Error', error?.message || 'Failed to update task.');
    } finally {
      setLoading(false);
    }
  };

  const canSubmit =
    !loading && Boolean(title.trim()) && Boolean(description.trim()) && hasPlace;

  const onSubmit = event => {
    event.preventDefault();
    saveTask();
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
          <p className="mt-1 text-[13px] muted">Location based</p>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
      >
        <div className="min-w-0 space-y-5">
          <TaskTypePicker
            value="location"
            disabled={loading}
            onChange={next => {
              if (next === 'time') switchToTimeBased();
              if (next === 'non') switchToNonTimeBased();
            }}
          />

          <section className="card space-y-5 p-5">
            <Field label="Task Title" htmlFor="edit-title">
              <TextInput
                id="edit-title"
                value={title}
                onChange={event => setTitle(event.target.value)}
                placeholder="Task title"
                disabled={loading}
              />
            </Field>

            <Field label="Description" htmlFor="edit-description">
              <TextArea
                id="edit-description"
                rows={4}
                value={description}
                onChange={event => setDescription(event.target.value)}
                placeholder="What needs to be done at this place?"
                disabled={loading}
              />
            </Field>
          </section>
        </div>

        <div className="space-y-5">
          <LocationCard
            value={geofence}
            onChange={patch => setGeofence(current => ({ ...current, ...patch }))}
            navigation={navigation}
          />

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
              disabled={!canSubmit}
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

export default EditTaskLocationBased;
