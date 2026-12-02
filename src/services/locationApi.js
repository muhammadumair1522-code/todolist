import AsyncStorage from '../lib/storage';
import { BASE_URL } from '../config/api';

/**
 * Small fetch wrapper used only by the location feature.
 * Ported verbatim from the RN app - same error contract:
 *
 *   error.isSessionExpired  -> the 401 case (token cleared, send to Login)
 *   error.kind === 'network'-> the server could not be reached
 */

const request = async (endpoint, { method = 'GET', body } = {}) => {
  const token = await AsyncStorage.getItem('token');

  if (!token) {
    const error = new Error('Session Expired. Please login again.');
    error.isSessionExpired = true;
    throw error;
  }

  let response;

  try {
    response = await fetch(`${BASE_URL}${endpoint}`, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    const error = new Error(
      'Could not reach the server. Check that the API is running.',
    );
    error.kind = 'network';
    throw error;
  }

  let data = null;

  try {
    const text = await response.text();

    if (text) {
      data = JSON.parse(text);
    }
  } catch {
    data = null;
  }

  if (response.status === 401) {
    await AsyncStorage.removeItem('token');

    const error = new Error('Session Expired. Please login again.');
    error.isSessionExpired = true;
    throw error;
  }

  if (!response.ok) {
    const error = new Error(
      data?.message || data?.error || `Request failed (${response.status}).`,
    );
    error.status = response.status;
    throw error;
  }

  return data;
};

export const getJson = endpoint => request(endpoint);

export const postJson = (endpoint, body) =>
  request(endpoint, { method: 'POST', body });

export const putJson = (endpoint, body) =>
  request(endpoint, { method: 'PUT', body });

export const deleteJson = endpoint => request(endpoint, { method: 'DELETE' });

export default { getJson, postJson, putJson, deleteJson };
