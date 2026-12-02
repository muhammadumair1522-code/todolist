import { useCallback, useEffect, useState } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { useTheme } from '../../context/ThemeContext';
import { BASE_URL } from '../../config/api';
import {
  Avatar,
  Badge,
  Button,
  CardSkeletonGrid,
  EmptyState,
  IconButton,
} from '../../components/ui';

/**
 * Group dashboard.
 *
 * `GET /Task/group/{id}/dashboard` is one of the two endpoints that returns a
 * FLAT object with no `{ success, data }` envelope, and its field casing is
 * unstable - so the defensive `??` chains in normalizeMember / normalizeTask
 * are carried over verbatim. Removing them would break the screen against the
 * live API.
 *
 * The screen keeps its own secondary nav row (Home / Members / History /
 * Settings). Its History button still points at `TimeBasedHistoryScreen`,
 * a screen that no longer exists - preserved deliberately, so it logs the
 * same "not handled by any navigator" warning the RN app produced.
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

const ACTIVITY_ICONS = {
  TaskPicked: { icon: 'hand-left-outline', color: '#047857', tone: 'success' },
  TaskIgnored: { icon: 'close-circle-outline', color: '#B91C1C', tone: 'danger' },
  Mention: { icon: 'at-outline', color: '#0E7490', tone: 'accent' },
  TaskDone: { icon: 'checkmark-done-outline', color: '#166534', tone: 'success' },
  TaskCreated: { icon: 'add-circle-outline', color: '#1D4ED8', tone: 'accent' },
};

const DEFAULT_ACTIVITY = {
  icon: 'arrow-redo-outline',
  color: '#B45309',
  tone: 'warning',
};

const GroupDashboard = ({ navigation, route }) => {
  const { theme, isDark } = useTheme();

  const groupId =
    route?.params?.groupId ??
    route?.params?.id ??
    route?.params?.group?.id ??
    null;

  const routeGroupName =
    route?.params?.groupName ||
    route?.params?.name ||
    route?.params?.group?.name ||
    'GROUP';

  const [groupName, setGroupName] = useState(
    String(routeGroupName).toUpperCase(),
  );

  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [activity, setActivity] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const getToken = useCallback(async () => {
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
  }, [navigation]);

  const apiFetch = useCallback(
    async (endpoint, options = {}) => {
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

      if (response.status === 403) {
        throw new Error('You are not a member of this group.');
      }

      if (!response.ok) {
        throw new Error(
          data?.message ||
            data?.error ||
            `Request failed with status ${response.status}`,
        );
      }

      return data;
    },
    [getToken, navigation],
  );

  const normalizeMember = (member, index) => {
    const userId =
      member?.userId ?? member?.UserId ?? member?.id ?? member?.Id ?? null;

    const name =
      member?.name ||
      member?.displayName ||
      member?.fullName ||
      member?.Name ||
      'Unknown Member';

    const phone =
      member?.phone ||
      member?.phoneNumber ||
      member?.Phone ||
      member?.PhoneNumber ||
      '';

    return {
      ...member,

      id: member?.id ?? member?.Id ?? index,

      userId,

      name: String(name).trim() || 'Unknown Member',

      phone: String(phone).trim(),

      role: member?.role || member?.Role || 'Member',

      isRegistered:
        member?.isRegistered ?? member?.IsRegistered ?? userId !== null,

      uniqueKey: `${userId || 'external'}-${index}`,
    };
  };

  const normalizeTask = useCallback(
    (task, index) => {
      const rawStatus = task?.status ?? task?.Status ?? 'Pending';

      const status = String(rawStatus).trim() || 'Pending';

      return {
        ...task,

        id: task?.id ?? task?.Id ?? task?.taskId ?? task?.TaskId ?? index,

        title: task?.title || task?.Title || 'Untitled Task',

        description: task?.description || task?.Description || '',

        status,

        dueDate: task?.dueDate ?? task?.DueDate ?? null,

        dueTime: task?.dueTime ?? task?.DueTime ?? null,

        isTimeBased: task?.isTimeBased ?? task?.IsTimeBased ?? false,

        groupId: task?.groupId ?? task?.GroupId ?? groupId,

        createdBy: task?.createdBy ?? task?.CreatedBy ?? null,

        createdByName: task?.createdByName || task?.CreatedByName || '',

        assignedTo: task?.assignedTo ?? task?.AssignedTo ?? null,

        assignedToName: task?.assignedToName || task?.AssignedToName || '',

        mentions: Array.isArray(task?.mentions)
          ? task.mentions
          : Array.isArray(task?.Mentions)
            ? task.Mentions
            : [],

        latitude: task?.latitude ?? task?.Latitude ?? null,

        longitude: task?.longitude ?? task?.Longitude ?? null,

        geofenceEnabled: task?.geofenceEnabled ?? task?.GeofenceEnabled ?? false,

        geofenceRadiusMeters:
          task?.geofenceRadiusMeters ?? task?.GeofenceRadiusMeters ?? 200,
      };
    },
    [groupId],
  );

  const fetchGroupData = useCallback(
    async (showLoader = true) => {
      if (
        groupId === null ||
        groupId === undefined ||
        String(groupId).trim() === ''
      ) {
        setLoading(false);

        Alert.alert('Group Error', 'Group ID was not provided.');

        return;
      }

      try {
        if (showLoader) {
          setLoading(true);
        }

        const response = await apiFetch(
          `/Task/group/${encodeURIComponent(groupId)}/dashboard`,
        );

        console.log('GROUP DASHBOARD API RESPONSE:', response);

        const responseGroupId = response?.groupId ?? response?.GroupId ?? groupId;

        const responseGroupName =
          response?.groupName || response?.GroupName || routeGroupName;

        const responseMembers = Array.isArray(response?.members)
          ? response.members
          : Array.isArray(response?.Members)
            ? response.Members
            : [];

        const responseTasks = Array.isArray(response?.tasks)
          ? response.tasks
          : Array.isArray(response?.Tasks)
            ? response.Tasks
            : [];

        console.log('GROUP ID:', responseGroupId);
        console.log('GROUP NAME:', responseGroupName);
        console.log('GROUP MEMBERS:', responseMembers);
        console.log('GROUP TASKS:', responseTasks);

        setGroupName(String(responseGroupName).toUpperCase());

        setMembers(responseMembers.map(normalizeMember));

        setTasks(responseTasks.map(normalizeTask));

        const responseActivity = Array.isArray(response?.recentActivity)
          ? response.recentActivity
          : Array.isArray(response?.RecentActivity)
            ? response.RecentActivity
            : [];

        setActivity(
          responseActivity.map((item, index) => ({
            id: item?.id ?? `activity-${index}`,
            type: String(item?.type || ''),
            message: item?.message || 'Group activity',
            senderName: item?.senderName || 'Group Member',
            taskTitle: item?.taskTitle || '',
            time: item?.sentAt
              ? new Date(item.sentAt).toLocaleString()
              : 'Just now',
          })),
        );
      } catch (error) {
        console.log('Fetch Group Dashboard Error:', error);

        if (
          error?.message !== 'Authentication required' &&
          error?.message !== 'Session expired'
        ) {
          Alert.alert('Error', error?.message || 'Failed to load group dashboard.');
        }

        setTasks([]);
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, groupId, normalizeTask, routeGroupName],
  );

  useEffect(() => {
    fetchGroupData(true);
  }, [fetchGroupData]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      fetchGroupData(false);
    });

    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRefresh = async () => {
    try {
      setRefreshing(true);

      await fetchGroupData(false);
    } finally {
      setRefreshing(false);
    }
  };

  const handleAddTimeTask = () => {
    navigation.navigate('AddTaskTimeBased', {
      groupId: Number(groupId),
      groupName,
    });
  };

  // const handleAddNonTimeTask = () => {
  //   navigation.navigate('AddTaskNonTimeBased', {
  //     groupId: Number(groupId),
  //     groupName,
  //   });
  // };

  const handleMembers = () => {
    navigation.navigate('GroupMembersScreen', {
      groupId: Number(groupId),
      groupName,
    });
  };

  const handleTaskPress = task => {
    navigation.navigate('TaskGroupOverviewScreen', {
      task,
      groupId: Number(groupId),
      groupName,
    });
  };

  const handleAddMember = () => {
    navigation.navigate('AddMember', {
      groupId: Number(groupId),
      groupName,
    });
  };

  const completedTasks = tasks.filter(
    task =>
      String(task.status).toLowerCase() === 'done' ||
      String(task.status).toLowerCase() === 'completed',
  );

  const pendingTasks = tasks.filter(
    task =>
      String(task.status).toLowerCase() !== 'done' &&
      String(task.status).toLowerCase() !== 'completed',
  );

  const statusTone = status => {
    const value = String(status).toLowerCase();

    if (value === 'done' || value === 'completed') return 'success';
    if (value === 'cancelled' || value === 'ignored') return 'danger';
    if (value === 'inprogress' || value === 'in progress') return 'accent';

    return 'warning';
  };

  return (
    <div className="page">
      {/* ---------------- Header ---------------- */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <IconButton
            icon="arrow-back"
            label="Go back"
            onClick={() => navigation.goBack()}
            className="mt-1"
          />

          <div className="min-w-0">
            <h1 className="page-title truncate">{groupName}</h1>
            <p className="mt-1 text-[13px] muted">Group Dashboard</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            icon="refresh"
            loading={refreshing}
            onClick={handleRefresh}
          >
            Refresh
          </Button>

          <Button icon="person-add-outline" onClick={handleAddMember}>
            Add Member
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* ============ Main column ============ */}
        <div className="min-w-0 space-y-6">
          {/* Hero */}
          <section
            className="overflow-hidden rounded-2xl p-5 text-white shadow-card sm:p-6"
            style={{
              background: isDark
                ? 'linear-gradient(135deg,#0369A1 0%,#0EA5E9 100%)'
                : 'linear-gradient(135deg,#0EA5E9 0%,#67C7E8 100%)',
            }}
          >
            <div className="flex items-center gap-4">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/20">
                <Icon name="people" size={30} />
              </span>

              <div className="min-w-0">
                <h2 className="truncate text-xl font-extrabold tracking-tight">
                  {groupName}
                </h2>
                <p className="text-[13px] text-white/80">
                  Group task management
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3">
              {[
                { label: 'Pending', value: pendingTasks.length },
                { label: 'Completed', value: completedTasks.length },
                { label: 'Members', value: members.length },
              ].map(stat => (
                <div
                  key={stat.label}
                  className="rounded-xl bg-white/15 px-3 py-2.5 text-center backdrop-blur-sm"
                >
                  <p className="text-xl font-extrabold leading-none">
                    {stat.value}
                  </p>
                  <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-white/75">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Add task */}
          <section className="card p-5">
            <h3 className="section-title mb-3">Add Group Task</h3>

            <div className="flex flex-wrap gap-3">
              <Button
                icon="time-outline"
                onClick={handleAddTimeTask}
                className="flex-1 min-w-[150px] py-3"
              >
                Add Task
              </Button>

              {/* <Button
                icon="clipboard-outline"
                variant="secondary"
                onClick={handleAddNonTimeTask}
                className="flex-1 min-w-[150px] py-3"
              >
                Non-Time
              </Button> */}
              {/* <Button
                icon="clipboard-outline"
                variant="secondary"
                onClick={handleAddNonTimeTask}
                className="flex-1 min-w-[150px] py-3"
              >
                Location Based
              </Button> */}
            </div>
          </section>

          {/* Tasks */}
          <section>
            <div className="mb-3 flex items-baseline justify-between">
              <h3 className="section-title">Group Tasks</h3>
              <span className="text-[12.5px] muted">{tasks.length} total</span>
            </div>

            {loading ? (
              <CardSkeletonGrid count={4} />
            ) : tasks.length === 0 ? (
              <EmptyState
                icon="clipboard-outline"
                title="No Group Tasks"
                message="Add a task to this group to get started."
                action={
                  <Button icon="add" onClick={handleAddTimeTask}>
                    Add a task
                  </Button>
                }
              />
            ) : (
              <ul className="card-grid-wide list-none p-0">
                {tasks.map((task, index) => (
                  <li key={String(task.id ?? index)}>
                    <button
                      type="button"
                      onClick={() => handleTaskPress(task)}
                      className="card-interactive flex h-full w-full gap-3.5 p-4"
                    >
                      <span
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-white"
                        aria-hidden="true"
                      >
                        <Icon
                          name={
                            task.isTimeBased ? 'time-outline' : 'clipboard-outline'
                          }
                          size={22}
                        />
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className="line-clamp-2-safe text-[14.5px] font-bold leading-snug text-slate-900 dark:text-slate-50">
                            {task.title}
                          </span>

                          <Badge tone={statusTone(task.status)}>
                            {task.status}
                          </Badge>
                        </span>

                        {task.description ? (
                          <span className="line-clamp-2-safe mt-1 block text-[12.5px] muted">
                            {task.description}
                          </span>
                        ) : null}

                        <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] muted">
                          {task.dueDate ? (
                            <span className="inline-flex items-center gap-1">
                              <Icon name="calendar-outline" size={14} />
                              {task.dueDate}
                            </span>
                          ) : null}

                          {task.dueTime ? (
                            <span className="inline-flex items-center gap-1">
                              <Icon name="time-outline" size={14} />
                              {task.dueTime}
                            </span>
                          ) : null}
                        </span>

                        {task.createdByName ? (
                          <span className="mt-1.5 block truncate text-[11.5px] muted">
                            Created by: {task.createdByName}
                          </span>
                        ) : null}

                        {task.assignedToName ? (
                          <span className="block truncate text-[11.5px] font-medium text-accent">
                            Assigned to: {task.assignedToName}
                          </span>
                        ) : null}

                        {task.mentions?.length > 0 ? (
                          <span className="line-clamp-2-safe mt-1 block text-[11.5px] muted">
                            Mentioned:{' '}
                            {task.mentions
                              .map(
                                mention =>
                                  mention?.mentionedUserName ||
                                  mention?.MentionedUserName ||
                                  '',
                              )
                              .filter(Boolean)
                              .join(', ')}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* ============ Side column ============ */}
        <aside className="space-y-6">
          {/* Members */}
          <section className="card overflow-hidden">
            <button
              type="button"
              onClick={handleMembers}
              className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-slate-50 dark:hover:bg-white/5"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                <Icon name="people-outline" size={24} />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] muted">
                  Total Group Members
                </span>
                <span className="block text-lg font-extrabold text-slate-900 dark:text-slate-50">
                  {members.length}
                </span>
              </span>

              <Icon name="chevron-forward" size={22} className="text-slate-400" />
            </button>

            {members.length > 0 ? (
              <ul className="list-none space-y-1 border-t border-slate-100 p-3 dark:border-white/5">
                {members.slice(0, 6).map(member => (
                  <li
                    key={member.uniqueKey}
                    className="flex items-center gap-2.5 rounded-lg px-2 py-1.5"
                  >
                    <Avatar name={member.name} size={30} />

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-slate-800 dark:text-slate-100">
                        {member.name}
                      </span>
                      {member.phone ? (
                        <span className="block truncate text-[11.5px] muted">
                          {member.phone}
                        </span>
                      ) : null}
                    </span>

                    <Badge tone={member.isRegistered ? 'accent' : 'neutral'}>
                      {member.role}
                    </Badge>
                  </li>
                ))}

                {members.length > 6 ? (
                  <li className="px-2 pt-1 text-[12px] muted">
                    +{members.length - 6} more
                  </li>
                ) : null}
              </ul>
            ) : null}
          </section>

          {/* Recent activity */}
          {activity.length > 0 ? (
            <section className="card p-4">
              <div className="mb-3 flex items-baseline justify-between">
                <h3 className="section-title">Recent Activity</h3>
                <span className="text-[12px] muted">
                  {activity.length} events
                </span>
              </div>

              <ul className="list-none space-y-2.5 p-0">
                {activity.slice(0, 6).map(item => {
                  const meta = ACTIVITY_ICONS[item.type] || DEFAULT_ACTIVITY;

                  return (
                    <li key={item.id} className="flex items-start gap-2.5">
                      <span
                        className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg"
                        style={{
                          backgroundColor: `${meta.color}1A`,
                          color: meta.color,
                        }}
                      >
                        <Icon name={meta.icon} size={16} />
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2-safe block text-[12.5px] font-medium text-slate-700 dark:text-slate-200">
                          {item.message}
                        </span>
                        <span className="block truncate text-[11px] muted">
                          {item.time}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {/* Screen-local quick links (the RN bottom bar for this screen).
              The History entry still targets TimeBasedHistoryScreen, which is
              not registered - preserved on purpose. */}
          <section className="card p-3">
            {/* <p className="px-1 pb-2 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              Quick Links
            </p> */}

            <div className="grid grid-cols-4 gap-1">
              {[
                // { label: 'Home', icon: 'home', onClick: () => navigation.navigate('HomeDashboard') },
                // { label: 'Members', icon: 'people', onClick: handleMembers },
                // {
                //   label: 'History',
                //   icon: 'time',
                //   onClick: () => navigation.navigate('TimeBasedHistoryScreen'),
                // },
                // {
                //   label: 'Settings',
                //   icon: 'settings',
                //   onClick: () => navigation.navigate('SettingScreen'),
                // },
              ].map(link => (
                <button
                  key={link.label}
                  type="button"
                  onClick={link.onClick}
                  className="flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
                >
                  <Icon name={link.icon} size={20} />
                  <span className="text-[11px] font-semibold">{link.label}</span>
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};

export default GroupDashboard;
