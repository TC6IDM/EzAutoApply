#!/usr/bin/env node
// The pick page: how a round's choices are put to the owner (references/pick-page.md).
//
//   node picks.mjs new <dir>                     index.html (the page) and a sample data.js; never overwrites data.js
//   node picks.mjs check <dir> [--shots <out>]   the data is complete, every file exists, and the page works in a
//                                                browser: every tab, view, picture and clip, a real click on a pick,
//                                                the copied text, desktop and phone
//   node picks.mjs pack <dir> <out>              the copy to publish: stills packed into one script per tab, because
//                                                one upload takes at most 256 files
//   node picks.mjs record <dir> <picks.txt> <out>  the pasted answer -> one comment per question (<out>/<id>.md) and
//                                                the table for DECISIONS.md (<out>/decisions.md). Posts nothing.
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, cpSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const MAX_FILES = 256;
const L = k => k.toUpperCase();

/** data.js -> { PAGE, TABS }. */
export const load = dir => new Function(readFileSync(join(dir, 'data.js'), 'utf8') + '\n;return { PAGE, TABS };')();
export const itemsOf = TABS => TABS.flatMap(t => t.items);
const recOf = i => i.options.find(o => o.pick)?.key ?? 'today';

/** What is missing or ambiguous in the data, as sentences. */
export function problems({ PAGE, TABS }) {
  const out = [], seen = new Set();
  for (const k of ['title', 'intro', 'key']) if (!PAGE[k]) out.push(`PAGE.${k} is missing`);
  for (const i of itemsOf(TABS)) {
    const at = `${i.id}: `;
    if (!/^[\w-]+$/.test(String(i.id))) out.push(at + 'the id may hold letters, digits and hyphens only');
    if (typeof i.id !== 'string') out.push(at + 'write the id as a string');
    if (seen.has(String(i.id))) out.push(at + 'asked twice'); seen.add(String(i.id));
    for (const k of ['name', 'ask', 'why']) if (!i[k]) out.push(at + `${k} is missing`);
    if (!i.today && !i.cells && !i.skip) out.push(at + 'no "today": the owner compares with what is there now (skip: true for something new)');
    const picks = i.options.filter(o => o.pick).length;
    if (picks > 1) out.push(at + 'more than one recommended option');
    if (new Set(i.options.map(o => o.key)).size !== i.options.length || i.options.some(o => !/^[a-z]$/.test(o.key) && !o.ref)) out.push(at + 'option keys are one letter each, and different');
    if (i.extra && !i.extra.options.includes(i.extra.pick)) out.push(at + 'the extra question has no recommended answer');
  }
  return out;
}

/** Every file the page loads, as paths inside the round's folder. */
export function filesOf(TABS) {
  const need = new Map(); // path -> tab id
  for (const t of TABS) for (const i of t.items) for (const v of i.views || [{}]) {
    const cs = i.cells || [...(i.today ? [{ key: 'today', file: i.todayFile }] : []), ...i.options];
    for (const c of cs) {
      if (i.only?.[v.key] && !i.only[v.key].includes(c.key)) continue;
      const kind = c.kind || v.kind || 'image', f = `kit/${i.id}-${c.key}${v.key ? '-' + v.key : ''}`;
      for (const x of kind === 'live' ? [c.file || `${i.id}-${c.key}.html`] : kind === 'sound' ? [f + '.mp3', f + '-wave.webp'] : kind === 'video' ? [f + '.mp4', f + '-still.webp'] : [f + '.webp']) need.set(x, t.id);
    }
  }
  return need;
}

/** The pasted text -> Map id -> { pick: 'a' | 'today' | 'skip' | null, extra, note }. */
export function parsePicks(text) {
  const out = new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*#?([\w-]+) (\(no pick\)|keep today|skip|[A-Z])(?=$|;| \()(?:; (.+?): (.+?))?(?: \((.*)\))?\s*$/.exec(line);
    if (m) out.set(m[1], { pick: m[2] === '(no pick)' ? null : m[2] === 'keep today' ? 'today' : m[2].toLowerCase(), extra: m[4] || '', note: m[5] || '' });
  }
  return out;
}

