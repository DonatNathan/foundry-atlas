// URL state of the coding style tab, the only view with its own path:
//
//   /coding-style                      first guide
//   /coding-style/workshop?severity=major&q=filter
//   /coding-style/workshop/W-N1        permalink to a rule
//
// The Cloudflare Pages function (functions/_middleware.js) reads the same paths.
// Kept free of the guides' content so it stays out of the main bundle.

export const STYLE_PATH = '/coding-style';
/** Guide id standing for every guide at once. */
export const ALL_GUIDES = 'all';

export interface StyleFilters {
  query: string;
  /** Section id such as "W-N", or "all". */
  category: string;
  severity: string;
  source: string;
}

export interface StyleState {
  guideId: string | null;
  rule: string | null;
  filters: StyleFilters;
}

export const NO_STYLE_FILTERS: StyleFilters = {
  query: '',
  category: 'all',
  severity: 'all',
  source: 'all',
};

/** Reads the state from a location, or null when it isn't a coding style URL. */
export function parseStyleState(pathname: string, search: string): StyleState | null {
  const p = new URLSearchParams(search);
  const m = pathname.match(/^\/coding-style(?:\/([\w-]+))?(?:\/([A-Za-z]+-[A-Za-z]+\d+))?\/?$/);
  // ?view=coding-style&guide=… is the form used before the tab had a path.
  if (!m && p.get('view') !== 'coding-style') return null;
  const rule = m?.[2]?.toUpperCase() ?? null;
  return {
    guideId: m?.[1] ?? p.get('guide'),
    rule,
    // A permalink is about its rule: filters could hide it.
    filters: rule
      ? NO_STYLE_FILTERS
      : {
          query: p.get('q') ?? '',
          category: p.get('category') ?? 'all',
          severity: p.get('severity') ?? 'all',
          source: p.get('source') ?? 'all',
        },
  };
}

/** Path and query for a state. */
export function buildStyleUrl({ guideId, rule, filters }: StyleState): string {
  const path = [STYLE_PATH, ...(guideId ? [guideId] : []), ...(guideId && rule ? [rule] : [])].join('/');
  if (rule) return path;
  const p = new URLSearchParams();
  if (filters.query.trim()) p.set('q', filters.query.trim());
  for (const key of ['category', 'severity', 'source'] as const)
    if (filters[key] !== 'all') p.set(key, filters[key]);
  const qs = p.toString();
  return qs ? `${path}?${qs}` : path;
}
