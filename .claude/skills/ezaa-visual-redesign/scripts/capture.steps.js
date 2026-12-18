// How each page and dialog of THIS repo is reached, for a whole-app capture. A sync never touches
// this file. It is pasted into the browser run as it is: no imports, one object in parentheses.
//
// h = { page, CFG, step, shot, settle, sleep, call, click, open, closeDialogs, size }
//   step(name, reach, full = true)  reach() gets there, then a JPEG; full = false for a dialog or a first screen
//   open('/path')   click('css')   call(fn, arg) runs fn in the page   CFG.role, CFG.theme, CFG.locale, CFG.vars
// Never await something in the page that resolves only when a dialog closes: it hangs the run.
({
  // Once per run, before the sizes: sign CFG.role in.
  async start(h) {},

  // Once per size.
  async each(h) {
    await h.step('01-home', () => h.open('/'));
    await h.step('02-home-first-screen', () => h.open('/'), false);
  },
})
