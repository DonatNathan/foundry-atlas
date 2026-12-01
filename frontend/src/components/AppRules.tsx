import { Button, Tag } from '@blueprintjs/core';
import { SEVERITIES } from '../severity';
import { guidesOfApp } from '../styleApps';
import { NO_STYLE_FILTERS, type StyleState } from '../styleState';
import type { Severity } from '../codingStyle';
import CountTag from './CountTag';

interface AppRulesProps {
  appId: string;
  onOpen: (state: StyleState) => void;
}

/** The coding style of an application: its blocking rules, and a way to the rest. */
export default function AppRules({ appId, onOpen }: AppRulesProps) {
  return guidesOfApp(appId).map((g) => {
    const open = (rule: string | null, severity = 'all') =>
      onOpen({ guideId: g.id, rule, filters: { ...NO_STYLE_FILTERS, severity } });
    const bySeverity = (s: Severity) => g.rules.filter((r) => r.severity === s);
    const major = bySeverity('major');

    return (
      <section key={g.id} className="app-rules">
        <div className="app-rules-title">
          <h4>Coding style</h4>
          <CountTag noun="rule" total={g.rules.length} />
        </div>
        <div className="tag-row">
          {(Object.keys(SEVERITIES) as Severity[]).map((s) => (
            <Tag
              key={s}
              minimal
              interactive
              intent={SEVERITIES[s].intent}
              title={`Show the ${SEVERITIES[s].label} rules`}
              onClick={() => open(null, s)}
            >
              {bySeverity(s).length} {SEVERITIES[s].label}
            </Tag>
          ))}
        </div>
        {major.length > 0 && (
          <ul className="connection-list app-rules-list">
            {major.map((r) => (
              <li key={r.code}>
                <button className="connection-row app-rule" onClick={() => open(r.code)}>
                  <span className="rule-code">{r.code}</span>
                  <span>{r.title}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button fill variant="outlined" icon="manual" onClick={() => open(null)}>
          {g.title}
        </Button>
      </section>
    );
  });
}
