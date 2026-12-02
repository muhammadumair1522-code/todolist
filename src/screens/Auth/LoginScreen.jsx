import { useState } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';
import { clearSession } from '../../lib/session';

import colors from '../../constants/colors';
import { BASE_URL } from '../../config/api';
import { useTheme } from '../../context/ThemeContext';
import { Spinner } from '../../components/ui';
import logo from '../../assets/logo.png';

/**
 * Sign-in.
 *
 * The request, the response handling, the AsyncStorage writes (token, userId,
 * userName) and the success/failure alerts are ported verbatim. Only the
 * presentation changed: on >= lg the page is a two-column split with a brand
 * panel, and on small screens it collapses to the original single column.
 */
const LoginScreen = ({ navigation }) => {
  const { theme, isDark } = useTheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [secure, setSecure] = useState(true);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Error', 'Please enter email and password');
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          email: email.trim(),
          password: password,
        }),
      });

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error('Invalid response received from server');
      }

      console.log('Login Response:', data);

      if (response.ok && data?.success) {
        const userData = data.data;

        if (!userData?.token) {
          Alert.alert('Login Failed', 'Authentication token was not received.');
          return;
        }

        // Start from a clean slate so the previous account's data is never shown.
        await clearSession();
        await AsyncStorage.setItem('token', userData.token);

        if (userData.userId !== undefined && userData.userId !== null) {
          await AsyncStorage.setItem('userId', userData.userId.toString());
        }

        if (userData.fullName) {
          await AsyncStorage.setItem('userName', userData.fullName);
        }

        Alert.alert('Success', 'Login Successful', [
          {
            text: 'OK',
            onPress: () => navigation.replace('MainStack'),
          },
        ]);
      } else {
        Alert.alert(
          'Login Failed',
          data?.message || 'Invalid email or password',
        );
      }
    } catch (error) {
      console.log('Login Error:', error);

      // fetch() rejects with a TypeError when the host is unreachable or the
      // request is blocked by CORS - the browser equivalent of RN's
      // "Network request failed".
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

  const onSubmit = event => {
    event.preventDefault();
    handleLogin();
  };

  const primaryColor = theme?.primary || colors?.primary || '#2563EB';

  return (
    <div className="flex min-h-screen bg-white dark:bg-app-bg-dark">
      {/* ---------- Brand panel (lg and up) ---------- */}
      <aside className="relative hidden w-[46%] shrink-0 overflow-hidden bg-gradient-to-br from-accent via-brand-primary to-accent-dark lg:block xl:w-[52%]">
        <div
          aria-hidden="true"
          className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-32 -right-16 h-[28rem] w-[28rem] rounded-full bg-white/10 blur-2xl"
        />

        <div className="relative flex h-full flex-col justify-between p-12 xl:p-16">
          <div className="flex items-center gap-3">
            <img
              src={logo}
              alt=""
              className="h-12 w-12 rounded-2xl bg-white/90 p-1.5 object-contain"
            />
            <span className="text-lg font-extrabold tracking-tight text-white">
              TODO-LIST
            </span>
          </div>

          <div className="max-w-md">
            <h2 className="text-4xl font-extrabold leading-tight tracking-tight text-white xl:text-[2.75rem]">
              Never miss what matters.
            </h2>

            <p className="mt-4 text-[15px] leading-relaxed text-white/85">
              Time, place and people - your tasks follow all three. Get
              reminded 30 minutes before, or the moment you walk into the
              right building.
            </p>

            <ul className="mt-8 space-y-3.5">
              {[
                { icon: 'alarm-outline', text: 'Time-based reminders with snooze' },
                { icon: 'location-outline', text: 'Geofenced location alerts' },
                { icon: 'people-outline', text: 'Shared group task boards' },
                { icon: 'swap-horizontal-outline', text: 'Forward and pick up tasks' },
              ].map(feature => (
                <li key={feature.icon} className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/20 text-white">
                    <Icon name={feature.icon} size={18} />
                  </span>
                  <span className="text-[14px] font-medium text-white/90">
                    {feature.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-[12px] text-white/60">
            Final Year Project &middot; Smart Alerts &amp; Task Manager
          </p>
        </div>
      </aside>

      {/* ---------- Form column ---------- */}
      <div className="flex min-h-screen flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center px-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigation.goBack()}
            aria-label="Go back"
            className="grid h-10 w-10 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
          >
            <Icon name="arrow-back" size={22} />
          </button>

          <img
            src={logo}
            alt=""
            className="ml-2 h-8 w-8 object-contain lg:hidden"
          />
        </header>

        <div className="flex flex-1 items-center justify-center px-5 pb-16 sm:px-8">
          <div className="w-full max-w-[400px]">
            <h1 className="text-[28px] font-extrabold tracking-tight text-slate-900 dark:text-slate-50 sm:text-[32px]">
              Welcome Back
            </h1>
            <p className="mt-1.5 text-[14px] muted">
              Sign in to continue to your account
            </p>

            <form onSubmit={onSubmit} className="mt-8 space-y-5">
              {/* Email */}
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Email Address
                </label>

                <div className="relative">
                  <Icon
                    name="mail-outline"
                    size={20}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="login-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="name@example.com"
                    value={email}
                    onChange={event => setEmail(event.target.value)}
                    className="field-input py-3 pl-11"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label
                  htmlFor="login-password"
                  className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Password
                </label>

                <div className="relative">
                  <Icon
                    name="lock-closed-outline"
                    size={20}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="login-password"
                    type={secure ? 'password' : 'text'}
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    placeholder="Enter your password"
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                    className="field-input py-3 pl-11 pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setSecure(!secure)}
                    aria-label={secure ? 'Show password' : 'Hide password'}
                    className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 dark:hover:bg-white/10"
                  >
                    <Icon
                      name={secure ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                    />
                  </button>
                </div>
              </div>

              {/* Forgot password - kept as a no-op, exactly as in the RN app. */}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {}}
                  className="text-[13px] font-semibold text-accent hover:underline"
                >
                  Forgot Password?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{ backgroundColor: primaryColor }}
                className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[14px] font-bold uppercase tracking-wide text-white shadow-sm transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? <Spinner size={18} /> : 'Log In'}
              </button>
            </form>

            <p className="mt-8 text-center text-[13.5px] muted">
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => navigation.navigate('Register')}
                className="font-bold text-accent hover:underline"
              >
                Register now
              </button>
            </p>

            {/* The API host is easy to get wrong on a LAN - surface it. */}
            <p className="mt-10 text-center text-[11px] text-slate-400">
              API: <code className="font-mono">{BASE_URL}</code>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginScreen;
