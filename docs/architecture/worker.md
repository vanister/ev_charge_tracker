# Worker (assistant API)

[← Architecture index](../../ARCHITECTURE.md)

`worker/` is the app's only server code. `wrangler.jsonc` sets `main: worker/index.ts` and the `@cloudflare/vite-plugin` builds it with the app (`dist/client` holds the static assets, `dist/evchargetracker` the Worker). Runtime types come from `@cloudflare/workers-types`; `worker/worker-types.ts` declares `Env`. Under `worker/assistant/`, `assistantEndpoint.ts` is the HTTP edge of the request path below, `runAssistant.ts` runs the assistant's turn, `buildPrompt.ts` builds the model messages, `assistantResponses.ts` turns model output into an `AssistantResponse`, and `jsonUtils.ts` parses JSON into a `Result`. `worker/assistant/gate/assistantGate.ts` holds the kill switch and rate limit.

**Entry (`worker/index.ts`).** The Worker's entry, not the PWA's. `POST /api/assistant` reads the config once, builds the LLM client from it and passes both to the endpoint as `{ llm, config }`, any other `/api/*` returns a JSON 404, everything else falls through to `env.ASSETS.fetch`. `assets.run_worker_first` is `["/api/*"]` so static requests never wake the Worker.

**Bindings and vars** (no account id or secret is in the repo):

| Name                          | Kind       | Purpose                                                                    |
|-------------------------------|------------|----------------------------------------------------------------------------|
| `ASSETS`                      | assets     | Static app, SPA fallback                                                   |
| `AI`                          | Workers AI | The model call, only inside `createWorkersAiClient`                        |
| `ASSISTANT_RATE_LIMIT`        | rate limit | Per-IP limit (10 per 60s, counted per Cloudflare location, so approximate) |
| `ASSISTANT_ENABLED`           | var        | Kill switch. `"true"` enables. `keep_vars: true` keeps a dashboard flip on deploy |
| `ASSISTANT_MODEL`             | var, optional | Workers AI model name (default `@cf/google/gemma-4-26b-a4b-it`)         |
| `ASSISTANT_MAX_OUTPUT_TOKENS` | var, optional | Default 512                                                             |
| `ASSISTANT_MAX_REQUEST_BYTES` | var, optional | Default 98304                                                           |

The optional vars are read by `readAssistantConfig(env)` (`assistantConfig.ts`) and listed in `.dev.vars.example`.

**Previews.** Pushes to `main` run `wrangler deploy`; pushes to any other branch run `wrangler preview` (Wrangler 4.135.0 or later), which creates a branch Preview with its own URL. Previews do not inherit production settings, so `wrangler.jsonc` repeats `AI`, `ASSISTANT_RATE_LIMIT` (its own namespace, so Preview traffic does not use up production limits), `ASSISTANT_ENABLED` and the privacy-safe observability settings under `previews`. Assets stay top level and apply to Previews as is.

**Request path** (`handleAssistantRequest(request, env, { llm, config })`):

```
method check (405)
  → assistantGate          kill switch, then per-IP limit, before the body is read
  → size cap               Content-Length and the bytes actually read
  → assistantRequestSchema (zod, strict, a union on area so each area's context is checked)
  → runAssistant           the assistant's turn, with no HTTP in it (shared with the evals):
      → buildPrompt         system prompt + history as sent (text escaped, tool call turns as assistant tool_calls with JSON-string arguments, tool turns as role tool) + newest user turn with escaped <context>
      → LlmClient.run       one call, no streaming, tools for the request's area only (AREAS[area])
      → toAssistantResponse reply | tool_call ({ call: ToolCall }) | error (an error carries only its code; the client has its own text)
  → JSON response
```

Every outcome except a wrong method is HTTP 200 with a JSON `AssistantResponse` and `Cache-Control: no-store`. `ErrorCode`: `invalid_request | disabled | rate_limited | quota_exhausted | model_error | unavailable`.

