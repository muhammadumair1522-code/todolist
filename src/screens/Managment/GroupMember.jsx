import { useCallback, useState } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { useFocusEffect } from '../../navigation/hooks';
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
 * Members of a single group (route name: GroupMembersScreen).
 *
 * `GET /Managment/group/{id}/members` returns `{ members, totalMembers }`
 * inside the standard envelope. The display-name fallback chain and the
 * Registered/External distinction are ported unchanged.
 */
const GroupMembersScreen = ({ navigation, route }) => {
  useTheme();

  const groupId = route?.params?.groupId;
  const groupName = route?.params?.groupName || 'Group';

  const [members, setMembers] = useState([]);
  const [totalMembers, setTotalMembers] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchMembers = useCallback(async () => {
    if (!groupId) {
      Alert.alert('Error', 'Group ID is missing.');
      return;
    }

    try {
      setLoading(true);

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert('Session Expired', 'Please login again.');
        return;
      }

      const response = await fetch(
        `${BASE_URL}/Managment/group/${groupId}/members`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const data = await response.json();

      console.log('Group Members API:', data);

      if (response.status === 401) {
        Alert.alert('Session Expired', 'Please login again.');
        return;
      }

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to load group members.');
      }

      setMembers(data.data?.members || []);
      setTotalMembers(data.data?.totalMembers || 0);
    } catch (error) {
      console.log('Group Members Error:', error);

      Alert.alert('Error', error?.message || 'Failed to load group members.');
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useFocusEffect(
    useCallback(() => {
      fetchMembers();
    }, [fetchMembers]),
  );

  const renderMember = (item, index) => {
    const displayName =
      item.name ||
      `${item.firstName || ''} ${item.lastName || ''}`.trim() ||
      'Unknown Member';

    return (
      <li key={String(item.id || item.userId || index)}>
        <article className="card flex h-full items-start gap-3.5 p-4">
          <Avatar name={displayName} size={44} />

          <div className="min-w-0 flex-1">
            <p className="truncate text-[14.5px] font-bold text-slate-900 dark:text-slate-50">
              {displayName}
            </p>

            {item.email ? (
              <p className="mt-1 flex items-center gap-1.5 text-[12.5px] muted">
                <Icon name="mail-outline" size={14} />
                <a
                  href={`mailto:${item.email}`}
                  className="truncate hover:text-accent hover:underline"
                >
                  {item.email}
                </a>
              </p>
            ) : null}

            {item.phone ? (
              <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] muted">
                <Icon name="call-outline" size={14} />
                <a
                  href={`tel:${item.phone}`}
                  className="truncate hover:text-accent hover:underline"
                >
                  {item.phone}
                </a>
              </p>
            ) : null}

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <Badge tone="accent">{item.role || 'Member'}</Badge>

              <Badge tone={item.isRegistered ? 'success' : 'neutral'}>
                {item.isRegistered ? 'Registered' : 'External'}
              </Badge>
            </div>
          </div>
        </article>
      </li>
    );
  };

  return (
    <div className="page">
      {/* ---------------- Header ---------------- */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <IconButton
            icon="arrow-back"
            label="Go back"
            onClick={() => navigation.goBack()}
            className="mt-1"
          />

          <div className="min-w-0">
            <h1 className="page-title">Group Members</h1>
            <p className="mt-1 truncate text-[13px] muted">{groupName}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="grid h-10 min-w-[40px] place-items-center rounded-xl bg-accent px-3 text-[15px] font-extrabold text-white">
            {totalMembers}
          </span>

          <Button
            icon="person-add-outline"
            onClick={() =>
              navigation.navigate('AddMember', { groupId, groupName })
            }
          >
            Add Member
          </Button>
        </div>
      </div>

      {/* ---------------- List ---------------- */}
      {loading ? (
        <CardSkeletonGrid count={6} />
      ) : members.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="No Members"
          message="This group does not have any members."
          action={
            <Button
              icon="person-add-outline"
              onClick={() =>
                navigation.navigate('AddMember', { groupId, groupName })
              }
            >
              Add a member
            </Button>
          }
        />
      ) : (
        <ul className="card-grid list-none p-0">{members.map(renderMember)}</ul>
      )}
    </div>
  );
};

export default GroupMembersScreen;
