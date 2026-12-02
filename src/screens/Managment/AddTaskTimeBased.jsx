import { useCallback, useEffect, useState } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { useFocusEffect } from '../../navigation/hooks';
import { useTheme } from '../../context/ThemeContext';
import { BASE_URL } from '../../config/api';
import MentionMembers from '../../components/MentionMembers';
import AssignTaskTo, {
  SELF_TARGET,
  useAssignTargets,
} from '../../components/AssignTaskTo';
import {
  assignmentButtons,
  assignmentPayload,
  describeAssignment,
} from '../../services/assignTask';
import LocationCard from '../../components/LocationCard';
import { takePickedLocation } from '../../services/locationPicker';
import { DEFAULT_GEOFENCE_RADIUS_METERS } from '../../services/location';
import {
  Button,
  Field,
  IconButton,
  Switch,
  TaskTypePicker,
  TextArea,
  TextInput,
} from '../../components/ui';

/**
 * Add a TIME BASED task.
 *
 * Everything about the request flow is preserved: create the task, read the
 * new id out of whichever of the four shapes the API used, then (group tasks
 * only) POST the mentions and re-read them for verification. The success
 * message assembly, including the "no members were mentioned" variants, is
 * byte-for-byte the same.
 *
 * WEB PORT NOTE: `@react-native-community/datetimepicker` is replaced by
 * native `<input type="date">` and `<input type="time">`. They edit the same
 * single `date` Date object through the same setFullYear/setHours logic, so
 * `dueDate` (YYYY-MM-DD) and `dueTime` (HH:MM:SS) reach the API unchanged.
 */
