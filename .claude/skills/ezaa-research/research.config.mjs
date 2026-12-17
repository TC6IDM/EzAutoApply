// EzAutoApply's settings for research.mjs (this repo's own file; a workflow sync never touches it).
// Every research issue waits on the owner's choice: status:needs-decision puts its card in Awaiting decision
// until a "Decided" comment, and then work.mjs ready takes the label off and moves it to Ready.
export const EXTRA_LABELS = ['awaiting-maintainer-decision', 'status:needs-decision'];
// Run once after a batch is filed: the whole-board pass puts every card in its column, the new ones included.
export const PLACE = [process.execPath, '.claude/skills/ezaa-issues/work.mjs', 'ready'];
