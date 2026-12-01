import { useEffect, useState } from 'react';

// These match the breakpoints in index.css.
/** Phones: the filter panel covers the map. */
export const MOBILE_QUERY = '(max-width: 640px)';
/** Phones and tablets: no room for the application panel beside the content. */
export const NARROW_QUERY = '(max-width: 1100px)';

/**
 * Collapse state of a side panel: open by default, collapsed while `query` matches.
 * It returns to that default whenever the viewport crosses the breakpoint.
 * `startOpen` forces the initial state open.
 */
export function useCollapsed(query: string, startOpen = false) {
  const [collapsed, setCollapsed] = useState(
    () => !startOpen && window.matchMedia(query).matches
  );

  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = (e: MediaQueryListEvent) => setCollapsed(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);

  return [collapsed, setCollapsed] as const;
}
