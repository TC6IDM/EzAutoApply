---
name: ezaa-research
description: "Overnight research run: map the whole project, brainstorm on its own first, research competitors, audit every screen for AI slop, audit code/security/perf/docs, and file every finding as an evidence-backed GitHub issue labelled awaiting-maintainer-decision, with a ledger, a resumable STATE.md and an index issue. Paced by the 5-hour and weekly limits like the sprint: pauses near the limit and resumes after the reset. Use for 'deep research', 'overnight research', 'find everything that could be fixed or added', 'audit the whole app and file issues'. Changes no app code."
---

# Overnight research

Find everything that could be fixed, added or changed, and file each finding as an issue the maintainer decides on.
**Research and issue-writing only.** The helper is `research.mjs` in this folder (`node .claude/skills/ezaa-research/research.mjs <cmd>`).

<!-- shared -->

## In this repo

- **The repo is public.** No password, contact detail, real application answer, recruiter's name, unredacted page markup, screenshot of a real job page or LinkedIn export data in any issue or `.research/` file. Describe a page's structure in words.
- **Never:** submit or advance a real job application, press Submit or any onward button on a real site, send a message to a person, publish to the Chrome Web Store, or touch the owner's real profile, answers or `~/.ezautoapply/` data. Never start the fleet (appliers, Scout, Fixer, Answerer, Reporter, outreach).
- Screenshots: the extension's own pages (side panel, options, the Answers and Apply views) through the e2e harness (`npm run test:e2e` builds and loads the real extension in Chromium; the fixture pages in `extension/tests/e2e/pages` stand in for job sites), and the bridge's Fleet Office (`npm start` from `bridge/`, 127.0.0.1 only) with an empty queue. Made-up profile data only.
- Cheap whole-repo sanity check, from `extension/`: `npm run compile` and `npm test`; from `bridge/`: `npm test`. A failing check is itself a finding. `npm run smoke:classifier` only when Laya already answers on 8000.
- Labels: the research set plus the `platform:*` and `area:*` labels that exist (`gh label list`); a finding for `TC6IDM/ai-job-search` is filed here with `repo:ai-job-search` (its content is personal: describe it, never quote it).
- Product rules, filed as decisions, never as bugs: no generative text in the product (Laya/Jev are decision models); the classifier stays optional; Submit is always the owner's press; the password stays a secret (`getSecret` only).
