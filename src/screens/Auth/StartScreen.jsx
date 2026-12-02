import { useEffect } from 'react';

import { useTheme } from '../../context/ThemeContext';
import { Spinner } from '../../components/ui';
import logo from '../../assets/logo.png';

/**
 * Splash screen.
 *
 * Behaviour is preserved exactly: after 5 seconds it replaces itself with the
 * Login screen. A "Skip" affordance is NOT added - that would be a new
 * feature - but the branding is now laid out for a wide viewport instead of a
 * phone-shaped column.
 */
const StartScreen = ({ navigation }) => {
  const { isDark, theme } = useTheme();

  useEffect(() => {
    const timer = setTimeout(() => {
      navigation.replace('Login'); // go to login after splash
    }, 5000);

    return () => clearTimeout(timer);
  }, [navigation]);

  return (
    <div
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6"
      style={{ backgroundColor: theme?.bg || '#F8FAFC' }}
    >
      {/* Ambient brand wash - pure decoration, drawn with CSS so it needs no
          network assets. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 -top-40 h-[420px] w-[420px] rounded-full bg-brand-primary/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 -right-32 h-[460px] w-[460px] rounded-full bg-accent/20 blur-3xl"
      />

      <div className="relative flex flex-col items-center">
        <div className="relative mb-8">
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-[32px] bg-accent/30 animate-pulse-ring"
          />

          <div
            className="relative grid h-32 w-32 place-items-center rounded-[32px] shadow-xl sm:h-36 sm:w-36"
            style={{ backgroundColor: isDark ? '#2C2C2C' : '#FFFFFF' }}
          >
            <img
              src={logo}
              alt="TODO-LIST logo"
              className="h-20 w-20 object-contain sm:h-24 sm:w-24"
            />
          </div>
        </div>

        <h1
          className="text-center text-3xl font-extrabold tracking-tight sm:text-4xl"
          style={{ color: theme?.text || '#0F172A' }}
        >
          TODO-LIST
        </h1>

        <p
          className="mt-2 text-center text-[14px] font-medium sm:text-[15px]"
          style={{ color: isDark ? '#94A3B8' : '#64748B' }}
        >
          Smart Alerts &amp; Task Manager
        </p>
      </div>

      <div className="absolute bottom-16 flex flex-col items-center gap-3 text-accent">
        <Spinner size={22} />
        <p
          className="text-[12px] font-medium"
          style={{ color: isDark ? '#94A3B8' : '#64748B' }}
        >
          Starting up...
        </p>
      </div>
    </div>
  );
};

export default StartScreen;
