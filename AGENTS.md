## Stack

- React 19, TypeScript, Vite, Tailwind CSS, clsx
- Dexie.js (IndexedDB), date-fns, Cloudflare/Wrangler

## Project Structure

- `src/` — application source code
- `tests/` — Vitest unit tests (mirrors `src/` structure)
- [ARCHITECTURE.md](./ARCHITECTURE.md) — routes, data model, hook contracts, shared components, and folder layout; read it before working across features or touching shared code

## Universal Rules

- Guard clauses, early returns, avoid deep nesting
- `if` statements must have bodies
- Comment the _why_ not the _how_
- No JSDocs or XML comments unless explicitly asked
- Simple, concise, single-purpose code
- KISS and DRY principles
- Use functional paradigms over imperative ones
- Write loops as functional pipelines
- Favor immutability and determinism over pure performance
- Organize each file in this order: constants and static values, then public (exported) members, then private (non-exported) members

## Project Rules

### TypeScript

- `type` for typing, `interface` for true interfaces
- No primitive constructors: use `+value`, `!!value`, `` `${value}` ``
- Avoid explicit `!== null` or `!== undefined` — use `!!value` for non-falsy checks
- Use `!= null` to check for `null` or `undefined` when `0` or empty strings are valid
  - Always comment why `!= null` was used
- Keep types close to where they're used in the feature; move to [shared-types](./src/types/shared-types.ts) only if used across features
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
- `Result<T>` returned for fallible operations from the [shared-types](./src/types/shared-types.ts)

### Formatting

- Follow formatting rules in [.prettierrc](./.prettierrc)
- Import order: CSS → external deps → internal deps

### Data Conventions

- Dates stored as epoch ms (`number`), displayed via `dateUtils.ts` wrappers — never use `date-fns` directly
- Cost stored as `costCents` (integer), displayed with `formatCost()`
- Return `Result<T>` instead of throwing exceptions

### General

- App-level constants in `src/constants.ts`
- `React.FormEvent` is deprecated — use `React.SubmitEvent<T>` for form submit handlers
- `usePageConfig(title)` at the top of every page component
- `useImmerState` for form state management
- `FormFooter` for form action buttons
- Toasts via `useToast().showToast()` for mutation feedback
- Detail pages handle both create and edit — `:id` param presence determines mode
- Run `npm run build` after major changes to verify no build errors
- After implementation of a feature or major refactor, update the `ARCHITECTURE.md` file to reflect the current state of the app

## Key Conventions

- **ALWAYS run `evs-review` after every code change before considering it complete — no exceptions**
- Use `evs-component` to scaffold a React component

## Task Rules

- Complete one task at a time before asking for next (unless told otherwise)
- Mark completed tasks in the relevant task list file

## Design or Plan Mode

- Keep the plan concise: a sentence or two of description, bullet points for details
- Designs are high-level with pseudocode only — no implementation details (no concrete class names, CSS, or full code)
- Do not include a lengthy "Context" section or reasons why the plan was created
- Plans and designs must be written so a Sonnet-level model can implement them cleanly
- While planning, show only the design — do not write the task checklist yet
- For big features or large breaking changes, on the user's confirmation, produce two files:
  - The concise, high-level design doc
  - A phase-numbered checklist of tasks to implement the design
- Place them in the project's `docs/` folder as `docs/<feature>-design.md` and `docs/<feature>-tasks.md`
- PR comment fixes and small refactors need no design doc or task list: agree on the changes, then make them