/** Comments and the DECISIONS.md table. Nothing is guessed: a note is quoted, a missing pick stays open. */
export function records({ PAGE, TABS }, picks, date) {
  const who = PAGE.who || 'Claude', comments = {}, rows = [];
  const cell = s => String(s).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
  for (const i of itemsOf(TABS)) {
    const a = picks.get(String(i.id)) || { pick: null, extra: '', note: '' };
    const o = i.options.find(x => x.key === a.pick);
    if (a.pick && !o && !['today', 'skip'].includes(a.pick)) throw new Error(`${i.id}: there is no option ${L(a.pick)}`);
    const opts = i.options.filter(x => !x.ref && x !== o), rec = recOf(i);
    const over = mine => [...opts.map(x => `${L(x.key)} ${x.name}${x.pick ? mine : ''}`), ...(o && !i.skip ? ["today's" + (rec === 'today' ? mine : '')] : [])].join('; ');
    const picked = o ? `${L(o.key)} ${o.name}` : a.pick === 'skip' ? 'skipped' : a.pick === 'today' ? "today's" : 'not picked yet';
    const note = a.note ? `The owner: "${a.note}"` : '', extra = a.extra ? `${i.extra?.name || 'Also'}: ${a.extra}.` : '';
    comments[i.id] = [a.pick === null ? 'Not picked yet.' : `Decided: ${o ? `${picked}. ${o.text || ''}`.trim() : a.pick === 'skip' ? 'skipped, not built.' : "today's stays."}`, note, extra, over('') && `Passed over: ${over(` (${who}'s pick)`)}.`, o && i.risk ? `Known before building: ${i.risk}` : '', `_The owner's answer, ${date}._`].filter(Boolean).join('\n\n') + '\n';
    const mine = a.pick !== null && (o ? o.pick : rec === 'today') ? ' (mine)' : '';
    rows.push(`| ${/^\d+$/.test(i.id) ? '#' : ''}${i.id} ${cell(i.name)} | **${cell(picked)}**${mine} | ${cell(over(' (mine)'))} | ${cell([note, extra].filter(Boolean).join(' '))} |`);
  }
  return { comments, table: `## ${PAGE.title} (${date})\n\n"Mine" is what ${who} recommended.\n\n| Question | Picked | Passed over | Note |\n|---|---|---|---|\n${rows.join('\n')}\n` };
}

/** Writes the publishable copy; returns { files, perTab }. */
export function pack(dir, out) {
  const data = load(dir), bad = problems(data); if (bad.length) throw new Error(bad.join('\n'));
  mkdirSync(join(out, 'kit'), { recursive: true });
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const page = readFileSync(join(dir, 'index.html'), 'utf8').replace(/<title>[^<]*<\/title>/, () => `<title>${esc(data.PAGE.title)}</title>`)
    .replace(/(<meta name="claude:search" content=")[^"]*/, (_, a) => a + esc(data.PAGE.search || `${data.PAGE.title}. ${data.PAGE.intro}`));
  writeFileSync(join(out, 'index.html'), page);
  writeFileSync(join(out, 'data.js'), readFileSync(join(dir, 'data.js'), 'utf8').trimEnd() + '\nPAGE.packed = true;\n');
  const files = ['index.html', 'data.js'], perTab = {};
  for (const t of data.TABS) perTab[t.id] = {};
  for (const [f, tab] of filesOf(data.TABS)) {
    if (f.endsWith('.webp')) perTab[tab][f] = 'data:image/webp;base64,' + readFileSync(join(dir, f)).toString('base64');
    else { mkdirSync(dirname(join(out, f)), { recursive: true }); copyFileSync(join(dir, f), join(out, f)); files.push(f); }
  }
  for (const [id, o] of Object.entries(perTab)) { writeFileSync(join(out, `pack-${id}.js`), `Object.assign(window.PIX, ${JSON.stringify(o)});\n`); files.push(`pack-${id}.js`); }
  for (const f of data.PAGE.also || []) { cpSync(join(dir, f), join(out, f), { recursive: true }); files.push(f); } // what live pages load
  return { files, perTab };
}

/** Serves a folder on a free port. */
async function serve(dir) {
  const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json' }, missing = [];
  const root = resolve(dir), s = createServer((q, r) => {
    const f = resolve(root, '.' + decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!f.startsWith(root) || !existsSync(f)) { if (!q.url.startsWith('/favicon')) missing.push(q.url); r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f));
  });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${s.address().port}/`, missing, close: () => s.close() };
}

/** Drives the page at desktop and phone. Returns what is wrong, as sentences. */
export async function drive(dir, { shots } = {}) {
  const { loadPlaywright } = await import('./layout-sweep.mjs');
  const { TABS } = load(dir), bad = [], srv = await serve(dir);
  const pw = loadPlaywright().chromium, browser = await pw.launch({ channel: 'chrome' }).catch(() => pw.launch());
  if (shots) mkdirSync(shots, { recursive: true });
  try {
    await Promise.all([['desktop', { viewport: { width: 1360, height: 850 } }], ['phone', { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]].map(async ([nm, o]) => {
      const p = await (await browser.newContext(o)).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => bad.push(`${nm}: ${e.message}`));
      await p.goto(srv.url);
      for (const t of TABS) {
        await p.click(`[data-tab="${t.id}"]`); await p.waitForSelector(`#i${t.items[0].id}`);
        const n = await p.locator('[data-view]').count();
        for (let k = -1; k < n; k++) {
          if (k >= 0) await p.evaluate(k => document.querySelectorAll('[data-view]')[k].click(), k);
          bad.push(...(await p.evaluate(async () => {
            const out = [], im = [...document.querySelectorAll('main img')]; for (const i of im) i.loading = 'eager';
            await Promise.all(im.map(i => i.decode().catch(() => {}))); for (const i of im) if (!i.naturalWidth) out.push('a picture does not load: ' + i.alt);
            for (const f of document.querySelectorAll('.live iframe')) { const a = f.getBoundingClientRect(), b = f.parentElement.getBoundingClientRect(); if (['left', 'top', 'right', 'bottom'].some(s => Math.abs(a[s] - b[s]) > 2)) out.push('a live mock-up does not fill its box: ' + f.title); }
            const wide = document.documentElement.scrollWidth - innerWidth; if (wide > 0) out.push(`the page is ${wide}px wider than the screen`); return out;
          })).map(x => `${nm}, ${t.name}: ${x}`));
        }
        // A real click, so anything lying over the page is caught (a note field once did).
        const i = t.items[0]; await p.locator(`#i${i.id} .pick label`).first().click();
        if (!await p.locator(`#i${i.id} .pick input[type=radio]`).first().isChecked()) bad.push(`${nm}, ${t.name}: a pick does not stay`);
        if (shots) await p.screenshot({ path: join(shots, `${nm}-${t.id}.png`), fullPage: true });
      }
      const last = TABS.at(-1).items[0]; await p.locator(`#i${last.id} .note`).fill('a (short) note');
      await p.click('#fill'); await p.click('#copy'); await p.waitForSelector('#outd[open]');
      const got = parsePicks(await p.locator('#outt').inputValue()), all = itemsOf(TABS);
      if (all.some(i => !got.get(String(i.id))?.pick)) bad.push(`${nm}: the copied text does not hold every pick`);
      if (got.get(String(last.id))?.note !== 'a (short) note') bad.push(`${nm}: the note is not in the copied text`);
      await p.click('#outc');
      if (nm === 'desktop') { // every clip and sound really plays
        const clips = [...filesOf(TABS).keys()].filter(f => /\.mp[34]$/.test(f));
        for (let k = 0; k < clips.length; k += 6) bad.push(...(await p.evaluate(fs => Promise.all(fs.map(async f => {
          const m = document.createElement(f.endsWith('3') ? 'audio' : 'video'); m.muted = true; m.src = f;
          try { await Promise.race([m.play(), new Promise((_, no) => setTimeout(no, 6000, 'too slow'))]); } catch (e) { return `${f} does not play: ${e}`; }
          await new Promise(r => setTimeout(r, 400)); const ok = m.currentTime > 0.1; m.pause(); return ok ? '' : `${f} does not move`;
        })), clips.slice(k, k + 6))).filter(Boolean));
      }
      await p.context().close();
    }));
  } finally { await browser.close(); srv.close(); }
  return [...new Set([...bad, ...srv.missing.map(u => `not found: ${u}`)])];
}

