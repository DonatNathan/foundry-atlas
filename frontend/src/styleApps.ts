// Connects the coding style guides to the applications of the catalog. Reads only
// the light index, so the guides themselves stay out of the main bundle.
import rawIndex from './data/coding-style-index.json';
import type { Severity } from './codingStyle';

export interface GuideSummary {
  id: string;
  title: string;
  rules: { code: string; title: string; severity: Severity }[];
}

/**
 * Guide id -> application ids. Guides without an entry simply get no links, and
 * entries for guides still in draft take effect once those are imported.
 * Security has none: it spans the whole platform.
 */
const APPS_OF_GUIDE: Record<string, string[]> = {
  workshop: ['workshop'],
  projects: ['projects'],
  'pipeline-builder': ['pipeline-builder'],
  ontology: ['ontology-manager'],
  branching: ['global-branching', 'code-repositories'],
};

const index = rawIndex as GuideSummary[];

export const appsOfGuide = (guideId: string): string[] => APPS_OF_GUIDE[guideId] ?? [];

export const guidesOfApp = (appId: string): GuideSummary[] =>
  index.filter((g) => appsOfGuide(g.id).includes(appId));
