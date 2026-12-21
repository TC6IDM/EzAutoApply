#!/usr/bin/env node
// What is blocked, by what exactly, and what is not (claude-workflow#24). Reads the open issues and
// works the answer out from what the board already holds: GitHub's "blocked by" links, "Blocked by …"
// lines in bodies, the status: labels, who: for who can take the rest, and hand-offs
// (status:claude-part-done).
//
//   node blocked-sheet.mjs              # the sheet, as Markdown, to stdout
//   node blocked-sheet.mjs --issue 12   # writes it into that issue's body
//   node blocked-sheet.mjs --issue      # the same, into config.mjs's BLOCKED.issue
//   node blocked-sheet.mjs --json       # the rows, for anything else
//   node blocked-sheet.mjs --board      # only the board's "Blocked on" field (--issue writes it too) [--dry]
//
// Read-only on GitHub except --issue, which replaces the body of the one issue named, and --board / --issue,
// which write only the Project's "Blocked on" field (claude-workflow#27; `work.mjs tidy` runs it as well).
// What is this repo's own (the sheet's issue, who the who: labels are, the issues that stand for an
// account, extra labels that block, the board options of its own) is BLOCKED in config.mjs; everything in it is optional.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gh } from './gh.mjs';
import * as config from './config.mjs';

const WHO = { 'who:claude': 'Claude', 'who:you': 'the owner', 'who:together': 'together (a real device or an account)' };

/** config.mjs's BLOCKED with every part filled in. */
export function options(blocked = config.BLOCKED, labels = config.LABELS) {
  const b = blocked || {};
  return {
    issue: b.issue || null, who: b.who || WHO, owner: b.owner || 'the owner', issues: b.issues || {}, causes: b.causes || [], labels: b.labels || {}, skip: b.skip || ['inbox', 'status:dashboard'],
    on: b.on || {}, options: b.options || [], field: b.field !== false, generic: b.generic || {},
    labelNames: Object.keys(labels || {}),
  };
}

export function fetchOpenIssues() {
  const issues = [];
  let after = null;
  do {
    const query = `query($owner:String!,$name:String!,$after:String){repository(owner:$owner,name:$name){issues(states:OPEN,first:100,after:$after){pageInfo{hasNextPage endCursor} nodes{number title body url labels(first:30){nodes{name}} assignees(first:5){nodes{login}} milestone{title} parent{number title state} blockedBy(first:20){nodes{number title state}} subIssuesSummary{total completed}}}}}`;
    const args = ['api', 'graphql', '-f', `query=${query}`, '-f', `owner=${config.OWNER}`, '-f', `name=${config.REPO_NAME}`];
    if (after) args.push('-f', `after=${after}`);
    const page = JSON.parse(gh(args)).data.repository.issues;
    issues.push(...page.nodes);
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after);
  return issues;
}

