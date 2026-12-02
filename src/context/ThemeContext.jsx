import { createContext, useState, useEffect, useContext } from 'react';
import AsyncStorage from '../lib/storage';

const ThemeContext = createContext();

export const ThemeProvider = ({ children }) => {
  const [isDark, setIsDark] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    loadTheme();
  }, []);

  const loadTheme = async () => {
    try {
      const storedTheme = await AsyncStorage.getItem('appTheme');
      if (storedTheme !== null) {
        setIsDark(storedTheme === 'dark');
      } else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
        // Web addition: with no saved choice, follow the OS preference.
        // The RN app always started light because a phone-level signal was
        // not read; honouring it here is the expected web behaviour and does
        // not change anything once the user has toggled the switch once.
        setIsDark(true);
      }
    } catch (error) {
      console.log('Error loading theme:', error);
    } finally {
      setReady(true);
    }
  };

  const toggleTheme = async value => {
    try {
      setIsDark(value);
      await AsyncStorage.setItem('appTheme', value ? 'dark' : 'light');
    } catch (error) {
      console.log('Error saving theme:', error);
    }
  };

  // Drive Tailwind's class-based dark mode from the same single source of
  // truth, so `dark:` variants and the `theme` object below never disagree.
  useEffect(() => {
    const root = document.documentElement;

    root.classList.toggle('dark', isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
  }, [isDark]);

  // Identical token names and values to the RN ThemeContext, so every
  // `theme.bg` / `theme.card` / `theme.headerBox` reference ports unchanged.
  const theme = {
    bg: isDark ? '#1E1E1E' : '#B7C9DB',
    text: isDark ? '#FFFFFF' : '#000000',
    card: isDark ? '#2C2C2C' : '#EDEDED',
    bottomNav: isDark ? '#121212' : '#3A3F45',
    activeTab: isDark ? '#333333' : '#FFFFFF',
    primaryBtn: isDark ? '#4A4A4A' : '#000000',
    headerBox: isDark ? '#333333' : '#FFFFFF',
    filterBg: isDark ? '#444444' : '#6EC1D6',
  };

  return (
    <ThemeContext.Provider value={{ isDark, toggleTheme, theme, ready }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);

export default ThemeContext;
