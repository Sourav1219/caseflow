---
description: Start a CaseFlow phase (usage: /phase 3 <what to build>)
---

Work on CaseFlow phase: $ARGUMENTS

Follow every rule in CLAUDE.md (project context, roles, theme, motion, code rules). Inspect the existing code and the Progress log first so earlier phases are not broken.

Deliver: the file tree, every new or changed file in full, the exact run commands, a step-by-step manual test, and the commit message "Phase N: <summary>".

When the phase is built, finish like this:
1. Append one line to the Progress log in CLAUDE.md (phase number, what was built, anything unfinished) and keep AGENTS.md identical.
2. Ask the user whether to commit and push to GitHub now (only do it if they say yes).
3. Tell the user, in simple words: "Phase N is done. Type /clear, then start the next phase with /phase N+1 <what to build>." (I cannot run /clear myself.)