/** "Blocked by …" lines in a body: the text, and the issue numbers it names. */
export function blockedLines(body = '', causes = []) {
  return String(body).split('\n').map(line => line.replace(/^[\s>-]+/, '').replace(/\*\*/g, '').trim())
    .filter(line => /^blocked( by|:)/i.test(line))
    .map(line => ({ text: cause(line.replace(/^blocked( by)?:?\s*/i, ''), causes), refs: [...line.matchAll(/#(\d+)/g)].map(m => Number(m[1])) }));
}

/** A written reason, named the way the sheet groups it: the account or step it waits on, else its first sentence. */
export function cause(text, causes = []) {
  for (const { re, is } of causes) if (new RegExp(re, 'i').test(text)) return is;
  const first = text.split(/(?<=[.;])\s/)[0].replace(/[.;]$/, '');
  return first.length > 100 ? first.slice(0, 99) + '…' : first;
}

/**
 * One issue's row: whether it is blocked, each reason, and who can take it.
 * `openNumbers` is the set of open issue numbers, so a "Blocked by #N" whose #N
 * is closed no longer blocks.
 */
export function classify(issue, openNumbers, titleOf = () => '', opts = options()) {
  const labels = new Set(issue.labels.nodes.map(label => label.name));
  const reasons = [];
  const name = n => opts.issues[n] || `issue #${n}${titleOf(n) ? ` (${titleOf(n)})` : ''}`;
  const seen = new Set();
  for (const blocker of issue.blockedBy?.nodes || []) if (blocker.state === 'OPEN' && !seen.has(blocker.number)) { seen.add(blocker.number); reasons.push(name(blocker.number)); }
  for (const line of blockedLines(issue.body, opts.causes)) {
    const open = line.refs.filter(n => openNumbers.has(n) && !seen.has(n));
    open.forEach(n => { seen.add(n); reasons.push(name(n)); });
    if (!open.length && !line.refs.some(n => seen.has(n)) && (labels.has('status:blocked') || !line.refs.length)) reasons.push(line.text);
  }
  if (labels.has('status:needs-decision')) reasons.push(`a decision by ${opts.owner}`);
  for (const [label, why] of Object.entries(opts.labels)) if (labels.has(label) && !reasons.includes(why)) reasons.push(why);
  if (labels.has('status:blocked') && !reasons.length) reasons.push('marked blocked, reason not written on the issue');
  const who = Object.keys(opts.who).filter(label => labels.has(label)).map(label => opts.who[label]);
  return {
    number: issue.number, title: issue.title, url: issue.url,
    epic: labels.has('type:epic'), inbox: opts.skip.some(label => labels.has(label)),
    blocked: reasons.length > 0, reasons: [...new Set(reasons)],
    handedOff: labels.has('status:claude-part-done'),
    who: who.length ? who : ['nobody named'],
    whoLabels: [...labels].filter(label => label.startsWith('who:')),
    milestone: issue.milestone?.title || 'no milestone',
    parent: issue.parent?.number || null,
    progress: issue.subIssuesSummary?.total ? `${issue.subIssuesSummary.completed}/${issue.subIssuesSummary.total}` : null,
  };
}

// ---- the board's "Blocked on" field (claude-workflow#27) ----
// Every open issue under one option, so a board view with its columns by this field sorts the work by what
// each issue waits for. The field is made for each repo (the owner, 2026-12-20: "the blockers board should be
// custom … to be relevant to what is being blocked"):
//   - the generic options a repo has a use for: workable, a decision, another issue, a reason written on the
//     issue and the owner always; "a real device or production" only with a who:together label, "a lawyer" only
//     with who:lawyer, "an account or company step" only for a step with no option of its own, "a plan update"
//     only when BLOCKED.on names it;
//   - BLOCKED.generic renames one in the repo's words ({ device: ['A Stake session', 'description'] }) or drops it (false);
//   - BLOCKED.options are the repo's own ([name, colour, description]), BLOCKED.on maps reasons onto them.
// The field is wholly worked out from the issues, so its options may be rewritten whenever they differ.
export const FIELD = 'Blocked on';
export const BLOCKED_ON = {
  workable: ['Nothing: workable', 'GREEN', 'Not blocked: whoever it names can take it now.'],
  decision: ['A decision', 'YELLOW', 'status:needs-decision: the owner decides first.'],
  issue: ['Another issue', 'ORANGE', 'An open issue it is blocked by (a link or a "Blocked by #N" line).'],
  step: ['An account or company step', 'RED', 'A step outside the code: an account, a company, a launch.'],
  plan: ['A plan update', 'PURPLE', 'The plan or spec is updated first.'],
  written: ['A reason written on the issue', 'GRAY', 'Blocked, for the reason the issue gives.'],
  owner: ['The owner', 'BLUE', "Not blocked, but the owner's to do (who:you, or Claude's part done)."],
  device: ['A real device or production', 'BLUE', 'who:together: a real phone, a Mac or production.'],
  lawyer: ['A lawyer', 'PINK', 'who:lawyer.'],
};
const ORDER = ['workable', 'decision', 'issue', '*', 'step', 'plan', 'written', 'owner', 'device', 'lawyer'];
const ownerOption = opts => opts.owner.charAt(0).toUpperCase() + opts.owner.slice(1);

/** The reasons that stand for a step outside the code: what BLOCKED.issues, .causes and .labels name. */
const stepReasons = opts => new Set([...Object.values(opts.issues), ...opts.causes.map(c => c.is), ...Object.values(opts.labels)]);

/** The generic options this repo has a use for, in its own words: { key: [name, colour, description] }. */
export function genericOptions(opts = options()) {
  const has = label => !opts.labelNames.length || opts.labelNames.includes(label);
  const named = new Set(Object.values(opts.on));
  const relevant = {
    workable: true, decision: true, issue: true, written: true, owner: true, plan: false,
    step: [...stepReasons(opts)].some(reason => !opts.on[reason]),
    device: has('who:together'),
    lawyer: has('who:lawyer'),
  };
  const out = {};
  for (const [key, def] of Object.entries(BLOCKED_ON)) {
    const base = key === 'owner' ? [ownerOption(opts), def[1], def[2].replace('the owner', opts.owner)] : def;
    const mine = opts.generic[key];
    if (mine === false) continue;
    const option = Array.isArray(mine) ? [mine[0], base[1], mine[1] ?? base[2]] : base;
    if (relevant[key] || named.has(option[0])) out[key] = option;
  }
  return out;
}

/** The field's options for this repo, in board order: [{ name, color, description }]. */
export function fieldOptions(opts = options()) {
  const g = genericOptions(opts);
  return ORDER.flatMap(key => (key === '*' ? opts.options : g[key] ? [g[key]] : [])).map(([name, color, description]) => ({ name, color, description }));
}

/** The option a classify() row goes under; null for a parent, the Inbox or a dashboard issue. */
export function blockedOn(row, opts = options()) {
  if (row.epic || row.inbox) return null;
  const g = genericOptions(opts);
  const n = key => g[key]?.[0];
  const steps = stepReasons(opts);
  const mine = opts.options.map(([name]) => name);
  // What a blocked issue goes under: the strongest of its reasons, in this order.
  const rank = [...mine, n('step'), n('decision'), n('issue'), n('plan'), n('written')].filter(Boolean);
  const optionOf = reason => opts.on[reason]
    || (steps.has(reason) && n('step') ? n('step')
      : reason === `a decision by ${opts.owner}` ? n('decision')
        : reason.startsWith('issue #') ? n('issue') : n('written'));
  if (row.reasons.length) {
    const picks = row.reasons.map(optionOf).filter(Boolean);
    const at = name => (rank.indexOf(name) < 0 ? 99 : rank.indexOf(name));
    return picks.sort((a, b) => at(a) - at(b))[0] || n('written') || n('owner');
  }
  const labels = row.whoLabels || [];
  const person = () => (labels.includes('who:lawyer') && n('lawyer') ? n('lawyer') : labels.includes('who:together') && n('device') ? n('device') : n('owner'));
  if (row.handedOff) return person();
  // Claude's, or no who: label at all (anyone may take it).
  if (labels.includes('who:claude') || !labels.length || row.who.includes('Claude')) return n('workable');
  return person();
}

/** What the field itself needs: 'create' (none), 'options' (its options differ from `want`), or null. */
export function fieldPlan(want, field) {
  if (!field) return 'create';
  return (field.options || []).map(o => o.name).join('|') === want.map(o => o.name).join('|') ? null : 'options';
}

/**
 * The cards whose value must change: [{ itemId, number, from, to }]. `items` are the board's cards
 * ({ id, repo, number, state, value }); only this repo's open issues are touched, and only when they differ.
 */
export function fieldChanges(items, wanted, repo) {
  return items.filter(i => i.state === 'OPEN' && (!repo || !i.repo || i.repo === repo) && wanted.get(i.number) && wanted.get(i.number) !== i.value)
    .map(i => ({ itemId: i.id, number: i.number, from: i.value || null, to: wanted.get(i.number) }));
}

const optionInput = list => `[${list.map(o => `{ name: ${JSON.stringify(o.name)}, color: ${o.color}, description: ${JSON.stringify(o.description || '')} }`).join(', ')}]`;
const gqlRead = (query, vars = {}) => JSON.parse(gh(['api', 'graphql', '-f', `query=${query}`, ...Object.entries(vars).flatMap(([k, v]) => [typeof v === 'number' ? '-F' : '-f', `${k}=${v}`])])).data;
// Setting a value or the options twice is the same as once (repeatable); making the field is not.
const gqlWrite = (query, repeatable = true) => JSON.parse(gh(['api', 'graphql', '-f', `query=${query}`], { repeatable })).data;

/**
 * Writes the board's "Blocked on" field for every open issue whose value changed: the field made the first
 * time, its options brought to fieldOptions() when they differ. Touches nothing else. Returns a summary line.
 */
export function syncField(rows, { dry = false, opts = options(), owner = config.OWNER, number = config.PROJECT, repo = config.REPO } = {}) {
  if (!opts.field) return `${FIELD}: off (BLOCKED.field = false)`;
  if (!number) return `${FIELD}: no PROJECT in config.mjs`;
  const want = fieldOptions(opts);
  const wanted = new Map(rows.map(row => [row.number, blockedOn(row, opts)]).filter(([, v]) => v));
  const load = () => gqlRead(`query($o:String!,$n:Int!){ user(login:$o){ projectV2(number:$n){ id fields(first:50){ nodes { ... on ProjectV2SingleSelectField { id name options { id name } } } } } } }`, { o: owner, n: Number(number) }).user.projectV2;
  const project = load();
  let field = project.fields.nodes.find(f => f?.name === FIELD);
  const plan = fieldPlan(want, field);
  const notes = [];
  if (plan === 'create') {
    notes.push('field made');
    if (dry) field = { id: null, options: want.map(o => ({ id: null, name: o.name })) };
    else field = gqlWrite(`mutation { createProjectV2Field(input: { projectId: ${JSON.stringify(project.id)}, dataType: SINGLE_SELECT, name: ${JSON.stringify(FIELD)}, singleSelectOptions: ${optionInput(want)} }) { projectV2Field { ... on ProjectV2SingleSelectField { id name options { id name } } } } }`, false).createProjectV2Field.projectV2Field;
  } else if (plan === 'options') {
    // Wholly worked out from the issues, so a rewrite that clears values is put right below.
    notes.push(`options ${field.options.map(o => o.name).join('|')} → ${want.map(o => o.name).join('|')}`);
    if (dry) field = { ...field, options: want.map(o => ({ id: null, name: o.name })) };
    else field = gqlWrite(`mutation { updateProjectV2Field(input: { fieldId: ${JSON.stringify(field.id)}, singleSelectOptions: ${optionInput(want)} }) { projectV2Field { ... on ProjectV2SingleSelectField { id name options { id name } } } } }`).updateProjectV2Field.projectV2Field;
  }
  const optionId = new Map(field.options.map(o => [o.name, o.id]));
  const items = [];
  let after = null;
  do {
    const page = gqlRead(`query($o:String!,$n:Int!${after ? ',$after:String' : ''}){ user(login:$o){ projectV2(number:$n){ items(first:100${after ? ', after:$after' : ''}){ pageInfo { hasNextPage endCursor }
      nodes { id content { ... on Issue { number state repository { nameWithOwner } } } fieldValueByName(name:${JSON.stringify(FIELD)}){ ... on ProjectV2ItemFieldSingleSelectValue { name } } } } } } }`, { o: owner, n: Number(number), ...(after ? { after } : {}) }).user.projectV2.items;
    for (const n of page.nodes) if (n.content?.number) items.push({ id: n.id, repo: n.content.repository?.nameWithOwner, number: n.content.number, state: n.content.state, value: plan === 'options' ? null : n.fieldValueByName?.name || null });
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after);
  const changes = fieldChanges(items, wanted, repo);
  for (const c of changes) {
    if (dry) continue;
    const option = optionId.get(c.to);
    if (!option) throw new Error(`the ${FIELD} field has no option "${c.to}"`);
    gqlWrite(`mutation { updateProjectV2ItemFieldValue(input: { projectId: ${JSON.stringify(project.id)}, itemId: ${JSON.stringify(c.itemId)}, fieldId: ${JSON.stringify(field.id)}, value: { singleSelectOptionId: ${JSON.stringify(option)} } }) { projectV2Item { id } } }`);
  }
  const counted = items.filter(i => i.state === 'OPEN' && wanted.has(i.number) && (!i.repo || i.repo === repo)).length;
  return `${dry ? '[dry] ' : ''}${FIELD}: ${changes.length} of ${counted} card(s) ${dry ? 'would change' : 'changed'}${notes.length ? ` (${notes.join('; ')})` : ''}`;
}

/** The rows for every open issue, read from GitHub (the sheet and the field share them). */
export function readRows(opts = options()) {
  const issues = fetchOpenIssues();
  const open = new Set(issues.map(issue => issue.number)), titles = new Map(issues.map(issue => [issue.number, issue.title]));
  return issues.map(issue => classify(issue, open, n => titles.get(n) || '', opts));
}

const cell = text => String(text).replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function sheet(rows, now = new Date(), opts = options()) {
  const work = rows.filter(row => !row.epic && !row.inbox);
  const blocked = work.filter(row => row.blocked), free = work.filter(row => !row.blocked);
  const byCause = new Map();
  for (const row of blocked) for (const reason of row.reasons) byCause.set(reason, (byCause.get(reason) || 0) + 1);
  const out = [];
  out.push(`# What is blocked, and by what`, '');
  out.push(`${work.length} open issues (parents, the Inbox and this page not counted): **${blocked.length} blocked**, **${free.length} not blocked**. Refreshed ${now.toISOString().slice(0, 16).replace('T', ' ')} UTC by \`node .claude/skills/${config.PREFIX}-issues/blocked-sheet.mjs --issue <this issue>\`.`, '');
  out.push('## What blocks the most', '', '| Blocked by | Issues |', '|---|---|');
  for (const [reason, count] of [...byCause].sort((a, b) => b[1] - a[1])) out.push(`| ${cell(reason)} | ${count} |`);
  out.push('', '## Blocked', '', '| Issue | Blocked by | Then for | Milestone |', '|---|---|---|---|');
  for (const row of blocked.sort((a, b) => a.milestone.localeCompare(b.milestone) || a.number - b.number)) out.push(`| #${row.number} ${cell(row.title)} | ${cell(row.reasons.join('; '))} | ${cell(row.who.join(', '))} | ${cell(row.milestone)} |`);
  out.push('', '## Not blocked', '');
  const groups = new Map();
  for (const row of free) {
    const who = row.handedOff ? `${row.who.filter(w => w !== 'Claude').join(', ') || opts.owner} (Claude's part done)` : row.who.join(', ');
    if (!groups.has(who)) groups.set(who, []);
    groups.get(who).push(row);
  }
  for (const [who, items] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
    out.push(`**For ${who}** (${items.length})`, '');
    for (const row of items.sort((a, b) => a.number - b.number)) out.push(`- #${row.number} ${row.title} · ${row.milestone}`);
    out.push('');
  }
  const epics = rows.filter(row => row.epic);
  if (epics.length) {
    out.push('## Parents', '');
    for (const row of epics.sort((a, b) => a.number - b.number)) out.push(`- #${row.number} ${row.title}${row.progress ? ` · ${row.progress} sub-issues done` : ''}`);
  }
  return out.join('\n') + '\n';
}

// Whether this file is the one node was asked to run. Comparing
// import.meta.url with "file://" + argv[1] never matched on Windows (file:///C:/…
// against C:\…) or for a path with a space, so the sheet silently did nothing.
export function invokedDirectly(moduleUrl, scriptPath) {
  return Boolean(scriptPath) && moduleUrl === pathToFileURL(resolve(scriptPath)).href;
}

if (invokedDirectly(import.meta.url, process.argv[1])) {
  const args = process.argv.slice(2);
  const rows = readRows();
  // The board field goes with every refresh of the sheet, so the two never disagree; a failure there is
  // said, and the sheet still goes out.
  if (args.includes('--board') || args.includes('--issue')) {
    try { console.log(syncField(rows, { dry: args.includes('--dry') })); }
    catch (error) { console.error(`${FIELD} not written: ${String(error.message).split('\n')[0]}`); if (!args.includes('--issue')) process.exitCode = 1; }
  }
  if (args.includes('--board') && !args.includes('--issue')) { /* the field only */ }
  else if (args.includes('--json')) process.stdout.write(JSON.stringify(rows, null, 2) + '\n');
  else {
    const text = sheet(rows);
    const at = args.indexOf('--issue');
    if (at >= 0) {
      const given = args[at + 1];
      const number = Number(given && !given.startsWith('--') ? given : options().issue);
      if (!Number.isInteger(number) || number <= 0) { console.error('--issue needs an issue number (or BLOCKED.issue in config.mjs)'); process.exit(2); }
      gh(['issue', 'edit', String(number), '--repo', config.REPO, '--body-file', '-'], { input: text });
      console.log(`#${number} updated: ${rows.filter(r => !r.epic && !r.inbox && r.blocked).length} blocked, ${rows.filter(r => !r.epic && !r.inbox && !r.blocked).length} not blocked`);
    } else process.stdout.write(text);
  }
}
