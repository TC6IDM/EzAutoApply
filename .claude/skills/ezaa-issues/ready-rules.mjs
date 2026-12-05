// The board's Ready column (PTrainr #1372): every card a sprint would pick up.
// Pure, so tests can hold it to the sprint's own picker (verdict.mjs takeable).
//
// Ready means: open, who:claude, not a parent (type:epic, or open sub-issues),
// not the Inbox, no status: label (waiting on a person), and its card on Todo,
// Ready or no column. Whoever is assigned doesn't matter: a sprint by its
// assignee takes it. In Progress, In Review and Done are never touched.

export const READY = 'Ready';
const MOVABLE = new Set([null, undefined, '', 'Todo', READY]);

/** Would a sprint pick this issue up, by its labels, sub-issues and column? */
export function isReady({ state = 'OPEN', labels = [], openSubIssues = 0 } = {}, status = null) {
  if (state !== 'OPEN' || !MOVABLE.has(status)) return false;
  if (!labels.includes('who:claude')) return false;
  if (labels.includes('type:epic') || labels.includes('inbox')) return false;
  if (labels.some(l => l.startsWith('status:'))) return false;
  return openSubIssues === 0;
}

/** The moves that make the board's Ready column true: [{ n, id, from, to }]. */
export function readyMoves(items) {
  const moves = [];
  for (const item of items) {
    if (!MOVABLE.has(item.status)) continue;
    const ready = isReady(item, item.status);
    if (ready && item.status !== READY) moves.push({ n: item.n, id: item.id, from: item.status || 'no column', to: READY });
    else if (!ready && item.status === READY) moves.push({ n: item.n, id: item.id, from: READY, to: 'Todo' });
  }
  return moves;
}