const SAMPLE = `// The questions of this round. The fields: references/pick-page.md. Text is plain text, one or two short sentences.
const PAGE = {
  title: 'Picks for <the product>',
  intro: 'Every picture is the real product with the option laid over it. None of it is built. Click a picture to see it large, then use the arrow keys to switch between today and each option.',
  key: 'picks-<date>-<round>',            // where this browser keeps the answers: never change it once the page is out
  issues: '',                             // 'https://github.com/<owner>/<repo>/issues/': a number as id then links there
  // scheme: 'dark', fonts: 'https://fonts.googleapis.com/css2?family=...',
  // theme: { bg: '', panel: '', line: '', ink: '', dim: '', accent: '', 'accent-ink': '', body: '', display: '' },
  // also: ['kit/kit.css', 'kit/kit.js'],  // what live mock-ups load
};
const TABS = [
  { id: 'open', name: 'Open decisions', lead: '', items: [
    { id: '1', name: 'The save button', ask: 'What is wrong today, in one sentence.', today: 'Grey, below the fold.',
      views: [{ key: 'desk', name: 'Desktop' }, { key: 'phone', name: 'Phone' }],
      options: [{ key: 'a', name: 'Docked', text: 'Always above the tab bar.', pick: true }, { key: 'b', name: 'In the title', text: 'Beside the name.' }],
      why: 'It is where the thumb is.', risk: 'It covers the last row while you scroll.' },
  ] },
];
`;

