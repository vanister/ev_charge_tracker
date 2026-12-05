# Session Assistant: As Built

**Status:** Built in v1.14.0. Snapshot of v1; the current code is described in [Assistant](../architecture/assistant.md) and [Worker](../architecture/worker.md).

Nov 30, 2026. Merged in [vanister/ev_charge_tracker#126](https://github.com/vanister/ev_charge_tracker/pull/126).

What actually shipped, how it differs from [session-assistant-design.md](./session-assistant-design.md), and what was learned along the way. [ARCHITECTURE.md](../../ARCHITECTURE.md) stays the reference for the current code; this doc records the v1 snapshot and the reasons behind it.

## Summary

A chat assistant on the Sessions list. The user types a sentence, the model proposes a session, the app resolves it against local data and shows an approval card, and Approve saves it through the existing hooks. It can add a session or change one the list is showing. The app stays offline-first; the assistant is online-only, optional, and can be turned off in Settings.

## Design vs as built

| Area | Design | As built | Why |
|------|--------|----------|-----|
| Transport | Typed event stream (SSE) | One request, one JSON response: `reply`, `proposal` or `error` | Replies are short; streaming added parsing and failure modes for little gain |
| Where | Floating assistant on any page, pages register a scope | Sessions list only, one conversation in `AssistantProvider` above every route | Smallest useful surface; the conversation still survives navigation |
| Edits | Proposals patch the open edit form | Updates go through the same approval card as adds | One flow, no race with an open form |
| Read tools | Client-side `findSessions` loop | None; the context carries up to 30 sessions the list is showing | One round trip per message, fewer model calls |
| Record references | Per-conversation handles | First 5 characters of each id (short ids) | No handle table to keep; a miss becomes a question |
| Card actions | Save, Discard, Open in form | Approve, Discard | "Approve" matches what the user is doing; open-in-form was cut |
| Fields | Vehicle, location, energy, rate, date, notes | Every session form field, adding odometer and gas price | Users said odometer in the sentence and it landed in notes |
| Panel | Collapse to a handle, swipe and back gesture to close | Half or full height, slides up on open, eases between heights, instant close | Simpler, still usable above the keyboard |
| Validation | Drop invalid tool args on the Worker, validate again on the client | Parse once; invented or `null` fields are dropped, any invalid value is `model_error`; the client checks ids and dates | Fewer code paths; salvage logic hid real model errors |
| Logging | Counts without content | One outcome line per request, and Cloudflare invocation logs turned off | Invocation logs stored headers, IP and location |
| Opt-out | Not designed | Settings > AI Assistant, On/Off, per device | Privacy-focused app |
| Versions | Prompt and tools versions | One `version` per area prompt, starting at 1 | Tools change with their prompt, so one number is enough |

## How it works

```
User message
  → AssistantProvider.send
      reads vehicles, locations, preferences, date format and gas price fresh
      builds context (short ids, sessions in view) and history (cards as text)
  → POST /api/assistant (30 s timeout)
      Worker: kill switch → per-IP rate limit → size cap → zod request schema
             → system prompt + history + newest turn with escaped <context>
             → Workers AI (Gemma 4 26B), area tools only
             → reply | proposal | error
  → client validates the response shape
  → proposal resolved against local data → approval card or a short question
  → Approve → createSession / updateSession → list reloads
```

### Worker

- `worker/index.ts` routes `/api/assistant` to the endpoint, other `/api/*` to a JSON 404, and everything else to static assets. `run_worker_first: ["/api/*"]` keeps static requests off the Worker.
- `assistantGate` runs before the body is read: `ASSISTANT_ENABLED` kill switch (kept on deploy with `keep_vars`), then the `ASSISTANT_RATE_LIMIT` binding keyed by `CF-Connecting-IP`.
- The body is read with a running byte count, then checked with `assistantRequestSchema`.
- `buildPrompt` puts the area's system prompt first, the capped history next, and the context inside the newest user turn with `<` and `>` escaped.
- `ModelClient` wraps Workers AI and turns quota and capacity errors into error kinds. Tests use a fake.
- `toAssistantResponse` takes the first tool call, parses its arguments once with the tool's zod schema, and returns a proposal; plain text becomes a reply.
- Areas: `AREAS` in `worker/assistant/areaRegistry.ts` maps each area to `{ prompt, tools }`. v1 has one area, `sessions`, with one tool, `proposeSession`.

### Client

- `AssistantProvider` owns the conversation, open state, panel size, sending state and the approved count that tells the list to reload.
- `toHistory` keeps only user messages that got an assistant reply, the last 4 exchanges. A card turn is sent as its fields, defaults marked, and its outcome (pending, approved, discarded or replaced).
- `resolveProposal` handles create and update in one function:
  - ids are looked up by prefix; a miss asks which one
  - a create fills defaults like the form: last used vehicle and location, the location's rate, now, and the Settings gas price, and marks them on the card
  - an update keeps the stored value for any field the model left out
  - missing energy or an impossible date becomes a question
- A new card marks any earlier pending card as replaced, so only one can be approved.
- `useSaveAssistantSession` writes through `useSessions` and merges the last used vehicle and location into a fresh read of preferences.
- The card shows energy to 1 decimal, the rate as currency (a third decimal only when the rate has one), odometer as "44,023 mi" and gas price as "$3.50/gal". Saved values are not rounded.
- Any unexpected error, or a request past 30 seconds, ends the send with a notice so the input never stays locked.

## Contracts

Shared in `shared/assistant-types.ts` and `shared/assistant-tools.ts`, imported by both the Worker and the client.

```
AssistantRequest  = { area: 'sessions', message, history: Turn[], context: SessionContext }
SessionContext    = { now (local YYYY-MM-DDTHH:mm), timeZone, vehicles[], locations[], sessions[] }
AssistantResponse = { type: 'reply', text }
                  | { type: 'proposal', tool: 'proposeSession', args }
                  | { type: 'error', code }
proposeSession args = { action: create | update, sessionId?, vehicleId?, locationId?,
                        energyKwh?, ratePerKwh? ($), chargedAt? (local), odometer? (mi),
                        gasPricePerGallon? ($), notes? }
ErrorCode = invalid_request | disabled | rate_limited | quota_exhausted | model_error | unavailable
```

## Limits and config

| Setting | Value | Where |
|---------|-------|-------|
| Model | `@cf/google/gemma-4-26b-a4b-it`, thinking off | `ASSISTANT_MODEL` var, default in `assistantConfig.ts` |
| Max output tokens | 512 | `ASSISTANT_MAX_OUTPUT_TOKENS` |
| Max request size | 64 KB | `ASSISTANT_MAX_REQUEST_BYTES` |
| Rate limit | 10 requests per 60 s per IP | `wrangler.jsonc` |
| Kill switch | `ASSISTANT_ENABLED = "true"` | `wrangler.jsonc`, flip in the dashboard |
| Message | 500 characters | `MAX_MESSAGE_CHARS` |
| History | 8 turns (4 exchanges), assistant text 2000 characters | `MAX_HISTORY_TURNS`, `MAX_ASSISTANT_TEXT_CHARS` |
| Context | 50 vehicles, 50 locations, 30 sessions; names 100, notes 200 characters | `shared/assistant-tools.ts` |
| Short id | 5 characters | `SHORT_ID_LENGTH` |
| Client timeout | 30 s | `assistantClient.ts` |

## Privacy and security

- Nothing about the user is logged. The Worker writes one line per request (area, outcome, prompt version, model), and Cloudflare invocation logs are off.
- The transcript lives in memory only and clears on reload or New conversation.
- Settings > AI Assistant turns the assistant off per device; off means it never renders, so nothing is sent.
- No secrets, tokens or account ids are in the repo. Local values go in the gitignored `.dev.vars`.
- The rate limit's `namespace_id` is a chosen integer, not a secret.

## Testing

- Unit tests (Vitest) cover the shared schemas, the Worker endpoint, gate, config, prompt builder, model client and response mapping, and the client helpers: context, resolver, history, replies and preferences. 160 tests at merge.
- Scripted browser runs with Playwright and a mocked `/api/assistant` covered the UI, approval, updates, opt-out, fresh preferences, odometer and gas price, revised cards and a hung request.
- Manual smoke tests on the branch preview against the live model.

## Lessons from smoke testing

- **The model needs to see its own cards.** History first sent a card turn as "Here is what I have…", so follow-ups like "add Milano as note" went to the wrong session and the model denied proposing anything. Cards are now sent as their fields and outcome.
- **"By id, never by name" leaked ids into replies.** The prompt now says ids are for tool arguments and names are for replies.
- **The model asked for defaults the app fills.** The prompt now says to leave out unmentioned vehicle, location, rate and date.
- **Long-lived providers hold stale copies.** `useUserPreferences` is per instance, so the provider defaulted to the vehicle and location from app load and could overwrite newer preferences on approve. The provider now reads preferences and settings on each send.
- **Fields the tool lacks end up in notes.** Odometer went to notes until the tool had an odometer field.
- **A send can hang.** One live request never returned; the client now times out at 30 s and catches unexpected errors. The root cause is still unknown.
- **Branch builds can stall.** A push did not trigger a Workers Build once; a second push did.

## Known issues

- At full height, the persistent backup-reminder toast can cover the panel's header buttons.
- The cause of the one hung send is unknown; the browser console now logs the error if it happens again.

## Follow-ups

- One provider for vehicles and locations, loaded once with Dexie's `liveQuery`. Done in #131.
- Group long Tailwind class strings with `clsx` across the rest of the app. Done in #133.
- Split ARCHITECTURE.md into smaller docs. Done in #134.
- Give `SessionsList.tsx` some TLC. Done in #132.
- Slide the panel down on close, only if wanted.
- Spike Workers AI structured output (JSON mode) to replace tool-call parsing.
- Add a CI workflow (build, tests, Worker type check) so PRs show checks.
- An eval suite of phrases against the live model, as planned in the design.

## Adding an area

1. A prompt in `worker/assistant/prompts/<area>.ts` with `version: 1`.
2. Tools in `worker/tools/<area>Tools.ts`, with zod argument schemas in `shared/assistant-tools.ts`.
3. One entry in `AREAS`, and the area in `AssistantArea` and the request schema.
4. A client resolver that turns the area's proposals into cards or questions.
