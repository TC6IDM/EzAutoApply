// Brings this repo's Project board to the template board's views and fields (claude-workflow#20).
// The template (config.mjs BOARD.template, the main repo's board) is the source of truth: refine a
// view there, then run this here, or sync-all.mjs, which runs it for every repo.
//
//   node .claude/skills/<prefix>-issues/board-sync.mjs [--dry] [--prune]
//     --dry    print the plan, change nothing
//     --prune  also delete views the template does not have (and BOARD.dropViews)
//
// Each board is made for its repo: a template view whose filter is about a label the repo does not have is left
// out, a Who value the repo does not have leaves a view's filter, and BOARD.views in config.mjs adds the repo's
// own views ({ name, layout: 'TABLE' | 'BOARD', filter, fields, columns, group, sort }), made and kept like the rest.
//
// What GitHub's API can't do (a view's grouping and sort, a missing column or option on a board
// in use, a built-in field) is printed under "BY HAND" with the link to open. A Claude session with
// Claude in Chrome does those in the browser; without it, the person does them, or opens a session
// that has it (the workflow-sync skill says how).
import { gh } from './gh.mjs';
import { OWNER, PROJECT, BOARD, MILESTONE_ORDER, LABELS } from './config.mjs';
import { planMirror, describe, ownView } from './board-plan.mjs';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const gql = (query, vars = {}) => JSON.parse(gh(['api', 'graphql', '-f', `query=${query}`, ...Object.entries(vars).flatMap(([k, v]) => [typeof v === 'number' ? '-F' : '-f', `${k}=${v}`])])).data;
const q = s => JSON.stringify(String(s));

const QUERY = `query($owner:String!,$number:Int!){ user(login:$owner){ projectV2(number:$number){ id number title url
  fields(first:50){ nodes { ... on ProjectV2FieldCommon { id name dataType } ... on ProjectV2SingleSelectField { options { name color description } } } }
  views(first:30){ nodes { id number name layout filter
    fields(first:50){ nodes { ... on ProjectV2FieldCommon { name } } }
    groupByFields(first:5){ nodes { ... on ProjectV2FieldCommon { name } } }
    verticalGroupByFields(first:5){ nodes { ... on ProjectV2FieldCommon { name } } }
    sortByFields(first:5){ nodes { direction field { ... on ProjectV2FieldCommon { name } } } } } } } } }`;
function load(owner, number) {
  const p = gql(QUERY, { owner, number: Number(number) })?.user?.projectV2;
  if (!p) return null;
  const names = c => (c?.nodes || []).map(n => n.name).filter(Boolean);
  return { id: p.id, number: p.number, title: p.title, url: p.url,
    fields: p.fields.nodes.filter(f => f.id),
    views: p.views.nodes.map(v => ({ id: v.id, number: v.number, name: v.name, layout: v.layout, filter: v.filter || '', fields: names(v.fields),
      groupBy: names(v.groupByFields), verticalGroupBy: names(v.verticalGroupByFields),
      sortBy: (v.sortByFields?.nodes || []).filter(s => s.field?.name).map(s => ({ field: s.field.name, direction: s.direction })) })) };
}

