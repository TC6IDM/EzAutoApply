// The board's Ready and Awaiting decision columns (PTrainr #1372). Pure, so tests can
// hold Ready to the sprint's own picker (verdict.mjs takeable).
//
// Ready: everything a keep-going sprint can work on: open, not a parent (type:epic,
// or open sub-issues), not the Inbox, no status: label (each one means waiting on a
// person, or not work), no open "blocked by" link. Whoever's it is: a keep-going
// sprint takes Claude's part of shared and owner issues too.
// Awaiting decision: not Ready, and the next step is a person's decision:
// status:needs-decision, or a type:decision whose options Claude has prepared
// (status:claude-part-done). Only issues nothing else blocks.
// Cards move between Todo and these two; In Progress, In Review and Done are never touched.

export const READY = 'Ready';
export const AWAITING = 'Awaiting decision';
const MOVABLE = new Set([null, undefined, '', 'Todo', READY, AWAITING]);
const parentOrNotWork = ({ labels = [], openSubIssues = 0 }) => openSubIssues > 0 || labels.includes('type:epic') || labels.includes('inbox');

/** Can a sprint work on this now, by its labels, sub-issues, blockers and column? */
export function isReady({ state = 'OPEN', labels = [], openSubIssues = 0, openBlockers = 0 } = {}, status = null) {
  if (state !== 'OPEN' || !MOVABLE.has(status)) return false;
  if (parentOrNotWork({ labels, openSubIssues })) return false;
  if (labels.some(l => l.startsWith('status:'))) return false;
  return openBlockers === 0;
}

/** Is the next step a person's decision (and nothing else in the way)? */
export function awaitsDecision({ state = 'OPEN', labels = [], openSubIssues = 0, openBlockers = 0 } = {}, status = null) {
  if (state !== 'OPEN' || !MOVABLE.has(status) || openBlockers > 0) return false;
  if (parentOrNotWork({ labels, openSubIssues })) return false;
  if (['status:blocked', 'status:needs-plan-update', 'status:dashboard'].some(l => labels.includes(l))) return false;
  return labels.includes('status:needs-decision') || (labels.includes('type:decision') && labels.includes('status:claude-part-done'));
}

/** Which column a movable card belongs in. */
export function columnFor(item) {
  if (isReady(item, item.status)) return READY;
  if (awaitsDecision(item, item.status)) return AWAITING;
  return 'Todo';
}

/**
 * The moves that make the two columns true: [{ n, id, from, to }]. `columns` names the
 * options the board has; a column it lacks is left alone (its cards stay on Todo).
 */
export function readyMoves(items, columns = [READY, AWAITING]) {
  const has = new Set(columns);
  const moves = [];
  for (const item of items) {
    if (!MOVABLE.has(item.status)) continue;
    let to = columnFor(item);
    if (!has.has(to)) to = 'Todo';
    const from = item.status || 'no column';
    if (to === 'Todo' && (!item.status || item.status === 'Todo')) continue;
    if (to !== item.status) moves.push({ n: item.n, id: item.id, from, to });
  }
  return moves;
}
