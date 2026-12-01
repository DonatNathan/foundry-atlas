import { useEffect, useRef, useState } from 'react';
import {
  AnchorButton,
  Button,
  H2,
  H3,
  H5,
  Icon,
  Menu,
  MenuDivider,
  MenuItem,
  Section,
  SectionCard,
  Tag,
  type Intent,
} from '@blueprintjs/core';
import { codingStyle, guideOfRule, type Rule, type Severity } from '../codingStyle';
import { MOBILE_QUERY, useCollapsed } from '../useCollapsed';
import CountTag from './CountTag';
import MarkdownBlocks from './MarkdownBlocks';
import SelectField from './SelectField';

interface CodingStyleViewProps {
  /** Guide to show; falls back to the first one. */
  guideId: string | null;
  onGuideChange: (id: string) => void;
}

const SEVERITIES: Record<Severity, { label: string; intent: Intent }> = {
  major: { label: 'Major', intent: 'danger' },
  minor: { label: 'Minor', intent: 'warning' },
  info: { label: 'Info', intent: 'primary' },
};

const GUIDE_OPTIONS = codingStyle.guides.map((g) => ({ value: g.id, label: g.name }));

function RuleCard({ rule, onRule }: { rule: Rule; onRule: (code: string) => void }) {
  const severity = SEVERITIES[rule.severity];
  return (
    // Section does not pass `id` to the DOM, hence the wrapper.
    <div id={rule.code} className="rule-card">
      <Section
        title={
          <>
            <span className="rule-code">{rule.code}</span> {rule.title}
          </>
        }
        rightElement={
          <AnchorButton
            variant="minimal"
            icon="share"
            href={rule.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="View source on GitHub"
            aria-label={`View ${rule.code} on GitHub`}
          />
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
          </div>
          <MarkdownBlocks blocks={rule.blocks} onRule={onRule} />
        </SectionCard>
      </Section>
    </div>
  );
}

export default function CodingStyleView({ guideId, onGuideChange }: CodingStyleViewProps) {
  const guide = codingStyle.guides.find((g) => g.id === guideId) ?? codingStyle.guides[0];
  const [collapsed, setCollapsed] = useCollapsed(MOBILE_QUERY);
  const contentRef = useRef<HTMLDivElement>(null);
  // Rule or section to bring into view once its guide is rendered.
  const [target, setTarget] = useState<{ id: string } | null>(null);

  useEffect(() => {
    if (!target) return;
    const el = document.getElementById(target.id);
    el?.scrollIntoView({ block: 'start' });
  }, [target]);

  const goTo = (id: string) => {
    if (window.matchMedia(MOBILE_QUERY).matches) setCollapsed(true);
    setTarget({ id });
  };

  const goToRule = (code: string) => {
    const owner = guideOfRule.get(code);
    if (owner && owner !== guide.id) onGuideChange(owner);
    goTo(code);
  };

  const changeGuide = (id: string) => {
    onGuideChange(id);
    contentRef.current?.scrollTo({ top: 0 });
  };

  const ruleCount = guide.sections.reduce((n, s) => n + s.rules.length, 0);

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
              <SelectField
                label="Guide"
                value={guide.id}
                options={GUIDE_OPTIONS}
                onChange={changeGuide}
              />
              <Menu className="style-menu">
                {guide.sections.map((s) => [
                  <MenuDivider key={s.id} title={s.title} />,
                  ...s.rules.map((r) => (
                    <MenuItem
                      key={r.code}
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
                      onClick={() => goTo(r.code)}
                    />
                  )),
                ])}
              </Menu>
            </div>
          </>
        )}
      </aside>

      <div className="style-content" ref={contentRef}>
        <article className="style-article">
          <header className="style-head">
            <H2>{guide.title}</H2>
            <div className="tag-row">
              <CountTag noun="rule" total={ruleCount} />
              <Tag minimal>{guide.prefix}-</Tag>
              <a href={guide.githubUrl} target="_blank" rel="noopener noreferrer">
                <Tag minimal interactive icon="git-commit" endIcon="share">
                  {codingStyle.commit.slice(0, 7)}
                </Tag>
              </a>
            </div>
          </header>
          <div className="style-text">
            <MarkdownBlocks blocks={guide.intro} onRule={goToRule} />
          </div>

          {guide.sections.map((s) => (
            <section key={s.id} className="style-section">
              <H3>{s.title}</H3>
              <div className="style-text">
                <MarkdownBlocks blocks={s.blocks} onRule={goToRule} />
              </div>
              {s.rules.map((r) => (
                <RuleCard key={r.code} rule={r} onRule={goToRule} />
              ))}
            </section>
          ))}

          {guide.references.length > 0 && (
            <section className="style-section">
              <H3>Sources</H3>
              <div className="style-text">
                <MarkdownBlocks blocks={guide.references} onRule={goToRule} />
              </div>
            </section>
          )}
        </article>
      </div>
    </>
  );
}
