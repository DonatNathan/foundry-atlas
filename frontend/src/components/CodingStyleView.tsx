import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnchorButton,
  Button,
  Callout,
  H2,
  H3,
  H5,
  Icon,
  InputGroup,
  Menu,
  MenuDivider,
  MenuItem,
  NonIdealState,
  NonIdealStateIconSize,
  Section,
  SectionCard,
  Tag,
  Tooltip,
} from '@blueprintjs/core';
import {
  codingStyle,
  guideOfRule,
  matchesSearch,
  sourceKindOf,
  type Rule,
  type SourceKind,
} from '../codingStyle';
import {
  ALL_GUIDES,
  buildStyleUrl,
  NO_STYLE_FILTERS,
  type StyleFilters,
  type StyleState,
} from '../styleState';
import { useData } from '../DataContext';
import { SEVERITIES } from '../severity';
import { appsOfGuide } from '../styleApps';
import { MOBILE_QUERY, useCollapsed } from '../useCollapsed';
import CountTag from './CountTag';
import MarkdownBlocks from './MarkdownBlocks';
import SelectField from './SelectField';

interface CodingStyleViewProps {
  state: StyleState;
  onChange: (state: StyleState) => void;
  /** Show an application on the map. */
  onOpenApp: (id: string) => void;
}

const SOURCES: Record<SourceKind, string> = {
  official: 'Official',
  house: 'House',
  mixed: 'House + Official',
};

const GUIDE_OPTIONS = [
  ...codingStyle.guides.map((g) => ({ value: g.id, label: g.name })),
  { value: ALL_GUIDES, label: 'All guides' },
];
const SEVERITY_OPTIONS = [
  { value: 'all', label: 'All severities' },
  ...Object.entries(SEVERITIES).map(([value, { label }]) => ({ value, label })),
];
const SOURCE_OPTIONS = [
  { value: 'all', label: 'All sources' },
  ...Object.entries(SOURCES).map(([value, label]) => ({ value, label })),
];

/** A filter value from the URL, ignored unless it is one of the options. */
const known = (value: string, options: { value: string }[]) =>
  options.some((o) => o.value === value) ? value : 'all';

function CopyRuleLink({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const path = buildStyleUrl({
      guideId: guideOfRule.get(code) ?? null,
      rule: code,
      filters: NO_STYLE_FILTERS,
    });
    const url = window.location.origin + path;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard API can be unavailable (insecure origin / permissions).
      window.prompt('Copy this link:', url);
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <Tooltip content={copied ? 'Link copied!' : 'Copy link to this rule'} placement="top">
      <Button
        variant="minimal"
        icon={copied ? 'tick' : 'link'}
        intent={copied ? 'success' : 'none'}
        aria-label={`Copy link to ${code}`}
        onClick={copy}
      />
    </Tooltip>
  );
}

/** The applications a guide is about, as tags leading to the map. */
function AppTags({ guideId, onOpenApp }: { guideId: string; onOpenApp: (id: string) => void }) {
  const { appById, colorOf } = useData();
  return appsOfGuide(guideId).flatMap((id) => {
    const app = appById.get(id);
    if (!app) return [];
    return (
      <Tag
        key={id}
        minimal
        interactive
        icon={<span className="dot" style={{ background: colorOf(app) }} />}
        title={`Show ${app.name} on the map`}
        onClick={() => onOpenApp(id)}
      >
        {app.name}
      </Tag>
    );
  });
}

interface RuleCardProps {
  rule: Rule;
  /** The rule the permalink points to. */
  current: boolean;
  onRule: (code: string) => void;
  onOpenApp: (id: string) => void;
}

