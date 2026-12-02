/**
 * Platform / Dimensions shims.
 *
 * The RN screens branch on `Platform.OS === 'ios'` in a handful of places
 * (mostly StatusBar translucency and DateTimePicker display mode). On the web
 * there is one platform, so OS is 'web' and every such branch resolves to the
 * Android/default arm - which is what we want.
 */
export const Platform = {
  OS: 'web',
  Version: 0,
  select: spec =>
    spec && (spec.web ?? spec.default ?? spec.android ?? spec.ios),
};

/** Is the visitor on a coarse-pointer (touch) device? */
export const isTouchDevice = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(pointer: coarse)').matches === true;
