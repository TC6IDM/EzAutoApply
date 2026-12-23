# Claude's memory, one folder per person

Claude Code writes down what it should remember between sessions: how somebody likes to work, and decisions that
are nowhere else. It normally keeps those files in a folder on each computer, outside the repo. They are here
instead, so another computer gets them with a `git pull`. `<login>/MEMORY.md` is the list Claude reads at the
start of a session.

- **Everyone who can see this repo can read them, and git keeps old versions.** Never a password, a key, an email
  or home address, or anything about a user. In a public repo that means the whole world: when in doubt, leave it out.
- Your folder is yours: nobody else's Claude writes in it.
- A rule everyone needs belongs in `CLAUDE.md` or `docs/`, not here.

## Once per computer

1. Pull, then make `docs/claude-memory/<your GitHub login>/` if it is missing. Read over what
   `~/.claude/projects/<this project>/memory/` holds, and copy in what may be shared here.
2. In `.claude/settings.local.json` (never committed: the path is this computer's own), add this key beside
   whatever the file already holds:
   ```json
   { "autoMemoryDirectory": "~/path/to/this/repo/docs/claude-memory/<your login>" }
   ```
   It has to start with `~/` or be a full path. A relative one is not accepted, which is why this can't be one
   shared setting.
3. Start a new session and ask Claude where its memory is.

What Claude remembers is then a change in the repo like any other: it goes with the next commit, and the other
computer has it after a pull. Pull before starting on the other computer, so the two don't change the same file apart.
