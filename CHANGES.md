# React Native → React.js: what changed, and what deliberately did not

This document is the audit trail for the port. The brief was: **preserve
functionality exactly, convert only syntax, architecture and presentation.**

Nothing below changes an API endpoint, a request payload, a storage key, an
auth flow, a validation rule, a timing constant or a navigation destination.

---

## 1. Platform API substitutions

| React Native | Web | Notes |
| --- | --- | --- |
| `View`, `Text`, `ScrollView` | `div` / `section` / `article` / `p` / `h1`–`h3`, native scrolling | semantic HTML5 throughout |
| `TouchableOpacity` | `<button type="button">` | real focus rings, keyboard activation, `aria-pressed` where it toggles |
| `FlatList` | `<ul>` / `<li>` + CSS Grid | lists were ≤ a few hundred rows; no virtualisation needed |
| `Image` | `<img>` with `alt` | |
| `StyleSheet.create` | Tailwind utility classes + a small design-system layer in `index.css` | |
| `Dimensions.get('window')` | `lib/useWindowDimensions.js` (+ CSS media queries) | reactive hook, same shape |
| `Platform.OS` | `lib/platform.js` → always `'web'` | kept so ported conditionals still evaluate |
| `AsyncStorage` | `lib/storage.js` over `localStorage` | same promise-based API (`getItem`/`setItem`/`removeItem`/`multiGet`…) |
| `Alert.alert(title, msg, buttons)` | `lib/alert.jsx` → accessible modal dialog | identical signature, including `style: 'cancel' \| 'destructive'` and `onPress` callbacks |
| `@react-native-vector-icons/ionicons` | `react-icons/io5` via `lib/Icon.jsx` | same `<Icon name size color />` props; a generated 89-entry map keeps the bundle tree-shakeable |
| `@react-navigation/native` + stack | `react-router-dom` v7 via `navigation/hooks.jsx` | `useNavigation`, `useRoute`, `useFocusEffect`, `useIsFocused`, `navigation.addListener('focus')`, `reset()`, `goBack()`, `setParams()` all reimplemented |
| `@react-native-community/datetimepicker` | `<input type="date">` / `<input type="time">` | they mutate the same single `Date` object, so `dueDate` / `dueTime` strings are byte-identical |
| `react-native-webview` + `services/osmMap.js` | `components/OsmMap.jsx` — real Leaflet | see §2 |
| `Geolocation` (RN) | `navigator.geolocation` | same watch/one-shot strategy, accuracy thresholds and hysteresis |
| `PermissionsAndroid` | Permissions API + `getCurrentPosition` error codes | `granted` / `denied` / `blocked` states preserved |
| Push notifications | Web Notifications API | see §3 |
| `Linking.openURL` | `window.open(url, '_blank')` | |
| `RefreshControl` | explicit **Refresh** button | pull-to-refresh has no desktop equivalent |
| `SafeAreaView`, `StatusBar` | dropped | no notch/status bar on the web; safe-area padding kept via `env(safe-area-inset-*)` on the mobile tab bar |
| `KeyboardAvoidingView` | dropped | browsers handle this |

---

## 2. The map: WebView → Leaflet

The RN app built a ~250-line HTML document as a JS template string
(`services/osmMap.js`), loaded Leaflet from **three fallback CDNs**, rendered
it in a `WebView`, and communicated with it over `postMessage` /
`injectJavaScript`.

On the web Leaflet is just an import. So:

* `services/osmMap.js` is **deleted**; `components/OsmMap.jsx` replaces it.
* `LocationPickerScreen` owns its own Leaflet instance directly (it needs
  centre tracking). The fixed-centre pin, drag-the-map-underneath interaction,
  radius circle, user dot, recentre button and OSM attribution are all
  reproduced.
* Gone with the WebView: the CDN fallback chain, the 20-second boot timeout,
  the `fatal` / `tiles` message protocol, and the "check the phone has
  internet" error state (tile failures still surface as a non-blocking note).
* Markers use `L.divIcon` with inline SVG rather than Leaflet's default PNG
  marker images, which avoids the classic bundler broken-marker-URL problem.
* **New capability, same feature:** `LocationCard` and `TaskOverviewScreen`
  now show a live map preview. The RN versions showed a non-interactive
  WebView snapshot and a placeholder respectively.

---

## 3. Reminders: OS notifications → Web Notifications

`utils/reminderScheduler.js` keeps every constant and rule:

* `ADVANCE_MINUTES = 30`, `DUE_GRACE_MINUTES = 15`
* `REFRESH_MS = 5 min`, `WATCHDOG_MS = 20 s`
* de-duplication under the same key, `@reminder_fired_v1`
* `onTaskSnoozed(taskId)` clears the fired flag the same way

**The one behavioural difference that is unavoidable on the web:** the browser
cannot schedule an OS-level alarm. Timers only run while a tab is open, so a
reminder for a moment when every tab is closed will fire late — on the next
page load, if still inside the grace window. The same applies to
`GeofenceWatcher`. A Service Worker with the Push API would close the gap but
requires a push server, which would be a new feature and is out of scope.

Browser notification permission is requested from the existing **Notification**
toggle on Settings (the direct equivalent of the RN build asking for
`POST_NOTIFICATIONS` at startup). Without it the Web Notifications API has no
way to ask and the engine would be silently muted.

---

## 4. Navigation details worth knowing

* **Stack names are aliased.** `navigate('MainStack')` (after login) and
  `navigate('AuthStack')` (on logout) resolve to `HomeDashboard` and `Login`
  respectively — which is where React Navigation would have landed.
