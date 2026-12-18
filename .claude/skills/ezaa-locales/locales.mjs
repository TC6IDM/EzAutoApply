// Every language says everything the source language says: checked, and changed in one go.
//
//   node locales.mjs check              missing, extra and empty strings, lost placeholders, missing plural forms
//   node locales.mjs missing <code>     what one language still needs, as JSON
//   node locales.mjs apply <file.json>  { "<key>": { "<code>": "…", one per language }, "__retire": ["old key"] }
//
// apply refuses a key with a language missing, keeps the source file's key order and each file's line endings, and
// keeps a key the source does not have (so a typo cannot lose a translation; check then names it).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIR, SOURCE, PLACEHOLDER } from './locales.config.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const dir = process.env.LOCALES_DIR || join(REPO, DIR);
const fail = text => { console.error(text); process.exit(2); };
if (!existsSync(join(dir, `${SOURCE}.json`))) fail(`no ${join(dir, `${SOURCE}.json`)}: set DIR and SOURCE in locales.config.mjs`);
const load = code => JSON.parse(readFileSync(join(dir, `${code}.json`), 'utf8'));
const codes = readdirSync(dir).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).filter(c => c !== SOURCE).sort();
const source = load(SOURCE);
const holes = text => [...String(text).matchAll(new RegExp(PLACEHOLDER.source, 'g'))].map(m => m[1] ?? m[0]).sort();
const short = key => `"${key.length > 60 ? `${key.slice(0, 60)}…` : key}"`;

/** What is wrong with one translation of one source string; [] when nothing is. */
function faults(code, key, value) {
  const from = source[key];
  if (from && typeof from === 'object') {
    if (!value || typeof value !== 'object') return ['must give its plural forms'];
    const needs = new Intl.PluralRules(code).resolvedOptions().pluralCategories.filter(c => !value[c]);
    const known = new Set(Object.values(from).flatMap(holes));
    return [...(needs.length ? [`lacks the plural form(s) ${needs.join(', ')}`] : []),
      ...Object.entries(value).filter(([, v]) => holes(v).some(h => !known.has(h))).map(([c]) => `(${c}) has a placeholder the source does not`)];
  }
  if (typeof value !== 'string' || !value.trim()) return ['is empty'];
  return String(holes(value)) === String(holes(from)) ? [] : [`has placeholders {${holes(value)}}, the source has {${holes(from)}}`];
}

const [action, arg] = process.argv.slice(2);
if (action === 'missing') {
  if (!codes.includes(arg)) fail(`which language? one of ${codes.join(' ')}`);
  const have = load(arg);
  console.log(JSON.stringify(Object.fromEntries(Object.entries(source).filter(([k]) => !(k in have))), null, 2));
} else if (action === 'apply') {
  if (!arg) fail('usage: locales.mjs apply <translations.json>');
  const { __retire: retire = [], ...added } = JSON.parse(readFileSync(arg, 'utf8'));
  const wrong = [];
  for (const [key, by] of Object.entries(added)) {
    if (!(key in source)) wrong.push(`${short(key)} is not in ${SOURCE}.json`);
    else for (const code of codes) { if (!(code in by)) wrong.push(`${code}: ${short(key)} has no translation`); else wrong.push(...faults(code, key, by[code]).map(f => `${code}: ${short(key)} ${f}`)); }
  }
  if (wrong.length) fail(`nothing written:\n${wrong.join('\n')}`);
  for (const code of codes) {
    const path = join(dir, `${code}.json`), raw = readFileSync(path, 'utf8'), now = JSON.parse(raw);
    for (const [key, by] of Object.entries(added)) now[key] = by[code];
    for (const key of retire) delete now[key];
    const out = {};
    for (const key of [...Object.keys(source), ...Object.keys(now)]) if (key in now && !(key in out)) out[key] = now[key];
    const text = `${JSON.stringify(out, null, 2)}\n`;
    writeFileSync(path, raw.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text);
  }
  console.log(`added ${Object.keys(added).length}, retired ${retire.length}, in ${codes.length} language(s)`);
} else if (action === 'check') {
  const wrong = [];
  for (const code of codes) {
    const have = load(code);
    for (const key of Object.keys(source)) if (!(key in have)) wrong.push(`${code}: ${short(key)} is missing`); else wrong.push(...faults(code, key, have[key]).map(f => `${code}: ${short(key)} ${f}`));
    for (const key of Object.keys(have)) if (!(key in source)) wrong.push(`${code}: ${short(key)} is not in ${SOURCE}.json (retire it)`);
  }
  console.log(wrong.length ? `${wrong.join('\n')}\n${wrong.length} problem(s)` : `${Object.keys(source).length} strings in all ${codes.length + 1} languages`);
  process.exit(wrong.length ? 1 : 0);
} else fail('usage: locales.mjs check | missing <code> | apply <translations.json>');
