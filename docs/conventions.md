# Conventions

[← Architecture index](../ARCHITECTURE.md)

Where things go and how a new feature fits in. Coding rules are in [AGENTS.md](../AGENTS.md).

## Folders

```
shared/          types, tool schemas and Result, used by Worker and client
worker/          Cloudflare Worker (assistant endpoint, prompts, tools)
evals/           manual assistant evals against the real model
e2e/             Playwright checks with the assistant API mocked
tests/           Vitest tests, mirroring the source folders
app/
├── components/  shared UI (assistant/ holds the assistant UI)
├── contexts/    createContext definitions only
├── providers/   context providers
├── hooks/       data access and UI behavior
├── data/        Dexie db and schemas
├── types/       types shared across features
├── helpers/     domain logic
├── clients/     network clients
├── utilities/   pure functions
└── pages/       one folder per feature, plus layout/
```

## Adding a feature

1. **Data hook** in `app/hooks/use<Entity>.ts`, following the existing CRUD hooks.
2. **Pages**: a list page and a details page that handles create and edit.
3. **Route** in `router.tsx`, inside the Layout children.
4. **Types** in `<feature>-types.ts` next to the feature. Move to `app/types/` only when shared.
5. **Soft delete** with `isActive: ActiveState` (0/1), filtered by `.where('isActive').equals(1)`.
6. **Forms** use `useAddEditForm` and `AddEditFormPage` for records and `useImmerState` for other form
   state, plus `FormInput`/`FormSelect`/`FormTextarea`, `FormFooter` and `useNavigationGuard`.

Page titles, cost and date storage, and toasts are covered in [AGENTS.md](../AGENTS.md).