**Seams.**
- `LlmClient` (`llm-types.ts`, with the other `Llm*` types): `run(input): Promise<LlmResult>`, which yields text plus tool calls, or an error kind (`quota | capacity | model`). The output also carries `usage` (input and output tokens, and neurons) when the response reports it; the endpoint ignores it and evals report it. `createWorkersAiClient(ai, modelName)` (`llmClient.ts`) is the only Workers AI code; `parseWorkersAiResponse` reads the documented `{ response, tool_calls }` shape with the zod schemas in `llmSchema.ts` and tolerates the OpenAI-style `choices` shape. Tests pass a fake client and config in the endpoint's deps.
- Areas (`assistant/areaRegistry.ts`): `AREAS: Record<AssistantArea, AreaDefinition>`, where an `AreaDefinition` is `{ prompt, tools }` (`assistant/area-types.ts`). The prompt is an `AssistantPrompt` (`{ version, text }`) in `assistant/prompts/<area>.ts`; the tools are `ToolDefinition[]` (`{ name, description, argsSchema }`) in `assistant/tools/<area>Tools.ts`. There are two areas: `sessions`, with one tool, `proposeSession`, and `dashboard`, with one tool, `askStats` (`DASHBOARD_PROMPT` v1). No client sends dashboard requests yet; the area ships so the evals run the real prompt code. `toLlmTools(tools)` (`llmClient.ts`) turns the zod schemas into the model's tool format. A tool call is accepted only when its name is one of the area's tools, then its arguments are parsed with the shared `toolCallSchema`, a union keyed by `tool`, so a call's arguments are typed by the tool that made it. The Worker rejects a tool outside the request's area as a `model_error`, so an `askStats` call never reaches the sessions client.
- Adding an area: a prompt in `assistant/prompts/<area>.ts` with `version: 1`, tools in `assistant/tools/<area>Tools.ts` with zod schemas in `shared/assistant-tools.ts`, one `AREAS` entry, the area in `AssistantArea` and the request schema, each new tool in `toolCallSchema`, and a client resolver for its tool calls.
- Versions: each prompt carries its own `version`. Bump it when the prompt text or its area's tools change.

**Logging.** One `console.log(JSON.stringify(...))` per request with `area`, `outcome` (`reply`, `tool_call` or an error code), `promptVersion` and `model`. Message text, history, context, tool arguments and token or neuron usage are never logged. Cloudflare's invocation logs are off (`observability.logs.invocation_logs: false` in `wrangler.jsonc`), so request headers, IP addresses and locations are not stored either.

**Secrets (public repo).** No secrets, tokens or account ids in code, config or tests. Worker secrets go in the Cloudflare dashboard or `wrangler secret put`; local values go in `.dev.vars` (gitignored); only `.dev.vars.example` is committed. The client bundle holds no keys and secret scanning stays on.

**Service worker.** `vite.config.ts` adds `navigateFallbackDenylist: [/^\/api\//]`, so the PWA never answers `/api/` with the SPA shell. API responses are never precached.

**Local dev.** The `AI` binding only runs remotely, so `vite dev` starts without a Cloudflare login and the assistant call fails there. Run `npm run dev:remote` (it sets `REMOTE_BINDINGS=true`) after `wrangler login` to use the real model.

## Shared types and schemas (`shared/`)

Imported by both the Worker and the client; no imports from `app/` or `worker/`.

