#!/usr/bin/env node
// Every official knowledge type has all its parts (knowledge-types.md, "Making a type official"): its entry in
// schema.json, its blank, its sheet, its line in the overview, its place in the spec, and a card in the example.
// A type added in one place and forgotten in another is named here, with the place.
//   node kit/cli/test/types.mjs [--std <a copy of the standard>]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const STD = args.includes('--std') ? path.resolve(args[args.indexOf('--std') + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (p) => { try { return fs.readFileSync(path.join(STD, p), 'utf8'); } catch { return null; } };
const S = JSON.parse(read('schema.json')), problems = [];
const bad = (type, what) => problems.push(`${type}: ${what}`);
const types = Object.keys(S.types), roster = S.typeRoster || [];

// 1. schema.json agrees with itself
for (const t of roster) if (!S.types[t]) bad(t, 'in typeRoster, but schema.json has no types entry for it');
for (const t of types) if (!roster.includes(t)) bad(t, 'has a types entry, but is not in typeRoster');
const seenPrefix = new Map(), seenFolder = new Map();
for (const t of types) {
  const d = S.types[t];
  if (!/^[A-Z]{2}$/.test(d.prefix || '')) bad(t, `its prefix must be two capital letters (it is ${JSON.stringify(d.prefix)})`);
  else {
    if ((S.reservedPrefixes || []).some((r) => new RegExp(r.pattern).test(d.prefix))) bad(t, `the prefix ${d.prefix} is kept for types of a project's own (X?, Z?)`);
    if (seenPrefix.has(d.prefix)) bad(t, `the prefix ${d.prefix} is also ${seenPrefix.get(d.prefix)}'s`); else seenPrefix.set(d.prefix, t);
    const p = (S.prefixes || {})[d.prefix];
    if (!p || p.kind !== 'card' || p.type !== t) bad(t, `schema.json prefixes has no card entry ${d.prefix} → ${t}`);
  }
  const place = d.folder || d.file;
  if (!place) bad(t, 'no folder (or file) for its cards');
  else if (seenFolder.has(place)) bad(t, `the folder ${place} is also ${seenFolder.get(place)}'s`); else seenFolder.set(place, t);
  for (const k of ['purpose', 'whenToUse']) if (!String(d[k] || '').trim()) bad(t, `no ${k}: one plain sentence`);
  if (!Array.isArray(d.notToConfuseWith) || !d.notToConfuseWith.length) bad(t, 'no notToConfuseWith: name the existing type it is nearest to, and the line between them');
  if (!Array.isArray(d.sections) || !d.sections.length) bad(t, 'no sections');
  if (!(S.statusVocabularies || {})[d.statusVocabulary]) bad(t, `its statusVocabulary ${JSON.stringify(d.statusVocabulary)} is not in statusVocabularies`);
  if (!d.example) bad(t, 'no example card in schema.json (the test assembles the examples into a knowledge base)');
  const w = S.why || {}, where = ['requiredOn', 'optionalOn', 'notOn'].filter((k) => (w[k] || []).includes(t));
  if (where.length !== 1) bad(t, `must stand in exactly one of why.requiredOn, why.optionalOn, why.notOn (it is in ${where.length ? where.join(' and ') : 'none'})`);
  else if (where[0] !== 'notOn' && !((w.questions || {})[t] || {}).question) bad(t, 'no why question (why.questions): what does a card of this type have to answer?');
}

