// blocked-sheet.mjs: how an issue's blockers are read, with no GitHub call; and the stay-awake hook
// never fails a session. Run: node --test .claude/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { blockedLines, cause, classify, invokedDirectly, options, sheet, fieldOptions, blockedOn, fieldPlan, fieldChanges, BLOCKED_ON } from '../skills/ezaa-issues/blocked-sheet.mjs';
import * as config from '../skills/ezaa-issues/config.mjs';

const opts = options({
  owner: 'the owner', issues: { 73: 'the store account (#73)' }, causes: [{ re: 'app store connect', is: 'the store account (#73)' }],
  labels: { 'post-launch': 'the launch' },
}, { 'who:you': [], 'who:claude': [], 'who:together': [], 'who:lawyer': [] });
const issue = (number, labels, body = '', extra = {}) => ({ number, title: `Issue ${number}`, url: '', body, labels: { nodes: labels.map(name => ({ name })) }, blockedBy: { nodes: [] }, milestone: null, parent: null, subIssuesSummary: { total: 0, completed: 0 }, ...extra });
const open = new Set([10, 73]);
const row = (i, titleOf) => classify(i, open, titleOf, opts);

test('a "Blocked by" line gives its text and the issues it names', () => {
  assert.deepEqual(blockedLines('**Blocked by #10** and the lawyer.\nOther text'), [{ text: '#10 and the lawyer', refs: [10] }]);
  assert.equal(cause('the App Store Connect record.', opts.causes), 'the store account (#73)');
  assert.equal(cause('the store listings. More words here.', opts.causes), 'the store listings');
});

test('an open blocker blocks, a closed one does not, and each is named once', () => {
  assert.equal(row(issue(1, ['who:claude'], 'Blocked by #11 (closed).')).blocked, false);
  assert.deepEqual(row(issue(2, ['who:claude'], 'Blocked by #10.'), () => 'Ten').reasons, ['issue #10 (Ten)']);
  assert.deepEqual(row(issue(3, [], 'Blocked by App Store Connect.', { blockedBy: { nodes: [{ number: 73, state: 'OPEN' }] } })).reasons, ['the store account (#73)']);
  assert.deepEqual(row(issue(4, ['post-launch'])).reasons, ['the launch']);
  assert.deepEqual(row(issue(5, ['status:blocked'])).reasons, ['marked blocked, reason not written on the issue']);
  assert.deepEqual(row(issue(6, ['status:needs-decision', 'who:you'])).reasons, ['a decision by the owner']);
});

test('the sheet counts the work, groups what is free, and leaves itself out', () => {
  const text = sheet([row(issue(2, ['who:claude'], 'Blocked by #10.')), row(issue(7, ['who:you'])), row(issue(8, ['status:dashboard'])), row(issue(9, ['type:epic']))], new Date(0), opts);
  assert.match(text, /1 blocked\*\*, \*\*1 not blocked/);
  assert.match(text, /\*\*For the owner\*\* \(1\)/);
  assert.ok(!text.includes('#8 '), 'the sheet itself is not listed');
});

test('each issue goes under one "Blocked on" option, the strongest of its reasons first', () => {
  const on = i => blockedOn(row(i), opts);
  assert.equal(on(issue(20, ['who:claude'])), 'Nothing: workable');
  assert.equal(on(issue(21, [])), 'Nothing: workable', 'nobody named: anyone may take it');
  assert.equal(on(issue(22, ['who:you'])), 'The owner');
  assert.equal(on(issue(23, ['who:together'])), 'A real device or production');
  assert.equal(on(issue(24, ['who:lawyer'])), 'A lawyer');
  assert.equal(on(issue(25, ['who:claude', 'status:claude-part-done'])), 'The owner', "Claude's part done: the person's");
  assert.equal(on(issue(26, ['who:claude'], 'Blocked by #10.')), 'Another issue');
  assert.equal(on(issue(27, ['status:needs-decision', 'who:you'], 'Blocked by #10.')), 'A decision', 'a decision outranks another issue');
  assert.equal(on(issue(28, ['post-launch', 'status:needs-decision'])), 'An account or company step', 'a step outside the code outranks all');
  assert.equal(on(issue(29, [], 'Blocked by App Store Connect.')), 'An account or company step');
  assert.equal(on(issue(30, ['status:blocked'], 'Blocked by the vendor sending the file.')), 'A reason written on the issue');
  assert.equal(on(issue(31, ['type:epic'])), null, 'parents stay off the field');
  assert.equal(on(issue(32, ['inbox'])), null);
});

test('a repo names its own steps as options of their own, and its owner', () => {
  const mine = options({ owner: 'the maintainer', issues: { 73: 'the store account (#73)' }, labels: { 'status:needs-plan-update': 'the plan first' },
    options: [['The store account', 'RED', 'The store account (#73).']], on: { 'the store account (#73)': 'The store account', 'the plan first': 'A plan update' } },
  { 'who:you': [], 'who:claude': [], 'who:together': [], 'who:lawyer': [] });
  const names = fieldOptions(mine).map(o => o.name);
  assert.deepEqual(names, ['Nothing: workable', 'A decision', 'Another issue', 'The store account', 'A plan update', 'A reason written on the issue', 'The maintainer', 'A real device or production', 'A lawyer'],
    'every step has its own option, so no generic step column; the plan update is there because BLOCKED.on names it');
  const r = i => classify(i, open, () => '', mine);
  assert.equal(blockedOn(r(issue(40, [], '', { blockedBy: { nodes: [{ number: 73, state: 'OPEN' }] } })), mine), 'The store account');
  assert.equal(blockedOn(r(issue(41, ['status:needs-plan-update'])), mine), 'A plan update');
  assert.equal(blockedOn(r(issue(42, ['status:needs-plan-update', 'status:needs-decision'])), mine), 'A decision', 'a decision outranks a plan update');
  assert.equal(blockedOn(r(issue(43, ['who:you'])), mine), 'The maintainer');
});

