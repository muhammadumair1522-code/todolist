/**
 * Session helpers.
 *
 * Every login, sign-up and logout goes through here so that one account's
 * token, profile and cached values can never be read by the next account
 * that uses the same browser.
 */
import AsyncStorage from './storage';

// Device settings that are not tied to an account. They survive logout.
const DEVICE_KEYS = ['appTheme'];

/**
 * Remove everything stored for the current account:
 * token, userId, userName, location/geofence/reminder state, and any
 * other cached task, group or notification data.
 */
export async function clearSession() {
  const keep = {};
  for (const key of DEVICE_KEYS) {
    keep[key] = await AsyncStorage.getItem(key);
  }

  await AsyncStorage.clear();

  try {
    window.sessionStorage.clear();
  } catch {
    /* sessionStorage unavailable - nothing to clear */
  }

  for (const key of DEVICE_KEYS) {
    if (keep[key] != null) await AsyncStorage.setItem(key, keep[key]);
  }
}
