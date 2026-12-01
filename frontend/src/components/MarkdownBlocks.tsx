import type { ReactNode } from 'react';
import { Callout, Code, HTMLTable, type Intent } from '@blueprintjs/core';
import type { Block, CalloutKind, Inline } from '../codingStyle';

interface Props {
  blocks: Block[];
  /** Called when a link to another rule is clicked. */
  onRule: (code: string) => void;
}

const CALLOUTS: Record<CalloutKind, { title: string; intent: Intent }> = {
  note: { title: 'Note', intent: 'none' },
  tip: { title: 'Tip', intent: 'success' },
  important: { title: 'Important', intent: 'primary' },
  warning: { title: 'Warning', intent: 'warning' },
  caution: { title: 'Caution', intent: 'danger' },
};

const lineClass = (line: string) =>
  line.startsWith('✅') ? 'code-good' : line.startsWith('❌') ? 'code-bad' : undefined;

function renderInline(nodes: Inline[], onRule: Props['onRule']): ReactNode {
  return nodes.map((n, i) => {
    switch (n.t) {
      case 'text':
        return n.text;
      case 'code':
        return <Code key={i}>{n.text}</Code>;
      case 'strong':
        return <strong key={i}>{renderInline(n.children, onRule)}</strong>;
      case 'em':
        return <em key={i}>{renderInline(n.children, onRule)}</em>;
      case 'del':
        return <del key={i}>{renderInline(n.children, onRule)}</del>;
      case 'br':
        return <br key={i} />;
      case 'rule':
        return (
          <button key={i} type="button" className="rule-link" onClick={() => onRule(n.code)}>
            {renderInline(n.children, onRule)}
          </button>
        );
      case 'link':
        return (
          <a key={i} href={n.href} target="_blank" rel="noopener noreferrer">
            {renderInline(n.children, onRule)}
          </a>
        );
    }
  });
}

/** Renders imported markdown as React elements; there is no raw HTML involved. */
export default function MarkdownBlocks({ blocks, onRule }: Props) {
  return blocks.map((b, i) => {
    switch (b.t) {
      case 'p':
        return <p key={i}>{renderInline(b.children, onRule)}</p>;
      case 'h':
        return (
          <p key={i}>
            <strong>{renderInline(b.children, onRule)}</strong>
          </p>
        );
      case 'pre':
        return (
          <pre key={i} className="style-code" tabIndex={0}>
            {b.text.split('\n').map((line, j) => (
              <span key={j} className={lineClass(line)}>
                {line + '\n'}
              </span>
            ))}
          </pre>
        );
      case 'list': {
        const items = b.items.map((item, j) => (
          <li key={j}>
            <MarkdownBlocks blocks={item} onRule={onRule} />
          </li>
        ));
        return b.ordered ? (
          <ol key={i} start={b.start}>
            {items}
          </ol>
        ) : (
          <ul key={i}>{items}</ul>
        );
      }
      case 'table':
        return (
          <div key={i} className="style-table" tabIndex={0}>
            <HTMLTable bordered compact striped>
              <thead>
                <tr>
                  {b.header.map((cell, j) => (
                    <th key={j}>{renderInline(cell, onRule)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((row, j) => (
                  <tr key={j}>
                    {row.map((cell, k) => (
                      <td key={k}>{renderInline(cell, onRule)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </HTMLTable>
          </div>
        );
      case 'callout':
        return (
          <Callout key={i} compact {...CALLOUTS[b.kind]}>
            <MarkdownBlocks blocks={b.children} onRule={onRule} />
          </Callout>
        );
      case 'quote':
        return (
          <blockquote key={i} className="bp6-blockquote">
            <MarkdownBlocks blocks={b.children} onRule={onRule} />
          </blockquote>
        );
    }
  });
}
