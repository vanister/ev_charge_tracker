## Stack

- React 19, TypeScript, Vite, Tailwind CSS, clsx
- Dexie.js (IndexedDB), date-fns, Cloudflare/Wrangler

## Project Structure

- `app/` — application source code
- `tests/` — Vitest unit tests (mirrors `app/` structure)
- [ARCHITECTURE.md](./ARCHITECTURE.md) — index of the architecture docs in `docs/architecture/` (providers, data, UI, assistant, Worker, conventions); read the one for the area you're changing before working across features or touching shared code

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
- Organize each file in this order: constants and static values, then public (exported) members, then private (non-exported) members
- Comments in appearance of `q[0-9]* -` format are meant for the agent to review and address
  - `q - a single line comment`
  - `q4 - a comment spanning up to 4 lines`
  - Remove them after you address them

## Project Rules

### TypeScript

- `type` for typing, `interface` for true interfaces
- No primitive constructors: use `+value`, `!!value`, `` `${value}` ``
- Avoid explicit `!== null` or `!== undefined` — use `!!value` for non-falsy checks
- Use `!= null` to check for `null` or `undefined` when `0` or empty strings are valid
  - Always comment why `!= null` was used
- Keep types close to where they're used in the feature; move to [shared-types](./app/types/shared-types.ts) only if used across features
- Feature-specific types go in `<feature>-types.ts` files next to the feature
- No implicit `any`
- Components never import `db` directly — all data access through hooks that leverage the `useDatabase` hook

### Components

- Signature: `export function Component(props: ComponentProps) {...}`
- Props type defined in the same file
- Arrow functions for event handlers, callbacks, and internal functions
- Single component per file, single responsibility
- No business logic in components — keep it in hooks/helpers
- `clsx` for conditional class names
- Split class lists longer than about 80 characters into `clsx` arguments, one string per concern, as in `app/components/assistant/`:
  - The component's kebab class first, on its own
  - Then position, layout and spacing, then color (including `dark:` theme colors)
  - Then interaction states (`hover:`, `focus:`, `disabled:` and their `dark:` forms) in their own string
  - Conditional classes last
- Named exports only — no default exports
- No index barrel files
- There must be a component-level `className` that is the component name in kebab format that is the first item:

```tsx
  export function MyComponent(props: MyComponentProps) {
    //...
    //...
    return <div className="my-component other-classes space-y-3 etc">{...}</div>
  }
```

### Helpers & Utilities

- Named function declarations (not arrow functions) for standalone helpers/utilities
- Single responsibility
- `Result<T>` returned for fallible operations from the [result-types](./shared/result-types.ts)

### Formatting

- Follow formatting rules in [.prettierrc](./.prettierrc)
- Import order: CSS → external deps → internal deps

### Data Conventions

- Dates stored as epoch ms (`number`), displayed via `dateUtils.ts` wrappers — never use `date-fns` directly
- Cost stored as `costCents` (integer), displayed with `formatCost()`
- Return `Result<T>` instead of throwing exceptions

### General

- App-level constants in `app/constants.ts`
- `React.FormEvent` is deprecated — use `React.SubmitEvent<T>` for form submit handlers
- `usePageConfig(title)` at the top of every page component
- `useImmerState` for form state management
- `FormFooter` for form action buttons
- Toasts via `useToast().showToast()` for mutation feedback
- Detail pages handle both create and edit — `:id` param presence determines mode
- Run `npm run build` after major changes to verify no build errors
- After implementation of a feature or major refactor, update the doc in `docs/architecture/` that covers it, and the date in `ARCHITECTURE.md`

### Versioning

- Every PR bumps the semver in `package.json` exactly once, shown to users in Settings → About
- Bump with `npm version <major|minor|patch> --no-git-tag-version` so `package-lock.json` stays in sync, in its own commit: `Bump version to X.Y.Z`
- Pick the level from the largest change in the PR:
  - **major**: breaks existing installs or data, such as an incompatible backup format or a data migration users can't undo
  - **minor**: new features or user-visible behavior changes
  - **patch**: bug fixes, refactors, styling tweaks, docs, tests and tooling
- Bump relative to the version on `main`; if the PR grows into a bigger level, re-bump from `main`'s version instead of stacking bumps

## Key Conventions

- **ALWAYS run `evs-review` after every code change before considering it complete — no exceptions**

## Task Rules

- Complete one task at a time before asking for next (unless told otherwise)
- Mark completed tasks in the relevant task list file

## Design or Plan Mode

- Keep the plan concise: a sentence or two of description, bullet points for details
- Designs are high-level with pseudocode only — no implementation details (no concrete class names, CSS, or full code)
- Draw diagrams (flows, sequences, structures) in Mermaid, not ASCII, in chat, docs and PRs
- Do not include a lengthy "Context" section or reasons why the plan was created
- Plans and designs must be written so a Sonnet-level model can implement them cleanly
- While planning, show only the design — do not write the task checklist yet
- For big features or large breaking changes, on the user's confirmation, produce two files:
  - The concise, high-level design doc
  - A phase-numbered checklist of tasks to implement the design
- Place them in the project's `docs/` folder as `docs/<feature>-design.md` and `docs/<feature>-tasks.md`
- Start every design doc with a status line under its title: `**Status:** Draft`, `Accepted`, `Built` or `Superseded`
  - Draft: still being worked out; Accepted: agreed, not yet built
  - Built: once shipped, fold the key reasons (decisions, rejected options, lessons) into the `docs/architecture/` doc that covers the code, then delete the design doc (git keeps history)
  - Superseded: link the doc that replaced it
- Docs in `docs/architecture/` are the source of truth for current code; design docs are historical plans and may name old paths
- Delete abandoned plans instead of keeping them; git history keeps them
- PR comment fixes and small refactors need no design doc or task list: agree on the changes, then make them
