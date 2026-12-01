// The coding style guides, imported from their markdown repository by
// scripts/sync-coding-style.mjs (which validates the shapes below).
import raw from './data/coding-style.json';

export type Inline =
  | { t: 'text' | 'code'; text: string }
  | { t: 'strong' | 'em' | 'del'; children: Inline[] }
  | { t: 'link'; href: string; children: Inline[] }
  /** A link to another rule of these guides. */
  | { t: 'rule'; code: string; children: Inline[] }
  | { t: 'br' };

export type CalloutKind = 'note' | 'tip' | 'important' | 'warning' | 'caution';

export type Block =
  | { t: 'p' | 'h'; children: Inline[] }
  | { t: 'pre'; text: string }
  | { t: 'list'; ordered: boolean; start: number; items: Block[][] }
  | { t: 'table'; header: Inline[][]; rows: Inline[][][] }
  | { t: 'callout'; kind: CalloutKind; children: Block[] }
  | { t: 'quote'; children: Block[] };

export type Severity = 'major' | 'minor' | 'info';

export interface Rule {
  code: string;
  title: string;
  severity: Severity;
  /** e.g. "Official" or "House, supported by Official". */
  source: string;
  sourceUrl: string | null;
  githubUrl: string;
  blocks: Block[];
}

export interface RuleSection {
  id: string;
  title: string;
  blocks: Block[];
  rules: Rule[];
}

export interface Guide {
  id: string;
  name: string;
  title: string;
  prefix: string;
  githubUrl: string;
  intro: Block[];
  sections: RuleSection[];
  references: Block[];
}

export interface CodingStyle {
  repo: string;
  commit: string;
  guides: Guide[];
}

export const codingStyle = raw as unknown as CodingStyle;

/** Rule code -> id of the guide it belongs to. */
export const guideOfRule = new Map(
  codingStyle.guides.flatMap((g) => g.sections.flatMap((s) => s.rules.map((r) => [r.code, g.id])))
);
