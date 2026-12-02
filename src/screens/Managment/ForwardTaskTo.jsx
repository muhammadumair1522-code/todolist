import { useState, useEffect, useMemo } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';
import { whatsappLink } from '../../services/assignTask';

import { BASE_URL } from '../../config/api';
import { useTheme } from '../../context/ThemeContext';
import {
  Avatar,
  Badge,
  Button,
  CardSkeletonGrid,
  EmptyState,
} from '../../components/ui';

/**
 * Forward a task to other people.
 *
 * Contacts come from `GET /User/groups`, flattened and de-duplicated by
 * `name_phone`. Registered members are forwarded through
 * `POST /Managment/{taskId}/forward` with `{ ToUserIds }`; external members
 * have no account, so the screen only lists their names and tells the user
 * to share manually. All of that is ported unchanged.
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

const ForwardTaskTo = ({ navigation, route }) => {
  useTheme();

  const taskId = route?.params?.taskId;

  const [search, setSearch] = useState('');
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);

  useEffect(() => {
    fetchContacts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchContacts = async () => {
    try {
      setFetching(true);

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      const response = await fetch(`${BASE_URL}/User/groups`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      });

      let data = null;

      try {
        data = await response.json();
      } catch {
        console.log('Groups response is not valid JSON');
      }

      console.log('Fetch Groups Status:', response.status);
      console.log('Fetch Groups Response:', data);

      if (response.status === 401) {
        await AsyncStorage.removeItem('token');

        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      if (!response.ok) {
        Alert.alert(
          'Error',
          data?.message ||
            data?.error ||
            `Failed to load contacts. Status: ${response.status}`,
        );
        return;
      }

      if (data?.success) {
        const members = [];
        const seen = new Set();

        (data.data || []).forEach(group => {
          (group.members || []).forEach((m, idx) => {
            const memberId = `member_${m.id || idx}_${group.id}`;

            const displayName = m.displayName || m.name || 'Unknown';

            const phone = m.phone || '';

            if (displayName === 'Unknown' && !phone) {
              return;
            }

            const dedupeKey = `${displayName}_${phone}`;

            if (seen.has(dedupeKey)) {
              return;
            }

            seen.add(dedupeKey);

            const isRegistered = !!m.isRegistered;

            members.push({
              id: memberId,
              registeredUserId: isRegistered ? m.id : null,
              name: displayName,
              phone,
              isRegistered,
              selected: false,
            });
          });
        });

        setContacts(members);
      } else {
        Alert.alert('Error', data?.message || 'Failed to load contacts.');
      }
    } catch (error) {
      console.log('Fetch Contacts Error:', error);

      if (
        error?.message?.includes('Network request failed') ||
        error instanceof TypeError
      ) {
        Alert.alert(
          'Connection Error',
          'Unable to connect to the server. Please check your API URL and network connection.',
        );
      } else {
        Alert.alert('Error', error?.message || 'Failed to load contacts.');
      }
    } finally {
      setFetching(false);
    }
  };

  const filtered = useMemo(() => {
    if (!search.trim()) {
      return contacts;
    }

    const searchText = search.toLowerCase().trim();

    return contacts.filter(contact => {
      const name = contact.name?.toLowerCase() || '';
      const phone = contact.phone || '';

      return name.includes(searchText) || phone.includes(searchText);
    });
  }, [search, contacts]);

  const toggle = id => {
    setContacts(prev =>
      prev.map(contact =>
        contact.id === id
          ? {
              ...contact,
              selected: !contact.selected,
            }
          : contact,
      ),
    );
  };

  const SendTaskTo = async () => {
    const selected = contacts.filter(contact => contact.selected);

    if (selected.length === 0) {
      Alert.alert('Error', 'Select at least one contact.');
      return;
    }

    if (!taskId) {
      Alert.alert('Error', 'No task selected to forward.');
      return;
    }

    try {
      setLoading(true);

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      // Registered members -> user ids. Everyone else with a phone -> phone numbers.
      // The server attaches the task to a registered number, or stores an invite
      // that attaches automatically when that number registers or logs in.
      const userIds = selected
        .filter(member => member.registeredUserId)
        .map(member => member.registeredUserId);

      const phones = selected
        .filter(member => !member.registeredUserId && member.phone)
        .map(member => member.phone);

      const withoutPhone = selected
        .filter(member => !member.registeredUserId && !member.phone)
        .map(member => member.name);

      const response = await fetch(`${BASE_URL}/Managment/${taskId}/forward`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ ToUserIds: userIds, ToPhones: phones }),
      });

      let data = null;

      try {
        data = await response.json();
      } catch {
        data = null;
      }

      if (response.status === 401) {
        await AsyncStorage.removeItem('token');

        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      if (!response.ok || data?.success === false) {
        Alert.alert(
          'Error',
          data?.message || `Failed to forward task. Status: ${response.status}`,
        );
        return;
      }

      const pending = Array.isArray(data?.pendingInvites) ? data.pendingInvites : [];

      const notes = [data?.message || 'Task forwarded.'];

      if (withoutPhone.length > 0) {
        notes.push(
          `No phone number saved for: ${withoutPhone.join(', ')}. They cannot receive the task.`,
        );
      }

      const buttons = [];

      if (pending.length > 0) {
        const first = pending[0];

        buttons.push({
          text: 'Share on WhatsApp',
          onPress: () => window.open(whatsappLink(first.phone, first.shareText), '_blank', 'noopener'),
        });

        buttons.push({
          text: 'Copy invite message',
          onPress: () => {
            navigator.clipboard?.writeText(pending.map(item => item.shareText).join('\n\n'));
          },
        });
      }

      buttons.push({
        text: 'OK',
        onPress: () => navigation.goBack(),
      });

      Alert.alert('Done', notes.join('\n\n'), buttons);
    } catch (error) {
      console.log('Forward Task Error:', error);

      if (
        error?.message?.includes('Network request failed') ||
        error instanceof TypeError
      ) {
        Alert.alert(
          'Connection Error',
          'Unable to connect to the server. Please check your API URL and network connection.',
        );
      } else {
        Alert.alert('Error', error?.message || 'Server not reachable.');
      }
    } finally {
      setLoading(false);
    }
  };

  const selectedCount = contacts.filter(contact => contact.selected).length;

  const registeredCount = contacts.filter(contact => contact.isRegistered).length;

  const externalCount = contacts.filter(contact => !contact.isRegistered).length;

  return (
    <div className="page max-w-5xl">
      {/* ---------------- Header ---------------- */}
      <div
        className="mb-5 flex items-center gap-3 rounded-2xl px-4 py-3.5 text-white shadow-card"
        style={{ background: 'linear-gradient(135deg,#0EA5E9 0%,#2563EB 100%)' }}
      >
        <button
          type="button"
          onClick={() => navigation.goBack()}
          aria-label="Go back"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 transition hover:bg-white/25"
        >
          <Icon name="chevron-back" size={22} />
        </button>

        <h1 className="flex-1 truncate text-[16px] font-extrabold tracking-tight">
          Forward Task
        </h1>

        <span className="grid h-9 w-9 place-items-center rounded-full bg-white/15">
          <Icon name="paper-plane-outline" size={20} />
        </span>
      </div>

      {/* ---------------- Search ---------------- */}
      <div className="relative mb-4 max-w-xl">
        <Icon
          name="search-outline"
          size={18}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
        />

        <input
          type="search"
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder="Search by name or phone..."
          aria-label="Search contacts"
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

      {/* ---------------- Summary chips ---------------- */}
      {!fetching && contacts.length > 0 ? (
        <div className="mb-5 flex flex-wrap gap-2">
          <Badge tone="success" icon="checkmark-circle">
            {registeredCount} Registered
          </Badge>

          <Badge tone="warning" icon="person-outline">
            {externalCount} External
          </Badge>

          {selectedCount > 0 ? (
            <Badge tone="accent" icon="checkbox">
              {selectedCount} Selected
            </Badge>
          ) : null}
        </div>
      ) : null}

      {/* ---------------- Contacts ---------------- */}
      {fetching ? (
        <CardSkeletonGrid count={6} />
      ) : contacts.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="No Contacts Available"
          message="Add members to your groups first to forward tasks to them."
        />
      ) : (
        <>
          <ul className="card-grid list-none p-0">
            {filtered.map(item => {
              const isExternal = !item.isRegistered;

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => toggle(item.id)}
                    aria-pressed={item.selected}
                    className={`flex h-full w-full items-start gap-3.5 rounded-2xl border-2 p-4 text-left transition ${
                      item.selected
                        ? 'border-accent bg-accent/5'
                        : 'border-slate-200 bg-white hover:border-accent/60 dark:border-white/10 dark:bg-app-card-dark'
                    }`}
                  >
                    <Avatar name={item.name} size={44} />

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-bold text-slate-900 dark:text-slate-50">
                        {item.name}
                      </span>

                      {item.phone ? (
                        <span className="block truncate text-[12.5px] muted">
                          {item.phone}
                        </span>
                      ) : null}

                      <span className="mt-2 inline-flex">
                        {isExternal ? (
                          <Badge tone="warning" icon="alert-circle-outline">
                            External &mdash; share manually
                          </Badge>
                        ) : (
                          <Badge tone="success" icon="checkmark-seal">
                            Registered App User
                          </Badge>
                        )}
                      </span>
                    </span>

                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-md border-2 transition ${
                        item.selected
                          ? 'border-accent bg-accent text-white'
                          : 'border-slate-300 text-transparent dark:border-white/20'
                      }`}
                    >
                      <Icon name="checkmark-bold" size={14} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {filtered.length === 0 && search.trim() !== '' ? (
            <EmptyState
              icon="search"
              title="No matches"
              message={`No contacts match "${search}".`}
            />
          ) : null}

          {/* Sticky action bar so the send button is always reachable. */}
          <div className="sticky bottom-4 mt-6 flex justify-center">
            <Button
              loading={loading}
              disabled={loading || selectedCount === 0}
              onClick={SendTaskTo}
              className="px-8 py-3.5 uppercase tracking-wide shadow-lg"
            >
              Send Task{selectedCount > 0 ? ` (${selectedCount})` : ''}
              {!loading ? <Icon name="paper-plane" size={16} /> : null}
            </Button>
          </div>
        </>
      )}

      {/* Screen-local quick links from the RN bottom bar. History still
          targets the unregistered TimeBasedHistoryScreen - preserved. */}
      <div className="mt-8 grid grid-cols-4 gap-1 rounded-2xl border border-slate-200 p-2 dark:border-white/5">
        {[
          {
            label: 'Home',
            icon: 'grid-outline',
            onClick: () => navigation.navigate('HomeDashboard'),
          },
          {
            label: 'Contacts',
            icon: 'people',
            onClick: () => navigation.navigate('ContactScreen'),
          },
          {
            label: 'History',
            icon: 'time-outline',
            onClick: () => navigation.navigate('TimeBasedHistoryScreen'),
          },
          {
            label: 'Settings',
            icon: 'settings-outline',
            onClick: () => navigation.navigate('SettingScreen'),
          },
        ].map(link => (
          <button
            key={link.label}
            type="button"
            onClick={link.onClick}
            className="flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5"
          >
            <Icon name={link.icon} size={20} />
            <span className="text-[11px] font-semibold">{link.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

export default ForwardTaskTo;
