#!/usr/bin/env node
// Imports the Foundry coding style guides into src/data/coding-style.json.
//
//   npm run sync:style                  latest commit of main
//   npm run sync:style -- <ref>         a given branch, tag or commit
//   npm run sync:style -- --dir <path>  a local checkout (to preview edits)
//   ... --check                         validate only, write nothing
//
// The style repository runs the check on its pull requests, so this parser is the
// one definition of the format.
//
// The markdown is parsed strictly: anything the app could not display faithfully
// (missing severity, duplicate code, broken rule link, raw HTML, ...) stops the
// import and leaves the current snapshot untouched.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';

const REPO = 'DonatNathan/foundry-coding-style';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../src/data/coding-style.json');

const INDEX = join(dirname(OUT), 'coding-style-index.json');

const check = process.argv.includes('--check');
const args = process.argv.slice(2).filter((a) => a !== '--check');
const dirFlag = args.indexOf('--dir');
const localDir = dirFlag >= 0 ? args[dirFlag + 1] : null;
if (dirFlag >= 0 && !localDir) throw new Error('--dir needs a path');
const ref = (localDir ? null : args[0]) ?? 'main';

const get = async (url) => {
  const res = await fetch(url, { headers: { 'user-agent': 'coding-style-sync' } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
};

const commit = localDir
  ? 'main'
  : (await (await get(`https://api.github.com/repos/${REPO}/commits/${encodeURIComponent(ref)}`)).json()).sha;

const load = async (file) =>
  localDir
    ? readFileSync(join(localDir, file), 'utf8')
    : (await get(`https://raw.githubusercontent.com/${REPO}/${commit}/${file}`)).text();

const blob = (path) => `https://github.com/${REPO}/blob/${commit}/${path}`;

const errors = [];
const SEVERITIES = { Major: 'major', Minor: 'minor', Info: 'info' };
const RULE_HEADING = /^([A-Z]+-[A-Z]+\d+) — (.+)$/;
const CATEGORY_HEADING = /^([A-Z]+) — (.+)$/;

/** Same anchors as GitHub's. */
const slug = (text) =>
  text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');

const plain = (nodes) =>
  nodes.map((n) => n.text ?? (n.children ? plain(n.children) : ' ')).join('');

// ---- markdown tokens -> small JSON tree --------------------------------------

function link(token, ctx) {
  const children = inline(token.tokens, ctx);
  const href = token.href;
  if (/^https?:\/\//.test(href)) return { t: 'link', href, children };
  const m = href.match(/^([\w-]+\.md)?(?:#(.+))?$/);
  if (!m || (!m[1] && !m[2])) {
    errors.push(`${ctx.file}: unsupported link "${href}"`);
    return { t: 'span', children };
  }
  const node = { t: 'link', href: blob(`${m[1] ?? ctx.file}${m[2] ? `#${m[2]}` : ''}`), children };
  // Links to rules are resolved to their code once every guide is parsed.
  ctx.links.push({ node, from: ctx.file, file: m[1] ?? ctx.file, anchor: m[2] ?? null });
  return node;
}

function inline(tokens, ctx) {
  return (tokens ?? []).flatMap((token) => {
    switch (token.type) {
      case 'text':
        return token.tokens ? inline(token.tokens, ctx) : [{ t: 'text', text: token.text }];
      case 'escape':
        return [{ t: 'text', text: token.text }];
      case 'codespan':
        return [{ t: 'code', text: token.text }];
      case 'strong':
      case 'em':
      case 'del':
        return [{ t: token.type, children: inline(token.tokens, ctx) }];
      case 'br':
        return [{ t: 'br' }];
      case 'link':
        return [link(token, ctx)];
      default:
        errors.push(`${ctx.file}: unsupported inline "${token.type}": ${token.raw.trim().slice(0, 60)}`);
        return [];
    }
  });
}

function blocks(tokens, ctx) {
  return tokens.flatMap((token) => {
    switch (token.type) {
      case 'space':
      case 'hr':
        return [];
      case 'paragraph':
      case 'text':
        return [{ t: 'p', children: token.tokens ? inline(token.tokens, ctx) : [{ t: 'text', text: token.text }] }];
      case 'heading':
        return [{ t: 'h', children: inline(token.tokens, ctx) }];
      case 'code':
        return [{ t: 'pre', text: token.text }];
      case 'list':
        return [{
          t: 'list',
          ordered: token.ordered,
          start: token.start || 1,
          items: token.items.map((item) => blocks(item.tokens, ctx)),
        }];
      case 'table':
        return [{
          t: 'table',
          header: token.header.map((c) => inline(c.tokens, ctx)),
          rows: token.rows.map((r) => r.map((c) => inline(c.tokens, ctx))),
        }];
      case 'blockquote': {
        const m = token.text.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*\n/);
        return [m
          ? { t: 'callout', kind: m[1].toLowerCase(), children: blocks(marked.lexer(token.text.slice(m[0].length)), ctx) }
          : { t: 'quote', children: blocks(token.tokens, ctx) }];
      }
      default:
        errors.push(`${ctx.file}: unsupported block "${token.type}": ${token.raw.trim().slice(0, 60)}`);
        return [];
    }
  });
}

// ---- guides -------------------------------------------------------------------

const links = [];

function parseRule(heading, body, ctx) {
  const m = heading.text.match(RULE_HEADING);
  const where = `${ctx.file}: "${heading.text}"`;
  if (!m) {
    errors.push(`${where}: expected "<Code> — <Title>"`);
    return null;
  }
  const [, code, title] = m;
  const [meta, ...rest] = body.filter((t) => t.type !== 'space');
  // "🔴 **Major** · House, supported by [Official](url)"
  const line = meta?.type === 'paragraph' ? plain(inline(meta.tokens, { ...ctx, links: [] })) : '';
  const parsed = line.match(/^\S+ (Major|Minor|Info) · (.+)$/u);
  if (!parsed || !/Official|House/.test(parsed[2])) {
    errors.push(`${where}: expected "<icon> **<Severity>** · <Source>" under the heading`);
    return null;
  }
  return {
    code,
    title,
    severity: SEVERITIES[parsed[1]],
    source: parsed[2],
    sourceUrl: meta.tokens.find((t) => t.type === 'link')?.href ?? null,
    githubUrl: blob(`${ctx.file}#${slug(heading.text)}`),
    blocks: blocks(rest, ctx),
  };
}

/** Splits tokens on headings of one depth: [tokens before, [heading, tokens]...]. */
function split(tokens, depth) {
  const before = [];
  const parts = [];
  for (const t of tokens) {
    if (t.type === 'heading' && t.depth === depth) parts.push([t, []]);
    else (parts.length ? parts.at(-1)[1] : before).push(t);
  }
  return [before, parts];
}

function parseGuide({ file, prefix }, markdown) {
  const ctx = { file, links };
  const [, [h1]] = split(marked.lexer(markdown), 1);
  if (!h1) {
    errors.push(`${file}: no title`);
    return null;
  }
  const [intro, parts] = split(h1[1], 2);
  const guide = {
    id: file.replace(/\.md$/, ''),
    title: h1[0].text,
    prefix,
    githubUrl: blob(file),
    intro: blocks(intro, ctx),
    sections: [],
    references: [],
  };
  let index = null;

  for (const [heading, body] of parts) {
    const category = heading.text.match(CATEGORY_HEADING);
    if (category) {
      const [before, rules] = split(body, 3);
      guide.sections.push({
        id: `${prefix}-${category[1]}`,
        title: category[2],
        blocks: blocks(before, ctx),
        rules: rules.map(([h, b]) => parseRule(h, b, ctx)).filter(Boolean),
      });
    } else if (heading.text === 'Rule Index') {
      index = body.find((t) => t.type === 'table');
    } else if (heading.text === 'Sources') {
      guide.references = blocks(body, ctx);
    } else if (heading.text !== 'Rule Codes') {
      // "Rule Codes" only explains the numbering, which the app shows itself.
      errors.push(`${file}: unknown section "${heading.text}"`);
    }
  }

  for (const s of guide.sections)
    for (const r of s.rules)
      if (!r.code.startsWith(s.id) || !/^\d+$/.test(r.code.slice(s.id.length)))
        errors.push(`${file}: rule ${r.code} is in section ${s.id}`);

  // The index is written by hand, so it can drift from the rules.
  const rules = guide.sections.flatMap((s) => s.rules);
  if (rules.length === 0) errors.push(`${file}: no rules (mark it as a draft in README.md?)`);
  if (!index) errors.push(`${file}: no Rule Index`);
  else {
    const rows = new Map(index.rows.map((r) => [
      plain(inline(r[0].tokens, { ...ctx, links: [] })),
      { title: plain(inline(r[1].tokens, { ...ctx, links: [] })), severity: r[2].text },
    ]));
    for (const r of rules) {
      const row = rows.get(r.code);
      if (!row) errors.push(`${file}: ${r.code} is missing from the Rule Index`);
      else {
        if (row.title !== r.title) errors.push(`${file}: ${r.code} title differs in the Rule Index`);
        if (SEVERITIES[row.severity.split(' ').at(-1)] !== r.severity)
          errors.push(`${file}: ${r.code} severity differs in the Rule Index`);
      }
      rows.delete(r.code);
    }
    for (const code of rows.keys()) errors.push(`${file}: the Rule Index lists unknown rule ${code}`);
  }
  return guide;
}

// README.md lists the guides; the ones marked "(draft)" have no rules yet.
const readme = await load('README.md');
const listed = [...readme.matchAll(/^\| (.+?) \| `([A-Z]+)-` \| \[[^\]]+\]\(([\w-]+\.md)\)(.*)\|$/gm)].map(
  ([, name, prefix, file, rest]) => ({ name, prefix, file, draft: /draft/i.test(rest) })
);
if (listed.length === 0) errors.push('README.md: no guides found in the Applications table');

const guides = [];
for (const entry of listed.filter((g) => !g.draft)) {
  const guide = parseGuide(entry, await load(entry.file));
  if (guide) guides.push({ ...guide, name: entry.name });
}

const codes = new Map();
for (const g of guides)
  for (const r of g.sections.flatMap((s) => s.rules)) {
    if (codes.has(r.code)) errors.push(`${g.id}.md: duplicate rule ${r.code}`);
    codes.set(r.code, r);
  }

const byAnchor = new Map([...codes.values()].map((r) => [r.githubUrl, r.code]));
for (const { node, from, file, anchor } of links) {
  if (!anchor || !guides.some((g) => `${g.id}.md` === file)) continue;
  const code = byAnchor.get(blob(`${file}#${anchor}`));
  if (!code) errors.push(`${from}: broken link to ${file}#${anchor}`);
  else {
    delete node.href;
    Object.assign(node, { t: 'rule', code });
  }
}

if (errors.length) {
  // One line each: quoted markdown must not be able to start a line of its own,
  // which GitHub Actions could take for a workflow command.
  errors.forEach((e, i) => (errors[i] = e.replace(/\s+/g, ' ')));
  // Shown on the files themselves in a pull request.
  if (process.env.GITHUB_ACTIONS)
    for (const e of errors) {
      const [, file, message] = e.match(/^([\w-]+\.md): (.*)$/s) ?? [];
      const text = (s) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
      console.log(file ? `::error file=${file}::${text(message)}` : `::error::${text(e)}`);
    }
  console.error(`Coding style ${check ? 'invalid' : 'not imported'}, ${errors.length} problem(s):\n- ${errors.join('\n- ')}`);
  process.exit(1);
}

const data = { repo: `https://github.com/${REPO}`, commit, guides };
// The application panel only needs the titles, so it gets a light file of its own.
const summaries = guides.map((g) => ({
  id: g.id,
  title: g.title,
  rules: g.sections.flatMap((s) => s.rules.map(({ code, title, severity }) => ({ code, title, severity }))),
}));
if (!check) {
  writeFileSync(OUT, JSON.stringify(data, null, 1) + '\n');
  writeFileSync(INDEX, JSON.stringify(summaries, null, 1) + '\n');
}
console.log(`${check ? 'Valid' : `Imported ${commit.slice(0, 7)}`}: ` + guides.map((g) => `${g.name} (${g.sections.flatMap((s) => s.rules).length} rules)`).join(', '));
const drafts = listed.filter((g) => g.draft);
if (drafts.length) console.log(`Skipped drafts: ${drafts.map((g) => g.name).join(', ')}`);
