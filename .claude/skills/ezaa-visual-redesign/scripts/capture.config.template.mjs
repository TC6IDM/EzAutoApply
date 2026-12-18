// What capture-gen.mjs needs to know about THIS repo. A sync never touches this file.

export const BASE = 'http://127.0.0.1:4176';   // a throwaway server: never production, never the owner's port

// The review sizes per device class. `mobile` opens as a real phone (touch, mobile viewport).
export const SIZES = {
  desktop: [[1440, 900], [1200, 675], [1024, 576]],
  mobile: [[768, 1024], [425, 812], [390, 844], [375, 667], [320, 568]],
};

export const ROLES = ['visitor'];              // who is looking; capture.steps.js signs each one in
export const THEMES = { light: 'light' };      // theme -> its folder; add dark: 'dark' when there is one

// Runs made only with EXTRA=1, at fewer sizes: a right-to-left or a long-worded language.
//   [{ locale: 'ar', theme: 'light', dir: 'arabic', sizes: { desktop: [[1440, 900]], mobile: [[390, 844]] } }]
export const EXTRA = [];

/** The localStorage keys that set the theme and language before the first paint. */
export const storage = run => ({
  // theme: run.theme,
  // ...(run.locale ? { locale: run.locale } : {}),
});

export const VARS = {};                        // anything else capture.steps.js needs, as CFG.vars
