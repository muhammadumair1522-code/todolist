import { useCallback, useEffect, useMemo, useState } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { useTheme } from '../../context/ThemeContext';
import { BASE_URL } from '../../config/api';
import MentionMembers from '../../components/MentionMembers';
import AssignTaskTo, { SELF_TARGET, useAssignTargets } from '../../components/AssignTaskTo';
import LocationCard from '../../components/LocationCard';
import { takePickedLocation } from '../../services/locationPicker';
import { DEFAULT_GEOFENCE_RADIUS_METERS } from '../../services/location';
import { useFocusEffect } from '../../navigation/hooks';
import {
  assignmentButtons,
  assignmentPayload,
  describeAssignment,
} from '../../services/assignTask';
import {
  Button,
  Field,
  IconButton,
  TaskTypePicker,
  TextArea,
  TextInput,
} from '../../components/ui';

/**
 * Add a NON-TIME BASED task: a due DATE but no time.
 *
 * This screen has its own (slightly different) copy of the mention flow -
 * it sends `MentionedUserIds` with a capital M, searches members, and builds
 * a richer success message using `alreadyMentionedUserIds`. All of that is
 * preserved rather than merged with the time-based version, because the two
 * hit the API differently.
 *
 * WEB PORT NOTE: the RN date picker becomes `<input type="date">`; the value
 * still flows through `toDateOnlyString` so the payload is identical.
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

const AddTaskNonTimeBased = ({ navigation, route }) => {
  useTheme();

  const [taskType, setTaskType] = useState('non');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const [date, setDate] = useState(new Date());

  const [loading, setLoading] = useState(false);
  const [membersLoading, setMembersLoading] = useState(false);

  const [groupMembers, setGroupMembers] = useState([]);
  const [selectedMembers, setSelectedMembers] = useState([]);

  const [showMemberModal, setShowMemberModal] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');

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

  // ---- Optional place ("Add location") for personal and group tasks ----
  const [placeEnabled, setPlaceEnabled] = useState(false);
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
        setPlaceEnabled(true);
      }
    }, []),
  );

  const isGroupTask =
    groupIdParam !== null &&
    groupIdParam !== undefined &&
    String(groupIdParam).trim() !== '';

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

  const apiFetch = async (endpoint, options = {}) => {
    const token = await getToken();

    if (!token) {
      throw new Error('Authentication required');
    }

    const response = await fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });

    let data = null;

    try {
      const text = await response.text();

      if (text) {
        data = JSON.parse(text);
      }
    } catch (error) {
      console.log('Response JSON Parse Error:', error);
      data = null;
    }

    console.log(
      `API ${options.method || 'GET'} ${endpoint}:`,
      response.status,
      data,
    );

    if (response.status === 401) {
      await AsyncStorage.removeItem('token');

      Alert.alert('Session Expired', 'Please login again.', [
        { text: 'OK', onPress: () => goToLogin(navigation) },
      ]);

      throw new Error('Session expired');
    }

    if (!response.ok) {
      throw new Error(
        data?.message ||
          data?.error ||
          `Request failed with status ${response.status}`,
      );
    }

    return data;
  };

  const normalizeMember = (member, index) => {
    const userId =
      member?.userId ?? member?.UserId ?? member?.id ?? member?.Id ?? null;

    const name =
      member?.displayName ||
      member?.name ||
      member?.fullName ||
      member?.Name ||
      'Unknown Member';

    const phone =
      member?.phone ||
      member?.phoneNumber ||
      member?.Phone ||
      member?.PhoneNumber ||
      '';

    const isRegistered =
      member?.isRegistered !== undefined
        ? Boolean(member.isRegistered)
        : userId !== null && Number(userId) > 0;

    return {
      ...member,
      id: userId,
      userId,
      name: String(name).trim() || 'Unknown Member',
      phone: String(phone).trim(),
      isRegistered,
      uniqueKey: `${userId || 'member'}-${index}`,
    };
  };

  const fetchGroupMembers = async () => {
    if (!isGroupTask) {
      setGroupMembers([]);
      setSelectedMembers([]);
      return;
    }

    try {
      setMembersLoading(true);

      const response = await apiFetch('/Task/groups');

      const groups = Array.isArray(response?.data) ? response.data : [];

      const selectedGroup = groups.find(
        group => String(group?.id) === String(groupIdParam),
      );

      if (!selectedGroup) {
        setGroupMembers([]);
        setSelectedMembers([]);
        return;
      }

      const members = Array.isArray(selectedGroup?.members)
        ? selectedGroup.members
        : [];

      const normalizedMembers = members
        .map(normalizeMember)
        .filter(
          member =>
            member.isRegistered &&
            member.userId !== null &&
            Number(member.userId) > 0,
        );

      setGroupMembers(normalizedMembers);
    } catch (error) {
      console.log('Fetch Group Members Error:', error);

      if (
        error?.message !== 'Authentication required' &&
        error?.message !== 'Session expired'
      ) {
        Alert.alert('Error', error?.message || 'Failed to load group members.');
      }
    } finally {
      setMembersLoading(false);
    }
  };

  useEffect(() => {
    fetchGroupMembers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupIdParam]);

  const onChangeDate = value => {
    if (!value) return;

    const [year, month, day] = value.split('-').map(Number);

    setDate(new Date(year, month - 1, day));
  };

  const handleTimeBasedNavigation = () => {
    setTaskType('time');

    const params = {};

    if (isGroupTask) {
      params.groupId = Number(groupIdParam);
    }

    navigation.navigate('AddTaskTimeBased', params);
  };

  const handleLocationBasedNavigation = () => {
    setTaskType('location');

    const params = {};

    if (isGroupTask) {
      params.groupId = Number(groupIdParam);
    }

    navigation.navigate('AddTaskLocationBased', params);
  };

  const handleToggleMember = member => {
    if (!member?.userId) {
      Alert.alert(
        'Invalid Member',
        'This member cannot be mentioned because they do not have a registered user account.',
      );
      return;
    }

    const memberId = Number(member.userId);

    setSelectedMembers(currentSelected => {
      const alreadySelected = currentSelected.some(
        selected => Number(selected.userId) === memberId,
      );

      if (alreadySelected) {
        return currentSelected.filter(
          selected => Number(selected.userId) !== memberId,
        );
      }

      return [...currentSelected, member];
    });
  };

  const handleClearAllMentions = () => {
    setSelectedMembers([]);
  };

  const closeMemberModal = () => {
    setShowMemberModal(false);
    setMemberSearch('');
  };

  const mentionUsers = async taskId => {
    if (!taskId) {
      return {
        success: false,
        error: new Error('Task ID was not returned by the server.'),
      };
    }

    const mentionedUserIds = selectedMembers
      .map(member => Number(member?.userId))
      .filter(id => Number.isInteger(id) && id > 0)
      .filter((id, index, array) => array.indexOf(id) === index);

    try {
      const requestBody = {
        MentionedUserIds: mentionedUserIds,
      };

      console.log('Mention Users Request:', requestBody);

      const response = await apiFetch(`/Task/${taskId}/mention`, {
        method: 'POST',
        body: JSON.stringify(requestBody),
      });

      console.log('Mention Users Response:', response);

      if (response?.success === false) {
        throw new Error(response?.message || 'Failed to process mentions.');
      }

      return {
        success: true,
        mentionedUserIds,
        data: Array.isArray(response?.data) ? response.data : [],
        alreadyMentionedUserIds: Array.isArray(response?.alreadyMentionedUserIds)
          ? response.alreadyMentionedUserIds
          : [],
        message: response?.message || '',
        response,
      };
    } catch (error) {
      console.log('Mention Users Error:', error);

      return {
        success: false,
        error,
      };
    }
  };

  const extractTaskId = data => {
    const possibleId =
      data?.data?.id ?? data?.data?.taskId ?? data?.taskId ?? data?.id;

    if (
      possibleId !== undefined &&
      possibleId !== null &&
      Number(possibleId) > 0
    ) {
      return Number(possibleId);
    }

    return null;
  };

  const AddTask = async () => {
    if (!title.trim() || !description.trim()) {
      Alert.alert('Error', 'Please fill all fields.');
      return;
    }

    if (isGroupTask && membersLoading) {
      Alert.alert('Please wait', 'Group members are still loading.');
      return;
    }

    const token = await getToken();

    if (!token) {
      return;
    }

    try {
      setLoading(true);

      const requestBody = {
        title: title.trim(),
        description: description.trim(),
        dueDate: toDateOnlyString(date),
        isTimeBased: false,
        groupId: isGroupTask ? Number(groupIdParam) : null,

        // Registered user the task is handed to (server sets AssignedTo).
        ...(placeEnabled && hasPlace
          ? {
              latitude: geofence.latitude,
              longitude: geofence.longitude,
              geofenceRadiusMeters: geofence.geofenceRadiusMeters,
              geofenceEnabled: geofence.geofenceEnabled !== false,
            }
          : {}),
        ...assignmentPayload(assignTarget),
      };

      console.log('Creating Task:', requestBody);

      const response = await fetch(`${BASE_URL}/Managment/task`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(requestBody),
      });

      let data = null;

      try {
        const text = await response.text();

        if (text) {
          data = JSON.parse(text);
        }
      } catch (jsonError) {
        console.log('Create Task JSON Error:', jsonError);
      }

      console.log('Add Task Response:', response.status, data);

      if (!response.ok || data?.success === false) {
        throw new Error(
          data?.message || `Failed to create task. Status: ${response.status}`,
        );
      }

      const taskId = extractTaskId(data);

      // The server stores the assignment (or an invite for an unregistered number).
      const assignment = describeAssignment({ responseData: data, target: assignTarget });
      const assignmentNote = assignment.note;

      console.log('Created Task ID:', taskId);

      let mentionResult = null;

      if (isGroupTask) {
        if (!taskId) {
          if (selectedMembers.length > 0) {
            Alert.alert(
              'Task Created',
              'The task was created, but the server did not return the task ID, so the selected members could not be mentioned.',
              [{ text: 'OK', onPress: () => navigation.goBack() }],
            );

            return;
          }
        } else {
          mentionResult = await mentionUsers(taskId);
        }
      }

      if (mentionResult && mentionResult.success === false) {
        Alert.alert(
          'Task Created',
          `The task was created successfully, but the mention request failed.\n\nReason: ${
            mentionResult.error?.message || 'Unknown error'
          }`,
          [{ text: 'OK', onPress: () => navigation.goBack() }],
        );

        return;
      }

      let successMessage = data?.message || 'Task created successfully.';

      if (isGroupTask) {
        if (selectedMembers.length === 0) {
          successMessage += '\n\nNo group members were mentioned.';
        } else if (
          mentionResult?.alreadyMentionedUserIds?.length ===
          selectedMembers.length
        ) {
          successMessage +=
            '\n\nAll selected members were already mentioned for this task.';
        } else if (mentionResult?.data?.length > 0) {
          const mentionedCount = mentionResult.data.length;

          if (mentionedCount === 1) {
            successMessage +=
              '\n\n1 group member was mentioned successfully.';
          } else {
            successMessage += `\n\n${mentionedCount} group members were mentioned successfully.`;
          }

          if (mentionResult?.alreadyMentionedUserIds?.length > 0) {
            successMessage += `\n${mentionResult.alreadyMentionedUserIds.length} selected member(s) were already mentioned.`;
          }
        } else if (mentionResult?.message) {
          successMessage += `\n\n${mentionResult.message}`;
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
      setSelectedMembers([]);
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

      if (
        error?.message === 'Network request failed' ||
        error instanceof TypeError
      ) {
        Alert.alert(
          'Connection Error',
          'Unable to connect to the server. Please make sure the API is running and BASE_URL is correct.',
        );
      } else if (error?.message === 'Authentication required') {
        return;
      } else if (error?.message === 'Session expired') {
        return;
      } else {
        Alert.alert('Error', error?.message || 'Server not reachable.');
      }
    } finally {
      setLoading(false);
    }
  };

  const filteredMembers = groupMembers.filter(member => {
    const search = memberSearch.trim().toLowerCase();

    if (!search) {
      return true;
    }

    return (
      member.name.toLowerCase().includes(search) ||
      member.phone.toLowerCase().includes(search)
    );
  });

  // MentionMembers renders `displayName`; this screen normalizes to `name`.
  const mentionMembers = useMemo(
    () => filteredMembers.map(member => ({ ...member, displayName: member.name })),
    [filteredMembers],
  );

  const mentionSelected = useMemo(
    () =>
      selectedMembers.map(member => ({
        ...member,
        displayName: member.displayName || member.name,
      })),
    [selectedMembers],
  );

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
            {isGroupTask ? 'Group task' : 'Personal task'} &middot; non-time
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
          <section className="card space-y-5 p-5">
            <Field label="Task Title" htmlFor="antb-title">
              <TextInput
                id="antb-title"
                placeholder="e.g. Prepare project report"
                value={title}
                onChange={event => setTitle(event.target.value)}
                maxLength={200}
              />
            </Field>

            <Field label="Description" htmlFor="antb-description">
              <TextArea
                id="antb-description"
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
            disabled={loading}
          />

          <TaskTypePicker
            value={taskType}
            disabled={loading}
            onChange={next => {
              if (next === 'time') handleTimeBasedNavigation();
              if (next === 'location') handleLocationBasedNavigation();
            }}
          />
        </div>

        {/* ============ Right ============ */}
        <div className="space-y-5">
          <section className="card p-5">
            <h3 className="section-title mb-3">Due Date</h3>

            <Field label="Date" htmlFor="antb-date">
              <div className="relative">
                <Icon
                  name="calendar-outline"
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-accent"
                />
                <input
                  id="antb-date"
                  type="date"
                  value={toDateOnlyString(date)}
                  onChange={event => onChangeDate(event.target.value)}
                  className="field-input pl-10"
                />
              </div>
            </Field>

            <p className="mt-3 rounded-xl bg-slate-100 px-3.5 py-2.5 text-[12.5px] muted dark:bg-white/5">
              This is a full-day task - no time is sent to the server, so no
              timed reminder is scheduled.
            </p>
          </section>

          <section className="card p-5">
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={placeEnabled}
                disabled={loading}
                onChange={event => setPlaceEnabled(event.target.checked)}
              />
              <span className="text-[14px] font-semibold">Add location</span>
            </label>
            <p className="mt-2 text-[12px] muted">
              Pick the place on the map. Members of a group task will see it.
            </p>
          </section>

          {placeEnabled ? (
            <LocationCard
              value={geofence}
              onChange={patch => setGeofence(current => ({ ...current, ...patch }))}
              navigation={navigation}
            />
          ) : null}

          {isGroupTask ? (
            <MentionMembers
              members={mentionMembers}
              loading={membersLoading}
              selected={mentionSelected}
              open={showMemberModal}
              onOpenChange={next =>
                next ? setShowMemberModal(true) : closeMemberModal()
              }
              onToggle={handleToggleMember}
              onClearAll={handleClearAllMentions}
              search={memberSearch}
              onSearchChange={setMemberSearch}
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

export default AddTaskNonTimeBased;
