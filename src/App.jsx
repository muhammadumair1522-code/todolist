import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { AlertHost } from './lib/alert';
import { ThemeProvider } from './context/ThemeContext';
import { LocationProvider } from './context/LocationContext';
import GeofenceWatcher from './components/GeofenceWatcher';
import AppShell from './components/shell/AppShell';
import { NavigationBridge, withNavigation } from './navigation/hooks';
import { AUTH_ROUTES, MAIN_ROUTES } from './navigation/routes';

/* ---------------- Auth stack ---------------- */
import StartScreen from './screens/Auth/StartScreen';
import LoginScreen from './screens/Auth/LoginScreen';
import SignUpScreen from './screens/Auth/SignUpScreen';

/* ---------------- Tasks ---------------- */
import HomeDashboard from './screens/Tasks/HomeDashboard';
import GroupDashboard from './screens/Tasks/GroupDashboard';
import ClashTaskScreen from './screens/Tasks/ClashTaskScreen';
import HistoryScreen from './screens/Tasks/HistoryScreen';
import ReminderAlarmScreen from './screens/Tasks/ReminderAlarmScreen';
import TaskOverviewScreen from './screens/Tasks/TaskOverviewScreen';
import TaskGroupOverviewScreen from './screens/Tasks/TaskGroupOverviewScreen';

/* ---------------- Managment ---------------- */
import CreateGroup from './screens/Managment/CreateGroup';
import AddMember from './screens/Managment/AddMember';
import GroupMember from './screens/Managment/GroupMember';
import AddTaskTimeBased from './screens/Managment/AddTaskTimeBased';
import AddTaskNonTimeBased from './screens/Managment/AddTaskNonTimeBased';
import AddTaskLocationBased from './screens/Managment/AddTaskLocationBased';
import EditTaskTimeBased from './screens/Managment/EditTaskTimeBased';
import EditTaskNonTimeBased from './screens/Managment/EditTaskNonTimeBased';
import EditTaskLocationBased from './screens/Managment/EditTaskLocationBased';
import ForwardTaskTo from './screens/Managment/ForwardTaskTo';
import LocationPickerScreen from './screens/Managment/LocationPickerScreen';

/* ---------------- User ---------------- */
import ContactScreen from './screens/User/ContactScreen';
import NotificationScreen from './screens/User/NotificationScreen';
import SettingScreen from './screens/User/SettingScreen';

/**
 * Route table.
 *
 * Mirrors src/navigation/AppNavigator.js from the React Native app one for
 * one: the same screen names, the same components, the same two stacks
 * (AuthStack is chrome-less, MainStack is wrapped in the app shell).
 *
 * The screen name is passed to withNavigation() so `route.name` keeps working
 * inside the ported screens.
 */
const SCREEN_COMPONENTS = {
  // AuthStack
  Start: StartScreen,
  Login: LoginScreen,
  Register: SignUpScreen,

  // MainStack
  HomeDashboard,
  GroupDashboard,
  ClashTaskScreen,
  HistoryScreen,
  ReminderAlarmScreen,
  TaskOverviewScreen,
  TaskGroupOverviewScreen,

  CreateGroup,
  AddMember,
  GroupMembersScreen: GroupMember,
  AddTaskTimeBased,
  AddTaskNonTimeBased,
  AddTaskLocationBased,
  EditTaskTimeBased,
  EditTaskNonTimeBased,
  EditTaskLocationBased,
  ForwardTaskTo,
  LocationPickerScreen,

  ContactScreen,
  NotificationScreen,
  SettingScreen,
};

/** Scroll to the top whenever the route changes (RN pushed a fresh screen). */
function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }, [pathname]);

  return null;
}

export default function App() {
  return (
    <ThemeProvider>
      <LocationProvider>
        <NavigationBridge />
        <ScrollToTop />
        <GeofenceWatcher />

        <Routes>
          {/* ---- AuthStack: no shell, full-bleed ---- */}
          {AUTH_ROUTES.map(({ name, path }) => {
            const Screen = withNavigation(SCREEN_COMPONENTS[name], name);

            return <Route key={name} path={path} element={<Screen />} />;
          })}

          {/* ---- MainStack: wrapped in the persistent shell ---- */}
          {MAIN_ROUTES.map(({ name, path }) => {
            const Screen = withNavigation(SCREEN_COMPONENTS[name], name);

            return (
              <Route
                key={name}
                path={path}
                element={
                  <AppShell routeName={name}>
                    <Screen />
                  </AppShell>
                }
              />
            );
          })}

          {/* Unknown URL: behave like a cold start and land on Start. */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

        {/* Alert.alert() host - one instance for the whole app. */}
        <AlertHost />
      </LocationProvider>
    </ThemeProvider>
  );
}