- `assistant-types.ts`: `AssistantRequest`, a union on `area` of `SessionsRequest` (context `SessionContext`) and `DashboardRequest` (context `DashboardContext`), each with `message`, `history` and `context`, `AssistantResponse` (`reply | tool_call | error`, a `tool_call` carrying a `ToolCall`), `Turn` (user text, assistant text, assistant tool call with `toolCallId` and `call`, or tool result with `toolCallId` and `text`), `SessionContext` (vehicles, locations, the sessions in view and `hasMoreSessions`, set when the list shows more than `MAX_CONTEXT_SESSIONS`), `DashboardContext` (the dashboard filter as labels and names, with `null` for all vehicles or locations, plus the active vehicle and location names; no ids, sessions or totals), `ContextRef`, `ContextSession`, `ShortId`, `AssistantArea` (`sessions | dashboard`). Dates are local date-time strings (`YYYY-MM-DDTHH:mm`) plus `timeZone`, never epoch ms.
- `assistant-tools.ts`: the zod schemas (`assistantRequestSchema`, a discriminated union on `area` that rejects another area's context; `assistantResponseSchema`, `proposeSessionArgsSchema`, `askStatsArgsSchema`, `toolCallSchema`), `METRICS` (the fixed list `askStats` picks 1 to 3 from, with an optional `groupBy` of `location | vehicle | month` and `sort` of `highest | lowest`), the `ToolDefinition` type (`name: ToolName`, `description`, `argsSchema`), `ToolCall`, `ToolName`, `ProposeSessionArgs`, `AskStatsArgs`, `Metric`, `ErrorCode`, `SHORT_ID_LENGTH` and the caps (`MAX_HISTORY_EXCHANGES`, `MAX_HISTORY_TURNS` at 4 turns per exchange, `MAX_MESSAGE_CHARS`, `MAX_ASSISTANT_TEXT_CHARS`, `MAX_TOOL_RESULT_CHARS`, `MAX_REFS`, `MAX_CONTEXT_SESSIONS`, `MAX_NAME_CHARS`, `MAX_NOTES_CHARS`). The client validates every response with `assistantResponseSchema`.
- `result-types.ts` and `resultUtils.ts`: the `Result<T>` pattern, shared by the app and the Worker.

**Short ids.** Vehicles, locations and sessions are sent with the first `SHORT_ID_LENGTH` (5) characters of their id, and the model refers to them by that id. The client accepts an id only when it has at least that many characters and starts a record's id, so a truncated id becomes a question instead of a guess, and an id it cannot find becomes a question too. Collisions are accepted for now: the first match wins.

**Where validation happens.** The Worker accepts a tool call only when the tool is one of the area's tools, then parses it once with the shared `toolCallSchema`: fields the model invents or sends as `null` are dropped, and any invalid value makes the call a `model_error`. The client checks the response shape, then checks ids and dates against local data while resolving.

## Design decisions

- No content logging. The Worker writes one outcome line per request, and Cloudflare invocation logs are off because they stored headers, IP and location.
- One `version` per area prompt, since tools change with their prompt.
- `askStats` only names metrics and a grouping; the app computes every number on the device, since the model is unreliable at arithmetic and no totals should leave the device. The dashboard prompt forbids stating figures, and the evals fail any reply that does.
- The request is a union on area, so each page sends its own typed context and a request can never mix them.
- `askStats` picks from a fixed metric list rather than a query the model writes, since a small model writes broken or subtly wrong queries that are hard to validate. Sending totals for the model to answer from, or a generic card tool it fills in, were rejected because the model would state numbers it can get wrong. A question the list does not cover gets a reply naming what it can answer.
- `DashboardContext` holds only the filter labels and the active vehicle and location names. No short ids, since no dashboard tool argument refers to a record, and no data flags (has sessions, has gas settings), since they leak a little about the data on every request and the planned answer card shows "Not enough data" for a metric it cannot compute.
- A question about a location or vehicle the filters include is answered with `groupBy` ("How much at Work?" with all locations breaks cost down by location), rather than asking the user to narrow the filter. `askStats` has no location or vehicle narrowing for now; the dashboard eval suite makes it cheap to add once real questions show a need.
- A date range, vehicle or location the filters leave out gets a reply asking the user to change the filters. Once an assistant `setFilters` tool exists, that reply can offer the change instead.
- General questions (what a metric means, which filters are on) get a text reply from the metric definitions in the prompt, which keeps those answers consistent with the app's math without sending any stats.
- After an answer card, history replays the `askStats` call and a tool result saying the answer was shown, never the numbers, so a follow-up calls the tool again instead of reusing figures.
- The dashboard area shipped before any client code (evals before UI), so the tool contract and prompt are proven against the real model before the answer card and page setup are built around them.
