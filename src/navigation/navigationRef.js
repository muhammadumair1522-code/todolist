import { buildLocation, getRoute, isRegisteredScreen } from './routes';

/**
 * Imperative navigation for non-screen code, mirroring the RN app's
 * `src/navigation/navigationRef.js`.
 *
 * In the RN build this wrapped `createNavigationContainerRef()` so that the
 * geofence watcher and the reminder scheduler could navigate from outside the
 * component tree. Here it wraps react-router's navigate function, which
 * <NavigationBridge /> hands over once the router has mounted.
 */

let routerNavigate = null;
let currentLocation = null;

export const navigationRef = {
  /** Called by <NavigationBridge /> on mount. */
  __attach(navigateFn) {
    routerNavigate = navigateFn;
  },

  __setLocation(location) {
    currentLocation = location;
  },

  isReady() {
    return typeof routerNavigate === 'function';
  },

  getCurrentRoute() {
    return currentLocation;
  },

  navigate(name, params) {
    return navigate(name, params);
  },

  reset(config) {
    return reset(config);
  },
};

/**
 * Resolve the target screen of a React Navigation `reset()` payload.
 * The app calls:
 *   navigation.reset({ index: 0, routes: [{ name: 'AuthStack',
 *                       state: { routes: [{ name: 'Login' }] } }] })
 * ...so we walk down to the deepest named route.
 */
const deepestRouteName = config => {
  let node = config?.routes?.[config?.index ?? config?.routes?.length - 1];

  if (!node) node = config?.routes?.[0];

  while (node?.state?.routes?.length) {
    const nested = node.state;
    node = nested.routes[nested.index ?? nested.routes.length - 1];
  }

  return node?.name || null;
};

export const reset = config => {
  const name = deepestRouteName(config);

  if (!name) return false;

  return navigate(name, config?.routes?.[0]?.params, { replace: true });
};

/**
 * navigate(name, params)
 *
 * Reproduces React Navigation's behaviour for unknown screens: log a warning
 * and do nothing. This is intentional - the RN app has 13 live call sites for
 * `TimeBasedHistoryScreen`, a screen that no longer exists, and the brief is
 * to preserve behaviour exactly rather than silently repair those links.
 */
export const navigate = (name, params, options = {}) => {
  if (!isRegisteredScreen(name)) {
    // eslint-disable-next-line no-console
    console.warn(
      `The action 'NAVIGATE' with payload ${JSON.stringify({
        name,
        params,
      })} was not handled by any navigator.\n\nDo you have a screen named '${name}'?`,
    );

    return false;
  }

  if (!routerNavigate) {
    // eslint-disable-next-line no-console
    console.warn(
      `Navigation attempted before the router was ready (target: '${name}').`,
    );

    return false;
  }

  const target = buildLocation(name, params);

  if (!target) return false;

  routerNavigate(
    { pathname: target.pathname, search: target.search },
    { state: target.state, replace: Boolean(options.replace) },
  );

  return true;
};

export { getRoute };
