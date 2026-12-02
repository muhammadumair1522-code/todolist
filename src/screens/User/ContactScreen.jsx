import { useState, useMemo, useCallback } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { BASE_URL } from '../../config/api';
import { useTheme } from '../../context/ThemeContext';
import { useFocusEffect } from '../../navigation/hooks';
import {
  Button,
  CardSkeletonGrid,
  EmptyState,
  Fab,
} from '../../components/ui';

/**
 * Contacts - every unique member across all of the user's groups.
 *
 * Loaded from GET /api/Contacts: the user's own saved contacts (registered
 * and not registered). The search matcher is unchanged.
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

const AVATAR_COLORS = [
  '#2563EB',
  '#7C3AED',
  '#DB2777',
  '#059669',
  '#D97706',
  '#0891B2',
];

const getAvatarColor = name => {
  if (!name) return AVATAR_COLORS[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % AVATAR_COLORS.length;
  return AVATAR_COLORS[index];
};

const ContactScreen = ({ navigation }) => {
  useTheme();

  const [search, setSearch] = useState('');
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const getToken = async () => {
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

      Alert.alert('Error', 'Unable to get your login session.');

      return null;
    }
  };

  const getResponseData = async response => {
    try {
      const text = await response.text();

      if (!text) {
        return {};
      }

      return JSON.parse(text);
    } catch (error) {
      console.log('Response JSON Error:', error);

      return {};
    }
  };

  const fetchContacts = useCallback(
    async ({ isRefresh = false } = {}) => {
      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        const token = await getToken();

        if (!token) {
          return;
        }

        const url = `${BASE_URL}/Contacts`;

        console.log('Fetching Contacts:', url);

        const response = await fetch(url, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await getResponseData(response);

        console.log('Fetch Contacts Response:', data);

        if (response.status === 401) {
          Alert.alert('Session Expired', 'Please login again.', [
            { text: 'OK', onPress: () => goToLogin(navigation) },
          ]);

          return;
        }

        if (!response.ok) {
          throw new Error(data?.message || `Server error: ${response.status}`);
        }

        if (data?.success) {
          const rows = Array.isArray(data.data) ? data.data : [];

          // Saved contacts from GET /api/Contacts (includes registered and not-registered people).
          const members = rows
            .map(row => ({
              id: row.id,
              name: String(row.name || '').trim(),
              phone: row.phone ? String(row.phone) : '',
              role: null,
              isRegistered: !!row.isRegistered,
            }))
            .filter(member => member.name);

          setContacts(members);
        } else {
          console.log(
            'Fetch Contacts Failed:',
            data?.message || 'No contacts found',
          );

          setContacts([]);
        }
      } catch (error) {
        console.log('Fetch Contacts Error:', error);

        Alert.alert(
          'Error',
          error?.message ||
            'Failed to fetch contacts. Please check your connection.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [navigation],
  );

  useFocusEffect(
    useCallback(() => {
      fetchContacts();
    }, [fetchContacts]),
  );

  const onRefresh = useCallback(() => {
    fetchContacts({ isRefresh: true });
  }, [fetchContacts]);

  const deleteContact = async item => {
    if (!window.confirm(`Remove ${item.name} from your contacts? Group memberships are not changed.`)) {
      return;
    }

    try {
      const token = await AsyncStorage.getItem('token');
      const response = await fetch(`${BASE_URL}/Contacts/${item.id}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.success) {
        Alert.alert('Error', data?.message || 'Could not remove the contact.');
        return;
      }

      fetchContacts({ isRefresh: true });
    } catch {
      Alert.alert('Connection Error', 'Unable to reach the server.');
    }
  };

  const renameContact = async item => {
    const nextName = window.prompt('New name for this contact', item.name);

    if (!nextName || !nextName.trim() || nextName.trim() === item.name) {
      return;
    }

    try {
      const token = await AsyncStorage.getItem('token');
      const response = await fetch(`${BASE_URL}/Contacts/${item.id}`, {
        method: 'PUT',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: nextName.trim() }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.success) {
        Alert.alert('Error', data?.message || 'Could not rename the contact.');
        return;
      }

      fetchContacts({ isRefresh: true });
    } catch {
      Alert.alert('Connection Error', 'Unable to reach the server.');
    }
  };

  const filteredContacts = useMemo(() => {
    const searchText = search.trim().toLowerCase();

    if (!searchText) {
      return contacts;
    }

    return contacts.filter(contact => {
      const name = contact?.name?.toLowerCase() || '';
      const phone = contact?.phone || '';

      return name.includes(searchText) || phone.includes(searchText);
    });
  }, [search, contacts]);

  return (
    <div className="page">
      {/* ---------------- Header ---------------- */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-title">Contacts</h1>
          <p className="mt-1 text-[13px] muted">
            Everyone you have saved, registered and not registered.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            icon="refresh"
            loading={refreshing}
            onClick={onRefresh}
          >
            Refresh
          </Button>

          <Button
            icon="person-add"
            onClick={() => navigation.navigate('AddMember')}
            className="hidden sm:inline-flex"
          >
            Add Member
          </Button>
        </div>
      </div>

      {/* ---------------- Search ---------------- */}
      <div className="relative mb-6 max-w-xl">
        <Icon
          name="search-outline"
          size={20}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
        />

        <input
          type="search"
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder="Search contacts or phone..."
          aria-label="Search contacts"
          autoCapitalize="none"
          autoCorrect="off"
          className="field-input py-3 pl-11 pr-10"
        />

        {search.length > 0 ? (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <Icon name="close-circle" size={18} />
          </button>
        ) : null}
      </div>

      {/* ---------------- List ---------------- */}
      {loading ? (
        <CardSkeletonGrid count={6} />
      ) : filteredContacts.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title={contacts.length === 0 ? 'No Contacts Found' : 'No Matches'}
          message={
            contacts.length === 0
              ? 'There are no group members synced yet. Add members to your groups to see them here.'
              : `We couldn't find any member matching "${search}".`
          }
          action={
            contacts.length === 0 ? (
              <Button
                icon="person-add"
                onClick={() => navigation.navigate('AddMember')}
              >
                Add a member
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <h2 className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Contacts ({search.trim() ? `${filteredContacts.length} of ${contacts.length}` : contacts.length})
          </h2>

          <ul className="card-grid list-none p-0">
            {filteredContacts.map((item, index) => {
              const firstLetter = item?.name?.charAt(0)?.toUpperCase() || '?';
              const avatarBg = getAvatarColor(item?.name);

              return (
                <li
                  key={
                    item?.id != null
                      ? `id_${item.id}`
                      : `${item.name}_${item.phone}_${index}`
                  }
                >
                  <article className="card flex items-center gap-3.5 p-4">
                    <span
                      aria-hidden="true"
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[15px] font-bold text-white"
                      style={{ backgroundColor: avatarBg }}
                    >
                      {firstLetter}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14.5px] font-bold text-slate-900 dark:text-slate-50">
                        {item.name}
                      </p>

                      {item.phone ? (
                        <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] muted">
                          <Icon name="call-outline" size={13} />
                          <a
                            href={`tel:${item.phone}`}
                            className="truncate hover:text-accent hover:underline"
                          >
                            {item.phone}
                          </a>
                        </p>
                      ) : (
                        <p className="mt-0.5 text-[12.5px] italic muted">
                          No phone available
                        </p>
                      )}

                      {Array.isArray(item.groups) && item.groups.length > 0 ? (
                        <p className="mt-1 truncate text-[12px] muted">
                          Groups: {item.groups.map(group => group.name).filter(Boolean).join(', ')}
                        </p>
                      ) : null}
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        item.isRegistered
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {item.isRegistered ? 'Registered' : 'Not registered'}
                    </span>

                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => renameContact(item)}
                        aria-label={`Rename ${item.name}`}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                      >
                        <Icon name="create-outline" size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteContact(item)}
                        aria-label={`Delete ${item.name}`}
                        className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                      >
                        <Icon name="trash-outline" size={18} />
                      </button>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <Fab
        icon="person-add"
        label="Add member"
        onClick={() => navigation.navigate('AddMember')}
      />
    </div>
  );
};

export default ContactScreen;