if (!PROJECT) { console.error('config.mjs has no PROJECT: run bootstrap.mjs first'); process.exit(1); }
const tpl = BOARD.template || {};
// BOARD.views as a list: this repo's own views (an older config's { view: filter } object is not).
const OWN = Array.isArray(BOARD.views) ? BOARD.views : [];
const itself = String(tpl.number) === String(PROJECT) && (tpl.owner || OWNER) === OWNER;
if (itself && !OWN.length) { console.log(`board #${PROJECT} is the template itself: nothing to mirror`); process.exit(0); }
const board = load(OWNER, PROJECT);
// The template board itself has only its own views (BOARD.views) to make: it is mirrored against itself.
const template = itself ? board && { ...board, views: board.views.filter(v => !OWN.some(o => o.name === v.name)) } : load(tpl.owner || OWNER, tpl.number);
if (!template || !board) { console.error(`could not read ${!template ? `the template board ${tpl.owner}/${tpl.number}` : `board #${PROJECT}`}`); process.exit(1); }

// Made for this repo: template views about labels it lacks are left out, Who values it lacks leave the filters,
// and its own views (BOARD.views) are made and kept beside the template's.
const steps = planMirror(template, board, { milestones: MILESTONE_ORDER || [], filters: BOARD.viewFilters || {}, skip: BOARD.dropViews || [], prune: args.includes('--prune'),
  labels: LABELS ? Object.keys(LABELS) : null, own: OWN.map(ownView) });
console.log(`board #${board.number} "${board.title}" ← template #${template.number} "${template.title}"${dry ? ' (dry run)' : ''}`);
if (!steps.length) { console.log('  matches the template: nothing to change'); process.exit(0); }

const fieldId = name => board.fields.find(f => f.name === name)?.id;
const write = (step, query) => { console.log(`  ${dry ? '[dry] ' : ''}${describe(step)}`); if (!dry) return gql(query); return null; };
const hand = [];
for (const step of steps) {
  if (step.kind === 'createField') {
    const opts = step.options.length ? `, singleSelectOptions: [${step.options.map(o => `{ name: ${q(o.name)}, color: ${o.color}, description: ${q(o.description)} }`).join(', ')}]` : '';
    const made = write(step, `mutation { createProjectV2Field(input: { projectId: ${q(board.id)}, dataType: ${step.dataType}, name: ${q(step.name)}${opts} }) { projectV2Field { ... on ProjectV2FieldCommon { id name } } } }`);
    if (made) board.fields.push(made.createProjectV2Field.projectV2Field);
  }
}
const visible = names => names.map(fieldId).filter(Boolean);
for (const step of steps) {
  if (step.kind === 'createView') {
    const made = write(step, `mutation { createProjectV2View(input: { projectId: ${q(board.id)}, name: ${q(step.name)}, layout: ${step.layout} }) { projectV2View { id number } } }`);
    if (made) {
      const id = made.createProjectV2View.projectV2View.id;
      gql(`mutation { updateProjectV2View(input: { viewId: ${q(id)}, filter: ${q(step.filter)}, configuration: { visibleFieldIds: [${visible(step.fields).map(q).join(', ')}] } }) { clientMutationId } }`);
    }
  }
  if (step.kind === 'layout') write(step, `mutation { updateProjectV2View(input: { viewId: ${q(step.viewId)}, layout: ${step.to} }) { clientMutationId } }`);
  if (step.kind === 'filter') write(step, `mutation { updateProjectV2View(input: { viewId: ${q(step.viewId)}, filter: ${q(step.to)} }) { clientMutationId } }`);
  if (step.kind === 'columns') write(step, `mutation { updateProjectV2View(input: { viewId: ${q(step.viewId)}, configuration: { visibleFieldIds: [${visible(step.to).map(q).join(', ')}] } }) { clientMutationId } }`);
  if (step.kind === 'dropView') write(step, `mutation { deleteProjectV2View(input: { viewId: ${q(step.viewId)} }) { clientMutationId } }`);
  if (step.kind === 'extraView' || step.kind === 'notHere') console.log(`  ${describe(step)}`);
  if (step.kind === 'hand') hand.push(step);
}
if (hand.length) {
  // Views created above have numbers now: re-read to give each hand step its link.
  const after = dry ? board : load(OWNER, PROJECT) || board;
  console.log(`\nBY HAND (GitHub's API can't do these; Claude in Chrome can, or the person): ${board.url}`);
  for (const step of hand) {
    const v = after.views.find(x => x.name === step.name);
    console.log(`  - [ ] ${step.name ? `${step.name}: ` : ''}${step.what}${v ? ` → ${board.url}/views/${v.number}` : ''}`);
  }
}