const AddTaskTimeBased = ({ navigation, route }) => {
  useTheme();

  const [taskType, setTaskType] = useState('time');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const [date, setDate] = useState(new Date());

  const [loading, setLoading] = useState(false);

  const [groupMembers, setGroupMembers] = useState([]);
  const [selectedMentionMembers, setSelectedMentionMembers] = useState([]);
  const [showMentionModal, setShowMentionModal] = useState(false);
  const [membersLoading, setMembersLoading] = useState(false);

  const routeGroupId = route?.params?.groupId || null;

  // ---- NEW: assign-to target (Myself / a contact / a group) ----
  const {
    contacts: assignContacts,
    groups: assignGroups,
    loading: assignLoading,
    error: assignError,
  } = useAssignTargets();

  const [assignTarget, setAssignTarget] = useState(
    routeGroupId
      ? { type: 'group', id: Number(routeGroupId), label: route?.params?.groupName || 'Group' }
      : SELF_TARGET,
  );

  // The effective group id now comes from EITHER the route (arrived from a
  // Group Dashboard) or the dropdown. Everything downstream - the mention
  // picker, the payload, the success message - keys off this.
  const groupIdParam =
    assignTarget.type === 'group' ? assignTarget.id : null;

  const assignedUserId = assignTarget.type === 'user' ? assignTarget.id : null;

  // ---- NEW: optional place reminder on a TIME BASED task ----
  // The API already accepts latitude/longitude/radius alongside dueDate and
  // dueTime (CreateTaskDto), and GET /Task/geofences does not filter on
  // isTimeBased - so a timed task with a geofence is watched by
  // GeofenceWatcher exactly like a location-based one. No backend change.
  const [placeEnabled, setPlaceEnabled] = useState(false);

  const [geofence, setGeofence] = useState({
    latitude: null,
    longitude: null,
    accuracy: null,
    geofenceRadiusMeters: DEFAULT_GEOFENCE_RADIUS_METERS,
    geofenceEnabled: true,
  });

  const hasPlace = geofence.latitude !== null && geofence.longitude !== null;

  // Pick up a pin chosen on LocationPickerScreen.
  useFocusEffect(
    useCallback(() => {
      const picked = takePickedLocation();

      if (picked) {
        setGeofence(current => ({ ...current, ...picked }));
        setPlaceEnabled(true);
      }
    }, []),
  );

  const goToLogin = async () => {
    await AsyncStorage.removeItem('token');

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

  const parseResponse = async response => {
    const text = await response.text();

    if (!text) {
      return {};
    }

    try {
      return JSON.parse(text);
    } catch {
      return {
        message: text,
      };
    }
  };

  const getTaskIdFromResponse = data => {
    return (
      data?.data?.id ?? data?.data?.taskId ?? data?.taskId ?? data?.id ?? null
    );
  };

  useEffect(() => {
    const fetchGroupMembers = async () => {
      if (!groupIdParam) {
        setGroupMembers([]);
        return;
      }

      try {
        setMembersLoading(true);

        const token = await AsyncStorage.getItem('token');

        if (!token) {
          return;
        }

        const response = await fetch(`${BASE_URL}/Task/groups`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.status === 401) {
          await goToLogin();
          return;
        }

        const data = await parseResponse(response);

        if (!response.ok) {
          console.log('Failed to fetch group members:', data?.message);
          return;
        }

        const groupsData = Array.isArray(data?.data) ? data.data : [];

        const currentGroup = groupsData.find(
          group => String(group?.id ?? group?.groupId) === String(groupIdParam),
        );

        const members = Array.isArray(currentGroup?.members)
          ? currentGroup.members
          : [];

        const normalizedMembers = members
          .map(member => {
            const userId = member?.userId ?? member?.id ?? member?.UserId ?? null;

            const firstName = member?.firstName ?? member?.FirstName ?? '';

            const lastName = member?.lastName ?? member?.LastName ?? '';

            const displayName =
              member?.displayName ??
              member?.name ??
              member?.fullName ??
              `${firstName} ${lastName}`.trim();

            return {
              ...member,

              userId: userId !== null ? Number(userId) : null,

              displayName:
                displayName ||
                member?.phone ||
                member?.PhoneNumber ||
                'Group Member',

              phone: member?.phone ?? member?.PhoneNumber ?? '',

              isRegistered:
                member?.isRegistered !== false &&
                userId !== null &&
                Number(userId) > 0,
            };
          })
          .filter(member => member.isRegistered && Number(member.userId) > 0);

        setGroupMembers(normalizedMembers);
      } catch (error) {
        console.log('Error fetching group members:', error);
      } finally {
        setMembersLoading(false);
      }
    };

    fetchGroupMembers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupIdParam]);

  /* ---------------- Date / time inputs ---------------- */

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

  const formatDueDate = d => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');

    const day = String(d.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  };

  const formatDueTime = d => {
    const hours = String(d.getHours()).padStart(2, '0');

    const minutes = String(d.getMinutes()).padStart(2, '0');

    const seconds = String(d.getSeconds()).padStart(2, '0');

    return `${hours}:${minutes}:${seconds}`;
  };

  /* ---------------- Mentions ---------------- */

  const toggleMentionMember = member => {
    if (!member?.userId) {
      return;
    }

    const memberId = Number(member.userId);

    setSelectedMentionMembers(previous => {
      const alreadySelected = previous.some(
        selectedMember => Number(selectedMember.userId) === memberId,
      );

      if (alreadySelected) {
        return previous.filter(
          selectedMember => Number(selectedMember.userId) !== memberId,
        );
      }

      return [...previous, member];
    });
  };

  const clearAllMentions = () => {
    setSelectedMentionMembers([]);
  };

  const mentionUsers = async (taskId, members, token) => {
    if (!taskId) {
      return {
        success: false,
        message: 'Task ID was not returned by the server.',
      };
    }

    const mentionedUserIds = Array.from(
      new Set(
        (Array.isArray(members) ? members : [])
          .map(member => Number(member?.userId))
          .filter(userId => Number.isInteger(userId) && userId > 0),
      ),
    );

    try {
      const response = await fetch(`${BASE_URL}/Task/${taskId}/mention`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mentionedUserIds,
        }),
      });

      if (response.status === 401) {
        await goToLogin();

        return {
          success: false,
          message: 'Session expired.',
        };
      }

      const data = await parseResponse(response);

      console.log('Mention API Status:', response.status);
      console.log('Mention API Request:', { mentionedUserIds });
      console.log('Mention API Response:', data);

      if (!response.ok || !data?.success) {
        return {
          success: false,
          message:
            data?.message ||
            `Failed to process mentions. HTTP ${response.status}`,
        };
      }

      return {
        success: true,
        data: Array.isArray(data?.data) ? data.data : [],
        message:
          data?.message ||
          (mentionedUserIds.length === 0
            ? 'No members were selected for mention.'
            : 'Members mentioned successfully.'),
        alreadyMentionedUserIds: Array.isArray(data?.alreadyMentionedUserIds)
          ? data.alreadyMentionedUserIds
          : [],
      };
    } catch (error) {
      console.log('Mention Users Error:', error);

      return {
        success: false,
        message: error?.message || 'Unable to process mentions.',
      };
    }
  };

  const getTaskMentions = async (taskId, token) => {
    if (!taskId) {
      return [];
    }

    try {
      const response = await fetch(`${BASE_URL}/Task/${taskId}/mentions`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        await goToLogin();
        return [];
      }

      const data = await parseResponse(response);

      console.log('Get Mentions Status:', response.status);
      console.log('Get Mentions Response:', data);

      if (response.ok && data?.success) {
        return Array.isArray(data?.data) ? data.data : [];
      }

      return [];
    } catch (error) {
      console.log('Get Task Mentions Error:', error);

      return [];
    }
  };

  /* ---------------- Submit ---------------- */

  const AddTask = async () => {
    if (!title.trim()) {
      Alert.alert('Error', 'Please enter task title.');
      return;
    }

    if (!description.trim()) {
      Alert.alert('Error', 'Please enter task description.');
      return;
    }

    const token = await AsyncStorage.getItem('token');

    if (!token) {
      Alert.alert('Session Expired', 'Please login again.', [
        { text: 'OK', onPress: goToLogin },
      ]);

      return;
    }

    try {
      setLoading(true);

      const formattedDate = formatDueDate(date);

      const formattedTime = formatDueTime(date);

      const response = await fetch(`${BASE_URL}/Managment/task`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          dueDate: formattedDate,
          dueTime: formattedTime,
          isTimeBased: true,
          groupId: groupIdParam ? parseInt(groupIdParam, 10) : null,

          // Optional place reminder on a timed task. Sent only when the
          // checkbox is on AND a pin exists, so an unchecked box behaves
          // exactly like the original payload.
          ...(placeEnabled && hasPlace
            ? {
                latitude: geofence.latitude,
                longitude: geofence.longitude,
                geofenceRadiusMeters: geofence.geofenceRadiusMeters,
                geofenceEnabled: geofence.geofenceEnabled !== false,
              }
            : {}),

          // Direct assignment. CreateTaskDto does not declare this field yet,
          // so a stock backend ignores it - handled below by falling back to
          // the forward endpoint. See backend-fixes/CreateTask-AssignedTo.md.
          ...assignmentPayload(assignTarget),
        }),
      });

      if (response.status === 401) {
        await goToLogin();
        return;
      }

      const responseData = await parseResponse(response);

      console.log('Create Task Response Status:', response.status);
      console.log('Create Task Response Body:', responseData);

      if (
        !response.ok ||
        !(
          responseData?.success ||
          response.status === 200 ||
          response.status === 201
        )
      ) {
        Alert.alert(
          'Error',
          responseData?.message ||
            `Failed to create task (HTTP ${response.status}).`,
        );

        return;
      }

      const createdTaskId = getTaskIdFromResponse(responseData);

      if (!createdTaskId) {
        if (selectedMentionMembers.length > 0) {
          Alert.alert(
            'Task Created',
            'The task was created successfully, but the task ID was not returned by the server, so the selected members could not be mentioned.',
            [{ text: 'OK', onPress: () => navigation.goBack() }],
          );

          return;
        }

        Alert.alert(
          'Success',
          responseData?.message || 'Task created successfully.',
          [{ text: 'OK', onPress: () => navigation.goBack() }],
        );

        return;
      }

      // --------------------------------------------------------------
      // ASSIGNMENT FALLBACK
      //
      // GET /Task/personal only returns a task when AssignedTo == your id,
      // so an assignment is only real if the server honoured `assignedTo`.
      // ForwardTask creates a ForwardedTask row + a Notification but never
      // sets AssignedTo, so forwarding alone notifies without handing the
      // task over. We try assignment first and fall back to forwarding.
      // --------------------------------------------------------------
      // The server stores the assignment (or an invite for an unregistered number).
      const assignment = describeAssignment({ responseData, target: assignTarget });
      const assignmentNote = assignment.note;

      let mentionResult = null;

      if (groupIdParam) {
        mentionResult = await mentionUsers(
          createdTaskId,
          selectedMentionMembers,
          token,
        );

        if (mentionResult.success) {
          const verifiedMentions = await getTaskMentions(createdTaskId, token);

          console.log('Verified task mentions:', verifiedMentions);
        }
      }

      if (mentionResult && !mentionResult.success) {
        Alert.alert(
          'Task Created',
          `Task was created successfully, but the mentions could not be processed.\n\n${mentionResult.message}`,
          [{ text: 'OK', onPress: () => navigation.goBack() }],
        );

        return;
      }

      let successMessage =
        responseData?.message || 'Task created successfully.';

      if (groupIdParam) {
        const selectedCount = selectedMentionMembers.length;

        if (selectedCount === 0) {
          successMessage += '\n\nNo members were mentioned.';
        } else if (selectedCount === 1) {
          successMessage += `\n\n${selectedMentionMembers[0].displayName} was mentioned successfully.`;
        } else {
          successMessage += `\n\n${selectedCount} group members were mentioned successfully.`;
        }
      }

      Alert.alert(
        'Success',
        successMessage + assignmentNote,
        assignmentButtons({ navigation, whatsappUrl: assignment.whatsappUrl }),
      );

      setTitle('');
      setDescription('');
      setDate(new Date());
      setSelectedMentionMembers([]);
      setAssignTarget(SELF_TARGET);
      setPlaceEnabled(false);
      setGeofence({
        latitude: null,
        longitude: null,
        accuracy: null,
        geofenceRadiusMeters: DEFAULT_GEOFENCE_RADIUS_METERS,
        geofenceEnabled: true,
      });
    } catch (error) {
      console.log('Add Task Error:', error);

      Alert.alert('Error', error?.message || 'Server not reachable.');
    } finally {
      setLoading(false);
    }
  };

  const handleNonTimeBased = () => {
    setTaskType('non');

    navigation.navigate('AddTaskNonTimeBased', {
      groupId: groupIdParam,
    });
  };

  const handleLocationBased = () => {
    const params = {};

    if (groupIdParam) {
      params.groupId = Number(groupIdParam);
    }

    navigation.navigate('AddTaskLocationBased', params);
  };

  const onSubmit = event => {
    event.preventDefault();
    AddTask();
  };

  const dateValue = formatDueDate(date);
  const timeValue = formatDueTime(date).slice(0, 5);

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
            {assignTarget.type === 'group'
              ? `Group task \u00b7 ${assignTarget.label}`
              : assignTarget.type === 'user'
                ? `Assigned to ${assignTarget.label}`
                : 'Personal task'}{' '}
            &middot; time based
            {placeEnabled && hasPlace ? ' + place' : ''}
          </p>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
      >
        {/* ============ Left ============ */}
        <div className="min-w-0 space-y-5">
          <section className="card space-y-5 p-5">
            <Field label="Task Title" htmlFor="att-title">
              <TextInput
                id="att-title"
                placeholder="e.g. System Architecture Design"
                value={title}
                onChange={event => setTitle(event.target.value)}
                maxLength={200}
              />
            </Field>

            <Field label="Description" htmlFor="att-description">
              <TextArea
                id="att-description"
                rows={4}
                placeholder="Provide detailed instructions or goals..."
                value={description}
                onChange={event => setDescription(event.target.value)}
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
            disabled={loading || Boolean(routeGroupId)}
          />

          <TaskTypePicker
            value={taskType}
            disabled={loading}
            onChange={next => {
              if (next === 'non') handleNonTimeBased();
              if (next === 'location') handleLocationBased();
            }}
          />
        </div>

        {/* ============ Right ============ */}
        <div className="space-y-5">
          <section className="card p-5">
            <h3 className="section-title mb-3">Date &amp; Time Settings</h3>

            <div className="space-y-4">
              <Field label="Due Date" htmlFor="att-date">
                <div className="relative">
                  <Icon
                    name="calendar-outline"
                    size={18}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-accent"
                  />
                  <input
                    id="att-date"
                    type="date"
                    value={dateValue}
                    onChange={event => onChangeDate(event.target.value)}
                    className="field-input pl-10"
                  />
                </div>
              </Field>

              <Field label="Due Time" htmlFor="att-time">
                <div className="relative">
                  <Icon
                    name="time-outline"
                    size={18}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-accent"
                  />
                  <input
                    id="att-time"
                    type="time"
                    value={timeValue}
                    onChange={event => onChangeTime(event.target.value)}
                    className="field-input pl-10"
                  />
                </div>
              </Field>

              <p className="rounded-xl bg-slate-100 px-3.5 py-2.5 text-[12.5px] muted dark:bg-white/5">
                Reminder fires at{' '}
                <strong className="font-bold text-slate-700 dark:text-slate-200">
                  {date.toLocaleDateString()}{' '}
                  {date.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </strong>
                , plus a 30-minute advance warning.
                {placeEnabled && hasPlace
                  ? ' You will also be reminded when you arrive at the saved place.'
                  : ''}
              </p>

              {/* ---- Optional place reminder on a timed task ---- */}
              <div className="rounded-xl border border-slate-200 p-3.5 dark:border-white/10">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex min-w-0 items-start gap-2.5">
                    <Icon
                      name="location-outline"
                      size={18}
                      className="mt-0.5 shrink-0 text-accent"
                    />

                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-semibold text-slate-800 dark:text-slate-100">
                        Add location
                      </span>
                      <span className="mt-0.5 block text-[11.5px] muted">
                        Keeps the date and time, and adds an arrival alert.
                      </span>
                    </span>
                  </span>

                  <Switch
                    value={placeEnabled}
                    onValueChange={setPlaceEnabled}
                    disabled={loading}
                    label="Add location"
                  />
                </div>

                {placeEnabled && !hasPlace ? (
                  <p className="mt-2.5 text-[11.5px] font-medium text-amber-600 dark:text-amber-400">
                    Pick a place below, or the task will be saved with its
                    time reminder only.
                  </p>
                ) : null}
              </div>
            </div>
          </section>

          {placeEnabled ? (
            <LocationCard
              value={geofence}
              onChange={patch =>
                setGeofence(current => ({ ...current, ...patch }))
              }
              navigation={navigation}
            />
          ) : null}

          {groupIdParam ? (
            <MentionMembers
              members={groupMembers}
              loading={membersLoading}
              selected={selectedMentionMembers}
              open={showMentionModal}
              onOpenChange={setShowMentionModal}
              onToggle={toggleMentionMember}
              onClearAll={clearAllMentions}
            />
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
              disabled={loading}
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

export default AddTaskTimeBased;
