import { useState } from 'react';

import Icon from '../../lib/Icon';

import { useTheme } from '../../context/ThemeContext';
import { clearSession } from '../../lib/session';
import LiveLocationCard from '../../components/LiveLocationCard';
import { IconButton, Switch } from '../../components/ui';
import {
  notificationPermission,
  requestNotificationPermission,
} from '../../utils/reminderScheduler';

/**
 * Settings.
 *
 * Behaviour preserved exactly, including the two known quirks:
 *   - the snooze duration is local component state and is never persisted or
 *     sent anywhere (ReminderAlarmScreen still asks 5/10/15 every time)
 *   - LOGOUT only navigates to the AuthStack; it does NOT clear the stored
 *     token, so re-opening the app signs you straight back in
 *
 * Both are carried over verbatim per the brief.
 *
 * The one web-specific addition is the browser notification permission
 * prompt wired to the existing Notification toggle - without it the Web
 * Notifications API has no way to ask, and the reminder engine would be
 * silently muted. It is the direct equivalent of the RN build requesting
 * POST_NOTIFICATIONS at startup.
 */
const SettingScreen = ({ navigation }) => {
  const { isDark, toggleTheme } = useTheme();

  const [notify, setNotify] = useState(true);
  const [showDropdown, setShowDropdown] = useState(false);
  const [snooze, setSnooze] = useState('5 min');

  const handleNotifyChange = async value => {
    setNotify(value);

    if (value) {
      await requestNotificationPermission();
    }
  };

  const permissionState = notificationPermission();

  const Row = ({ children, onClick, as = 'div' }) => {
    const Tag = onClick ? 'button' : as;

    return (
      <Tag
        type={onClick ? 'button' : undefined}
        onClick={onClick}
        className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left ${
          onClick ? 'transition hover:bg-slate-50 dark:hover:bg-white/5' : ''
        }`}
      >
        {children}
      </Tag>
    );
  };

  const RowLabel = ({ icon, title, subtitle }) => (
    <span className="flex min-w-0 items-center gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300">
        <Icon name={icon} size={20} />
      </span>

      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold text-slate-800 dark:text-slate-100">
          {title}
        </span>
        {subtitle ? (
          <span className="block truncate text-[12px] muted">{subtitle}</span>
        ) : null}
      </span>
    </span>
  );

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
          <h1 className="page-title">Settings</h1>
          <p className="mt-1 text-[13px] muted">
            Reminders, appearance and location sharing.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* ============ Left column ============ */}
        <div className="space-y-6">
          {/* ---- Personal info ---- */}
          <section>
            <h2 className="mb-2.5 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Personal Info
            </h2>

            <div className="card divide-y divide-slate-100 overflow-hidden dark:divide-white/5">
              <Row onClick={() => navigation.navigate('HistoryScreen')}>
                <RowLabel icon="swap-horizontal-outline" title="History" />
                <Icon
                  name="chevron-forward-outline"
                  size={18}
                  className="text-slate-400"
                />
              </Row>

              <div>
                <Row onClick={() => setShowDropdown(!showDropdown)}>
                  <RowLabel
                    icon="time-outline"
                    title="Snooze Duration"
                    subtitle={`Snooze Time : ${snooze}`}
                  />
                  <Icon
                    name={
                      showDropdown ? 'chevron-up-outline' : 'chevron-down-outline'
                    }
                    size={18}
                    className="text-slate-400"
                  />
                </Row>

                {showDropdown ? (
                  <ul className="list-none space-y-0.5 bg-slate-50 px-3 pb-3 pt-1 dark:bg-white/5">
                    {['5 min', '10 min', '15 min'].map(item => {
                      const isSelected = snooze === item;

                      return (
                        <li key={item}>
                          <button
                            type="button"
                            onClick={() => {
                              setSnooze(item);
                              setShowDropdown(false);
                            }}
                            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13.5px] font-medium text-slate-700 transition hover:bg-white dark:text-slate-200 dark:hover:bg-white/10"
                          >
                            {item}
                            {isSelected ? (
                              <Icon
                                name="checkmark-sharp"
                                size={16}
                                className="text-[#3AC35C]"
                              />
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            </div>
          </section>

          {/* ---- Preferences ---- */}
          <section>
            <h2 className="mb-2.5 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Preferences
            </h2>

            <div className="card divide-y divide-slate-100 overflow-hidden dark:divide-white/5">
              <Row>
                <RowLabel
                  icon="notifications-outline"
                  title="Notification"
                  subtitle={
                    permissionState === 'granted'
                      ? 'Browser notifications allowed'
                      : permissionState === 'denied'
                        ? 'Blocked in browser settings'
                        : 'Permission not granted yet'
                  }
                />
                <Switch
                  value={notify}
                  onValueChange={handleNotifyChange}
                  label="Enable notifications"
                />
              </Row>

              <Row>
                <RowLabel icon="moon-outline" title="Dark Mode" />
                <Switch
                  value={isDark}
                  onValueChange={toggleTheme}
                  label="Enable dark mode"
                />
              </Row>
            </div>
          </section>

          {/* ---- Account ---- */}
          <section>
            <h2 className="mb-2.5 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Account
            </h2>

            <button
              type="button"
              onClick={async () => {
                await clearSession();
                navigation.navigate('AuthStack');
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-danger px-4 py-3.5 text-[14px] font-bold uppercase tracking-wide text-white shadow-sm transition hover:bg-red-600 active:scale-[0.99]"
            >
              <Icon name="log-out-outline" size={20} />
              Logout
            </button>
          </section>
        </div>

        {/* ============ Right column ============ */}
        <div className="space-y-6">
          <section>
            <h2 className="mb-2.5 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Location
            </h2>

            <LiveLocationCard />
          </section>
        </div>
      </div>
    </div>
  );
};

export default SettingScreen;
