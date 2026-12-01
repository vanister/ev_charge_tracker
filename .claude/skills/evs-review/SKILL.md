---
name: evs-review
description: Review code for correctness, style, and project conventions before considering it done. Use after implementing any feature or fix.
---

Review the changes before signing off. The rules live in [AGENTS.md](../../../AGENTS.md) and the area docs linked from [ARCHITECTURE.md](../../../ARCHITECTURE.md); this skill covers how to review against them, not the rules themselves.

## Scope

- Review everything that changed since the branch left `main`, committed or not: `git diff $(git merge-base main HEAD)` for tracked files, plus the untracked files listed by `git status --short`
- Dispatch a sub-agent for a cold review when the changes exceed 100 lines

## Checks

- Every rule in AGENTS.md, applied to each changed file
- The rules in the `docs/architecture/` doc for each area the changes touch, such as `worker.md` for logging, secrets, prompt versions and `shared/` imports
- Logic is correct and handles edge cases, with no unhandled promise rejections or missing error states
- No unused variables, imports or dead code
- Changed behavior has tests in `tests/`, mirroring the source path
- The area doc and the `ARCHITECTURE.md` date updated, and `package.json` bumped once for the PR, when AGENTS.md calls for it

## Verify

- `npm run build`, `npm test` and `npm run lint` pass

## Output

List any issues found, grouped by severity:

- **Must fix**: breaks correctness, violates a hard rule
- **Should fix**: style or convention gap
- **Consider**: minor improvement worth noting

If nothing is wrong, say so clearly.
