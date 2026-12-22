# Worker (assistant API)

[← Architecture index](../ARCHITECTURE.md)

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
      → buildPrompt         system prompt + history as sent (user text escaped, assistant turns as the respond call the model made plus a short tool result, prompt-safe) + newest user turn with escaped <context>, adjacent user turns joined into one
      → LlmClient.run       one call, no streaming, tools for the request's agent only (AGENTS[area])
      → toAssistantResponse final ({ reply }, the respond call's args checked against the agent's outputSchema) | error (an error carries only its code; the client has its own text)
  → JSON response
```

Every outcome except a wrong method is HTTP 200 with a JSON `AssistantResponse` and `Cache-Control: no-store`. `ErrorCode`: `invalid_request | disabled | rate_limited | quota_exhausted | model_error | unavailable`.

**Seams.**
- `LlmClient` (`llm-types.ts`, with the other `Llm*` types): `run(input): Promise<LlmResult>`, which yields text plus tool calls, or an error kind (`quota | capacity | model`). The output also carries `usage` (input and output tokens, and neurons) when the response reports it; the endpoint ignores it and evals report it. `createWorkersAiClient(ai, modelName)` (`llmClient.ts`) is the only Workers AI code; `parseWorkersAiResponse` reads the documented `{ response, tool_calls }` shape with the zod schemas in `llmSchema.ts` and tolerates the OpenAI-style `choices` shape. Tests pass a fake client and config in the endpoint's deps.
- Agents (`assistant/agentRegistry.ts`): the request's `area` says where the user is, and the Worker routes each area to its agent. `AGENTS: Record<AssistantArea, AgentDefinition>`, where an `AgentDefinition` is `{ prompt, tools, outputSchema }` (`assistant/agent-types.ts`). The prompt is an `AssistantPrompt` (`{ version, text }`) in `assistant/prompts/<agent>.ts`; the tools are `ToolDefinition[]` (`{ name, description, argsSchema }`) in `assistant/tools/<agent>Tools.ts` and always hold `respond`, which the model calls to reply; `outputSchema` is the zod schema every final reply must match. There is one agent, `sessions`, with only the `respond` tool and `sessionResponseSchema` as its final reply. `toLlmTools(tools)` (`llmClient.ts`) turns the zod schemas into the model's tool format. Anything but exactly one `respond` call is a `model_error`; text next to the call is ignored.
- Adding an agent: a prompt in `assistant/prompts/<agent>.ts` with `version: 1`, its final reply schema in `shared/assistant-tools.ts`, a `respond` tool in `assistant/tools/<agent>Tools.ts`, one `AGENTS` entry, the area in `AssistantArea` and the request schema, and a client resolver for its proposals.
- Versions: each prompt carries its own `version`. Bump it when the prompt text, its agent's tools or its final reply change.

**Logging.** One `console.log(JSON.stringify(...))` per request with `area`, `outcome` (the final reply's type, `answer`, `question` or `proposal`, or an error code), `promptVersion` and `model`. Message text, history, context, reply fields and token or neuron usage are never logged. Cloudflare's invocation logs are off (`observability.logs.invocation_logs: false` in `wrangler.jsonc`), so request headers, IP addresses and locations are not stored either.

**Secrets (public repo).** No secrets, tokens or account ids in code, config or tests. Worker secrets go in the Cloudflare dashboard or `wrangler secret put`; local values go in `.dev.vars` (gitignored); only `.dev.vars.example` is committed. The client bundle holds no keys and secret scanning stays on.

**Security headers.** `public/_headers` is copied to the assets and sets a Content-Security-Policy locked to `'self'` (no inline scripts or styles, no framing), plus `X-Frame-Options`, `nosniff`, `Referrer-Policy`, HSTS and `Permissions-Policy`. It covers static assets only, not the Worker's `/api/*` responses, and `vite dev` ignores it; `npm run preview` serves it. Two things keep the policy strict: the pre-paint theme script lives in `public/theme-init.js` instead of inline in `index.html`, and `app/zodConfig.ts`, imported first in `main.tsx`, sets Zod to `jitless` so it never probes `new Function`, which the policy would report on every load. New external origins, inline scripts or `eval` need a matching policy change.

**Service worker.** `vite.config.ts` adds `navigateFallbackDenylist: [/^\/api\//]`, so the PWA never answers `/api/` with the SPA shell. API responses are never precached.

**Local dev.** The `AI` binding only runs remotely, so `vite dev` starts without a Cloudflare login and the assistant call fails there. Run `npm run dev:remote` (it sets `REMOTE_BINDINGS=true`) after `wrangler login` to use the real model.

## Shared types and schemas (`shared/`)

Imported by both the Worker and the client; no imports from `app/` or `worker/`.

- `assistant-types.ts`: `AssistantRequest`, a union on `area` that holds only `SessionsRequest` (context `SessionContext`) for now, with `message`, `history` and `context`, `AssistantResponse` (`final | error`, a `final` carrying the area's `reply`), `Turn` (user text, or an assistant turn with the `reply` the model wrote; notes on what the user did with a card are user turns), `SessionContext` (now and its `dayOfWeek`, vehicles, locations, `defaults`, the sessions in view, each with its `dayOfWeek`, and `hasMoreSessions`, set when the list shows more than `MAX_CONTEXT_SESSIONS`), `ContextDefaults` (the short ids of the vehicle and location the app fills in, each left out when there is no clear default), `ContextRef`, `ContextSession`, `ShortId`, `AssistantArea` (`sessions`). Dates are local date-time strings (`YYYY-MM-DDTHH:mm`) plus `timeZone`, never epoch ms.
- `assistant-tools.ts`: the zod schemas (`assistantRequestSchema`, a discriminated union on `area`, so a new area's context is checked on its own; `assistantResponseSchema`; `sessionResponseSchema`, a union on `type` of `answer { text }`, `question { text }` and `proposal { text | null, proposeSession }`; `proposeSessionSchema`, `{ type: add | update, session? }`), the `ToolDefinition` type (`name`, `description`, `argsSchema`), `SessionResponse`, `ProposeSession`, `ErrorCode`, `SHORT_ID_LENGTH` and the caps (`MAX_HISTORY_EXCHANGES`, `MAX_HISTORY_TURNS` at 3 turns per exchange, `MAX_MESSAGE_CHARS`, `MAX_ASSISTANT_TEXT_CHARS`, `MAX_REFS`, `MAX_CONTEXT_SESSIONS`, `MAX_NAME_CHARS`, `MAX_NOTES_CHARS`). The client validates every response with `assistantResponseSchema`.
- `result-types.ts` and `resultUtils.ts`: the `Result<T>` pattern, shared by the app and the Worker.

**Short ids.** Vehicles, locations and sessions are sent with the first `SHORT_ID_LENGTH` (5) characters of their id, and the model refers to them by that id. The client accepts an id only when it has at least that many characters and starts a record's id, so a truncated id becomes a question instead of a guess, and an id it cannot find becomes a question too. Collisions are accepted for now: the first match wins.

**Where validation happens.** The Worker parses the `respond` call's args as JSON and checks them once with the agent's `outputSchema`, since the model is not held to a tool's schema: session fields the model invents are dropped, a session or session field sent as `null`, or a session field sent as an empty string, is treated as left out, blank answer or question text is rejected, and prose or any invalid value makes the reply a `model_error`. A proposal's `null` text is kept, since it means the card's own text says enough, and Gemma's habit of writing it as the string `"null"` is corrected. The client checks the response shape, then checks ids and dates against local data while resolving.

## Design decisions

- No content logging. The Worker writes one outcome line per request, and Cloudflare invocation logs are off because they stored headers, IP and location.
- One `version` per agent prompt, since tools and the final reply change with their prompt.
- Every reply is a call to the `respond` tool whose args are one typed JSON object, so the app routes it by `type` and evals check its intent. Structured output (`response_format`) was dropped because Gemma never calls a tool while it is set, which would rule out read tools.
- Past replies are replayed as `respond` calls, not as JSON text. Replayed as text, Gemma copied them and answered in text half the time, which the Worker rejects.
- The tool's args are described by one flat object (`respondArgsSchema`), not `sessionResponseSchema`'s union, because Gemma's chat template renders only `type`, `enum`, `description`, `properties`, `required`, `items` and `nullable`. A union, including the `anyOf` that zod writes for a nullable field, reaches the model with no type, and it then nests the proposal inside itself and quotes numbers. `toLlmTools` uses zod's OpenAPI 3.0 target, which writes `nullable: true` instead, and marks every optional field nullable too: with plain optional fields Gemma often asked for a missing location instead of proposing without it.
- Workers AI serves the model from more than one backend, and some reject a tool schema that isn't valid JSON Schema, so calls fail at random. Zod's OpenAPI target writes `exclusiveMinimum: true` for `positive()`, so `toLlmTools` rewrites it as the number.
- The request is a union on area, so each page sends its own typed context and a request can never mix them.
