import { useCallback, useEffect, useMemo } from 'react';
import {
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';

import { buildLocation, isRegisteredScreen, ALL_ROUTES } from './routes';
import { navigationRef } from './navigationRef';

/**
 * React Navigation hook shims.
 *
 * These give every ported screen the same `navigation` and `route` objects it
 * had in React Native, so screen bodies need no changes:
 *
 *   const Screen = ({ navigation, route }) => { ... }   // still works
 *   const navigation = useNavigation();                 // still works
 *   route?.params?.task                                 // still works
 */

/* ------------------------------------------------------------------ */
/* Bridge: hands react-router's navigate() to the imperative ref.      */
/* ------------------------------------------------------------------ */

export function NavigationBridge() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    navigationRef.__attach(navigate);
  }, [navigate]);

  useEffect(() => {
    navigationRef.__setLocation(location);
  }, [location]);

  return null;
}

/* ------------------------------------------------------------------ */
/* useNavigation()                                                     */
/* ------------------------------------------------------------------ */

export function useNavigation() {
  const routerNavigate = useNavigate();
  const location = useLocation();

  return useMemo(() => {
    const go = (name, params, options = {}) => {
      // React Navigation quietly ignores unknown screens with a console
      // warning - preserved here on purpose (see navigationRef.js).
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

      const target = buildLocation(name, params);

      if (!target) return false;

      routerNavigate(
        { pathname: target.pathname, search: target.search },
        { state: target.state, replace: Boolean(options.replace) },
      );

      return true;
    };

    return {
      navigate: (name, params) => go(name, params),
      push: (name, params) => go(name, params),
      replace: (name, params) => go(name, params, { replace: true }),

      goBack: () => {
        // If there is nothing to go back to (deep link / fresh tab), fall back
        // to the dashboard rather than leaving the user stranded.
        if (window.history.state?.idx > 0) routerNavigate(-1);
        else routerNavigate('/HomeDashboard', { replace: true });
      },

      canGoBack: () => Boolean(window.history.state?.idx > 0),

      reset: config => {
        let node = config?.routes?.[config?.index ?? 0];

        while (node?.state?.routes?.length) {
          const nested = node.state;
          node = nested.routes[nested.index ?? nested.routes.length - 1];
        }

        if (node?.name) go(node.name, node.params, { replace: true });
      },

      setParams: params => {
        const name = ALL_ROUTES.find(
          route => matchPath(route.path, location.pathname),
        )?.name;

        if (!name) return;

        const merged = { ...(location.state || {}), ...(params || {}) };
        const target = buildLocation(name, merged);

        if (target) {
          routerNavigate(
            { pathname: target.pathname, search: target.search },
            { state: target.state, replace: true },
          );
        }
      },

      // React Navigation lifecycle events. On the web, react-router unmounts a
      // route component when you leave it, so 'focus' fires on mount and
      // 'blur' on unmount - which is what the RN screens rely on.
      addListener: (event, callback) => {
        if (event === 'focus') {
          callback();
          return () => {};
        }

        return () => {};
      },

      isFocused: () => true,
    };
  }, [routerNavigate, location]);
}

/** Tiny path matcher used by setParams. */
function matchPath(template, pathname) {
  const a = template.split('/').filter(Boolean);
  const b = pathname.split('/').filter(Boolean);

  if (a.length !== b.length) return false;

  return a.every((segment, index) => segment.startsWith(':') || segment === b[index]);
}

/* ------------------------------------------------------------------ */
/* useRoute()                                                          */
/* ------------------------------------------------------------------ */

const coerce = value => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null') return null;
  if (value !== '' && !Number.isNaN(Number(value))) return Number(value);
  return value;
};

export function useRoute(name) {
  const params = useParams();
  const location = useLocation();

  // Stable keys: useParams() hands back a fresh object on every render, so
  // memoising on it directly would give every screen a brand new
  // `route.params` each render. Serialising keeps the identity stable.
  const paramsKey = JSON.stringify(params);

  return useMemo(() => {
    const fromPath = {};
    for (const [key, value] of Object.entries(JSON.parse(paramsKey))) {
      if (value !== undefined) fromPath[key] = coerce(value);
    }

    const fromQuery = {};
    for (const [key, value] of new URLSearchParams(location.search).entries()) {
      fromQuery[key] = coerce(value);
    }

    // history state wins: it carries the original, untouched values
    // (objects, and numbers that never went through a string round-trip).
    const merged = { ...fromPath, ...fromQuery, ...(location.state || {}) };

    return {
      name,
      key: `${name}-${location.key}`,
      path: location.pathname,
      params: merged,
    };
  }, [
    name,
    paramsKey,
    location.search,
    location.state,
    location.pathname,
    location.key,
  ]);
}

/* ------------------------------------------------------------------ */
/* useFocusEffect()                                                    */
/* ------------------------------------------------------------------ */

/**
 * In React Navigation this re-runs whenever the screen regains focus. Under
 * react-router each route component is unmounted when you navigate away and
 * re-mounted when you come back, so a mount effect is equivalent.
 *
 * We also re-run when the tab regains visibility, which covers the
 * "come back to the browser tab" case that matched RN's AppState 'active'.
 */
export function useFocusEffect(effect) {
  useEffect(() => {
    let cleanup = effect?.();

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;

      if (typeof cleanup === 'function') cleanup();
      cleanup = effect?.();
    };

    document.addEventListener('visibilitychange', onVisible);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (typeof cleanup === 'function') cleanup();
    };
    // `effect` is expected to be a useCallback, exactly as React Navigation
    // requires - re-running when its identity changes reproduces the
    // "re-focus with new deps" behaviour the RN screens depend on (e.g.
    // HistoryScreen refetching when the type toggle changes).
  }, [effect]);
}

/** useIsFocused() - always true for a mounted route component. */
export function useIsFocused() {
  return true;
}

/** Wraps a screen so it receives `navigation` and `route` props like in RN. */
export function withNavigation(Screen, name) {
  const Wrapped = props => {
    const navigation = useNavigation();
    const route = useRoute(name);

    return <Screen {...props} navigation={navigation} route={route} />;
  };

  Wrapped.displayName = `withNavigation(${name})`;

  return Wrapped;
}

export const useCallbackStable = useCallback;
