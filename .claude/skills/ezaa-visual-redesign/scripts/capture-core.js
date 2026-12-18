// One capture run, executed inside playwright-cli (run-code). capture-gen.mjs fills in CFG (role,
// theme, language, sizes, output folder) and STEPS (this repo's capture.steps.js: how each page and
// dialog is reached). Each step opens something and saves a JPEG per size; a step that fails is
// logged as FAIL and the run goes on. Shared: change it in claude-workflow.
async page => {
  const CFG = __CFG__;
  const STEPS = __STEPS__;
  const log = [];
  let size = CFG.sizes[0];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // Time shots off the page's state, never the clock alone: requests, busy marks, fonts, then a beat.
  const settle = async (ms = 450) => {
    await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 5000 }).catch(() => {});
    await page.evaluate(() => document.fonts && document.fonts.ready.then(() => true)).catch(() => {});
    await sleep(ms);
  };
  const closeDialogs = async () => {
    await page.keyboard.press('Escape').catch(() => {});
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())).catch(() => {});
    await sleep(120);
  };
  const say = (what, name, e) => log.push(`${what} ${size[0]}x${size[1]} ${name}${e ? `: ${String(e.message).slice(0, 160)}` : ''}`);
  const shot = async (name, full = true) => {
    const file = `${CFG.out}/${size[0]}x${size[1]}/${CFG.role}-${name}.jpg`;
    try {
      await page.screenshot({ path: file, fullPage: full, type: 'jpeg', quality: 80, animations: 'disabled', caret: 'hide' });
      say('ok', name);
    } catch (e) { say('FAIL', name, e); }
  };
  // step(name, how to get there, full page?): false for a dialog or a first screen (viewport only).
  const step = async (name, reach, full = true) => {
    try { await reach(); await settle(); await shot(name, full); } catch (e) { say('FAIL', name, e); }
    await closeDialogs();
  };
  const call = (fn, arg) => page.evaluate(fn, arg);
  const click = sel => page.evaluate(s => { const el = document.querySelector(s); if (!el) throw new Error('missing ' + s); el.click(); }, sel);
  const open = path => page.goto(CFG.base + path);
  const h = { page, CFG, step, shot, settle, sleep, call, click, open, closeDialogs, get size() { return size; } };

  // A fresh start: storage holds the theme and the language before the first paint.
  await page.context().clearCookies();
  await page.setViewportSize({ width: size[0], height: size[1] });
  await open('/');
  await page.evaluate(keys => { localStorage.clear(); for (const [k, v] of Object.entries(keys)) localStorage.setItem(k, v); }, CFG.storage);
  await page.reload();
  await settle(800);
  try { if (STEPS.start) await STEPS.start(h); }
  catch (e) { say('FAIL', 'start', e); return log.join('\n'); }

  for (size of CFG.sizes) {
    await page.setViewportSize({ width: size[0], height: size[1] });
    await sleep(200);
    await STEPS.each(h);
  }
  return log.join('\n');
}
