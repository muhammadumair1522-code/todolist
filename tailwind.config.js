/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // ---- Brand palette carried over verbatim from src/constants/colors.js ----
        brand: {
          primary: '#67C7E8',
          secondary: '#8ADCF0',
          background: '#C9D7E8',
          tabBar: '#3C4048',
        },
        // ---- Accent used across the RN screens (Tailwind sky-500 family) ----
        accent: {
          DEFAULT: '#0EA5E9',
          light: '#38BDF8',
          dark: '#0284C7',
        },
        // ---- ThemeContext tokens, light / dark ----
        app: {
          'bg-light': '#B7C9DB',
          'bg-dark': '#1E1E1E',
          'card-light': '#EDEDED',
          'card-dark': '#2C2C2C',
          'nav-light': '#3A3F45',
          'nav-dark': '#121212',
          'header-light': '#FFFFFF',
          'header-dark': '#333333',
          'filter-light': '#6EC1D6',
          'filter-dark': '#444444',
        },
        danger: '#EF4444',
        success: '#10B981',
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      maxWidth: {
        content: '1440px',
      },
      boxShadow: {
        card: '0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)',
        'card-hover': '0 10px 24px rgba(0,0,0,0.10), 0 4px 8px rgba(0,0,0,0.06)',
        fab: '0 8px 20px rgba(14,165,233,0.40)',
      },
      keyframes: {
        'fade-in': { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.96) translateY(6px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'slide-up': {
          '0%': { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
        pulseRing: {
          '0%': { transform: 'scale(0.9)', opacity: '0.7' },
          '70%': { transform: 'scale(1.6)', opacity: '0' },
          '100%': { transform: 'scale(1.6)', opacity: '0' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.18s ease-out',
        'scale-in': 'scale-in 0.18s cubic-bezier(0.16,1,0.3,1)',
        'slide-up': 'slide-up 0.24s cubic-bezier(0.16,1,0.3,1)',
        'pulse-ring': 'pulseRing 1.8s cubic-bezier(0.24,0,0.38,1) infinite',
      },
    },
  },
  plugins: [],
};
