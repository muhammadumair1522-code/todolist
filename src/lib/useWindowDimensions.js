import { useEffect, useState } from 'react';

/**
 * Dimensions.get('window') / useWindowDimensions() shim.
 * Returns live viewport size and a few breakpoint booleans the shell uses.
 *
 * Breakpoints match tailwind defaults:
 *   mobile  < 768   (md)
 *   tablet  < 1024  (lg)
 */
const read = () => {
  const width = typeof window === 'undefined' ? 1280 : window.innerWidth;
  const height = typeof window === 'undefined' ? 800 : window.innerHeight;

  return {
    width,
    height,
    isMobile: width < 768,
    isTablet: width >= 768 && width < 1024,
    isDesktop: width >= 1024,
  };
};

export default function useWindowDimensions() {
  const [size, setSize] = useState(read);

  useEffect(() => {
    let frame = 0;

    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setSize(read()));
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  return size;
}

/** Dimensions.get('window') - one-shot, non reactive. */
export const Dimensions = {
  get: () => read(),
};
