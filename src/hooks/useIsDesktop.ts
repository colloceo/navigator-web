import { useEffect, useState } from 'react';

const QUERY = '(min-width: 1024px)';

/** True at Tailwind's lg breakpoint and up; follows window resizes. */
export function useIsDesktop() {
  const [match, setMatch] = useState(() => window.matchMedia(QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const onChange = () => setMatch(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return match;
}
