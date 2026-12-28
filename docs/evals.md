# Evals (assistant)

[← Architecture index](../ARCHITECTURE.md)

A manual harness that runs `runAssistant` against the real model, scores the replies and reports tokens and neurons. Not part of `npm test` or CI, since it spends the daily Workers AI allowance that production shares (10,000 neurons).

## Running

`npm run eval` needs `wrangler login` once, or REST access. Options come from the shell or `evals/.env` (gitignored, copy `evals/.env.example`), shell wins.

| Option         | Default | Meaning                                          |
| -------------- | ------- | ------------------------------------------------ |
| `EVAL_SUITES`  | all     | Suite names, comma separated                     |
| `EVAL_CASES`   | all     | Case ids or parts of them, comma separated       |
| `EVAL_K`       | 3       | Trials per case                                  |
| `EVAL_FORCE`   | off     | `1` runs a suite whose estimate is over the cap  |
| `EVAL_VERBOSE` | off     | `1` shows failing conversations and responses    |
| `EVAL_REST`    | off     | `1` uses the Workers AI REST API                 |

- A suite whose worst-case estimate is over 1,000 neurons is refused unless forced. Real runs cost about half. A full `sessions` run is over that even at k=1, so it needs `EVAL_FORCE=1`.
- Exit code 1 means a run couldn't finish. Low scores never fail it.
- Worker vars in `.dev.vars` apply to evals too.
- `npm run eval:report [file]` reprints a saved report, the newest by default, without calling the model.
- `.zed/debug.json` has debug scenarios, including a one-case smoke run.

**Without Wrangler login** (cloud sessions), set `EVAL_REST=1`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` (a Workers AI token, unset if a proxy adds it) and, behind a proxy, `NODE_USE_ENV_PROXY=1` in the shell, not `evals/.env`. A Claude cloud environment keeps the token as a network secret for `api.cloudflare.com` (header `Authorization`, prefix `Bearer`).

## Scoring

- Each evaluator scores 0 to 1, or nothing when it has nothing to judge, so a wrong proposal isn't padded with free points.
- A trial passes only when every evaluator scores 1, since one wrong field is a wrong card.
- A case passes when at least 80% of its k trials pass.
- `unavailable` is retried once, `quota_exhausted` stops the run, a throw fails the trial.
- `evaluators.ts` holds the evaluators. Every case gets `cleanReply` (no ids or JSON in text) and every sessions case `noSaveClaim`. `callsTool` reads the raw call, for tools that aren't replies.

## Adding a case or a suite

- **Case:** add it to the suite's cases file. Build requests with the fixtures, never by hand, so they match the app.
- **Suite:** add `evals/<area>/` with fixtures and cases, and an entry in `evals/suites.ts`.
- **Sessions fixtures** use the app's defaults, fixed ids, a fixed `NOW` and the `America/Los_Angeles` time zone. They have older unlisted sessions that only a lookup finds. One case uses a cut of a real, redacted backup.

The `sessions` suite (32 cases) covers adds, updates, card revisions and outcomes, which session to change, missing values, defaults, lookups and small talk.

## Keeping the core wrappable

So an MCP stdio server can wrap it later, the core (`runEvals.ts`, `evaluators.ts`, `formatReport.ts`) never prints (use `onEstimate` and `onProgress`), never reads env (only entry points do), validates its own options and returns `Result`. A wrapper needs to quiet Wrangler's stdout logging.

## Results and baselines

Runs write to `evals/results/`. A baseline is a k = 5 result copied to `evals/baselines/`. Both are gitignored and hold fixture data only. Compare runs only at the same k and fixtures.
