import { useCallback, useState } from 'react';

import { Alert } from '../../lib/alert';

import { useFocusEffect } from '../../navigation/hooks';
import { useTheme } from '../../context/ThemeContext';
import { postJson } from '../../services/locationApi';
import LocationCard from '../../components/LocationCard';
import { takePickedLocation } from '../../services/locationPicker';
import { DEFAULT_GEOFENCE_RADIUS_METERS } from '../../services/location';
import { Button, Field, IconButton, TaskTypePicker, TextArea, TextInput } from '../../components/ui';
import AssignTaskTo, { SELF_TARGET, useAssignTargets } from '../../components/AssignTaskTo';
import {
  assignmentButtons,
  assignmentPayload,
  describeAssignment,
} from '../../services/assignTask';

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

/**
 * Add a LOCATION BASED task.
 *
 * Same family as AddTaskTimeBased / AddTaskNonTimeBased - the three radios
 * switch between the three task types.
 *
 * The difference: this task has no date and no time. Its trigger is the
 * place you save. The browser raises "you are near this place" when you come
 * back within the radius, and the task shows up in the Non-Time lists
 * (isTimeBased = false).
 */
const AddTaskLocationBased = ({ navigation, route }) => {
  useTheme();

  // ---- Assign Task To (Myself / registered contact / group) ----
  const routeGroupId = route?.params?.groupId || null;

  const {
    contacts: assignContacts,
    groups: assignGroups,
    loading: assignLoading,
    error: assignError,
  } = useAssignTargets();

  const [assignTarget, setAssignTarget] = useState(
    routeGroupId
      ? {
          type: 'group',
          id: Number(routeGroupId),
          label: route?.params?.groupName || 'Group',
        }
      : SELF_TARGET,
  );

  const assignedUserId = assignTarget.type === 'user' ? assignTarget.id : null;

  // A group picked in "Assign Task To" makes this a group task, exactly like
  // a group opened from the Groups screen.
  const groupIdParam = assignTarget.type === 'group' ? assignTarget.id : null;

  const isGroupTask =
    groupIdParam !== null &&
    groupIdParam !== undefined &&
    String(groupIdParam).trim() !== '';

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [requireAllArrive, setRequireAllArrive] = useState(false);
  const [loading, setLoading] = useState(false);

  const [geofence, setGeofence] = useState({
    latitude: null,
    longitude: null,
    accuracy: null,
    geofenceRadiusMeters: DEFAULT_GEOFENCE_RADIUS_METERS,
    geofenceEnabled: true,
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

  const handleTimeBasedNavigation = () => {
    const params = {};

    if (isGroupTask) {
      params.groupId = Number(groupIdParam);
    }

    navigation.navigate('AddTaskTimeBased', params);
  };

  const handleNonTimeBasedNavigation = () => {
    const params = {};

    if (isGroupTask) {
      params.groupId = Number(groupIdParam);
    }

    navigation.navigate('AddTaskNonTimeBased', params);
  };

  const AddTask = async () => {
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

      const data = await postJson('/Managment/task', {
        title: title.trim(),
        description: description.trim(),

        dueDate: null,
        dueTime: null,
        isTimeBased: false,

        groupId: isGroupTask ? Number(groupIdParam) : null,

        latitude: geofence.latitude,
        longitude: geofence.longitude,
        geofenceRadiusMeters: geofence.geofenceRadiusMeters,
        geofenceEnabled: geofence.geofenceEnabled && hasPlace,

        // Group place task: alert only when every registered member has arrived.
        requireAllArrive: isGroupTask && hasPlace && requireAllArrive,

        // Registered user the task is handed to (server sets AssignedTo).
        ...assignmentPayload(assignTarget),
      });

      if (!data?.success) {
        throw new Error(data?.message || 'Failed to create task.');
      }

      // Hand the task to the chosen person (or fall back to forwarding).
      const assignment = describeAssignment({ responseData: data, target: assignTarget });
      const assignmentNote = assignment.note;

      Alert.alert(
        'Success',
        (data.message || 'Task created successfully.') + assignmentNote,
        assignmentButtons({ navigation, whatsappUrl: assignment.whatsappUrl }));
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

      Alert.alert('Error', error?.message || 'Failed to create task.');
    } finally {
      setLoading(false);
    }
  };

  const canSubmit =
    !loading && Boolean(title.trim()) && Boolean(description.trim()) && hasPlace;

  const onSubmit = event => {
    event.preventDefault();
    AddTask();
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
          <h1 className="page-title">New Task</h1>
          <p className="mt-1 text-[13px] muted">
            {isGroupTask ? 'Group task' : 'Personal task'} &middot; location
            based
          </p>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
      >
        {/* ============ Left ============ */}
        <div className="min-w-0 space-y-5">
          <TaskTypePicker
            value="location"
            disabled={loading}
            onChange={next => {
              if (next === 'time') handleTimeBasedNavigation();
              if (next === 'non') handleNonTimeBasedNavigation();
            }}
          />

          <section className="card space-y-5 p-5">
            <Field label="Task Title" htmlFor="task-title">
              <TextInput
                id="task-title"
                placeholder="e.g. Buy groceries"
                value={title}
                onChange={event => setTitle(event.target.value)}
                disabled={loading}
              />
            </Field>

            <Field label="Description" htmlFor="task-description">
              <TextArea
                id="task-description"
                rows={4}
                placeholder="What needs to be done at this place?"
                value={description}
                onChange={event => setDescription(event.target.value)}
                disabled={loading}
              />
            </Field>
          </section>
          
          <AssignTaskTo
            value={assignTarget}
            onChange={setAssignTarget}
            contacts={assignContacts}
            groups={assignGroups}
            loading={assignLoading}
            error={assignError}
            disabled={loading}
          />
        </div>

        {/* ============ Right ============ */}
        <div className="space-y-5">
          <LocationCard
            value={geofence}
            onChange={patch => setGeofence(current => ({ ...current, ...patch }))}
            navigation={navigation}
          />

          {isGroupTask && hasPlace ? (
            <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4">
              <input
                type="checkbox"
                className="mt-1"
                checked={requireAllArrive}
                disabled={loading}
                onChange={event => setRequireAllArrive(event.target.checked)}
              />
              <span>
                <span className="block text-[14px] font-semibold text-slate-800">
                  Alert me only when everyone has arrived
                </span>
                <span className="mt-1 block text-[12px] text-slate-500">
                  Every member gets a "go to this place" alert now. You get one alert when every registered member is at the place.
                </span>
              </span>
            </label>
          ) : null}

          {isGroupTask && hasPlace && !requireAllArrive && !assignedUserId ? (
            <p className="rounded-2xl bg-sky-50 px-4 py-3 text-[13px] text-sky-800">
              Any one member can pick this task. The first member to pick it takes it, and the others and the managers are told.
            </p>
          ) : null}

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
              Add Task
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default AddTaskLocationBased;
