import { useCallback, useState } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { BASE_URL } from '../../config/api';
import { useTheme } from '../../context/ThemeContext';
import { useNavigation, useFocusEffect } from '../../navigation/hooks';
import useWindowDimensions from '../../lib/useWindowDimensions';
import { Button, CardSkeletonGrid, EmptyState, IconButton } from '../../components/ui';

/**
 * Notifications.
 *
 * `GET /Notification/GetNotifications` returns a BARE ARRAY (no envelope) and
 * the screen falls back to `GET /Notification` on a 404 - both preserved.
 * Marking read uses PUT, matching the controller.
 *
 * The colour-per-type mapping (eight categories, each with its own icon,
 * card tint and text colour in both themes) is ported value-for-value.
 */

const goToLogin = navigation => {
  navigation.reset({
    index: 0,
    routes: [
      {
        name: 'AuthStack',
        state: {
          routes: [
            {
              name: 'Login',
            },
          ],
        },
      },
    ],
  });
};

const NotificationScreen = () => {
  const { isDark, theme } = useTheme();
  const navigation = useNavigation();
  const { isDesktop } = useWindowDimensions();

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const getToken = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert(
          'Session Expired',
          'Your session has expired. Please login again.',
          [{ text: 'OK', onPress: () => goToLogin(navigation) }],
        );

        return null;
      }

      return token;
    } catch (error) {
      console.log('Get Token Error:', error);
      return null;
    }
  }, [navigation]);

  const getNotificationType = notification => {
    const type = String(notification?.type || '').toLowerCase();

    if (
      type.includes('pick') ||
      type.includes('picked') ||
      type.includes('claim')
    ) {
      return 'pick';
    }

    if (
      type.includes('ignore') ||
      type.includes('ignored') ||
      type.includes('reject')
    ) {
      return 'ignore';
    }

    if (type.includes('mention')) {
      return 'mention';
    }

    if (type.includes('done') || type.includes('complete')) {
      return 'done';
    }

    if (type.includes('creat')) {
      return 'created';
    }

    if (type.includes('forward')) {
      return 'forward';
    }

    if (
      type.includes('time') ||
      type.includes('reminder') ||
      type.includes('alarm')
    ) {
      return 'time';
    }

    if (
      type.includes('group') ||
      type.includes('member') ||
      type.includes('add')
    ) {
      return 'group';
    }

    return 'default';
  };

  const getNotificationIcon = item => {
    switch (item.type) {
      case 'pick':
        return 'checkmark-circle-outline';

      case 'ignore':
        return 'close-circle-outline';

      case 'mention':
        return 'at-outline';

      case 'done':
        return 'checkmark-done-outline';

      case 'created':
        return 'add-circle-outline';

      case 'forward':
        return 'arrow-redo-outline';

      case 'time':
        return 'alarm-outline';

      case 'group':
        return 'people-outline';

      default:
        return 'notifications-outline';
    }
  };

  const getNotificationIconColor = item => {
    switch (item.type) {
      case 'pick':
        return '#4CAF50';

      case 'ignore':
        return '#F44336';

      case 'mention':
        return '#00BCD4';

      case 'done':
        return '#2E7D32';

      case 'created':
        return '#1976D2';

      case 'forward':
        return '#F57C00';

      case 'time':
        return '#2196F3';

      case 'group':
        return '#9C27B0';

      default:
        return '#FF9800';
    }
  };

  const getCardBackground = item => {
    if (item.isRead) {
      return theme.card || (isDark ? '#1E1E1E' : '#FFFFFF');
    }

    switch (item.type) {
      case 'pick':
        return isDark ? '#1B2E1E' : '#E8F5E9';

      case 'ignore':
        return isDark ? '#321C1C' : '#FFEBEE';

      case 'mention':
        return isDark ? '#16282B' : '#E0F7FA';

      case 'done':
        return isDark ? '#1B2E1E' : '#E8F5E9';

      case 'created':
        return isDark ? '#1B2635' : '#E3F2FD';

      case 'forward':
        return isDark ? '#2E261B' : '#FFF8E1';

      case 'time':
        return isDark ? '#1B2635' : '#E3F2FD';

      case 'group':
        return isDark ? '#291D31' : '#F3E5F5';

      default:
        return isDark ? '#2E261B' : '#FFF8E1';
    }
  };

  const getTextColor = item => {
    if (item.isRead) {
      return theme.text || (isDark ? '#F5F5F5' : '#212121');
    }

    switch (item.type) {
      case 'pick':
        return isDark ? '#A5D6A7' : '#1B5E20';

      case 'ignore':
        return isDark ? '#FFCDD2' : '#B71C1C';

      case 'mention':
        return isDark ? '#80DEEA' : '#006064';

      case 'done':
        return isDark ? '#A5D6A7' : '#1B5E20';

      case 'created':
        return isDark ? '#90CAF9' : '#0D47A1';

      case 'forward':
        return isDark ? '#FFE082' : '#795548';

      case 'time':
        return isDark ? '#90CAF9' : '#0D47A1';

      case 'group':
        return isDark ? '#CE93D8' : '#6A1B9A';

      default:
        return isDark ? '#FFE082' : '#795548';
    }
  };

  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);

      const token = await getToken();

      if (!token) {
        return;
      }

      let url = `${BASE_URL}/Notification/GetNotifications`;

      console.log('Fetching Notifications:', url);

      let response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 404) {
        url = `${BASE_URL}/Notification`;

        console.log('Retrying Notifications:', url);

        response = await fetch(url, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
      }

      const text = await response.text();

      let data = [];

      try {
        data = text ? JSON.parse(text) : [];
      } catch (jsonError) {
        console.log('Notification JSON Parse Error:', jsonError);
        console.log('Server Response:', text);

        throw new Error('Invalid response received from notification server.');
      }

      console.log('Notification Response:', data);

      if (response.status === 401) {
        await AsyncStorage.removeItem('token');

        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);

        return;
      }

      if (!response.ok) {
        throw new Error(
          data?.message || `Request failed with status ${response.status}`,
        );
      }

      if (!Array.isArray(data)) {
        console.log('Unexpected notification response:', data);
        setNotifications([]);
        return;
      }

      const realData = data.filter(notification => {
        const type = notification?.type;
        const senderId = notification?.senderId;

        const hasType = type != null && String(type).trim() !== '';

        return hasType || senderId != null;
      });

      const mappedNotifications = realData.map((notification, index) => {
        const notificationType = getNotificationType(notification);

        return {
          id:
            notification?.id != null
              ? notification.id.toString()
              : `notification-${index}`,

          notificationId: notification?.id ?? null,

          taskId: notification?.taskId ?? null,

          senderId: notification?.senderId ?? null,

          senderName: notification?.senderName?.trim() || 'Group Member',

          title: notification?.taskTitle?.trim() || 'Task Notification',

          message:
            notification?.message?.trim() || 'You have a new notification.',

          type: notificationType,

          backendType: notification?.type || null,

          isRead: notification?.isRead === true,

          sentAt: notification?.sentAt || null,

          time: notification?.sentAt
            ? new Date(notification.sentAt).toLocaleString()
            : 'Just now',
        };
      });

      setNotifications(mappedNotifications);
    } catch (error) {
      console.log('Fetch Notifications Error:', error);

      setNotifications([]);

      Alert.alert('Error', error?.message || 'Failed to fetch notifications.');
    } finally {
      setLoading(false);
    }
  }, [getToken, navigation]);

  useFocusEffect(
    useCallback(() => {
      fetchNotifications();
    }, [fetchNotifications]),
  );

  const markAsRead = async notificationId => {
    try {
      const token = await AsyncStorage.getItem('token');

      if (!token || !notificationId) {
        return;
      }

      const response = await fetch(
        `${BASE_URL}/Notification/${notificationId}/read`,
        {
          method: 'PUT',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (response.status === 401) {
        await AsyncStorage.removeItem('token');

        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);

        return;
      }

      if (!response.ok) {
        const text = await response.text();
        console.log('Mark Read Error:', text);
        return;
      }

      setNotifications(previous =>
        previous.map(item =>
          item.notificationId === notificationId
            ? {
                ...item,
                isRead: true,
              }
            : item,
        ),
      );
    } catch (error) {
      console.log('Mark Read Error:', error);
    }
  };

  const markAllAsRead = async () => {
    try {
      const token = await getToken();

      if (!token) {
        return;
      }

      const response = await fetch(`${BASE_URL}/Notification/read-all`, {
        method: 'PUT',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const text = await response.text();

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = {};
      }

      if (!response.ok || !data?.success) {
        throw new Error(
          data?.message || 'Failed to mark all notifications as read.',
        );
      }

      setNotifications(previous =>
        previous.map(item => ({
          ...item,
          isRead: true,
        })),
      );
    } catch (error) {
      console.log('Mark All Read Error:', error);

      Alert.alert(
        'Error',
        error?.message || 'Failed to mark all notifications as read.',
      );
    }
  };

  const renderItem = item => {
    const textColor = getTextColor(item);
    const cardBg = getCardBackground(item);
    const iconColor = getNotificationIconColor(item);

    const statusLabel = item.isRead
      ? 'READ'
      : item.type === 'pick'
        ? 'TASK PICKED'
        : item.type === 'ignore'
          ? 'TASK IGNORED'
          : item.type === 'time'
            ? 'REMINDER'
            : item.type === 'group'
              ? 'GROUP'
              : 'NEW';

    return (
      <li key={item.id}>
        <button
          type="button"
          onClick={() => {
            if (!item.isRead && item.notificationId) {
              markAsRead(item.notificationId);
            }
          }}
          style={{ backgroundColor: cardBg }}
          className="w-full rounded-2xl border border-slate-200/70 p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover dark:border-white/5"
        >
          <div className="flex items-start gap-3.5">
            <span
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white"
              style={{ backgroundColor: iconColor }}
            >
              <Icon name={getNotificationIcon(item)} size={23} />
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-2">
                <h3
                  className="line-clamp-2-safe flex-1 text-[14.5px] font-bold leading-snug"
                  style={{ color: textColor }}
                >
                  {item.title}
                </h3>

                {!item.isRead ? (
                  <span
                    aria-label="Unread"
                    className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-danger"
                  />
                ) : null}
              </div>

              {item.senderName ? (
                <p
                  className="mt-0.5 truncate text-[12px] font-medium opacity-80"
                  style={{ color: textColor }}
                >
                  From: {item.senderName}
                </p>
              ) : null}

              {item.message ? (
                <p
                  className="mt-1.5 text-[13px] leading-relaxed opacity-90"
                  style={{ color: textColor }}
                >
                  {item.message}
                </p>
              ) : null}
            </div>

            <span className="shrink-0" style={{ color: iconColor }}>
              <Icon name={getNotificationIcon(item)} size={21} />
            </span>
          </div>

          <hr className="my-3 border-black/5 dark:border-white/10" />

          <div className="flex items-center justify-between gap-2">
            <span
              className="truncate text-[11.5px] opacity-70"
              style={{ color: textColor }}
            >
              {item.time}
            </span>

            <span
              className="chip shrink-0"
              style={{
                backgroundColor: `${iconColor}22`,
                color: iconColor,
              }}
            >
              {statusLabel}
            </span>
          </div>
        </button>
      </li>
    );
  };

  return (
    <div className="page max-w-5xl">
      {/* ---------------- Header ---------------- */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <IconButton
            icon="arrow-back"
            label="Go back"
            onClick={() => navigation.goBack()}
          />

          <div>
            <h1 className="page-title">Notifications</h1>
            {unreadCount > 0 ? (
              <p className="mt-1 text-[13px] font-semibold text-accent">
                {unreadCount} unread
              </p>
            ) : (
              <p className="mt-1 text-[13px] muted">You&apos;re all caught up.</p>
            )}
          </div>
        </div>

        {isDesktop ? (
          <Button
            variant="secondary"
            icon="checkmark-done-outline"
            onClick={markAllAsRead}
            disabled={unreadCount === 0}
          >
            Mark all as read
          </Button>
        ) : (
          <IconButton
            icon="checkmark-done-outline"
            label="Mark all as read"
            onClick={markAllAsRead}
            disabled={unreadCount === 0}
          />
        )}
      </div>

      {/* ---------------- List ---------------- */}
      {loading ? (
        <CardSkeletonGrid count={4} />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon="notifications-off-outline"
          title="No notifications"
          message="You don't have any notifications yet."
        />
      ) : (
        <ul className="card-grid-wide list-none p-0">
          {notifications.map(renderItem)}
        </ul>
      )}
    </div>
  );
};

export default NotificationScreen;
