# Architecture

Living map of the EV Charge Tracker codebase. Agents and contributors use it to learn what exists and how to fit in. Read the doc for the area you are changing before working across features or touching shared code.

Last updated: 2026-12-11

An offline-first React PWA. All user data stays on the device in IndexedDB (Dexie), read and written only through hooks. The only server code is a stateless Cloudflare Worker behind the optional assistant, and it never sees the database.

| Doc                                | Covers                                                                                    |
| ---------------------------------- | ----------------------------------------------------------------------------------------- |
| [Providers](docs/providers.md)     | Provider order and what each provider owns                                                |
| [Data](docs/data.md)               | Dexie tables, entity schemas, `Result<T>`, data hook contracts, `useVehiclesAndLocations` |
| [UI](docs/ui.md)                   | Routes, shared components, UI and page hooks, helpers and utilities                       |
| [Assistant](docs/assistant.md)     | Client side of the assistant: state, round trip, components, proposals and Dashboard answers |
| [Worker](docs/worker.md)           | The assistant API Worker, bindings, request path, logging, and the `shared/` types        |
| [Evals](docs/evals.md)             | Manual assistant evals against the real model: running, scoring, suites, baselines        |
| [Conventions](docs/conventions.md) | Folder layout, where files go, key patterns for new features                              |

Coding rules live in [AGENTS.md](AGENTS.md). When routes, the data model, hooks, shared components or the folder layout change, update the doc that covers them and the date above.
