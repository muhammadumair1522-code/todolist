import { useCallback, useEffect, useMemo, useState } from 'react';

import Icon from '../lib/Icon';
import AsyncStorage from '../lib/storage';
import { BASE_URL } from '../config/api';
import { Spinner } from './ui';

/**
 * "Assign Task To" picker: Myself / a contact / a group.
 *
 * Contacts come from GET /User/groups (the members of every group you are in):
 *   - registered members   -> value { type: 'user', id, label }
 *   - saved, not registered -> value { type: 'phone', phone, label }
 *
 * A phone number can also be looked up directly (GET /ContactLookup/by-phone).
 * If the number belongs to a registered user, it becomes a 'user' value;
 * otherwise it becomes a 'phone' value and the server creates an invite.
 *
 * value shapes:
 *   { type: 'self' }
 *   { type: 'user',  id, label }
 *   { type: 'phone', phone, label }
 *   { type: 'group', id, label }
 */

export const SELF_TARGET = { type: 'self', id: null, label: 'Myself' };

const cleanName = value => String(value || '').trim();

/** Loads contacts (registered + unregistered-with-phone) and groups once per mount. */
export function useAssignTargets() {
  const [contacts, setContacts] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const token = await AsyncStorage.getItem('token');

      if (!token) {
        return;
      }

      const response = await fetch(`${BASE_URL}/User/groups`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      let data = null;

      try {
        const text = await response.text();
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || 'Could not load contacts and groups.');
      }

      const rawGroups = Array.isArray(data.data) ? data.data : [];

      setGroups(
        rawGroups
          .filter(group => group && group.id != null && group.name)
          .map(group => ({ id: group.id, name: String(group.name) })),
      );

      // 1) Saved contacts (GET /api/Contacts): everyone the user saved, registered or not.
      const contactsResponse = await fetch(`${BASE_URL}/Contacts`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      let contactsData = null;

      try {
        contactsData = await contactsResponse.json();
      } catch {
        contactsData = null;
      }

      const savedRows =
        contactsResponse.ok && contactsData?.success && Array.isArray(contactsData.data)
          ? contactsData.data
          : [];

      const seenUsers = new Set();
      const seenPhones = new Set();
      const people = [];

      savedRows.forEach(row => {
        const phone = cleanName(row?.phone);
        const name = cleanName(row?.name) || 'Unknown';

        if (!phone) return;

        const key = phone.replace(/\D/g, '');

        if (seenPhones.has(key)) return;
        seenPhones.add(key);

        people.push({ kind: 'phone', phone, name, registered: row?.isRegistered === true });
      });

      // 2) Members of the groups you are in who are not saved yet.
      rawGroups.forEach(group => {
        (group?.members || []).forEach(member => {
          const userId = member?.userId ?? member?.id ?? null;
          const name = cleanName(member?.displayName || member?.name) || 'Unknown';
          const phone = cleanName(member?.phone);
          const phoneKey = phone ? phone.replace(/\D/g, '') : '';

          if (phoneKey && seenPhones.has(phoneKey)) return;

          if (member?.isRegistered === true && userId != null && Number(userId) > 0) {
            const key = String(userId);

            if (seenUsers.has(key)) return;
            seenUsers.add(key);

            if (phoneKey) seenPhones.add(phoneKey);

            people.push({ kind: 'user', id: Number(userId), name, phone });
            return;
          }

          if (!phone) return;

          seenPhones.add(phoneKey);

          people.push({ kind: 'phone', phone, name, registered: false });
        });
      });

      people.sort((a, b) => a.name.localeCompare(b.name));

      setContacts(people);
    } catch (loadError) {
      console.log('Assign targets error:', loadError);
      setError(loadError?.message || 'Could not load contacts and groups.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { contacts, groups, loading, error, reload: load };
}

async function lookupPhone(phone) {
  const token = await AsyncStorage.getItem('token');

  const response = await fetch(
    `${BASE_URL}/ContactLookup/by-phone?phone=${encodeURIComponent(phone)}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    },
  );

  let data = null;

  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok || !data?.success) {
    throw new Error(data?.message || 'Could not look up that number.');
  }

  return data;
}

export default function AssignTaskTo({
  value = SELF_TARGET,
  onChange,
  contacts = [],
  groups = [],
  loading = false,
  error = null,
  disabled = false,
}) {
  const [phoneInput, setPhoneInput] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupMessage, setLookupMessage] = useState('');

  const contactOptions = useMemo(() => contacts, [contacts]);

  const selectValue = useMemo(() => {
    if (value?.type === 'user') return `user:${value.id}`;
    if (value?.type === 'phone') return `phone:${value.phone}`;
    if (value?.type === 'group') return `group:${value.id}`;
    return 'self';
  }, [value]);

  // Keep a value that came from the phone lookup visible in the dropdown
  // even when it is not in the contacts list.
  const valueIsListed =
    value?.type === 'self' ||
    contactOptions.some(
      person =>
        (value?.type === 'user' && person.kind === 'user' && person.id === value.id) ||
        (value?.type === 'phone' && person.kind === 'phone' && person.phone === value.phone),
    ) ||
    groups.some(group => value?.type === 'group' && group.id === value.id);

  const handleChange = event => {
    const raw = event.target.value;

    if (raw === 'self') {
      onChange?.(SELF_TARGET);
      return;
    }

    if (raw.startsWith('user:')) {
      const id = Number(raw.slice(5));
      const person = contactOptions.find(c => c.kind === 'user' && c.id === id);

      onChange?.({ type: 'user', id, label: person?.name || 'Contact' });
      return;
    }

    if (raw.startsWith('phone:')) {
      const phone = raw.slice(6);
      const person = contactOptions.find(c => c.kind === 'phone' && c.phone === phone);

      onChange?.({
        type: 'phone',
        phone,
        label: person?.name || `+${phone}`,
        registered: person?.registered === true,
      });
      return;
    }

    if (raw.startsWith('group:')) {
      const id = Number(raw.slice(6));
      const group = groups.find(entry => entry.id === id);

      onChange?.({ type: 'group', id, label: group?.name || 'Group' });
    }
  };

  const runLookup = async () => {
    const phone = phoneInput.trim();

    if (!phone) {
      setLookupMessage('Type a phone number first.');
      return;
    }

    try {
      setLookupBusy(true);
      setLookupMessage('');

      const data = await lookupPhone(phone);

      if (data.found && data.user) {
        // Sent by PHONE, not by id: the server resolves the number to the
        // registered account and skips the "same group" rule that only applies
        // to ids picked from your groups.
        onChange?.({
          type: 'phone',
          phone: data.phone,
          label: data.user.name,
          registered: true,
        });
        setLookupMessage(`Found ${data.user.name}. The task goes straight to their dashboard.`);
      } else {
        onChange?.({
          type: 'phone',
          phone: data.phone,
          label: `+${data.phone}`,
          registered: false,
        });
        setLookupMessage(
          'This number is not registered yet. The task will be saved for it and appear when they sign up.',
        );
      }
    } catch (lookupError) {
      setLookupMessage(lookupError?.message || 'Could not look up that number.');
    } finally {
      setLookupBusy(false);
    }
  };

  const hasTargets = contacts.length > 0 || groups.length > 0;

  return (
    <section className="card p-5">
      <h3 className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
        Assign Task To
      </h3>

      <div className="relative">
        <Icon
          name={
            value?.type === 'group'
              ? 'people-outline'
              : value?.type === 'user' || value?.type === 'phone'
                ? 'person-outline'
                : 'person-circle-outline'
          }
          size={18}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-accent"
        />

        <select
          value={selectValue}
          onChange={handleChange}
          disabled={disabled || loading}
          aria-label="Assign task to"
          className="field-input cursor-pointer appearance-none py-3 pl-10 pr-10"
        >
          <option value="self">Myself (personal task)</option>

          {!valueIsListed && value?.type === 'user' ? (
            <option value={selectValue}>{value.label}</option>
          ) : null}

          {!valueIsListed && value?.type === 'phone' ? (
            <option value={selectValue}>
              {value.registered
                ? `${value.label} - +${value.phone}`
                : `+${value.phone} (not registered yet)`}
            </option>
          ) : null}

          {contactOptions.length > 0 ? (
            <optgroup label="Contacts">
              {contactOptions.map(person =>
                person.kind === 'user' ? (
                  <option key={`user-${person.id}`} value={`user:${person.id}`}>
                    {person.name}
                    {person.phone ? ` - ${person.phone}` : ''}
                  </option>
                ) : (
                  <option key={`phone-${person.phone}`} value={`phone:${person.phone}`}>
                    {person.name} - {person.phone} ({person.registered ? 'Registered' : 'Not registered'})
                  </option>
                ),
              )}
            </optgroup>
          ) : null}

          {groups.length > 0 ? (
            <optgroup label="Groups">
              {groups.map(group => (
                <option key={`group-${group.id}`} value={`group:${group.id}`}>
                  {group.name}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>

        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
          {loading ? <Spinner size={16} /> : <Icon name="chevron-down" size={18} />}
        </span>
      </div>

      {/* Find someone who is not in your groups yet, by phone number. */}
      <div className="mt-3 flex gap-2">
        <input
          type="tel"
          value={phoneInput}
          onChange={event => setPhoneInput(event.target.value)}
          placeholder="Or find by phone, e.g. 03001234567"
          disabled={disabled || lookupBusy}
          aria-label="Find a person by phone number"
          className="field-input flex-1 py-2.5"
        />

        <button
          type="button"
          onClick={runLookup}
          disabled={disabled || lookupBusy}
          className="rounded-xl bg-accent px-4 text-[13px] font-semibold text-white disabled:opacity-60"
        >
          {lookupBusy ? 'Checking...' : 'Find'}
        </button>
      </div>

      {lookupMessage ? (
        <p className="mt-2 text-[12px] muted">{lookupMessage}</p>
      ) : null}

      <p className="mt-2.5 text-[12px] leading-relaxed muted">
        {value?.type === 'group' ? (
          <>
            Creates a <strong className="font-semibold">group task</strong> in{' '}
            {value.label}. Every member is notified and sees it.
          </>
        ) : value?.type === 'user' ? (
          <>
            Assigns the task to <strong className="font-semibold">{value.label}</strong>. It lands
            on their dashboard and they are notified.
          </>
        ) : value?.type === 'phone' && value.registered ? (
          <>
            <strong className="font-semibold">{value.label}</strong> is registered. The task goes
            to their dashboard and they are notified.
          </>
        ) : value?.type === 'phone' ? (
          <>
            <strong className="font-semibold">+{value.phone}</strong> is not registered yet. The
            task is saved for this number and appears when they sign up. You can then share an
            invite on WhatsApp.
          </>
        ) : (
          'A private task. Only you will see it.'
        )}
      </p>

      {!loading && !hasTargets && !error ? (
        <p className="mt-2 text-[12px] muted">
          No contacts or groups yet. Create a group, or find someone by phone number above.
        </p>
      ) : null}

      {error ? <p className="mt-2 text-[12px] font-medium text-danger">{error}</p> : null}
    </section>
  );
}
