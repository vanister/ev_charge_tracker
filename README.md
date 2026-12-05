# EV Charge Tracker

An offline, mobile-optimized Progressive Web App for tracking electric vehicle charging sessions. All data is stored locally on your device using IndexedDB. No internet connection required after installation, except for the optional assistant.

**Live app**: [EV Charge Tracker](https://evchargetracker.vanister.workers.dev)

Sample restorable dataset: [sample-v5-restorable-backup.json](./data/sample-v5-restorable-backup.json)

## Features

- Offline-first -- works completely without an internet connection
- Track charging sessions with energy usage, costs, and locations
- Manage multiple vehicles with custom names and icons
- Maintenance record tracking per vehicle
- Dashboard with stats, charts, and gas cost comparison
- Filterable session list with persistent filter state
- Optional assistant on the Sessions list: add a session, or change one in the list, by typing a sentence (online only, uses Cloudflare Workers AI)
- Backup and restore data to JSON with configurable reminders
- Dark/light/system theme support
- Installable as a standalone app from the browser
- Auto-update notification via service worker

## Tech Stack

- [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Vite](https://vitejs.dev/) + [vite-plugin-pwa](https://vite-pwa-org.netlify.app/)
- [Dexie.js](https://dexie.org/) (IndexedDB)
- [Zod](https://zod.dev/) (schema validation)
- [Tailwind CSS v4](https://tailwindcss.com/)
- [Cloudflare Workers](https://developers.cloudflare.com/workers/) (deployment and the assistant API)
- [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) (the assistant's model, Google Gemma)

## Assistant

The assistant is optional and lives on the Sessions list. Type a sentence such as "charged 32 kWh at home last night" and it proposes a card to add or change a session, which you confirm before anything is saved. Your data stays on the device. Each message goes to a Cloudflare Worker with the context it needs (your vehicles, locations and the sessions in view), and the Worker calls Workers AI and returns the proposal. It can be turned off in Settings.

- How it was built: [session-assistant-as-built.md](./docs/completed_features/session-assistant-as-built.md)
- How it works now: [assistant.md](./docs/architecture/assistant.md) and [worker.md](./docs/architecture/worker.md)

## Getting Started

### Prerequisites

- Node.js 20+ and npm

### Development

```bash
git clone https://github.com/vanister/ev_charge_tracker.git
cd ev_charge_tracker
npm ci
npm run dev
```

The app runs fully in `npm run dev` without a Cloudflare account. The assistant's model only runs on Cloudflare, so to try it locally:

```bash
cp .dev.vars.example .dev.vars
npx wrangler login
npm run dev:remote
```

`.dev.vars` is gitignored. It holds the kill switch (`ASSISTANT_ENABLED`) and the optional assistant settings, which fall back to defaults when unset. Never commit real values.

### Tests

```bash
npm test
npm run lint
```

### Evals

`evals/` is a manual harness that runs the assistant against the real model and scores its answers. It is not part of `npm test` or CI, because every run spends the Workers AI free daily allowance that the live app shares.

```bash
npx wrangler login
npm run eval           # run all suites (options in evals/.env, see evals/.env.example)
npm run eval:report    # print the newest saved report again, without calling the model
```

Results are saved to `evals/results/` (gitignored). Options, suites, scoring and how to add cases are in [evals.md](./docs/architecture/evals.md).

### Build and Deploy

```bash
npm run build
npm run preview   # local preview of the production build (requires `wrangler login` for the assistant)
npm run deploy    # deploy to Cloudflare Workers
```

## Documentation

[ARCHITECTURE.md](./ARCHITECTURE.md) indexes the architecture docs in `docs/architecture/`.

## Contributing

This is a personal project, but suggestions and feedback are welcome. Feel free to open an issue or submit a pull request.

## License

MIT License -- see [LICENSE](LICENSE) file for details.
