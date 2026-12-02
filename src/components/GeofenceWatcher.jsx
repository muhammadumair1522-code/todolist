import { useCallback, useEffect, useRef } from 'react';

import { Alert } from '../lib/alert';
import AsyncStorage from '../lib/storage';

import { useLocation } from '../context/LocationContext';
import { getJson } from '../services/locationApi';
import { navigate } from '../navigation/navigationRef';
import {
  ARRIVAL_HYSTERESIS_METERS,
  distanceToTask,
  formatDistance,
  taskRadiusMeters,
} from '../services/location';

const INSIDE_KEY = 'geofence_inside_v1';

const TARGETS_REFRESH_MS = 2 * 60 * 1000;

/**
 * Headless component: watches the user's position and raises an arrival
 * alert when they come within a saved task's radius.
 *
 * Renders nothing. Mounted once, next to the router.
 */
const GeofenceWatcher = () => {
  const { position } = useLocation();

  const targetsRef = useRef([]);
  const insideRef = useRef({});

  const persistInside = useCallback(() => {
    AsyncStorage.setItem(INSIDE_KEY, JSON.stringify(insideRef.current)).catch(
      () => {},
    );
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const stored = await AsyncStorage.getItem(INSIDE_KEY);

        if (!cancelled && stored) {
          insideRef.current = JSON.parse(stored) || {};
        }
      } catch {
        insideRef.current = {};
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const loadTargets = useCallback(async () => {
    const token = await AsyncStorage.getItem('token');

    if (!token) {
      return;
    }

    try {
      const data = await getJson('/Task/geofences');

      targetsRef.current = Array.isArray(data?.data) ? data.data : [];
    } catch {
      /* offline or session expired - try again on the next interval */
    }
  }, []);

  useEffect(() => {
    loadTargets();

    const intervalId = setInterval(loadTargets, TARGETS_REFRESH_MS);

    return () => clearInterval(intervalId);
  }, [loadTargets]);

  const openTask = useCallback(task => {
    navigate('TaskOverviewScreen', { task });
  }, []);

  useEffect(() => {
    if (!position || !targetsRef.current.length) {
      return;
    }

    const arrived = [];

    targetsRef.current.forEach(task => {
      const distance = distanceToTask(position, task);

      if (distance === null) {
        return;
      }

      const radius = taskRadiusMeters(task);
      const key = String(task.id);
      const wasInside = insideRef.current[key] === true;

      if (distance <= radius) {
        if (!wasInside) {
          insideRef.current[key] = true;
          arrived.push({ task, distance });
        }

        return;
      }

      if (wasInside && distance > radius + ARRIVAL_HYSTERESIS_METERS) {
        delete insideRef.current[key];
      }
    });

    if (!arrived.length) {
      return;
    }

    persistInside();

    if (arrived.length === 1) {
      const { task, distance } = arrived[0];

      Alert.alert(
        '\uD83D\uDCCD You are near a saved place',
        `"${task.title || 'Task'}" \u2014 you're ${formatDistance(
          distance,
        )} from where you saved it.`,
        [
          { text: 'Dismiss', style: 'cancel' },
          { text: 'View Task', onPress: () => openTask(task) },
        ],
      );

      return;
    }

    Alert.alert(
      `\uD83D\uDCCD ${arrived.length} saved tasks are near you`,
      arrived
        .map(
          ({ task, distance }) =>
            `\u2022 ${task.title || 'Task'} (${formatDistance(distance)})`,
        )
        .join('\n'),
      [
        { text: 'Dismiss', style: 'cancel' },
        {
          text: 'View First',
          onPress: () => openTask(arrived[0].task),
        },
      ],
    );
  }, [position, openTask, persistInside]);

  return null;
};

export default GeofenceWatcher;