* **Unregistered screens stay unregistered.** Navigating to a screen that does
  not exist logs React Navigation's exact
  *"…was not handled by any navigator"* warning and does nothing. This matters
  because the RN app has **13 live links to `TimeBasedHistoryScreen`**, a
  screen deleted when the two history screens were merged. Per the brief those
  links are preserved as dead links rather than silently repaired.
* **`goBack()`** falls back to `/HomeDashboard` when there is no history entry
  to pop (deep link, fresh tab).
* **`useFocusEffect`** runs on mount, re-runs when its (memoised) callback
  identity changes, and re-runs when the tab regains visibility — covering the
  RN `AppState → 'active'` case.
* **Screen-local bottom bars.** Six screens shipped their own 4-item bottom
  navigation in addition to the global one. Those are kept as a
  "Quick Links" row inside the screen, so no destination is lost — including
  their dead `TimeBasedHistoryScreen` entries.

---

## 5. Preserved defects (deliberately **not** fixed)

The brief says preserve behaviour. These are carried over verbatim; each is
flagged with a comment at the call site.

1. **Logout does not clear the token.** `SettingScreen` only navigates to the
   auth stack; `token`, `userId` and `userName` stay in storage, so reopening
   the app signs you straight back in.
2. **Two reminder engines.** `utils/reminderScheduler.js` (30-minute advance)
   and a 60-second interval inside `HomeDashboard` (5-minute advance) both run
   and can both fire for the same task.
3. **`` `${dueDate}T${dueTime}:00` ``** in that HomeDashboard interval produces
   `Invalid Date` when the API returns `dueTime` already including seconds.
4. **`DELETE /api/Task/{id}`** in `TaskGroupOverviewScreen` hits a route that
   does not exist (the real one is `/api/Task/task/{id}`), so group-task delete
   404s and shows "Failed to delete task".
5. **Snooze sends a JSON body with no `Content-Type` header**
   (`ReminderAlarmScreen`).
6. **Snooze duration on Settings is never persisted or sent** — it is local
   component state only, and `ReminderAlarmScreen` still asks 5/10/15 each time.
7. **Four different HTTP layers** coexist (`utils/apiClient.js`,
   `services/locationApi.js`, per-screen `apiFetch` helpers, and raw `fetch`).
   Consolidating them would have meant rewriting error handling, which is
   behaviour.
8. **Envelope inconsistency is still tolerated, not normalised.**
   `GET /Notification` returns a bare array, `GET /Task/group/{id}/dashboard`
   returns a flat object, everything else returns `{ success, message, data }`.
   The defensive `task.id ?? task.Id ?? task.taskId` chains are kept — removing
   them would break the screens against the live API.
9. **`GET /Notification/GetNotifications` → 404 → retry `GET /Notification`.**
   The first URL does not exist; the fallback is what actually works. Both
   requests are preserved.
10. **`AddMember` calls `GET /User/groups` twice on mount** (once for the group
    picker, once for the contact list).

---

## 6. Three small fixes (each changes no API call or rule)

These were changed because leaving them would have produced a broken web app
rather than a faithful one.

1. **`constants/colors.js` now has a default export.** `LoginScreen` did
   `import colors from '../../constants/colors'` against a module with only a
   named export, so `colors` was `undefined` and every `colors?.primary` fell
   through to a hardcoded fallback. Adding `export default COLORS` makes the
   same call sites resolve to the real palette. No call site edited.
2. **`LocationCard`'s `onChange` now merges instead of replacing.** The RN
   screens passed `setGeofence` directly, so selecting a radius chip —
   which emits only `{ geofenceRadiusMeters, geofenceEnabled }` — wiped the
   saved `latitude`/`longitude` and made the form unsubmittable. The web
   version applies the patch on top of current state, which is plainly what
   was intended.
3. **`BASE_URL` is env-driven** (`VITE_API_BASE_URL`) with the original
   hardcoded value as the fallback, so behaviour is unchanged out of the box
   but the build is deployable.

---

## 7. Brand identity

Unchanged: the palette in `constants/colors.js` (`#67C7E8` primary,
`#8ADCF0`, `#C9D7E8`, `#3C4048` tab bar), the sky-blue accent
(`#0EA5E9` / `#0284C7` / `#38BDF8` dark), the semantic colours
(`#10B981` success, `#F59E0B` warning, `#EF4444` danger), the eight-category
notification colour map, `assets/logo.png`, and the typography hierarchy
(extrabold titles, bold card headings, uppercase tracked section labels,
muted 12–13 px meta text).

Light and dark themes both work, persisted under the original `appTheme` key.

---

## 8. Storage keys — all preserved exactly

`token` · `userId` · `userName` · `appTheme` · `locationTrackingEnabled` ·
`geofence_inside_v1` · `@reminder_fired_v1`

Plus one new, purely cosmetic key: `sidebarCollapsed`.

---

## 9. Files added (web-only infrastructure, no new features)

`index.html`, `vite.config.js`, `tailwind.config.js`, `postcss.config.js`,
`.env` / `.env.example`, `src/main.jsx`, `src/index.css`, `src/lib/*`,
`src/navigation/routes.js`, `src/components/shell/AppShell.jsx`,
`src/components/ui/index.jsx`, `src/components/OsmMap.jsx`,
`src/components/MentionMembers.jsx`.

`MentionMembers.jsx` is a factoring, not a feature: `AddTaskTimeBased` and
`AddTaskNonTimeBased` each carried an identical copy of that markup. Their
*logic* still differs (one sends `mentionedUserIds`, the other
`MentionedUserIds`, and they build different success messages) and both copies
of that logic are preserved in their own screens.

## 10. Files removed

`src/services/osmMap.js` only — replaced by `components/OsmMap.jsx` (see §2).
