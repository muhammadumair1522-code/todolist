# TODO-LIST — Web (React.js)

A responsive, web-first **React.js** port of the
[`FYP-Frontend`](https://github.com/ABDULMANNANRANA/FYP-Frontend) React Native
client. It talks to the same unchanged [`FYP-Backend`](https://github.com/ABDULMANNANRANA/FYP-Backend)
ASP.NET Core API.

Every screen, modal, route and feature from the mobile app is present. No
features were added, none were removed, and no API call, payload or auth flow
was changed. See **[CHANGES.md](./CHANGES.md)** for the exact list of platform
substitutions.

---

## Quick start

```bash
npm install
cp .env.example .env     # then point VITE_API_BASE_URL at your API
npm run dev              # http://localhost:5173
```

Production build:

```bash
npm run build            # -> dist/
npm run preview          # serves dist/ on http://localhost:4173
```

### Configure the API

The RN app hardcoded `http://192.168.18.62:5000/api`. Here it is an env var:

```
VITE_API_BASE_URL=http://192.168.18.62:5000/api
```

`src/config/api.js` reads it and falls back to that same hardcoded value, so
the app behaves identically if you never create a `.env`.

> **Two gotchas when pointing at a real backend**
>
> 1. **Mixed content.** If you serve this app over **HTTPS** and the API over
>    plain **HTTP**, browsers will block every request. Serve both over HTTP
>    (fine for LAN/demo) or put the API behind HTTPS.
> 2. **Geolocation needs a secure context.** `navigator.geolocation` only
>    works on `https://` or `http://localhost`. On plain HTTP over a LAN IP the
>    location features degrade gracefully and the Settings screen tells the
>    user why.
>
> CORS is already `AllowAnyOrigin` on the backend, so no server change is
> needed.

---

## Project structure

```
src/
├─ main.jsx                     entry point (BrowserRouter)
├─ App.jsx                      route table: 3 auth routes + 21 main routes
├─ index.css                    Tailwind layers + the design system
│
├─ lib/                         React Native compatibility layer
│  ├─ storage.js                AsyncStorage  -> localStorage (same async API)
│  ├─ alert.jsx                 Alert.alert() -> accessible modal dialog
│  ├─ Icon.jsx                  @react-native-vector-icons/ionicons -> react-icons/io5
│  ├─ platform.js               Platform.OS / Platform.select
│  └─ useWindowDimensions.js    Dimensions.get('window') + reactive hook
│
├─ navigation/                  @react-navigation -> react-router-dom v7
│  ├─ routes.js                 screen name <-> URL map, param transport rules
│  ├─ hooks.jsx                 useNavigation / useRoute / useFocusEffect / withNavigation
│  └─ navigationRef.js          imperative navigate() outside components
│
├─ config/api.js                BASE_URL
├─ constants/colors.js          brand palette
├─ utils/
│  ├─ apiClient.js              shared fetch helper
│  └─ reminderScheduler.js      time-reminder engine (Web Notifications API)
├─ services/
│  ├─ location.js               geolocation, permissions, haversine, formatting
│  ├─ locationApi.js            getJson / postJson / putJson
│  └─ locationPicker.js         hand-off between a task form and the map picker
├─ context/
│  ├─ ThemeContext.jsx          light/dark, persisted under `appTheme`
│  └─ LocationContext.jsx       live position, tracking toggle, server sync
│
├─ components/
│  ├─ shell/AppShell.jsx        sidebar + top bar + mobile drawer + bottom tabs
│  ├─ ui/index.jsx              shared primitives (Button, Field, Modal, Badge…)
│  ├─ OsmMap.jsx                Leaflet map (replaces the RN WebView map)
│  ├─ LocationCard.jsx          "Reminder place" card used by add/edit screens
│  ├─ LiveLocationCard.jsx      live-position panel on Settings
│  ├─ MentionMembers.jsx        "@mention group members" picker
│  └─ GeofenceWatcher.jsx       background arrival detection
│
└─ screens/                     all 24 screens, 1:1 with the RN app
   ├─ Auth/       StartScreen, LoginScreen, SignUpScreen
   ├─ Tasks/      HomeDashboard, GroupDashboard, ClashTaskScreen, HistoryScreen,
   │              ReminderAlarmScreen, TaskOverviewScreen, TaskGroupOverviewScreen
   ├─ Managment/  CreateGroup, AddMember, GroupMember, AddTask{Time,NonTime,Location}Based,
   │              EditTask{Time,NonTime,Location}Based, ForwardTaskTo, LocationPickerScreen
   └─ User/       ContactScreen, NotificationScreen, SettingScreen
```

---

## Routes

URLs mirror the React Navigation screen names exactly, so
`navigation.navigate('HomeDashboard')` becomes `/HomeDashboard`.

| Screen name | URL |
| --- | --- |
| `Start` | `/` |
| `Login` | `/Login` |
| `Register` | `/Register` |
| `HomeDashboard` | `/HomeDashboard` |
| `GroupDashboard` | `/GroupDashboard/:groupId` |
| `GroupMembersScreen` | `/GroupMembersScreen/:groupId` |
| `AddMember` | `/AddMember` |
| `CreateGroup` | `/CreateGroup` |
| `TaskOverviewScreen` | `/TaskOverviewScreen/:taskId` |
| `TaskGroupOverviewScreen` | `/TaskGroupOverviewScreen/:taskId` |
| `AddTaskTimeBased` | `/AddTaskTimeBased` |
| `AddTaskNonTimeBased` | `/AddTaskNonTimeBased` |
| `AddTaskLocationBased` | `/AddTaskLocationBased` |
| `EditTaskTimeBased` | `/EditTaskTimeBased/:taskId` |
| `EditTaskNonTimeBased` | `/EditTaskNonTimeBased/:taskId` |
| `EditTaskLocationBased` | `/EditTaskLocationBased/:taskId` |
| `LocationPickerScreen` | `/LocationPickerScreen` |
| `ForwardTaskTo` | `/ForwardTaskTo/:taskId` |
| `ClashTaskScreen` | `/ClashTaskScreen` |
| `HistoryScreen` | `/HistoryScreen` |
| `ReminderAlarmScreen` | `/ReminderAlarmScreen` |
| `ContactScreen` | `/ContactScreen` |
| `NotificationScreen` | `/NotificationScreen` |
| `SettingScreen` | `/SettingScreen` |

**Param transport.** React Navigation let you pass anything to
`navigate(name, params)`. Here:

* an identifying id goes into the **path**,
* other primitives go into the **query string**,
* objects and arrays (`{ task }`, `{ task1, task2 }`) travel in **history state**.

`useRoute()` merges all three back into `route.params`, so ported call sites
like `route?.params?.task` work untouched — and `/TaskOverviewScreen/42` is
still a valid, refreshable deep link because the screen re-fetches the task by
id when the object is absent.

---

## Responsive layout

This is not a stretched phone screen. Three genuine layouts:

| Breakpoint | Navigation | Content |
| --- | --- | --- |
| `< 768px` | bottom tab bar + hamburger drawer | single column, FABs |
| `768–1023px` | collapsed icon rail | 2-column card grids |
| `≥ 1024px` | persistent sidebar (collapsible, persisted) + sticky top bar with search, theme toggle, unread badge | multi-column: dashboards, detail + map splits, 3-column history board |

`LocationPickerScreen` and `ReminderAlarmScreen` render full-bleed.

---

## Deployment

`dist/` is a static bundle — any static host works (Netlify, Vercel, IIS,
nginx, `dotnet` wwwroot). Because the app uses the HTML5 History API, the
server must **rewrite all unknown paths to `index.html`**, otherwise a refresh
on `/HomeDashboard` 404s.

nginx:

```nginx
location / {
  try_files $uri $uri/ /index.html;
}
```

IIS (`web.config`):

```xml
<rewrite>
  <rules>
    <rule name="SPA" stopProcessing="true">
      <match url=".*" />
      <conditions logicalGrouping="MatchAll">
        <add input="{REQUEST_FILENAME}" matchType="IsFile" negate="true" />
      </conditions>
      <action type="Rewrite" url="/index.html" />
    </rule>
  </rules>
</rewrite>
```

---

## Browser support

Modern evergreen browsers (Chrome/Edge 111+, Firefox 113+, Safari 16.4+).
Uses `ResizeObserver`, `IntersectionObserver`-free layout, CSS nesting-free
Tailwind output, and the Web Notifications + Geolocation APIs behind feature
detection.
