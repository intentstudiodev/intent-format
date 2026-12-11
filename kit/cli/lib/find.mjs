// intent-format search and slice: read less. `search` gives the few cards that match some words; `slice` gives one
// card as written, plus one line and a sentence for every card it links to and every card that links to it. Views over the files;
// nothing is stored, nothing is written.

const CORE = /#([A-Z]{2}\d{6})\b/g;
const short = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

/** The lines a person wrote: no front matter, no status line, no generated (⚙) section. [{ i, text, heading }] */
export function authoredLines(S, c) {
  const out = [], gear = S.gear;
  let generated = false;
  for (let i = (c.fm?.end ?? -1) + 1; i < c.lines.length; i++) {
    const text = c.lines[i];
    if (/^## /.test(text)) generated = text.startsWith(`## ${gear}`);
    if (generated || text.startsWith(`> ${gear}`) || !text.trim()) continue;
    out.push({ i, text, heading: /^#{1,3} /.test(text) });
  }
  return out;
}

/** Cards of a workspace in which every word occurs, best first. A word in the name counts most, then a heading, then the text. */
export function searchCards(S, ws, words, { type = null, limit = 8 } = {}) {
  const need = words.map((w) => w.toLowerCase()).filter(Boolean), hits = [];
  for (const c of ws.cards) {
    if (!c.id || !c.name || (type && c.type !== type)) continue;
    const name = `${c.name} ${c.id}`.toLowerCase(), lines = authoredLines(S, c);
    let score = 0, all = true; const shown = new Map();
    for (const w of need) {
      let s = name.includes(w) ? 10 : 0, body = 0;
      for (const l of lines) {
        if (!l.text.toLowerCase().includes(w)) continue;
        if (l.heading) s += 4; else if (body < 3) { s += 1; body++; }
        if (!l.heading && !shown.has(l.i)) shown.set(l.i, l.text.trim());
      }
      if (!s) { all = false; break; }
      score += s;
    }
    if (all) hits.push({ core: c.id, name: c.name, type: c.type, status: c.status || '—', path: c.rel, score, lines: [...shown].slice(0, 2).map(([i, text]) => ({ line: i + 1, text: short(text, 160) })) });
  }
  hits.sort((a, b) => b.score - a.score || a.core.localeCompare(b.core));
  return { workspace: ws.folder, words: need, total: hits.length, hits: hits.slice(0, limit) };
}

export function renderSearch(r) {
  const out = [`intent-format search · ${r.workspace} · ${r.words.join(' ')} · ${r.total} card(s)${r.total > r.hits.length ? `, the best ${r.hits.length} shown (--limit for more)` : ''}`];
  for (const h of r.hits) { out.push('', `#${h.core} ${h.name} · ${h.type} · ${h.status} · ${h.path}`); for (const l of h.lines) out.push(`  ${l.line}: ${l.text}`); }
  if (!r.total) out.push('', 'No card holds all of these words. Try fewer words, or another word for the same thing.');
  else out.push('', 'One card with everything around it: intent-format slice <root> <core>');
  return out.join('\n');
}

/** First paragraph under a heading, as one line. */
function under(S, c, heading) {
  const at = c.lines.findIndex((l, i) => i > (c.fm?.end ?? -1) && l.trim() === `## ${heading}`);
  if (at < 0) return null;
  const out = [];
  for (let i = at + 1; i < c.lines.length; i++) { const l = c.lines[i]; if (/^#{2,3} /.test(l)) break; if (!l.trim()) { if (out.length) break; continue; } out.push(l.trim()); }
  return out.length ? out.join(' ') : null;
}

const brief = (S, c, via) => ({ core: c.id, name: c.name, type: c.type, status: c.status || '—', path: c.rel, via: [...via], description: under(S, c, 'Description'), why: under(S, c, 'Why') });

/** One card whole, and a short form of every card its authored text names and of every card whose authored text names it. */
export function sliceOf(S, ws, card) {
  const named = (c) => { // core → the words that say how: the relation and its section, a front-matter key, or "mentioned"
    const m = new Map(), put = (core, how) => { if (core && core !== c.id) (m.get(core) || m.set(core, new Set()).get(core)).add(how); };
    for (const r of c.rels || []) for (const a of r.atoms || []) if (a.core) put(a.core, r.section && r.section !== r.rel ? `${r.rel} · ${r.section}` : r.rel);
    for (const [key, e] of c.fm?.map || []) for (const v of e.kind === 'list' ? e.items || [] : [e.value]) { const k = String(v || '').replace(/^#/, ''); if (/^[A-Z]{2}\d{6}$/.test(k)) put(k, `${key}:`); }
    for (const l of authoredLines(S, c)) for (const x of l.text.matchAll(CORE)) if (!m.has(x[1])) put(x[1], 'mentioned');
    return m;
  };
  const to = named(card), linksTo = [], linkedFrom = [], missing = [];
  // a core may be a card's, or a part's inside a card (a flow step, a variant): then the link is to the card that holds the part
  const hosts = new Map();
  for (const [core, via] of to) {
    const e = ws.byCore.get(core), c = e?.card;
    if (!c || !c.id || !c.name) { missing.push(core); continue; }
    if (c === card) continue;
    const how = hosts.get(c) || hosts.set(c, new Set()).get(c);
    for (const v of via) how.add(e.sub ? `${v} · at ${e.sub.name || '#' + core}` : v);
  }
  for (const [c, via] of hosts) linksTo.push(brief(S, c, via));
  const mine = new Set([card.id, ...(card.subs || []).map((sd) => sd.core)]); // a link to one of this card's parts is a link to this card
  for (const c of ws.cards) {
    if (!c.id || !c.name || c === card) continue;
    const via = new Set(); for (const [core, how] of named(c)) if (mine.has(core)) for (const v of how) via.add(v);
    if (via.size) linkedFrom.push(brief(S, c, via));
  }
  const body = card.lines.slice((card.fm?.end ?? -1) + 1).join('\n').replace(/^\n+/, '').trimEnd();
  return { workspace: ws.folder, card: { core: card.id, name: card.name, type: card.type, status: card.status || '—', path: card.rel, text: body }, linksTo, linkedFrom, missing };
}

/** The card as a person wrote it: its generated (⚙) sections are the reverse links, and the slice lists those itself. */
const written = (text) => text.split(/\n(?=## ⚙ )/).filter((p, i) => i === 0 || !p.startsWith('## ⚙ ')).join('\n').trimEnd();
const sentence = (s) => { const m = /^(.+?[.!?])(\s|$)/.exec(s); return m ? m[1] : s; };

/** By default a neighbour gets one line and its first sentence: enough to decide whether to slice it too. `full` adds the rest and the why. */
export function renderSlice(s, { full = false } = {}) {
  const out = [`intent-format slice · ${s.workspace} · #${s.card.core} ${s.card.name} · ${s.card.type} · ${s.card.status} · ${s.card.path}`, '', written(s.card.text)];
  const block = (title, items) => {
    out.push('', `${title} (${items.length})`);
    for (const x of items) {
      out.push(`#${x.core} ${x.name} · ${x.type} · ${x.status} · ${x.via.join(', ')}`);
      if (x.description) out.push(`  ${full ? short(x.description, 300) : short(sentence(x.description), 140)}`);
      if (full && x.why && x.why !== '—') out.push(`  Why: ${short(x.why, 200)}`);
    }
    if (!items.length) out.push('  none');
  };
  block('Links to', s.linksTo);
  block('Linked from', s.linkedFrom);
  if (s.missing.length) out.push('', `Named but not in this version: ${s.missing.map((c) => '#' + c).join(', ')}`);
  if (!full && (s.linksTo.length || s.linkedFrom.length)) out.push('', 'More about one of them: slice it. All of them at length, with their why: --full');
  return out.join('\n');
}
