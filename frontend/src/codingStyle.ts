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

/** Where a rule comes from; "mixed" is a house rule backed by the documentation. */
export type SourceKind = 'official' | 'house' | 'mixed';

export const sourceKindOf = (rule: Rule): SourceKind =>
  !rule.source.includes('House') ? 'official' : rule.source.includes('Official') ? 'mixed' : 'house';

const inlineText = (nodes: Inline[]): string =>
  nodes.map((n) => ('text' in n ? n.text : 'children' in n ? inlineText(n.children) : ' ')).join('');

const blockText = (blocks: Block[]): string =>
  blocks
    .map((b) => {
      switch (b.t) {
        case 'p':
        case 'h':
          return inlineText(b.children);
        case 'pre':
          return b.text;
        case 'list':
          return b.items.map(blockText).join(' ');
        case 'table':
          return [b.header, ...b.rows].flat().map(inlineText).join(' ');
        case 'callout':
        case 'quote':
          return blockText(b.children);
      }
    })
    .join(' ');

/** Rule code -> everything the search looks at, lowercased. */
const searchText = new Map(
  codingStyle.guides.flatMap((g) =>
    g.sections.flatMap((s) =>
      s.rules.map((r) => [
        r.code,
        `${r.code} ${r.title} ${blockText(r.blocks)}`.toLowerCase(),
      ])
    )
  )
);

const RULE_CODE = /^[a-z]+-[a-z]+\d+$/;

/** Every word must appear; a full rule code matches that rule only. */
export function matchesSearch(rule: Rule, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (RULE_CODE.test(q)) return rule.code.toLowerCase() === q;
  const text = searchText.get(rule.code) ?? '';
  return q.split(/\s+/).every((word) => text.includes(word));
}

/** Rule code -> id of the guide it belongs to. */
export const guideOfRule = new Map(
  codingStyle.guides.flatMap((g) => g.sections.flatMap((s) => s.rules.map((r) => [r.code, g.id])))
);
