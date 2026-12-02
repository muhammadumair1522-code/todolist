import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation as useRouterLocation } from 'react-router-dom';

import Icon from '../../lib/Icon';
import AsyncStorage from '../../lib/storage';
import { Avatar, IconButton, Switch } from '../ui';
import { useTheme } from '../../context/ThemeContext';
import { useNavigation } from '../../navigation/hooks';
import { FULL_BLEED_ROUTES } from '../../navigation/routes';
import { getJson } from '../../services/locationApi';
import logo from '../../assets/logo.png';

/**
 * The persistent application shell.
 *
 * In the React Native app the same five-item bottom bar was copy-pasted into
 * roughly a dozen screens, and there was no global header. On the web that
 * becomes one shell rendered around every authenticated route:
 *
 *   >= 768px : fixed left sidebar (collapsible) + sticky top bar
 *   <  768px : sticky top bar + fixed bottom tab bar (the original five items)
 *
 * The destinations, their order, their icons and their labels are exactly the
 * ones the RN bottom bar used: Home, Contacts, Clashes, History, Settings.
 */

const NAV_ITEMS = [
  { screen: 'HomeDashboard', label: 'Home', icon: 'home', activeIcon: 'home' },
  {
    screen: 'ContactScreen',
    label: 'Contacts',
    icon: 'people-outline',
    activeIcon: 'people',
  },
  {
    screen: 'ClashTaskScreen',
    label: 'Clashes',
    icon: 'warning-outline',
    activeIcon: 'warning',
  },
  {
    screen: 'HistoryScreen',
    label: 'History',
    icon: 'time-outline',
    activeIcon: 'time',
  },
  {
    screen: 'SettingScreen',
    label: 'Settings',
    icon: 'settings-outline',
    activeIcon: 'settings',
  },
];

const QUICK_ACTIONS = [
  { screen: 'AddTaskTimeBased', label: 'Time-based task', icon: 'alarm-outline' },
  {
    screen: 'AddTaskLocationBased',
    label: 'Location-based task',
    icon: 'location-outline',
  },
  {
    screen: 'AddTaskNonTimeBased',
    label: 'Simple task',
    icon: 'checkbox-outline',
  },
  { screen: 'CreateGroup', label: 'New group', icon: 'people-circle-outline' },
];

const SIDEBAR_KEY = 'sidebarCollapsed';

