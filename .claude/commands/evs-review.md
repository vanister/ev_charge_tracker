---
name: evs-review
description: Review code for correctness, style, and project conventions before considering it done. Use after implementing any feature or fix.
---

Review the changes before signing off. [AGENTS.md](../../AGENTS.md) and [ARCHITECTURE.md](../../ARCHITECTURE.md) (with the docs it links in `docs/architecture/`) are the source of truth; this checklist highlights what to check, and the docs win if they disagree.

## Scope

- Review everything that changed since the branch left `main`, committed or not: `git diff $(git merge-base main HEAD)` for tracked files, plus the untracked files listed by `git status --short`
- Dispatch a sub-agent for a cold review when the changes exceed 100 lines

## Checklist

### Correctness

- Logic is correct and handles edge cases
- No unhandled promise rejections or missing error states
- `Result<T>` (from [shared/result-types.ts](../../shared/result-types.ts)) is returned instead of throwing exceptions
- Components never import `db` directly; data access goes through hooks built on `useDatabase`

### TypeScript

- `type` for typing, `interface` only for true interfaces
- No primitive constructors: `+value`, `!!value`, `` `${value}` `` preferred
- `!!value` for non-falsy checks instead of explicit `!== null` / `!== undefined`
- `!= null` only where `0` or `''` are valid, and always with a comment saying why
- Types live next to their feature (`<feature>-types.ts`); `app/types/` only when shared across features
- No implicit `any`

### Components

- Signature is `export function Component(props: ComponentProps)`, props type in the same file
- Root element's first class is the component name in kebab case
- One component per file, named export only, no default exports or barrel files
- Arrow functions for handlers, callbacks and internal functions
- No business logic in the component body; it lives in hooks or helpers
- `clsx` for conditional class names
- Pages call `usePageConfig(title)` first
- Forms use `useImmerState`, `FormFooter`, and `React.SubmitEvent<T>` (not `React.FormEvent`)
- Mutations give feedback with `useToast().showToast()`

### Helpers and utilities

- Named function declarations, not arrow functions
- Single responsibility
- Loops written as functional pipelines; data treated as immutable

### Data

- Dates stored as epoch ms and formatted through [dateUtils.ts](../../app/utilities/dateUtils.ts); no direct `date-fns` imports
- Cost stored as integer `costCents` and displayed with `formatCost()`
- App-level constants in `app/constants.ts`

### Worker and shared

- `shared/` imports nothing from `app/` or `worker/`
- Assistant prompt `version` bumped when a prompt or its area's tools change
- No secrets, tokens or account ids in code, config or tests
- Logs never include message text, history, context or tool arguments

### General

- Guard clauses and early returns, no deep nesting; every `if` has a body
- File order: constants, then exported members, then private members
- Import order: CSS → external deps → internal deps
- Comments explain why, not what; no JSDocs or XML comments
- No unused variables, imports or dead code
- Changed behavior has tests in `tests/`, mirroring the source path
- The matching doc in `docs/architecture/` updated, along with the date in `ARCHITECTURE.md`, when routes, data model, hooks, shared components or folder layout changed
- `package.json` version bumped once for the PR, at the level the AGENTS.md versioning rules call for

### Verify

- `npm run build`, `npm test` and `npm run lint` pass

## Output

List any issues found, grouped by severity:

- **Must fix**: breaks correctness, violates a hard rule
- **Should fix**: style or convention gap
- **Consider**: minor improvement worth noting

If nothing is wrong, say so clearly.
