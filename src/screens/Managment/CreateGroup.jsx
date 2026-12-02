import { Fragment, useState, useCallback } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';

import { useFocusEffect } from '../../navigation/hooks';
import { BASE_URL } from '../../config/api';
import { useTheme } from '../../context/ThemeContext';
import {
  Avatar,
  Button,
  Field,
  IconButton,
  Spinner,
  TextInput,
} from '../../components/ui';

/**
 * Two-step group creation (members -> name), WhatsApp style.
 *
 * `POST /Managment/group` takes `{ name, memberUserIds, externalMembers }`:
 * registered contacts go in as ids, manually typed people go in as
 * name/phone pairs. The de-duplication rules in `isAlreadyAdded` and the
 * step gating are ported unchanged.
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

const CreateGroup = ({ navigation }) => {
  useTheme();

  const [step, setStep] = useState('members');

  const [groupName, setGroupName] = useState('');
  const [members, setMembers] = useState([]);

  const [memberName, setMemberName] = useState('');
  const [memberPhone, setMemberPhone] = useState('');

  const [existingContacts, setExistingContacts] = useState([]);
  const [showContacts, setShowContacts] = useState(false);
  const [loadingContacts, setLoadingContacts] = useState(false);

  const [loading, setLoading] = useState(false);

  const getAuthHeaders = async () => {
    const token = await AsyncStorage.getItem('token');

    if (!token) {
      return null;
    }

    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  };

  const fetchExistingContacts = useCallback(async () => {
    try {
      setLoadingContacts(true);

      const headers = await getAuthHeaders();

      if (!headers) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      // Saved contacts (GET /api/Contacts) come first; group members are added after them.
      const contactsResponse = await fetch(`${BASE_URL}/Contacts`, {
        method: 'GET',
        headers,
      });

      let contactsRes = null;

      try {
        contactsRes = await contactsResponse.json();
      } catch {
        contactsRes = null;
      }

      const savedRows =
        contactsResponse.ok && contactsRes?.success && Array.isArray(contactsRes.data)
          ? contactsRes.data
          : [];

      const response = await fetch(`${BASE_URL}/User/groups`, {
        method: 'GET',
        headers,
      });

      console.log('Fetch Groups Status:', response.status);

      let res;

      try {
        res = await response.json();
      } catch {
        throw new Error('Invalid response received from server.');
      }

      console.log('Fetch Groups Response:', res);

      if (response.status === 401) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      if (!response.ok) {
        throw new Error(
          res?.message || `Failed to fetch contacts. Status: ${response.status}`,
        );
      }

      if (res?.success) {
        const seen = new Set();
        const seenPhones = new Set();
        const list = [];

        // Same phone in two formats (03xx and 92xx) must count as one person.
        const phoneKeyOf = raw => {
          let digits = String(raw || '').replace(/\D/g, '');
          if (digits.startsWith('00')) digits = digits.slice(2);
          else if (digits.startsWith('0')) digits = `92${digits.slice(1)}`;
          return digits;
        };

        savedRows.forEach(row => {
          const name = String(row?.name || '').trim();
          const phone = row?.phone ? String(row.phone) : '';
          const key = phoneKeyOf(phone);

          if (!name || !key || seenPhones.has(key)) {
            return;
          }

          seenPhones.add(key);

          list.push({
            id: `saved_${row.id}`,
            userId: row.isRegistered ? row.userId : null,
            name,
            phone,
            isRegistered: !!row.isRegistered,
          });
        });

        (res.data || []).forEach(group => {
          (group.members || []).forEach(member => {
            const name =
              member.displayName ||
              member.name ||
              `${member.firstName || ''} ${member.lastName || ''}`.trim();

            const phone = member.phone || member.phoneNumber || '';

            const userId =
              member.userId ?? member.id ?? member.UserId ?? member.Id ?? null;

            if (!name || name === 'Unknown') {
              return;
            }

            const phoneKey = phoneKeyOf(phone);

            if (phoneKey && seenPhones.has(phoneKey)) {
              return;
            }

            if (phoneKey) {
              seenPhones.add(phoneKey);
            }

            const key = `${String(userId || '')}_${name}_${phone}`;

            if (seen.has(key)) {
              return;
            }

            seen.add(key);

            list.push({
              id: `contact_${userId || Date.now()}_${group.id || ''}`,
              userId: userId,
              name,
              phone,
              isRegistered: !!userId,
            });
          });
        });

        setExistingContacts(list);
      } else {
        setExistingContacts([]);
      }
    } catch (error) {
      console.log('fetchExistingContacts error:', error);

      Alert.alert('Error', error.message || 'Unable to fetch existing contacts.');
    } finally {
      setLoadingContacts(false);
    }
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      fetchExistingContacts();
    }, [fetchExistingContacts]),
  );

  const isAlreadyAdded = (name, phone, userId = null) => {
    return members.some(member => {
      if (userId && member.userId) {
        return String(member.userId) === String(userId);
      }

      if (phone && member.phone && member.phone.trim() === phone.trim()) {
        return true;
      }

      if (
        name &&
        member.name &&
        member.name.toLowerCase() === name.toLowerCase()
      ) {
        return true;
      }

      return false;
    });
  };

  const addMemberManually = () => {
    const trimmedName = memberName.trim();
    const trimmedPhone = memberPhone.trim();

    if (!trimmedName) {
      Alert.alert('Error', 'Please enter the member name.');
      return;
    }

    if (!trimmedPhone) {
      Alert.alert('Error', 'Please enter the phone number.');
      return;
    }

    if (isAlreadyAdded(trimmedName, trimmedPhone)) {
      Alert.alert(
        'Already Added',
        `${trimmedName} is already in the member list.`,
      );
      return;
    }

    setMembers(prev => [
      ...prev,
      {
        id: `external_${Date.now()}`,
        userId: null,
        name: trimmedName,
        phone: trimmedPhone,
        isRegistered: false,
        isExternal: true,
      },
    ]);

    setMemberName('');
    setMemberPhone('');
  };

  const addFromExisting = contact => {
    if (isAlreadyAdded(contact.name, contact.phone, contact.userId)) {
      Alert.alert(
        'Already Added',
        `${contact.name} is already in the member list.`,
      );
      return;
    }

    setMembers(prev => [
      ...prev,
      {
        id: `registered_${contact.userId || Date.now()}`,
        userId: contact.userId,
        name: contact.name,
        phone: contact.phone,
        isRegistered: true,
        isExternal: false,
      },
    ]);

    setShowContacts(false);
  };

  const removeMember = id => {
    setMembers(prev => prev.filter(member => member.id !== id));
  };

  const goToGroupName = () => {
    if (members.length === 0) {
      Alert.alert(
        'Select Members',
        'Please select at least one member before continuing.',
      );
      return;
    }

    setShowContacts(false);
    setStep('name');
  };

  const createGroup = async () => {
    const trimmedGroupName = groupName.trim();

    if (!trimmedGroupName) {
      Alert.alert('Group Name Required', 'Please enter a group name.');
      return;
    }

    if (members.length === 0) {
      Alert.alert('Members Required', 'Please select at least one member.');
      setStep('members');
      return;
    }

    try {
      setLoading(true);

      const headers = await getAuthHeaders();

      if (!headers) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      const memberUserIds = members
        .filter(
          member =>
            member.isRegistered &&
            member.userId !== null &&
            member.userId !== undefined,
        )
        .map(member => Number(member.userId))
        .filter(id => !Number.isNaN(id));

      const externalMembers = members
        .filter(member => !member.isRegistered || !member.userId)
        .map(member => ({
          name: member.name,
          phone: member.phone,
        }));

      const requestBody = {
        name: trimmedGroupName,
        memberUserIds,
        externalMembers,
      };

      console.log('Create Group URL:', `${BASE_URL}/Managment/group`);

      console.log('Create Group Body:', JSON.stringify(requestBody, null, 2));

      const response = await fetch(`${BASE_URL}/Managment/group`, {
        method: 'POST',
        headers,
        body: JSON.stringify(requestBody),
      });

      console.log('Create Group Status:', response.status);

      let res;

      try {
        res = await response.json();
      } catch {
        throw new Error('Invalid response received from server.');
      }

      console.log('Create Group Response:', res);

      if (response.status === 401) {
        Alert.alert('Session Expired', 'Please login again.', [
          { text: 'OK', onPress: () => goToLogin(navigation) },
        ]);
        return;
      }

      if (!response.ok) {
        throw new Error(
          res?.message || `Failed to create group. Status: ${response.status}`,
        );
      }

      if (res?.success) {
        Alert.alert(
          'Group Created!',
          `"${trimmedGroupName}" was created with ${members.length} member(s).`,
          [
            {
              text: 'Go to Home',
              onPress: () => {
                setGroupName('');
                setMembers([]);
                setMemberName('');
                setMemberPhone('');
                setShowContacts(false);
                setStep('members');

                navigation.navigate('HomeDashboard');
              },
            },
          ],
        );
      } else {
        Alert.alert('Error', res?.message || 'Failed to create group.');
      }
    } catch (error) {
      console.log('createGroup error:', error);

      Alert.alert('Error', error.message || 'Server not reachable.');
    } finally {
      setLoading(false);
    }
  };

  const steps = [
    { number: '1', label: 'Select Members' },
    { number: '2', label: 'Group Name' },
  ];

  return (
    <div className="page max-w-5xl">
      {/* ---------------- Header ---------------- */}
      <div className="mb-6 flex items-center gap-3">
        <IconButton
          icon="arrow-back"
          label="Go back"
          onClick={() => {
            if (step === 'name') {
              setStep('members');
            } else {
              navigation.goBack();
            }
          }}
        />

        <h1 className="page-title">New Group</h1>
      </div>

      {/* ---------------- Progress ---------------- */}
      <ol className="mb-8 flex list-none items-center gap-3 p-0">
        {steps.map((entry, index) => {
          const isActive =
            (step === 'members' && index === 0) || (step === 'name' && index <= 1);

          return (
            <Fragment key={entry.number}>
              <li className="flex items-center gap-2.5">
                <span
                  className={`grid h-8 w-8 place-items-center rounded-full text-[13px] font-bold transition ${
                    isActive
                      ? 'bg-accent text-white'
                      : 'bg-slate-200 text-slate-500 dark:bg-white/10 dark:text-slate-400'
                  }`}
                >
                  {entry.number}
                </span>

                <span
                  className={`text-[13px] font-semibold ${
                    isActive
                      ? 'text-accent'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {entry.label}
                </span>
              </li>

              {index === 0 ? (
                <li
                  aria-hidden="true"
                  className={`h-0.5 w-8 rounded-full sm:w-16 ${
                    step === 'name'
                      ? 'bg-accent'
                      : 'bg-slate-200 dark:bg-white/10'
                  }`}
                />
              ) : null}
            </Fragment>
          );
        })}
      </ol>

      {/* ================= STEP 1 ================= */}
      {step === 'members' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* ---- Pickers ---- */}
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
                Add Group Members
              </h2>
              <p className="mt-1 text-[13px] muted">
                Select the people you want to add to this group.
              </p>
            </div>

            {/* Summary */}
            <div className="card flex items-center gap-3.5 p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                <Icon name="people" size={22} />
              </span>

              <div className="min-w-0">
                <p className="text-[14.5px] font-bold text-slate-900 dark:text-slate-50">
                  {members.length} Member{members.length === 1 ? '' : 's'}{' '}
                  Selected
                </p>
                <p className="text-[12.5px] muted">
                  {members.length > 0
                    ? 'Continue when you have selected everyone.'
                    : 'Select at least one member to continue.'}
                </p>
              </div>
            </div>

            {/* Existing contacts */}
            <div>
              <button
                type="button"
                onClick={() => setShowContacts(!showContacts)}
                aria-expanded={showContacts}
                className="card flex w-full items-center gap-3 p-4 text-left transition hover:bg-slate-50 dark:hover:bg-white/5"
              >
                <Icon name="people-outline" size={21} className="text-accent" />

                <span className="flex-1 text-[14px] font-semibold text-slate-800 dark:text-slate-100">
                  {showContacts
                    ? 'Hide Contacts'
                    : 'Select from Existing Contacts'}
                </span>

                <Icon
                  name={showContacts ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  className="text-slate-400"
                />
              </button>

              {showContacts ? (
                <div className="mt-2.5 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-app-card-dark">
                  {loadingContacts ? (
                    <div className="grid place-items-center py-8 text-accent">
                      <Spinner size={20} />
                    </div>
                  ) : existingContacts.length === 0 ? (
                    <p className="px-4 py-6 text-center text-[13px] muted">
                      No existing contacts found.
                    </p>
                  ) : (
                    <ul className="max-h-80 list-none divide-y divide-slate-100 overflow-y-auto p-0 dark:divide-white/5">
                      {existingContacts.map(contact => {
                        const selected = members.some(
                          member =>
                            contact.userId &&
                            member.userId &&
                            String(member.userId) === String(contact.userId),
                        );

                        return (
                          <li key={contact.id}>
                            <button
                              type="button"
                              onClick={() => {
                                if (!selected) {
                                  addFromExisting(contact);
                                }
                              }}
                              className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-white/5"
                            >
                              <Avatar name={contact.name} size={38} />

                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[14px] font-semibold text-slate-800 dark:text-slate-100">
                                  {contact.name}
                                </span>
                                {contact.phone ? (
                                  <span className="block truncate text-[12px] muted">
                                    {contact.phone}
                                  </span>
                                ) : null}
                              </span>

                              <Icon
                                name={
                                  selected
                                    ? 'checkmark-circle'
                                    : 'add-circle-outline'
                                }
                                size={25}
                                className={
                                  selected ? 'text-success' : 'text-accent'
                                }
                              />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>

            {/* Manual member */}
            <section className="card space-y-4 p-5">
              <h3 className="section-title">Add Person Manually</h3>

              <Field label="Member Name" htmlFor="cg-name">
                <TextInput
                  id="cg-name"
                  value={memberName}
                  onChange={event => setMemberName(event.target.value)}
                  placeholder="Member Name"
                />
              </Field>

              <Field label="Phone Number" htmlFor="cg-phone">
                <TextInput
                  id="cg-phone"
                  type="tel"
                  inputMode="tel"
                  value={memberPhone}
                  onChange={event => setMemberPhone(event.target.value)}
                  placeholder="Phone e.g. 03001234567"
                />
              </Field>

              <Button
                icon="person-add"
                onClick={addMemberManually}
                className="w-full py-3"
              >
                Add Member
              </Button>
            </section>
          </div>

          {/* ---- Selected ---- */}
          <div className="space-y-5">
            {members.length > 0 ? (
              <section>
                <h3 className="section-title mb-3">
                  Selected Members ({members.length})
                </h3>

                <ul className="list-none space-y-2.5 p-0">
                  {members.map(member => (
                    <li key={member.id}>
                      <article className="card flex items-center gap-3 p-3.5">
                        <Avatar name={member.name} size={40} />

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-bold text-slate-900 dark:text-slate-50">
                            {member.name}
                          </p>
                          <p className="truncate text-[12.5px] muted">
                            {member.phone ||
                              (member.isRegistered
                                ? 'Registered member'
                                : 'External member')}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeMember(member.id)}
                          aria-label={`Remove ${member.name}`}
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-danger transition hover:bg-red-50 dark:hover:bg-red-500/10"
                        >
                          <Icon name="close-circle" size={22} />
                        </button>
                      </article>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <div className="card flex flex-col items-center gap-2.5 px-6 py-12 text-center">
                <span className="grid h-16 w-16 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-white/5">
                  <Icon name="people-outline" size={32} />
                </span>

                <p className="text-[15px] font-bold text-slate-700 dark:text-slate-200">
                  No members selected
                </p>
                <p className="max-w-xs text-[13px] muted">
                  Select existing contacts or add someone manually.
                </p>
              </div>
            )}

            <Button
              onClick={goToGroupName}
              disabled={members.length === 0}
              className="w-full py-3.5 uppercase tracking-wide"
            >
              Next: Group Name
            </Button>
          </div>
        </div>
      ) : null}

      {/* ================= STEP 2 ================= */}
      {step === 'name' ? (
        <div className="mx-auto max-w-2xl space-y-5">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
              Group Details
            </h2>
            <p className="mt-1 text-[13px] muted">
              Choose a name for your new group.
            </p>
          </div>

          {/* Members preview */}
          <section className="card p-5">
            <div className="flex items-center gap-3.5">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                <Icon name="people" size={21} />
              </span>

              <div className="min-w-0 flex-1">
                <p className="text-[14.5px] font-bold text-slate-900 dark:text-slate-50">
                  {members.length} Member{members.length === 1 ? '' : 's'}
                </p>
                <p className="text-[12.5px] muted">Added to this group</p>
              </div>

              <button
                type="button"
                onClick={() => setStep('members')}
                className="text-[13px] font-bold text-accent hover:underline"
              >
                Change
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {members.slice(0, 5).map(member => (
                <span
                  key={member.id}
                  className="flex items-center gap-2 rounded-full bg-slate-100 py-1 pl-1 pr-3 dark:bg-white/5"
                >
                  <Avatar name={member.name} size={26} />
                  <span className="max-w-[120px] truncate text-[12.5px] font-semibold text-slate-700 dark:text-slate-200">
                    {member.name}
                  </span>
                </span>
              ))}

              {members.length > 5 ? (
                <span className="grid place-items-center rounded-full bg-slate-200 px-3 text-[12.5px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                  +{members.length - 5}
                </span>
              ) : null}
            </div>
          </section>

          {/* Group name */}
          <section className="card flex flex-col items-center p-6 text-center sm:p-8">
            <span className="mb-4 grid h-20 w-20 place-items-center rounded-2xl bg-accent/10 text-accent">
              <Icon name="people" size={34} />
            </span>

            <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-50">
              Name Your Group
            </h3>

            <p className="mt-1.5 max-w-sm text-[13px] muted">
              Enter a name that everyone in the group can recognize.
            </p>

            <div className="mt-6 w-full max-w-sm text-left">
              <Field label="Group Name" htmlFor="cg-group-name">
                <TextInput
                  id="cg-group-name"
                  value={groupName}
                  onChange={event => setGroupName(event.target.value)}
                  placeholder="e.g. Family, FYP, Friends..."
                  autoFocus
                  maxLength={50}
                />
              </Field>

              <p className="mt-1.5 text-right text-[11.5px] muted">
                {groupName.length}/50
              </p>
            </div>
          </section>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              variant="secondary"
              onClick={() => setStep('members')}
              className="flex-1 py-3.5"
            >
              &larr; Members
            </Button>

            <Button
              icon="checkmark-circle"
              loading={loading}
              disabled={!groupName.trim() || loading}
              onClick={createGroup}
              className="flex-1 py-3.5 uppercase tracking-wide"
            >
              Create Group
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default CreateGroup;