async function main([cmd, a, b, c, ...rest]) {
  const dir = a && resolve(a);
  if (cmd === 'new' && dir) {
    mkdirSync(join(dir, 'kit'), { recursive: true }); copyFileSync(join(HERE, 'picks-page.html'), join(dir, 'index.html'));
    if (!existsSync(join(dir, 'data.js'))) writeFileSync(join(dir, 'data.js'), SAMPLE);
    console.log(`${dir}: write the questions in data.js and the pictures in kit/<id>-<today|a|b>-<view>.webp, then: picks.mjs check`);
  } else if (cmd === 'check' && dir) {
    const data = load(dir), need = filesOf(data.TABS), bad = [...problems(data), ...[...need.keys()].filter(f => !existsSync(join(dir, f))).map(f => `missing file: ${f}`)];
    if (!bad.length) bad.push(...await drive(dir, { shots: b === '--shots' ? resolve(c) : undefined }));
    console.log(`${itemsOf(data.TABS).length} questions, ${need.size} files: ${bad.length ? `${bad.length} problem(s)\n- ${bad.join('\n- ')}` : 'ready'}`);
    if (bad.length) process.exitCode = 1;
  } else if (cmd === 'pack' && dir && b) {
    const { files, perTab } = pack(dir, resolve(b)); for (const [id, o] of Object.entries(perTab)) if (Object.keys(o).length > 200) console.log(`tab ${id} packs ${Object.keys(o).length} pictures: split it, so the page can be shared outside the account`);
    if (files.length > MAX_FILES) console.log(`${files.length} files: more than one upload takes (${MAX_FILES}); send the rest in a second one`);
    console.log(`publish these from ${resolve(b)}:\n${files.join('\n')}`);
  } else if (cmd === 'record' && dir && b && c) {
    const data = load(dir), picks = parsePicks(readFileSync(b, 'utf8')), out = resolve(c), ids = new Set(itemsOf(data.TABS).map(i => String(i.id))); mkdirSync(out, { recursive: true });
    const strange = [...picks.keys()].filter(k => !ids.has(k)); if (strange.length) throw new Error(`not questions of this round: ${strange.join(' ')}`);
    const { comments, table } = records(data, picks, new Date().toLocaleDateString('sv')); for (const [id, t] of Object.entries(comments)) writeFileSync(join(out, id + '.md'), t); writeFileSync(join(out, 'decisions.md'), table);
    const by = f => [...ids].filter(id => f(picks.get(id))).join(' ') || 'none';
    console.log(`written to ${out}\nwith a note, read each one before posting: ${by(p => p?.note)}\nnot picked: ${by(p => !p?.pick)}`);
  } else { console.error('usage: picks.mjs new <dir> | check <dir> [--shots <out>] | pack <dir> <out> | record <dir> <picks.txt> <out>'); process.exitCode = 1; }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
