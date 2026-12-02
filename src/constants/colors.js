export const COLORS = {
  primary: '#67C7E8',
  secondary: '#8ADCF0',
  background: '#C9D7E8',
  white: '#FFFFFF',
  black: '#000000',
  textPrimary: '#111827',
  textSecondary: '#6B7280',
  border: '#D1D5DB',
  danger: '#EF4444',
  tabBar: '#3C4048',
};

// The RN LoginScreen did `import colors from '../../constants/colors'` even
// though this module only had a named export, so `colors` was undefined and
// every `colors?.primary` fell through to its hardcoded fallback. A default
// export is added here so the same import resolves to the real palette on the
// web, without changing any call site.
export default COLORS;
