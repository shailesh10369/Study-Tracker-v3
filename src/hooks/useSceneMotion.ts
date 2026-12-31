import { useEffect, useState } from 'react';
import { useMediaQuery } from './useMediaQuery';

const enabled = () => !['Off', 'Reduced'].includes(document.documentElement.dataset.motion ?? '');
export function useSceneMotion() {
  const systemReduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [allowed, setAllowed] = useState(enabled);
  useEffect(() => {
    const sync = () => setAllowed(enabled());
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    sync();
    return () => observer.disconnect();
  }, []);
  return allowed && !systemReduced;
}

// Full-screen shaders and mouse tracking add work even when a phone is idle.
// Keep tap, navigation and timer motion independent of the background budget.
export function useLightEffects() {
  return useMediaQuery('(pointer: coarse), (hover: none), (max-width: 767px)');
}
