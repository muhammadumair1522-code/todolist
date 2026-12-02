import { useState } from 'react';

import Icon from '../../lib/Icon';
import { Alert } from '../../lib/alert';
import AsyncStorage from '../../lib/storage';
import { clearSession } from '../../lib/session';

import { useTheme } from '../../context/ThemeContext';
import { BASE_URL } from '../../config/api';
import { Spinner } from '../../components/ui';
import logo from '../../assets/logo.png';

/**
 * Registration.
 *
 * Validation rules, the request body (including `confirmPassword`, which the
 * API expects) and every alert are ported unchanged. The form is now a
 * responsive two-column grid on >= sm and a single column below that.
 */
const SignUpScreen = ({ navigation }) => {
  const { theme } = useTheme();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [secure, setSecure] = useState(true);
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (
      !firstName.trim() ||
      !lastName.trim() ||
      !email.trim() ||
      !password ||
      !confirmPassword
    ) {
      Alert.alert('Error', 'Please fill all required fields');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(`${BASE_URL}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          phoneNumber: phoneNumber.trim(),
          password,
          confirmPassword,
        }),
      });

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error('Invalid response received from server');
      }

      console.log('Register Response:', data);

      if (response.ok && data?.success) {
        const userData = data?.data;

        if (userData?.token) {
          // Start from a clean slate so the previous account's data is never shown.
          await clearSession();
          await AsyncStorage.setItem('token', userData.token);
        }

        if (userData?.userId !== undefined && userData?.userId !== null) {
          await AsyncStorage.setItem('userId', userData.userId.toString());
        }

        if (userData?.fullName) {
          await AsyncStorage.setItem('userName', userData.fullName);
        }

        Alert.alert('Success', data.message || 'Registration Successful', [
          {
            text: 'Continue',
            onPress: () => {
              if (userData?.token) {
                navigation.replace('MainStack');
              } else {
                navigation.replace('Login');
              }
            },
          },
        ]);
      } else {
        Alert.alert('Register Failed', data?.message || 'Something went wrong');
      }
    } catch (error) {
      console.log('Register Error:', error);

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
    handleRegister();
  };

  const primaryColor = theme?.primary || '#2563EB';

  const labelClass =
    'mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-app-bg-dark">
      <header className="flex h-16 items-center gap-2 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => navigation.goBack()}
          aria-label="Go back"
          className="grid h-10 w-10 place-items-center rounded-full text-slate-600 transition hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/5"
        >
          <Icon name="arrow-back-outline" size={20} />
        </button>

        <img src={logo} alt="" className="h-8 w-8 object-contain" />
        <span className="text-[15px] font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
          TODO-LIST
        </span>
      </header>

      <div className="mx-auto w-full max-w-[640px] px-5 pb-20 sm:px-8">
        <div className="mb-8">
          <h1 className="text-[28px] font-extrabold tracking-tight text-slate-900 dark:text-slate-50 sm:text-[32px]">
            Create Account
          </h1>
          <p className="mt-1.5 text-[14px] muted">
            Sign up to get started with your new account
          </p>
        </div>

        <form
          onSubmit={onSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card dark:border-white/5 dark:bg-app-card-dark sm:p-8"
        >
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {/* First name */}
            <div>
              <label htmlFor="su-first" className={labelClass}>
                First Name *
              </label>
              <div className="relative">
                <Icon
                  name="person-outline"
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="su-first"
                  type="text"
                  autoComplete="given-name"
                  placeholder="John"
                  value={firstName}
                  onChange={event => setFirstName(event.target.value)}
                  className="field-input py-3 pl-10"
                />
              </div>
            </div>

            {/* Last name */}
            <div>
              <label htmlFor="su-last" className={labelClass}>
                Last Name *
              </label>
              <div className="relative">
                <Icon
                  name="person-outline"
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="su-last"
                  type="text"
                  autoComplete="family-name"
                  placeholder="Doe"
                  value={lastName}
                  onChange={event => setLastName(event.target.value)}
                  className="field-input py-3 pl-10"
                />
              </div>
            </div>

            {/* Email */}
            <div className="sm:col-span-2">
              <label htmlFor="su-email" className={labelClass}>
                Email Address *
              </label>
              <div className="relative">
                <Icon
                  name="mail-outline"
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="su-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="name@example.com"
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  className="field-input py-3 pl-10"
                />
              </div>
            </div>

            {/* Phone */}
            <div className="sm:col-span-2">
              <label htmlFor="su-phone" className={labelClass}>
                Phone Number (Optional)
              </label>
              <div className="relative">
                <Icon
                  name="call-outline"
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="su-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+1 234 567 8900"
                  value={phoneNumber}
                  onChange={event => setPhoneNumber(event.target.value)}
                  className="field-input py-3 pl-10"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label htmlFor="su-pass" className={labelClass}>
                Password *
              </label>
              <div className="relative">
                <Icon
                  name="lock-closed-outline"
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="su-pass"
                  type={secure ? 'password' : 'text'}
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  placeholder="Create password"
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  className="field-input py-3 pl-10"
                />
              </div>
            </div>

            {/* Confirm password - the eye toggles BOTH fields, as in the RN app */}
            <div>
              <label htmlFor="su-confirm" className={labelClass}>
                Confirm Password *
              </label>
              <div className="relative">
                <Icon
                  name="lock-closed-outline"
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="su-confirm"
                  type={secure ? 'password' : 'text'}
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={event => setConfirmPassword(event.target.value)}
                  className="field-input py-3 pl-10 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setSecure(!secure)}
                  aria-label={secure ? 'Show passwords' : 'Hide passwords'}
                  className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <Icon
                    name={secure ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                  />
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{ backgroundColor: primaryColor }}
            className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[14px] font-bold uppercase tracking-wide text-white shadow-sm transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? <Spinner size={18} /> : 'Create Account'}
          </button>
        </form>

        <p className="mt-7 text-center text-[13.5px] muted">
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => navigation.navigate('Login')}
            className="font-bold text-accent hover:underline"
          >
            Login
          </button>
        </p>
      </div>
    </div>
  );
};

export default SignUpScreen;
