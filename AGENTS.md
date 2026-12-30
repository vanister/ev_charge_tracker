## Stack

- React 19, TypeScript, Vite, Tailwind CSS, clsx, Zod
- Dexie.js (IndexedDB), date-fns, Cloudflare/Wrangler, Workers AI
- Vitest (unit tests), Playwright (e2e)

## Project Structure

- `app/` — application source code (the React PWA); app-level constants in `app/constants.ts`
- `worker/` — Cloudflare Worker behind the assistant (`worker/assistant/`)
- `shared/` — types, schemas and `Result` helpers used by both `app/` and `worker/`
- `evals/` — manual assistant evals against the real model, run with `npm run eval`
- `tests/` — Vitest unit tests (mirrors `app/`, `worker/`, `shared/` and `evals/`)
- `e2e/` — Playwright end-to-end specs, run with `npm run e2e`
- `docs/` — architecture docs for built code; `docs/temp/` is gitignored for design docs and task lists
- [ARCHITECTURE.md](./ARCHITECTURE.md) — index of the architecture docs in `docs/` (providers, data, UI, assistant, Worker, evals, conventions); read the one for the area you're changing before working across features or touching shared code
- Worker or eval changes: read [docs/worker.md](./docs/worker.md) or [docs/evals.md](./docs/evals.md) first

## Before Finishing

- **ALWAYS run `evs-review` after every code change before considering it complete — no exceptions**
- Run `npm run build` after major changes to verify no build errors
- After implementation of a feature or major refactor, update the doc in `docs/` that covers it, and the date in `ARCHITECTURE.md`
- Every PR bumps the version once, see [Versioning](#versioning)

## Universal Rules

- Guard clauses, early returns, avoid deep nesting
- `if` statements must have bodies
- Comment the _why_ not the _how_
  - Comments should follow the same prettier print width of 100 chars
  - Put comments on their own line above the code, not trailing at the end of a line
- No JSDocs or XML comments unless explicitly asked
- Simple, concise, single-purpose code
- KISS and DRY principles
- Use functional paradigms over imperative ones
- Write loops as functional pipelines
- Favor immutability and determinism over pure performance
- Use blank lines to separate the logical steps of a function; don't remove them to save space
- End a function by returning a named `const`, not an inline object, array or call, so the value can be inspected before it returns, as in [runAssistant](./worker/assistant/runAssistant.ts)
  - Early guard returns and one-line arrow callbacks such as `.map((s) => s.id)` are fine inline
- Organize each file in this order: constants and static values, then public (exported) members, then private (non-exported) members

## Project Rules

### TypeScript

- `type` for typing, `interface` for true interfaces
- No primitive constructors: use `+value`, `!!value`, `` `${value}` ``
- Avoid explicit `!== null` or `!== undefined` — use `!!value` for non-falsy checks
- Use `!= null` to check for `null` or `undefined` when `0` or empty strings are valid
  - Always comment why `!= null` was used
- Keep types close to where they're used; widen their reach only when something else needs them:
  - Used by one feature: a `<feature>-types.ts` file next to the feature
  - Used across `app/` features: `app/types/`, in a file named for its topic, such as [shared-types](./app/types/shared-types.ts) or `assistant-types.ts`
  - Used by both `app/` and `worker/`: `shared/`, where the request, response and tool schemas live
  - Used only by `worker/` or `evals/`: a `-types.ts` file in that folder
- No implicit `any`

### Components

- Signature: `export function Component(props: ComponentProps) {...}`
- Props type defined in the same file
- Arrow functions for event handlers, callbacks, and internal functions
- Single component per file, single responsibility
- No business logic in components — keep it in hooks/helpers
- Components never import `db` directly — all data access through hooks that leverage the `useDatabase` hook
- Named exports only — no default exports
- No index barrel files
- There must be a component-level `className` that is the component name in kebab format that is the first item
- `clsx` for conditional class names
- Split class lists longer than about 80 characters into `clsx` arguments, one string per concern, as in `app/components/assistant/`:
  - The component's kebab class first, on its own
  - Then position, layout and spacing, then color (including `dark:` theme colors)
  - Then interaction states (`hover:`, `focus:`, `disabled:` and their `dark:` forms) in their own string
  - Conditional classes last

A short list stays a plain string, `<div className="my-component space-y-3">`. A long one is split:

```tsx
export function MyComponent(props: MyComponentProps) {
  //...
  return (
    <button
      className={clsx(
        'my-component',
        'fixed inset-x-4 bottom-4 flex items-center gap-2 rounded-full px-4 py-2',
        'bg-primary text-white dark:bg-primary-dark',
        'hover:bg-primary-hover focus:ring-2 disabled:opacity-50',
        { 'ring-2 ring-offset-2': props.active }
      )}
    >
      {...}
    </button>
  );
}
```

### Helpers & Utilities

- Named function declarations (not arrow functions) for standalone helpers/utilities
- Single responsibility
- Return `Result<T>` from [result-types](./shared/result-types.ts) for fallible operations instead of throwing exceptions

### Testing

- Unit and e2e tests must add value to the project, not exist for the sake of having tests
- Writing tests to check your work during development is fine, but keep only the ones that matter before finishing
- A test that matters guards behavior, an edge case or a past bug that could break unnoticed; drop tests that repeat another test, restate the implementation or check the framework

### Formatting

- Follow formatting rules in [.prettierrc](./.prettierrc)
- Import order: CSS → external deps → internal deps

### Data Conventions

- Dates stored as epoch ms (`number`), displayed via `dateUtils.ts` wrappers — never use `date-fns` directly
- Cost stored as `costCents` (integer), displayed with `formatCost()`

### Pages & Forms

- `usePageConfig(title)` at the top of every page component
- `useAddEditForm` and `AddEditFormPage` for record forms, `useImmerState` for other form state
- `React.FormEvent` is deprecated — use `React.SubmitEvent<T>` for form submit handlers
- `FormFooter` for form action buttons
- Toasts via `useToast().showToast()` for mutation feedback
- Detail pages handle both create and edit where the record can be created — `:id` param presence determines mode

### Versioning

- Every PR bumps the semver in `package.json` exactly once, shown to users in Settings → About
- Bump with `npm version <major|minor|patch> --no-git-tag-version` so `package-lock.json` stays in sync, in its own commit: `Bump version to X.Y.Z`
- Pick the level from the largest change in the PR:
  - **major**: breaks existing installs or data, such as an incompatible backup format or a data migration users can't undo
  - **minor**: new features or user-visible behavior changes
  - **patch**: bug fixes, refactors, styling tweaks, docs, tests and tooling
- Bump relative to the version on `main`; if the PR grows into a bigger level, re-bump from `main`'s version instead of stacking bumps

## Task Rules

- Complete one task at a time before asking for next (unless told otherwise)
- Mark completed tasks in the relevant task list file
- Comments in appearance of `q -` format are meant for the agent to review and address
  - Multi-line questions are in `/* q - */` blocks

## Design or Plan Mode

- Use the `/technical-design` skill for designs and the `/implementation-plan` skill for plans, both in `.claude/skills/`; they own the format, depth, review loop and task checklists
- Their files are `docs/temp/<feature>-design.md`, `-plan.md` and `-tasks.md`; `docs/temp/` is gitignored, and `docs/` holds only the architecture docs for built code
