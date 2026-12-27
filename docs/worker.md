# Worker (assistant API)

[← Architecture index](../ARCHITECTURE.md)

`worker/` is the only server code, stateless, built with the app by `@cloudflare/vite-plugin`. `worker/index.ts` handles `POST /api/assistant`, returns a JSON 404 for other `/api/*`, and serves static assets for everything else. `run_worker_first: ["/api/*"]` means static requests never wake it.

## Bindings and vars

| Name                          | Purpose                                                                 |
| ----------------------------- | ----------------------------------------------------------------------- |
| `ASSETS`                      | Static app, SPA fallback                                                |
| `AI`                          | Workers AI, used only by `createWorkersAiClient`                        |
| `ASSISTANT_RATE_LIMIT`        | 10 per 60 s per IP, counted per Cloudflare location, so approximate     |
| `ASSISTANT_ENABLED`           | Kill switch, `"true"` enables. `keep_vars` keeps a dashboard flip       |
| `ASSISTANT_MODEL`             | Optional, default `@cf/google/gemma-4-26b-a4b-it`                       |
| `ASSISTANT_MAX_OUTPUT_TOKENS` | Optional, default 512                                                   |
| `ASSISTANT_MAX_REQUEST_BYTES` | Optional, default 131072                                                |

Optional vars are listed in `.dev.vars.example`.

## Request path

```
method check (405)
  → assistantGate           kill switch, then rate limit, before the body is read
  → size cap                header and actual bytes
  → assistantRequestSchema  strict, a union on area
  → runAssistant            no HTTP, shared with the evals
      → buildPrompt           system prompt, escaped history and context
      → LlmClient.run         one call, no streaming, the area's tools only
      → toAssistantResponse   tool args checked against the agent's outputSchema
  → JSON response
```

Every outcome except a wrong method is HTTP 200 with `Cache-Control: no-store`. `ErrorCode`: `invalid_request | disabled | rate_limited | quota_exhausted | model_error | unavailable`.

## Agents

`AGENTS` in `assistant/agentRegistry.ts` maps each `area` to `{ prompt, tools, outputSchema }`. There is one, `sessions`, with these tools:

- `respond`, an answer or question.
- `proposeSession`, a `proposal` reply with `null` text.
- `findSessions`, a `lookup` reply that the app runs once the user approves.

Anything but exactly one known tool call is a `model_error`.

**Adding an agent:** a prompt in `assistant/prompts/` at `version: 1`, a reply schema in `shared/assistant-tools.ts`, tools in `assistant/tools/`, an `AGENTS` entry, the area in `AssistantArea` and the request schema, and a client resolver.

Bump a prompt's `version` when its text, tools or reply shape change.

**Lookup follow-ups** repeat the user's question with `lookup` attached, and `buildPrompt` adds the `findSessions` call and result. Older lookups replay only `matched`, to keep requests small. The app computes `totalKwh` and `totalCost`, since the model got long sums wrong.

## Seams and validation

- `LlmClient` (`llm-types.ts`) is the only model interface. `llmClient.ts` is the only Workers AI code and accepts both the documented and OpenAI-style response shapes. Tests pass a fake.
- The model isn't held to a tool's schema, so the Worker parses args once with `outputSchema`. Invented fields are dropped, `null` or empty session fields count as left out, blank text is rejected.
- The client then checks the response shape, ids and dates against local data.
- Ids are sent as their first `SHORT_ID_LENGTH` characters. An unknown or truncated id becomes a question. Collisions are accepted, first match wins.
- `shared/` holds request, response and tool schemas, types, caps and `Result<T>`. It imports nothing from `app/` or `worker/`. Dates are local date-time strings plus `timeZone`, never epoch ms.

## Privacy and security

- **Logging:** one line per request with `area`, `outcome`, `promptVersion` and `model`. Never message text, history, context, reply fields or usage. Invocation logs are off because they stored headers, IP and location.
- **Secrets:** none in the repo. Use the dashboard, `wrangler secret put` or `.dev.vars` (gitignored).
- **Headers:** `public/_headers` locks the CSP to `'self'` for static assets (not `/api/*`, and `vite dev` ignores it). Keep it strict: the theme script lives in `public/theme-init.js`, and `app/zodConfig.ts` sets Zod to `jitless` to avoid `new Function`. New origins, inline scripts or `eval` need a policy change.
- **Service worker:** `/api/` is excluded from the navigation fallback and never precached.

## Deploys and local dev

- Pushes to `main` run `wrangler deploy`, other branches run `wrangler preview`. Previews don't inherit production settings, so `wrangler.jsonc` repeats bindings under `previews`, with their own rate limit namespace.
- `vite dev` starts without a Cloudflare login, but the assistant call fails. Use `wrangler login` then `npm run dev:remote`.

## Design decisions

- **One `version` per agent prompt**, since tools and replies change with it.
- **Tool calls, not structured output.** Gemma never calls a tool while `response_format` is set, which would rule out read tools.
- **A separate tool for proposals.** Gemma writes args sorted by name, so with one shared tool it wrote a correct proposal and then overwrote its `type` with a question.
- **Outcomes are tool results.** A discarded lookup also says it never ran, or the model claims it found nothing. A pending card has none, since "not approved yet" made the model revise it as a saved session with an invented id.
- **History replays tool calls, not JSON text.** Given text, Gemma copied it and answered in text half the time.
- **Tool args are one flat object.** Gemma's chat template drops unions, including zod's `anyOf` for nullable, and then nests proposals and quotes numbers. `toLlmTools` uses the OpenAPI 3.0 target and marks optional fields nullable, or Gemma asks for a missing location instead of proposing.
- **`exclusiveMinimum` is rewritten as a number.** Some Workers AI backends reject zod's boolean form, so calls failed at random.
- **The request is a union on area**, so each page sends its own typed context.
