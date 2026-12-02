/**
 * AsyncStorage -> localStorage shim.
 *
 * Deliberately keeps the EXACT same Promise-based API surface as
 * @react-native-async-storage/async-storage so that every call site ported
 * from the React Native app (`await AsyncStorage.getItem('token')`) works
 * unchanged. Do not "simplify" these to synchronous calls - the screens rely
 * on them being awaitable.
 *
 * Keys used by the app (identical to the RN build):
 *   token, userId, userName, appTheme,
 *   locationTrackingEnabled, geofence_inside_v1, reminder_fired_v1
 */

const memoryFallback = new Map();

// Safari private mode / disabled storage: fall back to an in-memory Map so the
// app degrades instead of throwing on every read.
const hasLocalStorage = (() => {
  try {
    const probe = '__storage_probe__';
    window.localStorage.setItem(probe, probe);
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
})();

const read = key =>
  hasLocalStorage ? window.localStorage.getItem(key) : memoryFallback.get(key) ?? null;

const write = (key, value) => {
  if (hasLocalStorage) window.localStorage.setItem(key, value);
  else memoryFallback.set(key, value);
};

const drop = key => {
  if (hasLocalStorage) window.localStorage.removeItem(key);
  else memoryFallback.delete(key);
};

const AsyncStorage = {
  getItem: async key => {
    try {
      return read(key);
    } catch {
      return null;
    }
  },

  setItem: async (key, value) => {
    try {
      write(key, String(value));
    } catch {
      /* quota exceeded - ignore, same as RN swallowing storage errors */
    }
  },

  removeItem: async key => {
    try {
      drop(key);
    } catch {
      /* ignore */
    }
  },

  multiRemove: async keys => {
    for (const key of keys || []) {
      try {
        drop(key);
      } catch {
        /* ignore */
      }
    }
  },

  clear: async () => {
    try {
      if (hasLocalStorage) window.localStorage.clear();
      else memoryFallback.clear();
    } catch {
      /* ignore */
    }
  },
};

export default AsyncStorage;