function RuleCard({ rule, current, onRule, onOpenApp }: RuleCardProps) {
  const severity = SEVERITIES[rule.severity];
  return (
    // Section does not pass `id` to the DOM, hence the wrapper.
    <div id={rule.code} className={`rule-card${current ? ' current' : ''}`}>
      <Section
        title={
          <>
            <span className="rule-code">{rule.code}</span> {rule.title}
          </>
        }
        rightElement={
          <>
            <CopyRuleLink code={rule.code} />
            <AnchorButton
              variant="minimal"
              icon="share"
              href={rule.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="View source on GitHub"
              aria-label={`View ${rule.code} on GitHub`}
            />
          </>
        }
      >
        <SectionCard className="style-text">
          <div className="tag-row rule-tags">
            <Tag minimal intent={severity.intent}>
              {severity.label}
            </Tag>
            {rule.sourceUrl ? (
              <a href={rule.sourceUrl} target="_blank" rel="noopener noreferrer">
                <Tag minimal interactive endIcon="share" multiline>
                  {rule.source}
                </Tag>
              </a>
            ) : (
              <Tag minimal>{rule.source}</Tag>
            )}
            <AppTags guideId={guideOfRule.get(rule.code) ?? ''} onOpenApp={onOpenApp} />
          </div>
          <MarkdownBlocks blocks={rule.blocks} onRule={onRule} />
        </SectionCard>
      </Section>
    </div>
  );
}

export default function CodingStyleView({ state, onChange, onOpenApp }: CodingStyleViewProps) {
  const { filters, rule: currentRule } = state;
  // The rule wins over the guide, so a permalink survives a guide being renamed.
  const ruleGuide = currentRule ? guideOfRule.get(currentRule) : undefined;
  const showAll = state.guideId === ALL_GUIDES && !currentRule;
  const guide =
    codingStyle.guides.find((g) => g.id === (ruleGuide ?? state.guideId)) ?? codingStyle.guides[0];
  const guides = useMemo(() => (showAll ? codingStyle.guides : [guide]), [showAll, guide]);
  const guideValue = showAll ? ALL_GUIDES : guide.id;

  const [collapsed, setCollapsed] = useCollapsed(MOBILE_QUERY);
  const contentRef = useRef<HTMLDivElement>(null);
  // Rule to bring into view once its guide is rendered (an object, so that asking
  // for the same rule again scrolls again).
  const [target, setTarget] = useState(currentRule ? { id: currentRule } : null);

  useEffect(() => {
    if (target) document.getElementById(target.id)?.scrollIntoView({ block: 'start' });
  }, [target]);

  const categoryOptions = [
    { value: 'all', label: 'All categories' },
    ...guides.flatMap((g) =>
      g.sections.map((s) => ({ value: s.id, label: showAll ? `${s.id} · ${s.title}` : s.title }))
    ),
  ];
  const category = known(filters.category, categoryOptions);
  const severity = known(filters.severity, SEVERITY_OPTIONS);
  const source = known(filters.source, SOURCE_OPTIONS);
  const query = filters.query;
  const isFiltered =
    query.trim() !== '' || category !== 'all' || severity !== 'all' || source !== 'all';

  const matches = (r: Rule) =>
    (severity === 'all' || r.severity === severity) &&
    (source === 'all' || sourceKindOf(r) === source) &&
    (query.trim() === '' || matchesSearch(r, query));

  const visible = guides.map((g) => ({
    guide: g,
    sections: g.sections
      .map((s) => ({
        ...s,
        rules: category === 'all' || s.id === category ? s.rules.filter(matches) : [],
      }))
      .filter((s) => s.rules.length > 0),
  }));
  const countRules = (sections: { rules: Rule[] }[]) =>
    sections.reduce((n, s) => n + s.rules.length, 0);
  const total = guides.reduce((n, g) => n + countRules(g.sections), 0);
  const shown = visible.reduce((n, v) => n + countRules(v.sections), 0);
  const elsewhere = showAll
    ? 0
    : codingStyle.guides
        .filter((g) => g !== guide)
        .reduce((n, g) => n + g.sections.reduce((m, s) => m + s.rules.filter(matches).length, 0), 0);

  const scrollTop = () => contentRef.current?.scrollTo({ top: 0 });

  // Filtering leaves the permalink: the URL describes the list again.
  const setFilters = (patch: Partial<StyleFilters>) => {
    onChange({ guideId: guideValue, rule: null, filters: { ...filters, ...patch } });
    scrollTop();
  };

  const changeGuide = (guideId: string) => {
    // Categories belong to a guide; the other filters carry over.
    onChange({ guideId, rule: null, filters: { ...filters, category: 'all' } });
    scrollTop();
  };

  const clearFilters = () => setFilters(NO_STYLE_FILTERS);

  const goToRule = (code: string) => {
    const owner = guideOfRule.get(code) ?? guide.id;
    const isVisible = visible.some((v) =>
      v.sections.some((s) => s.rules.some((r) => r.code === code))
    );
    if (window.matchMedia(MOBILE_QUERY).matches) setCollapsed(true);
    // Never land on a rule that the current filters hide.
    onChange({ guideId: owner, rule: code, filters: isVisible ? filters : NO_STYLE_FILTERS });
    setTarget({ id: code });
  };

  return (
    <>
      <aside className={`sidebar style-nav ${collapsed ? 'collapsed' : ''}`}>
        {collapsed ? (
          <Button
            variant="minimal"
            className="sidebar-rail"
            icon="properties"
            title="Rules"
            aria-label="Expand rules"
            aria-expanded={false}
            onClick={() => setCollapsed(false)}
          />
        ) : (
          <>
            <div className="sidebar-header">
              <Icon icon="properties" />
              <H5 className="sidebar-title">Rules</H5>
              <Button
                variant="minimal"
                icon="chevron-left"
                aria-label="Collapse rules"
                aria-expanded
                onClick={() => setCollapsed(true)}
              />
            </div>
            <div className="sidebar-body">
              <div className="style-filters">
                <InputGroup
                  leftIcon="search"
                  placeholder="Search rules…"
                  aria-label="Search rules"
                  value={query}
                  onChange={(e) => setFilters({ query: e.target.value })}
                  rightElement={
                    query ? (
                      <Button
                        variant="minimal"
                        icon="cross"
                        aria-label="Clear search"
                        onClick={() => setFilters({ query: '' })}
                      />
                    ) : undefined
                  }
                  round
                />
                <SelectField
                  label="Guide"
                  value={guideValue}
                  options={GUIDE_OPTIONS}
                  onChange={changeGuide}
                />
                <SelectField
                  label="Category"
                  value={category}
                  options={categoryOptions}
                  onChange={(v) => setFilters({ category: v })}
                />
                <div className="style-filter-row">
                  <SelectField
                    label="Severity"
                    value={severity}
                    options={SEVERITY_OPTIONS}
                    onChange={(v) => setFilters({ severity: v })}
                  />
                  <SelectField
                    label="Source"
                    value={source}
                    options={SOURCE_OPTIONS}
                    onChange={(v) => setFilters({ source: v })}
                  />
                </div>
                <div className="style-filter-status" aria-live="polite">
                  <CountTag noun="rule" filtered={shown} total={total} />
                  {isFiltered && (
                    <Button size="small" variant="minimal" text="Clear" onClick={clearFilters} />
                  )}
                </div>
                {isFiltered && elsewhere > 0 && (
                  <Button
                    size="small"
                    variant="outlined"
                    fill
                    text={`${elsewhere} more in other guides`}
                    onClick={() => changeGuide(ALL_GUIDES)}
                  />
                )}
              </div>
              <Menu className="style-menu">
                {visible.flatMap((v) =>
                  v.sections.map((s) => [
                    <MenuDivider key={s.id} title={showAll ? `${s.id} · ${s.title}` : s.title} />,
                    ...s.rules.map((r) => (
                      <MenuItem
                        key={r.code}
                        active={r.code === currentRule}
                        icon={
                          <span
                            className={`severity-dot ${r.severity}`}
                            role="img"
                            aria-label={SEVERITIES[r.severity].label}
                            title={SEVERITIES[r.severity].label}
                          />
                        }
                        text={r.title}
                        label={r.code}
                        multiline
                        onClick={() => goToRule(r.code)}
                      />
                    )),
                  ])
                )}
              </Menu>
            </div>
          </>
        )}
      </aside>

      <div className="style-content" ref={contentRef}>
        {shown === 0 ? (
          <NonIdealState
            icon="search"
            iconSize={NonIdealStateIconSize.SMALL}
            title="No matching rules"
            description="No rule matches this search and these filters."
            action={<Button icon="filter-remove" text="Clear filters" onClick={clearFilters} />}
          />
        ) : (
          <article className="style-article">
            {currentRule && !ruleGuide && (
              <Callout
                className="style-missing"
                intent="warning"
                title={`Rule ${currentRule} was not found`}
              >
                It may have been removed: rule codes are never reused.
              </Callout>
            )}
            {visible
              .filter((v) => v.sections.length > 0)
              .map(({ guide: g, sections }) => (
                <div key={g.id} className="style-guide">
                  <header className="style-head">
                    <H2>{g.title}</H2>
                    <div className="tag-row">
                      <CountTag
                        noun="rule"
                        filtered={countRules(sections)}
                        total={countRules(g.sections)}
                      />
                      <Tag minimal>{g.prefix}-</Tag>
                      <AppTags guideId={g.id} onOpenApp={onOpenApp} />
                      <a href={g.githubUrl} target="_blank" rel="noopener noreferrer">
                        <Tag minimal interactive icon="git-commit" endIcon="share">
                          {codingStyle.commit.slice(0, 7)}
                        </Tag>
                      </a>
                    </div>
                  </header>
                  {/* While filtering, only the matching rules matter. */}
                  {!isFiltered && (
                    <div className="style-text">
                      <MarkdownBlocks blocks={g.intro} onRule={goToRule} />
                    </div>
                  )}

                  {sections.map((s) => (
                    <section key={s.id} className="style-section">
                      <H3>{s.title}</H3>
                      {!isFiltered && (
                        <div className="style-text">
                          <MarkdownBlocks blocks={s.blocks} onRule={goToRule} />
                        </div>
                      )}
                      {s.rules.map((r) => (
                        <RuleCard
                          key={r.code}
                          rule={r}
                          current={r.code === currentRule}
                          onRule={goToRule}
                          onOpenApp={onOpenApp}
                        />
                      ))}
                    </section>
                  ))}

                  {!isFiltered && g.references.length > 0 && (
                    <section className="style-section">
                      <H3>Sources</H3>
                      <div className="style-text">
                        <MarkdownBlocks blocks={g.references} onRule={goToRule} />
                      </div>
                    </section>
                  )}
                </div>
              ))}
          </article>
        )}
      </div>
    </>
  );
}
