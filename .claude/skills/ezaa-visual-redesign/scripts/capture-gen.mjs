// Photographs the whole product: writes one playwright-cli run-code script per theme, role and device
// class, for capture-run.sh to execute (claude-workflow#24). Shared: change it in claude-workflow.
//
//   BASE=http://127.0.0.1:4176 OUT=<shots dir> RUNS=<scripts dir> node capture-gen.mjs
//     THEMES=light     only these themes        ROLES=visitor   only these roles
//     EXTRA=1          adds the extra runs of capture.config.mjs (a right-to-left language…)
//   sh capture-run.sh <scripts dir> desktop|mobile      then runs them
//
// This repo's own: capture.config.mjs (sizes, roles, themes, storage keys) and capture.steps.js (how
// each page and dialog is reached). BASE is a throwaway server, never production or the owner's.
// Shots land in OUT/<theme folder>/<w>x<h>/<role>-<step>.jpg.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

/** Every run the config asks for: { role, theme, cls, locale, sizes, dir }. */
export function plan(cfg, { themes, roles, extra } = {}) {
  const runs = [];
  const pick = (all, only) => (only?.length ? all.filter(x => only.includes(x)) : all);
  const ROLES = pick(cfg.ROLES, roles);
  for (const theme of pick(Object.keys(cfg.THEMES), themes)) for (const role of ROLES) for (const cls of Object.keys(cfg.SIZES))
    runs.push({ role, theme, cls, locale: null, sizes: cfg.SIZES[cls], dir: cfg.THEMES[theme] });
  if (extra) for (const x of cfg.EXTRA || []) for (const role of ROLES) for (const cls of Object.keys(x.sizes || cfg.SIZES))
    runs.push({ role, theme: x.theme, cls, locale: x.locale ?? null, sizes: (x.sizes || cfg.SIZES)[cls], dir: x.dir });
  return runs;
}

/** The script for one run. A function as the replacement, so a `$&` in the steps stays itself. */
export function script(core, steps, run, { base, out, storage = {}, vars = {} }) {
  const cfg = { base, role: run.role, theme: run.theme, locale: run.locale, cls: run.cls, sizes: run.sizes, out, storage, vars };
  const body = steps.slice(steps.indexOf('({')).trim().replace(/;$/, '');
  return core.slice(core.indexOf('async page')).replace('__CFG__', () => JSON.stringify(cfg)).replace('__STEPS__', () => body);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const cfg = await import(pathToFileURL(resolve(process.env.CAPTURE_CONFIG || join(HERE, 'capture.config.mjs'))).href);
  const steps = readFileSync(resolve(process.env.CAPTURE_STEPS || join(HERE, 'capture.steps.js')), 'utf8');
  const core = readFileSync(join(HERE, 'capture-core.js'), 'utf8');
  const { BASE = cfg.BASE, OUT, RUNS, THEMES, ROLES, EXTRA } = process.env;
  if (!OUT || !RUNS || !BASE) { console.error('Set OUT (screenshots), RUNS (generated scripts) and BASE (your throwaway server).'); process.exit(2); }
  const list = v => (v ? v.split(',').map(s => s.trim()).filter(Boolean) : undefined);
  mkdirSync(RUNS, { recursive: true });
  for (const run of plan(cfg, { themes: list(THEMES), roles: list(ROLES), extra: Boolean(EXTRA) })) {
    const out = resolve(OUT, run.dir).replace(/\\/g, '/');
    for (const [w, h] of run.sizes) mkdirSync(join(out, `${w}x${h}`), { recursive: true });
    const name = `${run.dir}-${run.role}-${run.cls}`;
    writeFileSync(join(RUNS, `${name}.js`), script(core, steps, run, { base: BASE, out, storage: cfg.storage?.(run) || {}, vars: cfg.VARS || {} }));
    console.log(name);
  }
}
