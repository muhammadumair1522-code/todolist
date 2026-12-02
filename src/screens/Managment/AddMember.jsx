import { useState, useEffect } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { useTheme } from '../../context/ThemeContext';
import { BASE_URL } from '../../config/api';
import { whatsappLink } from '../../services/assignTask';
import {
  Avatar,
  Badge,
  Button,
  Field,
  IconButton,
  Spinner,
  TextInput,
} from '../../components/ui';

/**
 * Add an external member to a group.
 *
 * Members created here have `userId: null` - they are contact records, not
 * accounts, which is why the info banner warns that tasks cannot be
 * forwarded to them. Both `fetchGroups` and `fetchContacts` hit
 * `GET /User/groups`; that duplication is in the original and is kept so the
 * request pattern against the API is unchanged.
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

const AddMember = ({ navigation, route }) => {
  useTheme();

  const groupIdParam = route?.params?.groupId || null;

  const [phoneNumber, setPhoneNumber] = useState('');
  const [memberName, setMemberName] = useState('');
  const [loading, setLoading] = useState(false);

  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState(groupIdParam);
  const [selectedGroupName, setSelectedGroupName] = useState('');
  const [showGroupPicker, setShowGroupPicker] = useState(false);
  const [loadingGroups, setLoadingGroups] = useState(false);

  const [contacts, setContacts] = useState([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [showContacts, setShowContacts] = useState(false);
  // Phone lookup: tells whether the typed number belongs to a registered user.
  const [lookup, setLookup] = useState(null);

  useEffect(() => {
    const digits = phoneNumber.replace(/\D/g, '');

    if (digits.length < 10) {
      setLookup(null);
      return undefined;
    }

    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        const token = await AsyncStorage.getItem('token');
        const response = await fetch(
          `${BASE_URL}/ContactLookup/by-phone?phone=${encodeURIComponent(digits)}`,
          { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } },
        );
        const data = await response.json();

        if (!cancelled && data?.success) {
          setLookup({ phone: digits, found: !!data.found, user: data.user });
        }
      } catch {
        if (!cancelled) setLookup(null);
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phoneNumber]);

  const memberInviteText = () =>
    `I added you to the group "${selectedGroupName || 'our group'}" in the task app. ` +
    `Sign up with this phone number (+${phoneNumber.replace(/\D/g, '')}) and it will appear on your dashboard.`;

  const copyMemberInvite = async () => {
    try {
      await navigator.clipboard.writeText(memberInviteText());
      Alert.alert('Copied', 'Invite message copied.');
    } catch {
      Alert.alert('Error', 'Could not copy. Please copy the message manually.');
    }
  };

  const effectiveGroupId = groupIdParam || selectedGroupId;

  useEffect(() => {
    fetchGroups();
    fetchContacts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkAuthentication = async () => {
    try {
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);

        return false;
      }

      return true;
    } catch (error) {
      console.log('Authentication check error:', error);

      Alert.alert('Error', 'Unable to verify your session.');

      return false;
    }
  };

  const fetchGroups = async () => {
    const authenticated = await checkAuthentication();

    if (!authenticated) return;

    try {
      setLoadingGroups(true);

      const token = await AsyncStorage.getItem('token');

      const response = await fetch(`${BASE_URL}/User/groups`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error('Invalid response received from server.');
      }

      console.log('Fetch Groups Response:', data);

      if (response.ok && data?.success) {
        setGroups(Array.isArray(data.data) ? data.data : []);
      } else {
        Alert.alert('Error', data?.message || 'Failed to load groups.');
      }
    } catch (error) {
      console.log('Fetch groups error:', error);

      if (
        error?.message === 'Network request failed' ||
        error instanceof TypeError
      ) {
        Alert.alert(
          'Connection Error',
          'Unable to connect to the server. Please make sure the API is running and BASE_URL is correct.',
        );
      } else {
        Alert.alert('Error', error?.message || 'Failed to load groups.');
      }
    } finally {
      setLoadingGroups(false);
    }
  };

  const fetchContacts = async () => {
    const authenticated = await checkAuthentication();

    if (!authenticated) return;

    try {
      setLoadingContacts(true);

      const token = await AsyncStorage.getItem('token');

      const response = await fetch(`${BASE_URL}/Contacts`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error('Invalid response received from server.');
      }

      console.log('Fetch Contacts Response:', data);

      if (response.ok && data?.success) {
        const rows = Array.isArray(data.data) ? data.data : [];

        const list = rows
          .map(row => ({
            id: row.id,
            name: String(row.name || '').trim(),
            phone: row.phone ? String(row.phone) : '',
            groupName: '',
            isRegistered: !!row.isRegistered,
          }))
          .filter(contact => contact.name);

        setContacts(list);
      } else {
        Alert.alert('Error', data?.message || 'Failed to load contacts.');
      }
    } catch (error) {
      console.log('Fetch contacts error:', error);

      if (
        error?.message === 'Network request failed' ||
        error instanceof TypeError
      ) {
        Alert.alert(
          'Connection Error',
          'Unable to connect to the server. Please make sure the API is running and BASE_URL is correct.',
        );
      } else {
        Alert.alert('Error', error?.message || 'Failed to load contacts.');
      }
    } finally {
      setLoadingContacts(false);
    }
  };

  const AddFunction = async () => {
    const authenticated = await checkAuthentication();

    if (!authenticated) return;

    if (!memberName.trim()) {
      Alert.alert('Error', 'Please enter the member name');
      return;
    }

    if (!phoneNumber.trim()) {
      Alert.alert('Error', 'Please enter the phone number');
      return;
    }


    try {
      setLoading(true);

      const token = await AsyncStorage.getItem('token');

      const response = await fetch(
        `${BASE_URL}/Contacts`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: memberName.trim(),
            phone: phoneNumber.trim(),
            groupId: effectiveGroupId ? Number(effectiveGroupId) : null,
          }),
        },
      );

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error('Invalid response received from server.');
      }

      console.log('Add Member Response:', data);

      if (response.ok && data?.success) {
        Alert.alert('Success', `${memberName.trim()} added successfully.`);

        setPhoneNumber('');
        setMemberName('');

        await fetchContacts();
      } else {
        Alert.alert('Error', data?.message || 'Failed to add member');
      }
    } catch (error) {
      console.log('Add member error:', error);

      if (
        error?.message === 'Network request failed' ||
        error instanceof TypeError
      ) {
        Alert.alert(
          'Connection Error',
          'Unable to connect to the server. Please make sure the API is running and BASE_URL is correct.',
        );
      } else {
        Alert.alert('Error', error?.message || 'Server not reachable');
      }
    } finally {
      setLoading(false);
    }
  };

  const selectGroup = group => {
    setSelectedGroupId(group.id);
    setSelectedGroupName(group.name);
    setShowGroupPicker(false);
  };

  const onSubmit = event => {
    event.preventDefault();
    AddFunction();
  };

  return (
    <div className="page max-w-5xl">
      {/* ---------------- Header ---------------- */}
      <div className="mb-6 flex items-center gap-3">
        <IconButton
          icon="arrow-back"
          label="Go back"
          onClick={() => navigation.goBack()}
        />

        <div>
          <h1 className="page-title">Add New Member</h1>
          <p className="mt-1 text-[13px] muted">
            Save a contact into one of your groups.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* ============ Form ============ */}
        <div className="space-y-5">
          {/* Info banner */}
          <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-500/20 dark:bg-blue-500/10">
            <Icon
              name="information-circle-outline"
              size={20}
              className="mt-0.5 shrink-0 text-blue-700 dark:text-blue-300"
            />
            <p className="text-[13px] leading-relaxed text-blue-800 dark:text-blue-200">
              {lookup && lookup.phone === phoneNumber.replace(/\D/g, '') && lookup.found ? (
                <>
                  <strong className="font-bold">Registered:</strong> they can receive tasks and
                  group access in the app.
                </>
              ) : (
                <>
                  <strong className="font-bold">Not registered yet:</strong> tasks you send them
                  stay pending and attach automatically when they sign up with this number.
                </>
              )}
              {' '}Select a group only if you want to add them to it. Only the group owner can add members.
            </p>
          </div>

          {/* Group selector */}
          {!groupIdParam ? (
            <div>
              <p className="field-label mb-2">Select Group</p>

              <button
                type="button"
                onClick={() => setShowGroupPicker(!showGroupPicker)}
                aria-expanded={showGroupPicker}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-left transition hover:border-accent dark:border-white/10 dark:bg-app-card-dark"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    name="people-outline"
                    size={18}
                    className={
                      effectiveGroupId ? 'text-accent' : 'text-slate-400'
                    }
                  />
                  <span
                    className={`truncate text-[14px] ${
                      selectedGroupName
                        ? 'font-semibold text-slate-800 dark:text-slate-100'
                        : 'text-slate-400'
                    }`}
                  >
                    {selectedGroupName || 'Select a group...'}
                  </span>
                </span>

                <Icon
                  name={showGroupPicker ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  className="text-slate-400"
                />
              </button>

              {showGroupPicker ? (
                <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-app-card-dark">
                  {loadingGroups ? (
                    <div className="grid place-items-center py-6 text-accent">
                      <Spinner size={20} />
                    </div>
                  ) : groups.length === 0 ? (
                    <p className="px-4 py-5 text-center text-[13px] muted">
                      No groups found. Create a group first.
                    </p>
                  ) : (
                    <ul className="list-none divide-y divide-slate-100 p-0 dark:divide-white/5">
                      {groups.map(group => {
                        const isSelected = selectedGroupId === group.id;

                        return (
                          <li key={group.id.toString()}>
                            <button
                              type="button"
                              onClick={() => selectGroup(group)}
                              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-[13.5px] font-medium text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5"
                            >
                              {group.name}
                              {isSelected ? (
                                <Icon
                                  name="checkmark"
                                  size={18}
                                  className="text-success"
                                />
                              ) : null}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl bg-accent/10 px-4 py-3">
              <Icon name="people" size={18} className="text-accent" />
              <p className="text-[13px] text-accent-dark dark:text-accent-light">
                Adding to group ID:{' '}
                <strong className="font-bold">{groupIdParam}</strong>
              </p>
            </div>
          )}

          {/* Form */}
          <form onSubmit={onSubmit} className="card space-y-5 p-5">
            <Field label="Full Name" htmlFor="member-name">
              <div className="relative">
                <Icon
                  name="person-outline"
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <TextInput
                  id="member-name"
                  value={memberName}
                  onChange={event => setMemberName(event.target.value)}
                  placeholder="Enter member name"
                  className="pl-10"
                />
              </div>
            </Field>

            <Field label="Phone Number" htmlFor="member-phone">
              <div className="relative">
                <Icon
                  name="call-outline"
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <TextInput
                  id="member-phone"
                  type="tel"
                  inputMode="tel"
                  value={phoneNumber}
                  onChange={event => setPhoneNumber(event.target.value)}
                  placeholder="e.g. 03001234567"
                  className="pl-10"
                />
              </div>
            </Field>

            {lookup && lookup.phone === phoneNumber.replace(/\D/g, '') ? (
              lookup.found ? (
                <div
                  role="status"
                  className="mt-2 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-[13px] font-semibold text-emerald-700"
                >
                  <Icon name="checkmark-circle-outline" size={18} />
                  Registered: {lookup.user?.name || 'user'}. The group will appear on their dashboard.
                </div>
              ) : (
                <div className="mt-2 space-y-2 rounded-xl bg-amber-50 px-3 py-2">
                  <div
                    role="status"
                    className="flex items-center gap-2 text-[13px] font-semibold text-amber-700"
                  >
                    <Icon name="alert-circle-outline" size={18} />
                    Not registered yet. Share an invite so they can sign up with this number.
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={copyMemberInvite}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[12px] font-bold text-slate-700 shadow-sm"
                    >
                      <Icon name="clipboard-outline" size={16} />
                      Copy invite message
                    </button>
                    <a
                      href={whatsappLink(lookup.phone, memberInviteText())}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[12px] font-bold text-slate-700 shadow-sm"
                    >
                      <Icon name="paper-plane-outline" size={16} />
                      WhatsApp
                    </a>
                  </div>
                </div>
              )
            ) : null}

            <div className="flex gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => navigation.goBack()}
                className="flex-1 py-3 uppercase tracking-wide"
              >
                Cancel
              </Button>

              <Button
                type="submit"
                loading={loading}
                disabled={loading}
                className="flex-1 py-3 uppercase tracking-wide"
              >
                Add Member
              </Button>
            </div>
          </form>

          <Button
            icon="add-circle-outline"
            onClick={() => navigation.navigate('CreateGroup')}
            className="w-full py-3"
          >
            Create New Group
          </Button>
        </div>

        {/* ============ Contact list ============ */}
        <div>
          <button
            type="button"
            onClick={() => setShowContacts(!showContacts)}
            aria-expanded={showContacts}
            className="card flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-slate-50 dark:hover:bg-white/5"
          >
            <span className="flex items-center gap-2.5">
              <Icon name="people-outline" size={20} className="text-accent" />
              <span className="text-[14.5px] font-bold text-slate-900 dark:text-slate-50">
                Contact List ({contacts.length})
              </span>
            </span>

            <Icon
              name={showContacts ? 'chevron-up' : 'chevron-down'}
              size={20}
              className="text-slate-400"
            />
          </button>

          {showContacts ? (
            <div className="mt-3">
              {loadingContacts ? (
                <div className="grid place-items-center py-8 text-accent">
                  <Spinner size={22} />
                </div>
              ) : contacts.length === 0 ? (
                <div className="card flex flex-col items-center gap-2 px-4 py-8 text-center">
                  <Icon
                    name="person-outline"
                    size={36}
                    className="text-slate-400"
                  />
                  <p className="text-[13px] muted">
                    No contacts yet.
                    <br />
                    Add members to your groups.
                  </p>
                </div>
              ) : (
                <ul className="list-none space-y-2.5 p-0">
                  {contacts.map(contact => (
                    <li key={contact.id}>
                      <article className="card flex items-center gap-3 p-3.5">
                        <Avatar name={contact.name} size={40} />

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-bold text-slate-900 dark:text-slate-50">
                            {contact.name}
                          </p>

                          {contact.phone ? (
                            <p className="truncate text-[12.5px] muted">
                              {contact.phone}
                            </p>
                          ) : null}

                          <p className="truncate text-[11.5px] muted">
                            {contact.groupName}
                          </p>
                        </div>

                        <Badge
                          tone={contact.isRegistered ? 'success' : 'neutral'}
                        >
                          {contact.isRegistered ? 'Registered' : 'External'}
                        </Badge>
                      </article>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default AddMember;