test('a repo gets only the options it has a use for, in its own words', () => {
  const plain = options({}, { 'who:you': [], 'who:claude': [] });
  assert.deepEqual(fieldOptions(plain).map(o => o.name), ['Nothing: workable', 'A decision', 'Another issue', 'A reason written on the issue', 'The owner'],
    'no who:together, no who:lawyer, no steps: only the core');
  const mine = options({ labels: { 'status:needs-build': 'a build the owner runs' }, options: [['A build the owner runs', 'PURPLE', 'status:needs-build.']], on: { 'a build the owner runs': 'A build the owner runs' },
    generic: { device: ['Ears, a phone or a Stake session', 'who:together: speakers, a phone, a Stake session.'], written: false } },
  { 'who:you': [], 'who:claude': [], 'who:together': [] });
  const names = fieldOptions(mine).map(o => o.name);
  assert.deepEqual(names, ['Nothing: workable', 'A decision', 'Another issue', 'A build the owner runs', 'The owner', 'Ears, a phone or a Stake session']);
  assert.equal(fieldOptions(mine).find(o => o.name.startsWith('Ears')).color, 'BLUE', 'a renamed option keeps its colour');
  const r = i => classify(i, open, () => '', mine);
  assert.equal(blockedOn(r(issue(50, ['status:needs-build', 'who:claude'])), mine), 'A build the owner runs');
  assert.equal(blockedOn(r(issue(51, ['who:together'])), mine), 'Ears, a phone or a Stake session');
  assert.equal(blockedOn(r(issue(52, ['who:lawyer'])), mine), 'The owner', 'no lawyer option here: the owner');
  assert.equal(blockedOn(r(issue(53, ['status:blocked'], 'Blocked by the vendor.')), mine), 'The owner', 'a written reason with its option dropped still lands on a column');
  assert.equal(fieldOptions(options({}, {})).length, Object.keys(BLOCKED_ON).length - 2, 'no labels known: every option but the step and the plan');
});

test('the field is made, or its options rewritten, only when they differ; only changed open cards are written', () => {
  const want = fieldOptions(options({}, {}));
  assert.equal(fieldPlan(want, null), 'create');
  assert.equal(fieldPlan(want, { options: want.map(o => ({ name: o.name })) }), null);
  assert.equal(fieldPlan(want, { options: [{ name: 'Nothing: workable' }] }), 'options');
  const wanted = new Map([[1, 'A decision'], [2, 'Another issue'], [3, 'The owner']]);
  const items = [
    { id: 'a', repo: 'o/r', number: 1, state: 'OPEN', value: 'A decision' },
    { id: 'b', repo: 'o/r', number: 2, state: 'OPEN', value: 'A decision' },
    { id: 'c', repo: 'o/r', number: 3, state: 'CLOSED', value: null },
    { id: 'd', repo: 'o/other', number: 2, state: 'OPEN', value: null },
    { id: 'e', repo: 'o/r', number: 9, state: 'OPEN', value: null },
  ];
  assert.deepEqual(fieldChanges(items, wanted, 'o/r'), [{ itemId: 'b', number: 2, from: 'A decision', to: 'Another issue' }]);
});

test('this repo\'s BLOCKED maps reasons only onto options the field has', () => {
  const mine = options(config.BLOCKED);
  const names = new Set(fieldOptions(mine).map(o => o.name));
  assert.equal(names.size, fieldOptions(mine).length, 'no option named twice');
  for (const [reason, option] of Object.entries(mine.on)) assert.ok(names.has(option), `BLOCKED.on["${reason}"] is "${option}", which is not an option`);
  for (const o of mine.options) assert.ok(Array.isArray(o) && o.length === 3 && /^[A-Z]+$/.test(o[1]), `BLOCKED.options entries are [name, COLOUR, description]: ${JSON.stringify(o)}`);
});

test('it runs however its path is written, and not when imported', () => {
  const script = fileURLToPath(new URL('../skills/ezaa-issues/blocked-sheet.mjs', import.meta.url));
  const spaced = resolve('a folder', 'blocked-sheet.mjs');
  assert.equal(invokedDirectly(pathToFileURL(script).href, script), true);
  assert.equal(invokedDirectly(pathToFileURL(spaced).href, spaced), true, 'a path with a space');
  assert.equal(invokedDirectly(pathToFileURL(script).href, resolve('other.mjs')), false);
});

test('the stay-awake hook says nothing and never fails a session', () => {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('../hooks/stay-awake.mjs', import.meta.url))], { encoding: 'utf8', env: { ...process.env, LET_MAC_SLEEP: '1' } });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout + r.stderr, '');
});
