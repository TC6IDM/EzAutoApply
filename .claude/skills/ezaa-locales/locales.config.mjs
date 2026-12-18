// Where this repo keeps its languages. Yours: a sync never touches it.
export const DIR = 'locales';            // one flat JSON file per language: { "<key>": "text" } or { "<key>": { "one": "…", "other": "…" } }
export const SOURCE = 'en';              // the language the others follow; its file is <SOURCE>.json
export const PLACEHOLDER = /\{(\w+)\}/g; // {name}: what must survive in every language
// The repo's own check that also reads the source code for untranslated text, if it has one. '' : only the files are checked.
export const OWN_CHECK = '';
