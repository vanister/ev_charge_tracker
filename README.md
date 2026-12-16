# EV Charge Tracker

An offline, mobile-optimized Progressive Web App for tracking electric vehicle charging sessions. All data is stored locally on your device using IndexedDB. No internet connection required after installation, except for the optional assistant.

**Live app**: [EV Charge Tracker](https://evchargetracker.vanister.workers.dev)

## Demo

https://github.com/user-attachments/assets/d5b75650-6587-45f7-bc92-26c4588f5782

https://github.com/user-attachments/assets/57893c4e-99da-4cf5-8f8e-6f494296fe3b

## Features

- Offline-first -- works completely without an internet connection
- Track charging sessions with energy usage, costs, and locations
- Manage multiple vehicles with custom names and icons
- Maintenance record tracking per vehicle
- Dashboard with stats, charts, and gas cost comparison
- Filterable session list with persistent filter state
- Optional assistant: add or change a session on the Sessions list using natural language (online only, uses Cloudflare Workers AI)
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

The assistant is optional and has a conversation on each page it appears on.

- **Sessions list:** type a sentence such as "charged 32 kWh at home last night" and it proposes a card to add or change a session, which you confirm before anything is saved.
- **Dashboard (turned off for now):** ask about the charging your filters show, such as "How much did I spend at each location?" or "What's my cost per mile?", and it answers with a card. The app computes the numbers on your device with the same math as the stat cards, and the card says which filters it covers.

Your data stays on the device. Each message goes to a Cloudflare Worker with the context it needs (your vehicles and locations, plus the sessions in view on Sessions or only your filter on the Dashboard), and the Worker calls Workers AI and returns the proposal or the question to answer. It can be turned off in Settings.

Details are in [assistant.md](./docs/assistant.md) and [worker.md](./docs/worker.md).

## Getting Started

### Prerequisites

- Node.js 26 (see `.nvmrc`) and npm 11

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

Results are saved to `evals/results/` (gitignored). Options, suites, scoring and how to add cases are in [evals.md](./docs/evals.md).

### Build and Deploy

```bash
npm run build
npm run preview   # local preview of the production build (requires `wrangler login` for the assistant)
npm run deploy    # deploy to Cloudflare Workers
```

## Documentation

[ARCHITECTURE.md](./ARCHITECTURE.md) indexes the architecture docs in `docs/`.

## Contributing

This is a personal project, but suggestions and feedback are welcome. Feel free to open an issue or submit a pull request.

## License

MIT License -- see [LICENSE](LICENSE) file for details.
