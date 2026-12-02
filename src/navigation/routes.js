/**
 * Single source of truth mapping React Navigation screen names -> URL paths.
 *
 * Per the conversion brief the URL scheme mirrors the RN screen names exactly,
 * so `navigation.navigate('HomeDashboard')` becomes `/HomeDashboard`.
 *
 * Where a screen was navigated to with an identifying param in the RN app we
 * promote that param into the path so the page is refreshable and shareable.
 * Every other primitive param is serialised into the query string, and any
 * non-primitive param (the `task` / `group` objects React Navigation allowed)
 * travels in history state. `useRoute()` merges all three back together, so
 * ported call sites like `route?.params?.task` keep working untouched.
 *
 * IMPORTANT: this list is also used to reproduce React Navigation's behaviour
 * when navigating to a screen that is not registered - it warns on the console
 * and does nothing, rather than navigating. The RN app ships 13 live call
 * sites pointing at `TimeBasedHistoryScreen`, which was deleted when the two
 * history screens were merged into `HistoryScreen`. Per the "preserve
 * behaviour exactly" instruction those links stay dead here too.
 */

/* ---------------- AuthStack ---------------- */
export const AUTH_ROUTES = [
  { name: 'Start', path: '/' },
  { name: 'Login', path: '/Login' },
  { name: 'Register', path: '/Register' },
];

/* ---------------- MainStack ---------------- */
export const MAIN_ROUTES = [
  // Dashboards
  { name: 'HomeDashboard', path: '/HomeDashboard' },
  { name: 'GroupDashboard', path: '/GroupDashboard/:groupId?', pathParams: ['groupId'] },

  // Group
  {
    name: 'GroupMembersScreen',
    path: '/GroupMembersScreen/:groupId?',
    pathParams: ['groupId'],
  },
  { name: 'AddMember', path: '/AddMember' },
  { name: 'CreateGroup', path: '/CreateGroup' },
  {
    name: 'TaskGroupOverviewScreen',
    path: '/TaskGroupOverviewScreen/:taskId?',
    pathParams: ['taskId'],
    idFrom: params => params?.task?.id,
  },

  // Task creation
  { name: 'AddTaskTimeBased', path: '/AddTaskTimeBased' },
  { name: 'AddTaskNonTimeBased', path: '/AddTaskNonTimeBased' },
  { name: 'AddTaskLocationBased', path: '/AddTaskLocationBased' },

  // Task edit
  {
    name: 'EditTaskTimeBased',
    path: '/EditTaskTimeBased/:taskId?',
    pathParams: ['taskId'],
    idFrom: params => params?.task?.id,
  },
  {
    name: 'EditTaskNonTimeBased',
    path: '/EditTaskNonTimeBased/:taskId?',
    pathParams: ['taskId'],
    idFrom: params => params?.task?.id,
  },
  {
    name: 'EditTaskLocationBased',
    path: '/EditTaskLocationBased/:taskId?',
    pathParams: ['taskId'],
    idFrom: params => params?.task?.id,
  },
  { name: 'LocationPickerScreen', path: '/LocationPickerScreen' },

  // Task details
  {
    name: 'TaskOverviewScreen',
    path: '/TaskOverviewScreen/:taskId?',
    pathParams: ['taskId'],
    idFrom: params => params?.task?.id,
  },
  { name: 'ClashTaskScreen', path: '/ClashTaskScreen' },

  // Forward / contact
  {
    name: 'ForwardTaskTo',
    path: '/ForwardTaskTo/:taskId?',
    pathParams: ['taskId'],
    idFrom: params => params?.taskId ?? params?.task?.id,
  },
  { name: 'ContactScreen', path: '/ContactScreen' },

  // History
  { name: 'HistoryScreen', path: '/HistoryScreen' },

  // Reminder
  { name: 'ReminderAlarmScreen', path: '/ReminderAlarmScreen' },

  // Notification
  { name: 'NotificationScreen', path: '/NotificationScreen' },

  // Settings
  { name: 'SettingScreen', path: '/SettingScreen' },
];

export const ALL_ROUTES = [...AUTH_ROUTES, ...MAIN_ROUTES];

const BY_NAME = new Map(ALL_ROUTES.map(route => [route.name, route]));

/**
 * Navigator names.
 *
 * React Navigation lets you `navigate('MainStack')` and lands on that
 * navigator's initial route - LoginScreen does exactly that after a
 * successful sign-in, and several screens do `navigate('AuthStack')` on
 * logout. There are no nested navigators on the web, so each stack name
 * resolves to the screen the stack would have opened.
 */
const NAVIGATOR_ALIASES = {
  MainStack: 'HomeDashboard',
  AuthStack: 'Login',
};

export const resolveScreenName = name => NAVIGATOR_ALIASES[name] || name;

export const getRoute = name => BY_NAME.get(resolveScreenName(name)) || null;

export const isRegisteredScreen = name => BY_NAME.has(resolveScreenName(name));

/** Screens that sit inside the authenticated shell (sidebar + top bar). */
export const MAIN_ROUTE_NAMES = new Set(MAIN_ROUTES.map(route => route.name));

/**
 * Screens that render full-bleed inside the shell, i.e. no page padding /
 * max width wrapper. The map picker needs the entire viewport, and the alarm
 * screen is a takeover.
 */
export const FULL_BLEED_ROUTES = new Set([
  'LocationPickerScreen',
  'ReminderAlarmScreen',
]);

/**
 * Build a concrete URL (pathname + search) for a screen name + params object,
 * plus the leftover params that must travel in history state.
 */
export function buildLocation(rawName, params) {
  const name = resolveScreenName(rawName);
  const route = getRoute(name);

  if (!route) return null;

  let pathname = route.path;
  const consumed = new Set();

  // 1. Fill :params in the path.
  for (const key of route.pathParams || []) {
    let value = params?.[key];

    // Some screens are navigated with a whole object rather than the id
    // (e.g. navigate('TaskOverviewScreen', { task })), so fall back to the
    // route's extractor.
    if (value === undefined || value === null) {
      value = route.idFrom ? route.idFrom(params) : undefined;
    }

    if (value === undefined || value === null || value === '') {
      // No id available - drop the segment so the route still resolves.
      pathname = pathname.replace(`/:${key}?`, '');
    } else {
      pathname = pathname.replace(
        `:${key}?`,
        encodeURIComponent(String(value)),
      );
      consumed.add(key);
    }
  }

  // 2. Primitive leftovers -> query string (keeps deep links working).
  const search = new URLSearchParams();
  const state = {};

  if (params && typeof params === 'object') {
    for (const [key, value] of Object.entries(params)) {
      if (consumed.has(key)) continue;

      const primitive =
        typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'boolean';

      if (primitive) {
        search.set(key, String(value));
      } else if (value !== undefined) {
        // 3. Objects / arrays -> history state (React Navigation allowed these).
        state[key] = value;
      }
    }
  }

  const queryString = search.toString();

  return {
    pathname: pathname || '/',
    search: queryString ? `?${queryString}` : '',
    state: Object.keys(state).length > 0 ? state : null,
  };
}
