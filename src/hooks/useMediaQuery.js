import { useEffect, useState } from 'react';

const read = (query) => typeof window !== 'undefined' && !!window.matchMedia?.(query)?.matches;

// true while the screen matches a CSS media query, e.g. '(min-width: 640px)'.
// For things that must exist ONCE — hiding one of two copies with CSS still
// runs both (a chat panel mounted twice joined its chat twice).
export default function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => read(query));

  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const onChange = () => setMatches(!!mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [query]);

  return matches;
}

// Tailwind's `sm` breakpoint — the same line the `sm:` classes switch on
export const DESKTOP_QUERY = '(min-width: 640px)';