// 2. what build-kit makes from the schema is there, and up to date
const overview = read('kit/skills/intent-format/types/_overview.md') || '';
for (const t of types) {
  if (read(`templates/${t}.md`) === null) bad(t, `no blank: templates/${t}.md (run intent-format build-kit)`);
  if (read(`kit/skills/intent-format/types/${t}.md`) === null) bad(t, `no sheet: kit/skills/intent-format/types/${t}.md (run intent-format build-kit)`);
  if (!overview.includes(`**${t}** · ${S.types[t].prefix}`)) bad(t, 'no line in kit/skills/intent-format/types/_overview.md (run intent-format build-kit)');
}
const made = (dir) => { try { return fs.readdirSync(path.join(STD, dir)).filter((n) => n.endsWith('.md') && !n.startsWith('_')).map((n) => n.slice(0, -3)); } catch { return []; } };
for (const t of made('templates')) if (!S.types[t]) bad(t, `templates/${t}.md is left over: no such type any more`);
for (const t of made('kit/skills/intent-format/types')) if (!S.types[t]) bad(t, `kit/skills/intent-format/types/${t}.md is left over: no such type any more`);
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'intent-types-'));
  fs.cpSync(STD, tmp, { recursive: true, filter: (s) => !['.git', 'node_modules', 'examples'].includes(path.basename(s)) });
  const r = spawnSync(process.execPath, [path.join(tmp, 'kit', 'cli', 'intent-format.mjs'), 'build-kit'], { encoding: 'utf8' });
  const m = /build-kit: (\d+) file\(s\) changed/.exec(r.stdout || '');
  if (!m) problems.push(`build-kit did not run: ${(r.stderr || r.stdout || '').trim().split('\n')[0]}`);
  else if (m[1] !== '0') problems.push(`the kit is out of date with schema.json: build-kit would change ${m[1]} file(s) (run intent-format build-kit)`);
  fs.rmSync(tmp, { recursive: true, force: true });
}

// 3. the spec names it: in the roster (S-TYPE-1), and with a rule or a section of its own
const spec = read('spec.md') || '', rosterRule = (/\*\*S-TYPE-1 · Roster\.\*\*[\s\S]*?\n\n/.exec(spec) || [''])[0];
for (const t of types) {
  if (!new RegExp('`' + t + '` ' + S.types[t].prefix + '\\b').test(rosterRule)) bad(t, `the spec's roster (S-TYPE-1) does not name it as \`${t}\` ${S.types[t].prefix}`);
  const own = new RegExp(`\\*\\*S-TYPE-\\d+ · ${t} \\(`).test(spec) || new RegExp(`^###? [\\d.]+ ${t}s?\\s*$`, 'im').test(spec);
  if (!own) bad(t, 'the spec has no rule (S-TYPE-n) and no section of its own for it: what do the keys and sections leave implicit?');
}

// 4. the example project shows one. A gap that is known is said out loud on every run, with its reason, never hidden.
const KNOWN_GAPS = { shell: 'the example app has no frame around its screens yet; add one when the example is next rebuilt' };
const notes = [];
{
  const ex = path.join(STD, 'examples', 'example-app');
  const ws = fs.existsSync(ex) ? fs.readdirSync(ex).filter((n) => /^V\d/.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop() : null;
  if (!ws) problems.push('examples/example-app has no version folder');
  else for (const t of types) {
    const d = S.types[t], has = d.folder
      ? (() => { try { return fs.readdirSync(path.join(ex, ws, d.folder)).some((n) => n.endsWith('.md') && !n.startsWith('_')); } catch { return false; } })()
      : fs.existsSync(path.join(ex, ws, d.file));
    if (!has && KNOWN_GAPS[t]) notes.push(`${t}: the example project has no card of it (known: ${KNOWN_GAPS[t]})`);
    else if (!has) bad(t, `the example project has no card of it (examples/example-app/${ws}/${d.folder || d.file})`);
    else if (KNOWN_GAPS[t]) bad(t, 'the example project has a card of it now: take it out of KNOWN_GAPS in this test');
  }
}

for (const n of notes) console.log('· ' + n);
console.log(problems.length ? `types: ${types.length} official, ${problems.length} problem(s):\n  ` + problems.join('\n  ') : `✓ types: ${types.length} official, each with its entry, blank, sheet and place in the spec${notes.length ? `; ${notes.length} known gap(s) above` : ' and a card in the example'}`);
process.exit(problems.length ? 1 : 0);