export default function AppShell({ children, routeName }) {
  const navigation = useNavigation();
  const routerLocation = useRouterLocation();
  const { isDark, toggleTheme } = useTheme();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [userName, setUserName] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);
  const [search, setSearch] = useState('');

  const quickRef = useRef(null);

  const fullBleed = FULL_BLEED_ROUTES.has(routeName);

  /* ---- restore chrome preferences ---- */
  useEffect(() => {
    (async () => {
      setCollapsed((await AsyncStorage.getItem(SIDEBAR_KEY)) === 'true');
      setUserName((await AsyncStorage.getItem('userName')) || '');
    })();
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed(previous => {
      AsyncStorage.setItem(SIDEBAR_KEY, (!previous).toString());
      return !previous;
    });
  }, []);

  /* ---- unread notification badge ---- */
  const loadUnread = useCallback(async () => {
    const token = await AsyncStorage.getItem('token');

    if (!token) {
      setUnreadCount(0);
      return;
    }

    try {
      const data = await getJson('/Notification/unread-count');

      // The backend is inconsistent about envelopes, so accept both shapes.
      const value =
        data?.data?.unreadCount ??
        data?.data?.count ??
        data?.unreadCount ??
        data?.count ??
        (typeof data?.data === 'number' ? data.data : null) ??
        (typeof data === 'number' ? data : 0);

      setUnreadCount(Number(value) || 0);
    } catch {
      /* badge is cosmetic - stay silent */
    }
  }, []);

  useEffect(() => {
    loadUnread();

    const intervalId = setInterval(loadUnread, 60000);

    return () => clearInterval(intervalId);
  }, [loadUnread, routerLocation.pathname]);

  /* ---- close transient UI on navigation ---- */
  useEffect(() => {
    setMobileNavOpen(false);
    setQuickOpen(false);
  }, [routerLocation.pathname]);

  /* ---- dismiss the quick-add menu on outside click ---- */
  useEffect(() => {
    if (!quickOpen) return undefined;

    const onClick = event => {
      if (!quickRef.current?.contains(event.target)) setQuickOpen(false);
    };

    document.addEventListener('mousedown', onClick);

    return () => document.removeEventListener('mousedown', onClick);
  }, [quickOpen]);

  const isActive = screen => routeName === screen;

  const go = screen => navigation.navigate(screen);

  const onSearchSubmit = event => {
    event.preventDefault();

    const query = search.trim();

    if (!query) return;

    // The RN app filtered inside HomeDashboard; the shell just seeds it.
    navigation.navigate('HomeDashboard', { q: query });
  };

  const sidebarWidth = collapsed ? 'md:w-[76px]' : 'md:w-[248px]';
  const contentOffset = collapsed ? 'md:pl-[76px]' : 'md:pl-[248px]';

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-app-bg-dark">
      {/* ================= Sidebar (>= md) ================= */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 hidden flex-col border-r border-slate-200 bg-white transition-[width] duration-200 dark:border-white/5 dark:bg-app-card-dark md:flex ${sidebarWidth}`}
      >
        {/* Brand */}
        <div
          className={`flex h-16 shrink-0 items-center gap-2.5 border-b border-slate-200 dark:border-white/5 ${
            collapsed ? 'justify-center px-2' : 'px-4'
          }`}
        >
          <img
            src={logo}
            alt=""
            className="h-9 w-9 shrink-0 rounded-xl object-contain"
          />

          {!collapsed ? (
            <div className="min-w-0">
              <p className="truncate text-[15px] font-extrabold leading-tight tracking-tight text-slate-900 dark:text-slate-50">
                TODO-LIST
              </p>
              <p className="truncate text-[10.5px] font-medium uppercase tracking-wider text-accent">
                Smart Alerts
              </p>
            </div>
          ) : null}
        </div>

        {/* Quick add */}
        <div className={`relative px-3 pt-4 ${collapsed ? 'px-2' : ''}`} ref={quickRef}>
          <button
            type="button"
            onClick={() => setQuickOpen(open => !open)}
            className={`flex w-full items-center gap-2 rounded-xl bg-accent px-3 py-2.5 text-[13.5px] font-semibold text-white shadow-sm transition hover:bg-accent-dark ${
              collapsed ? 'justify-center px-0' : ''
            }`}
            aria-haspopup="menu"
            aria-expanded={quickOpen}
          >
            <Icon name="add" size={20} />
            {!collapsed ? <span>New</span> : null}
          </button>

          {quickOpen ? (
            <div
              role="menu"
              className="absolute left-3 right-3 top-[calc(100%+6px)] z-10 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl animate-scale-in dark:border-white/10 dark:bg-app-card-dark"
              style={collapsed ? { left: 8, right: 'auto', width: 220 } : undefined}
            >
              {QUICK_ACTIONS.map(action => (
                <button
                  key={action.screen}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setQuickOpen(false);
                    go(action.screen);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5"
                >
                  <Icon name={action.icon} size={17} className="text-accent" />
                  {action.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Primary navigation */}
        <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {!collapsed ? (
            <p className="px-2 pb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              Menu
            </p>
          ) : null}

          {NAV_ITEMS.map(item => {
            const active = isActive(item.screen);

            return (
              <button
                key={item.screen}
                type="button"
                onClick={() => go(item.screen)}
                title={collapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-semibold transition ${
                  collapsed ? 'justify-center px-0' : ''
                } ${
                  active
                    ? 'bg-accent/10 text-accent'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5'
                }`}
              >
                <Icon
                  name={active ? item.activeIcon : item.icon}
                  size={20}
                  className={active ? 'text-accent' : ''}
                />
                {!collapsed ? <span className="truncate">{item.label}</span> : null}
              </button>
            );
          })}
        </nav>

        {/* Footer: theme + collapse */}
        <div className="shrink-0 border-t border-slate-200 p-3 dark:border-white/5">
          {!collapsed ? (
            <div className="mb-2 flex items-center justify-between rounded-xl bg-slate-100 px-3 py-2.5 dark:bg-white/5">
              <span className="flex items-center gap-2 text-[13px] font-medium text-slate-600 dark:text-slate-300">
                <Icon name={isDark ? 'moon' : 'sunny'} size={16} />
                {isDark ? 'Dark' : 'Light'}
              </span>

              <Switch
                value={isDark}
                onValueChange={toggleTheme}
                label="Toggle dark mode"
              />
            </div>
          ) : null}

          <button
            type="button"
            onClick={toggleCollapsed}
            className="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-[12.5px] font-semibold text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <Icon
              name={collapsed ? 'chevron-forward' : 'chevron-back'}
              size={18}
            />
            {!collapsed ? 'Collapse' : null}
          </button>
        </div>
      </aside>

      {/* ================= Mobile drawer ================= */}
      {mobileNavOpen ? (
        <div
          className="fixed inset-0 z-[70] bg-black/50 animate-fade-in md:hidden"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setMobileNavOpen(false);
          }}
        >
          <div className="h-full w-[264px] overflow-y-auto bg-white p-4 shadow-2xl dark:bg-app-card-dark">
            <div className="mb-5 flex items-center gap-2.5">
              <img src={logo} alt="" className="h-9 w-9 rounded-xl object-contain" />
              <p className="text-[15px] font-extrabold text-slate-900 dark:text-slate-50">
                TODO-LIST
              </p>
            </div>

            <nav className="space-y-1">
              {[...NAV_ITEMS, ...QUICK_ACTIONS].map(item => (
                <button
                  key={item.screen}
                  type="button"
                  onClick={() => go(item.screen)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-semibold ${
                    isActive(item.screen)
                      ? 'bg-accent/10 text-accent'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon name={item.activeIcon || item.icon} size={20} />
                  {item.label}
                </button>
              ))}
            </nav>
          </div>
        </div>
      ) : null}

      {/* ================= Main column ================= */}
      <div className={`flex min-h-screen flex-col ${contentOffset}`}>
        {/* ---- Top bar ---- */}
        <header className="sticky top-0 z-40 flex h-16 shrink-0 items-center gap-2 border-b border-slate-200 bg-white/85 px-3 backdrop-blur-md dark:border-white/5 dark:bg-app-card-dark/85 sm:gap-3 sm:px-5">
          <IconButton
            icon="menu"
            label="Open menu"
            onClick={() => setMobileNavOpen(true)}
            className="md:hidden"
          />

          <img
            src={logo}
            alt=""
            className="h-8 w-8 rounded-lg object-contain md:hidden"
          />

          {/* Search */}
          <form onSubmit={onSearchSubmit} className="ml-1 hidden max-w-md flex-1 sm:block">
            <div className="relative">
              <Icon
                name="search-outline"
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Search tasks..."
                aria-label="Search tasks"
                className="w-full rounded-xl border border-transparent bg-slate-100 py-2 pl-9 pr-3 text-[13.5px] text-slate-800 placeholder:text-slate-400 focus:border-accent focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent/20 dark:bg-white/5 dark:text-slate-100 dark:focus:bg-white/10"
              />
            </div>
          </form>

          <div className="flex-1 sm:hidden" />

          {/* Right cluster */}
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <IconButton
              icon={isDark ? 'sunny-outline' : 'moon-outline'}
              label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={() => toggleTheme(!isDark)}
            />

            <div className="relative">
              <IconButton
                icon="notifications-outline"
                label={
                  unreadCount > 0
                    ? `Notifications, ${unreadCount} unread`
                    : 'Notifications'
                }
                onClick={() => go('NotificationScreen')}
              />

              {unreadCount > 0 ? (
                <span className="pointer-events-none absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-app-card-dark">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => go('SettingScreen')}
              className="ml-1 flex items-center gap-2 rounded-full p-0.5 pr-0 transition hover:bg-slate-100 dark:hover:bg-white/5 lg:pr-3"
              title="Account settings"
            >
              <Avatar name={userName || 'User'} size={34} />

              {userName ? (
                <span className="hidden max-w-[140px] truncate text-[13px] font-semibold text-slate-700 dark:text-slate-200 lg:block">
                  {userName}
                </span>
              ) : null}
            </button>
          </div>
        </header>

        {/* ---- Routed screen ---- */}
        <main
          className={`flex-1 pb-20 md:pb-0 ${
            fullBleed ? '' : ''
          }`}
        >
          {children}
        </main>
      </div>

      {/* ================= Bottom tab bar (< md) ================= */}
      <nav
        aria-label="Primary"
        className="pb-safe fixed inset-x-0 bottom-0 z-50 flex items-stretch justify-around border-t border-slate-200 bg-white dark:border-white/5 dark:bg-app-nav-dark md:hidden"
      >
        {NAV_ITEMS.map(item => {
          const active = isActive(item.screen);

          return (
            <button
              key={item.screen}
              type="button"
              onClick={() => go(item.screen)}
              aria-current={active ? 'page' : undefined}
              className="flex flex-1 flex-col items-center gap-0.5 py-2.5 transition active:scale-95"
            >
              <Icon
                name={active ? item.activeIcon : item.icon}
                size={22}
                className={active ? 'text-accent-light' : 'text-slate-400'}
              />
              <span
                className={`text-[10.5px] font-semibold ${
                  active ? 'text-accent-light' : 'text-slate-400'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
