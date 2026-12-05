# Session Assistant: Design

**Status:** Built in v1.14.0, with changes recorded in [session-assistant-as-built.md](./session-assistant-as-built.md). Historical plan; the current code is described in [Assistant](../architecture/assistant.md) and [Worker](../architecture/worker.md).

Nov 27, 2026

> **v1 revision (Nov 29, 2026).** After review, v1 was simplified. Where this doc disagrees, the revision wins and [ARCHITECTURE.md](../../ARCHITECTURE.md) describes the current code.
> What shipped, and how it differs from this design, is in [session-assistant-as-built.md](./session-assistant-as-built.md).
> - No streaming: one request, one JSON response (`reply`, `proposal` or `error`). Streaming may come back later.
> - The assistant lives on the Sessions list only. It adds sessions, or changes sessions the list is showing, through an approval card (Save, Discard). No read tools and no form patching.
> - One conversation in `AssistantProvider`, above every route, kept until the user starts a new one. No page scopes.
> - Records are referenced by the first 5 characters of their id instead of per-conversation handles; the model maps names to ids.
> - The panel opens at half height with new conversation, expand, shrink and close buttons; no swipe, collapse-to-handle or back gesture.
> - Model and limits are optional Worker vars; the Worker gets its types from `@cloudflare/workers-types`.

## Goal

Onboarded users can add and edit charging sessions by typing natural language, backed by a free-tier Cloudflare LLM. Later phases extend the assistant to other areas of the app.

Assumptions:

- The app stays offline-first. Session data lives in IndexedDB on the device and the assistant is an optional, online-only feature.
- Today the Worker only serves static assets. The assistant adds the app's first server-side endpoint.
- The LLM tier must fit Cloudflare's free daily allowance for a small personal user base.
- The assistant is hidden until `onboardingComplete` is true.
- Scope v1: create and edit sessions only. Delete, vehicles, locations, maintenance and stats questions are out.
- A single-user side project in a public repo and a portfolio piece: abuse protection stays minimal until it is needed, secrets never land in the repo, and the assistant is built with the abstractions that let it be unit, integration and eval tested later.
- The chosen model must support structured output (schema-constrained tool calls or JSON), so proposals and tool calls arrive as valid shapes instead of free text.

## Mockup

A simplified wireframe of the two v1 states. Button placement is a first pass, to be tweaked after seeing it in the app.

_The wireframe is an interactive drawing in the design doc and is not reproduced here. It shows the Sessions list with an approval card in the open panel, and the edit page with a patched form field and the panel collapsed to a handle._

On the list, a resolved proposal becomes an approval card; lines filled from defaults are marked so the user can spot them before Save. On the edit page, the proposal patches the open form and the panel collapses to a handle so the change is visible. The card needs local vehicles, locations, preferences and default rates; the edit page also needs the session being edited.

## Sequence

Four flows: the core request every message makes, adding from the list with a clarifying question and an approval, how the kill switch and limits gate the endpoint, and how a client-side read tool round-trips.

### Assistant request

The Worker relays a typed event stream, so text renders as it arrives while the proposal lands whole and is validated once on the device.

```mermaid
---
title: Assistant request - LLM proposes, client applies
---
sequenceDiagram
  participant UI as Assistant panel
  participant Shell as useAssistant
  participant Worker as Assistant endpoint
  participant LLM as Workers AI
  participant Area as useSessionAssistant
  participant Form as Session form
  UI->>Shell: send message
  Shell->>Worker: message, recent turns, context snapshot
  Worker->>LLM: prompt with area tools (streaming)
  loop as tokens arrive
    LLM-->>Worker: text or tool call chunks
    Worker-->>Shell: TextDelta
    Shell-->>UI: render partial reply
  end
  Worker->>Worker: validateToolArgs
  Worker-->>Shell: Proposal (complete)
  Worker-->>Shell: Done
  Shell->>Area: onProposal
  Area->>Area: resolveProposal against local data
  Area->>Form: patch form state
  Area-->>Shell: outcome for the transcript
  Note over Form: the user saves with the existing footer
```

### Add from the Sessions list

The client asks for missing energy itself, then shows an approval card in the panel. Save runs the existing validation and create hook; Open in form hands the draft to the add form instead.

```mermaid
---
title: Add from the list - clarify, then approve in the panel
---
sequenceDiagram
  participant User
  participant Shell as useAssistant
  participant Worker as Assistant endpoint
  participant Area as useSessionAssistant
  participant Data as useSessions
  User->>Shell: Charged at home yesterday
  Shell->>Worker: message, history, context
  Worker-->>Shell: text deltas, proposal (location, date)
  Shell->>Area: onProposal
  Area->>Area: resolveProposal
  Area-->>Shell: NeedsClarification (energy)
  Shell-->>User: How many kWh did you add?
  User->>Shell: About 30 kWh
  Shell->>Worker: message, history, context
  Worker-->>Shell: proposal (energy, location, date)
  Shell->>Area: onProposal
  Area-->>Shell: AwaitingApproval (card)
  Shell-->>User: approval card in the panel
  alt Save
    User->>Area: approve
    Area->>Area: validate with the session schema
    Area->>Data: createSession
    Area-->>Shell: Applied, success toast
  else Open in form
    User->>Area: open in form
    Area->>Area: navigate to the add form with the draft
  end
```

### Kill switch and limits

Every request passes the gate before the model is called. Turning the assistant off only hides it; the rest of the app keeps working offline.

```mermaid
---
title: Gate - kill switch and IP limit before every model call
---
sequenceDiagram
  participant Client as useAssistant
  participant Worker as Assistant endpoint
  participant Gate as assistantGate
  participant LLM as Workers AI
  Client->>Worker: request
  Worker->>Gate: check
  alt kill switch off
    Gate-->>Worker: disabled
    Worker-->>Client: Error disabled
    Client->>Client: hide the assistant until reload
  else IP over its limit
    Gate-->>Worker: rate_limited
    Worker-->>Client: Error rate_limited
  end
  Worker->>LLM: stream with area tools
  alt free allowance used up
    LLM-->>Worker: quota error
    Worker-->>Client: Error quota_exhausted
  end
  Worker-->>Client: event stream
```

### Client-side read tool

When the model needs data beyond the snapshot, it calls a read tool. The Worker streams the call and ends the request; the client runs it against Dexie and sends the result back, and the Worker resumes the model.

```mermaid
---
title: Client-side read tool - model asks, client answers
---
sequenceDiagram
  participant Client as useAssistant
  participant Worker as Assistant endpoint
  participant LLM as Workers AI
  participant Data as useSessions (Dexie)
  Client->>Worker: change yesterday's session to 35 kWh
  Worker->>LLM: prompt with tools
  LLM-->>Worker: tool call findSessions(date = yesterday)
  Worker-->>Client: ToolCall event, end of request
  Client->>Data: getSessionList(filters)
  Data-->>Client: matching sessions
  Client->>Worker: history plus tool result
  Worker->>LLM: continue with the result
  LLM-->>Worker: proposeSession(update, session, energy 35)
  Worker-->>Client: Proposal event
```

## Components

The work splits into a stateless Worker that relays the model, an area-agnostic client shell that owns the conversation, and a sessions area that resolves and applies proposals.

**Worker** (a new script entry beside the static assets)

- `assistantEndpoint` (service): passes the gate, builds the prompt for the request's area, calls Workers AI with that area's tools, and relays a typed event stream.
- `assistantGate` (helper): runs before any model call; refuses with `disabled` when the kill switch is off and `rate_limited` when the caller's IP is over its limit. The kill switch is a Worker environment flag, flipped from the dashboard without a code change.
- `ModelClient` (interface): the one seam to the LLM. Production uses Workers AI; tests and evals can swap in a scripted fake or a different model.
- `toolRegistry` (config): tools per area. v1 holds `proposeSession and findSessions under the sessions area, each tagged with where it runs (client or Worker)`.
- `buildPrompt` (helper): the fixed system prompt and the capped history, with the context rendered as escaped data inside the newest user turn.
- `normalizeStream` (helper): turns the model's stream into `AssistantEvent`s, buffering tool calls the model cannot stream.
- `validateToolArgs` (helper): checks tool arguments against the tool's schema, drops invalid fields, and emits an error when nothing usable remains.
- `assistantLimits` (config): message size, history turn cap, max output tokens, the per-IP limit, the model name and the prompt version.

**Client shell** (area-agnostic, inside the Layout under the onboarding guard)

- `AssistantProvider` (provider): owns open state and the current scope, shows the assistant only while a page has registered a scope.
- `useAssistant` (hook): owns the in-memory transcript and request lifecycle; sends, consumes events, runs read tools and hands proposals to the scope's handlers and writes the outcome back to the transcript.
- `useAssistantScope` (hook): low-level registration of a scope; cleared when the page unmounts.
- `assistantClient` (utility): posts a request and yields parsed events as `Result`s.
- `useOnlineStatus` (hook): disables input while offline.
- `Assistant` (component): the floating button and a panel that expands and collapses to a handle, with transcript, approval cards and input. It closes from an X in the panel header, a swipe down past the collapsed handle, or the device back gesture. The panel rides above the software keyboard and drops focus when an approval card or form patch needs to be seen.

**Sessions area**

- `useSessionAssistant` (hook): what session pages call; builds the context, registers the scope, runs read tools against Dexie, and owns proposal handling and approval so pages hold no logic.
- `buildSessionContext` (helper): names of active vehicles and locations, plus the session being edited, each with a short handle; the handle map stays on the client.
- `resolveProposal` (helper): matches names to local vehicles and locations, fills clear defaults (last used vehicle and location, the location's default rate, now), and asks when energy is missing or a match is ambiguous.
- `SessionsList` (page): add mode; a resolved proposal becomes an approval card in the panel. Save validates with the session schema and creates through useSessions; Open in form hands the draft to the add form.
- `SessionDetails` (page): edit mode, or add mode reached through Open in form; a resolved proposal patches the form state, and the user saves with the existing footer.

```typescript
<Layout>
  <AssistantProvider>
    owns open state, current scope
    useAssistant
      owns transcript
    <Outlet>
      <SessionsList>
        useSessionAssistant(list)
      <SessionDetails>
        useSessionAssistant(form, sessionId?, patchForm)
    <Assistant>
      hidden unless a scope is registered
      <AssistantButton>
      <AssistantPanel>
        <Transcript>
        <Input>
          disabled while offline
```

```typescript
useAssistant.send
  assistantClient.stream
    assistantEndpoint
      assistantGate (kill switch, per-IP limit)
      buildPrompt(area, context, history)
      WorkersAI.stream(tools for area)
      normalizeStream
      validateToolArgs
  on ToolCall
    scope.runTool, then send the result back
  on TextDelta
    append to the assistant turn
  on Proposal
    scope.onProposal
      resolveProposal
      // list: approval card, createSession on Save
      // form: patch form state
    write the outcome to the transcript
```

A new area later means its tools in `toolRegistry`, a context builder, an area hook, and one line on each page that opts in.

**Where the code lives.** The Worker gets its own source folder beside the app, and the contracts both sides honor live in one shared module.

```plaintext
worker/
├── entry
│   └── routes assistant requests, falls through to static assets
├── assistant/
│   └── endpoint, prompt builder, stream normalizer, argument validation
├── gate/
│   └── kill switch, per-IP limit
└── tools/
    └── tool registry per area
shared/
└── assistant contracts: events, requests, tool definitions
app/
├── assistant shell
│   └── provider, hooks, client, components in the existing folders
└── sessions area
    └── session assistant hook, context builder, proposal resolver
```

## Contracts

The event stream, the tool definitions and the request are the contracts the Worker and client must both honor; they live in one shared module both sides import.

**Assistant event stream.** Emitted by `assistantEndpoint`, consumed by `assistantClient`. Text streams as deltas; a proposal or tool call always arrives whole; every stream ends with `Done` or `Error`, and a `ToolCall` ends the request.

```typescript
AssistantEvent = TextDelta | Proposal | ToolCall | Error | Done

TextDelta
  text: string

Proposal
  area: sessions
  tool: proposeSession
  args: ProposeSessionArgs

// a read tool the client must run, then answer in a follow-up request
ToolCall
  callId: string
  tool: findSessions
  args: FindSessionsArgs

Error
  code: ErrorCode
  message: string

ErrorCode = invalid_request | disabled | rate_limited | quota_exhausted | model_error | unavailable
```

**Tools.** Declared once per area and tagged with where they run, so a read tool can move to the Worker later (for example after a sync project) without changing what the model sees. v1 has one propose tool and one read tool, both run on the client.

```typescript
ToolDefinition
  area: sessions
  name: string
  kind: read | propose
  runsOn: client | worker
  argsSchema

// propose, runs on client
proposeSession(args: ProposeSessionArgs)

ProposeSessionArgs
  action: create | update
  // update only: a session handle from context or a findSessions result
  session?: Handle
  // a handle when the model matched one, else the user's words
  vehicle?: Handle | string
  location?: Handle | string
  energyKwh?: number
  ratePerKwh?: number
  chargedAt?: local date-time
  notes?: string

// read, runs on client, result capped by assistantLimits
findSessions(args: FindSessionsArgs) -> SessionSummary[]

FindSessionsArgs
  from?: local date-time
  to?: local date-time
  vehicle?: Handle
  location?: Handle
  limit?: number
```

**Handles.** Records are referenced by short per-conversation handles (`v1`, `l2`, `s3`) instead of full ids. Small models copy short tokens reliably; the client keeps the handle map for the conversation and rejects any handle it did not issue.

```typescript
Ref
  handle: Handle
  name: string

SessionSummary
  handle: Handle
  vehicle: string
  location: string
  energyKwh: number
  ratePerKwh: number
  chargedAt: local date-time
  notes?: string
```

**Request.** Sent by `assistantClient`. Size, history length and output length are capped by `assistantLimits`. The client sends data only; the system prompt never leaves the Worker.

```typescript
AssistantRequest
  area: sessions
  // absent when the request only answers a tool call
  message?: string
  // last few turns, tool calls and results included
  history: Turn[]
  context: SessionContext
  toolResult?: ToolResult

Turn = UserTurn(text) | AssistantTurn(text) | ToolCallTurn(callId, tool, args) | ToolResultTurn(callId, result)

ToolResult
  callId: string
  // validated against the tool's result shape
  result

SessionContext
  now: local date-time
  timeZone: string
  mode: add | edit
  vehicles: Ref[]
  locations: Ref[]
  // edit mode only
  editing?: SessionSummary
```

**Prompt assembly.** Owned by `buildPrompt` on the Worker. The context is rendered as escaped data inside the newest user turn only, so the system prompt stays fixed and earlier turns carry no stale context.

```plaintext
system: area instructions, tool definitions
...earlier turns, no context
user:
  <context>
    escaped SessionContext
  </context>
  user message: the user's text
```

**Scope.** Registered by an area hook, read by the shell. The shell writes each outcome to the transcript; an approval card renders in the panel.

```typescript
AssistantScope
  area: sessions
  mode: add | edit
  sessionId?: string
  buildContext() -> SessionContext
  runTool(call: ToolCall) -> Result<ToolResult>
  onProposal(proposal: Proposal) -> ProposalOutcome
  approve(card: ApprovalCard) -> Result<Applied>
  openInForm(card: ApprovalCard)

ProposalOutcome = Applied(summary) | AwaitingApproval(card) | NeedsClarification(question) | Rejected(reason)

// list scope: AwaitingApproval; form scope: Applied after patching the form
ApprovalCard
  action: create | update
  // resolved values, plus which came from defaults
  fields
  defaulted: field names
```

**Access.** No sign-in or bot check in v1. Every request passes the gate on the Worker first, so the assistant can be shut off without touching the rest of the app.

```typescript
// runs before any model call
assistantGate(request) -> Pass | Error(disabled) | Error(rate_limited)
  if the kill switch flag is off
    return disabled
  if the caller's IP is over its limit
    return rate_limited
  return Pass

// client: disabled hides the assistant until reload; nothing else changes
```

No new persisted entities: the transcript and handle map live in memory only, and nothing assistant-related is written to browser storage.

## Decisions

- **Anonymous access, a kill switch and an IP limit.** A single user for now, so v1 keeps only a dashboard kill switch, a per-IP limit and request caps. A bot check or Google sign-in can sit in front of the gate later without changing the rest.
- **Stateless Worker, client applies writes.** Session data only exists on the device, so the LLM proposes and the client resolves and writes through existing hooks and forms.
- **Typed event stream.** Streaming is required; normalizing to text, proposal, error and done in the Worker keeps the client stable when the model changes or cannot stream tool calls.
- **One floating assistant over the routes, pages opt in.** A provider in the Layout gates visibility under the onboarding guard; pages register a scope, so the provider stays route-agnostic.
- **Adds from the list are approved in the panel; edits fill the form.** Approving runs the existing session schema and create hook, a convenience win on the list. On the edit page proposals patch the open form so nothing races it.
- **Defaults when clear, ask only when needed.** The client asks only for missing energy or an ambiguous vehicle or location match.
- **Short handles plus normalized values.** Context lists records with short per-conversation handles; the LLM returns a handle when it matched one, else the user's words, plus normalized numbers and dates. The client maps handles to ids and rejects any it did not issue.
- **Area hooks own resolving and applying.** The shell stays area-agnostic and only writes each handler's outcome to the transcript; pages call one area hook and hold no logic.
- **Open in form as the fallback.** From an approval card the user can switch to the full add form; the draft travels with the navigation, so the provider holds no pending proposals.
- **Transcript in memory only.** Cleared on reload, never stored in IndexedDB and never logged by the Worker. Chats are short tasks, so a Dexie table and backup format change buy little; revisit if users want history.
- **Hard caps protect the free allowance.** Message size, history turns and output tokens are capped; quota exhaustion shows as a friendly unavailable state until the daily reset.
- **Validate twice.** The Worker drops invalid tool arguments; the client validates again when resolving.
- **Offline keeps the button, disables input.** The rest of the app stays fully offline; the panel says it needs internet.
- **Generic envelope for later areas.** Requests and proposals carry an area and tool name, and the Worker exposes only that area's tools, so expansion adds tools without changing contracts.
- **API routes bypass the PWA cache.** The service worker must not serve or cache assistant requests.
- **Observability without content.** The Worker logs counts of requests, limits hit, model errors and proposals, never message text.
- **Client-side read tools, tagged by where they run.** The model asks, the Worker ends the request, and the client runs the query against Dexie and sends the result back. The tag lets read tools move to the Worker if a sync project lands later.
- **System prompt on the Worker, context in the user turn.** The client sends data only; the Worker renders it escaped inside the newest user turn, so the system prompt stays fixed and context is treated as data.
- **The panel collapses to a handle.** It keeps the transcript while the user reviews the form or list beneath it.
- **Kill switch as a Worker environment flag.** Flipped from the dashboard in seconds; the client hides the assistant on `disabled` and every other screen keeps working offline.
- **Closing and the keyboard.** An X, a swipe past the collapsed handle, or the back gesture closes the panel. It stays above the software keyboard and drops focus when a card or form patch needs to be seen.
- **Built to be tested and evaluated later.** The model sits behind `ModelClient`, the clock and time zone are inputs, and the prompt and tools carry a version, so unit, integration and eval tests can be added when ready. v1 ships the abstractions, not the suite.
- **Secrets stay out of the public repo.** Worker secrets live in the dashboard or `wrangler secret`, local values in a gitignored file, the eval token only locally or as a CI secret; the client bundle holds no keys and secret scanning stays on.

## Rejected

- **Cloud sync with an IdP before the assistant.** Revisited for Durable Objects with Google sign-in: client-side read tools cover the need, while sync turns an offline-first app into a replicated system, cannot see offline edits, and requires accounts. Worth its own design on its own value.
- **Google sign-in gate for v1.** Forces every assistant user to have a Google account. Kept as the upgrade path if abuse appears.
- **Agents SDK with a Durable Object per device.** Server state and a persistent connection for one-shot intents.
- **Raw model stream passthrough.** Couples the client to one model's output format.
- **Streaming partial proposal fields.** Model-dependent partial JSON parsing for a cosmetic gain.
- **Per-screen launcher buttons.** Duplicates the entry point and loses the conversation on navigation.
- **Route allowlist in the provider.** Duplicates router knowledge and still needs the session id from the URL.
- **Confirm card that saves directly.** Kept off the edit page, where it races the open form. Adds from the list use an approval card that runs the existing validation.
- **Auto-save with undo.** Writes unreviewed LLM output.
- **Always fill from defaults, or always ask.** A confident wrong vehicle is easy to miss; always asking is tedious.
- **Full or partial ids in the prompt.** Small models copy long ids unreliably and partial ids can collide; short handles give the same lookup without either problem.
- **Client parses dates and text itself.** Leaves the LLM with little to do.
- **Pending proposals held in the provider.** Navigation with the draft is simpler.
- **Bot check on every request.** Adds latency and friction to every message.
- **Persisting transcripts.** Adds storage and privacy surface for short task chats.
- **Context in the system prompt.** Mixes data with instructions and changes the system prompt on every request.
- **Bot check and access tokens in v1.** A single user for now; added in front of the gate when abuse appears.

## Open questions

**For the user.** The design assumes the stated default for each until you decide otherwise.

- [x] Button placement: ship a default floating position, then tweak after seeing it beside the form footer and tab bar.
- [ ] Editing from the list ("change yesterday's session to 35 kWh"): findSessions makes it possible with the same approval card; assumes it ships in v1.
- [x] Limit values: assumes conservative per-IP and request caps, tuned after watching real usage against the free allowance.
- [ ] Read-only questions ("how much did I spend in October?"): the read-tool loop supports them; assumes stats questions wait for a later phase with their own read tools.
- [x] Scope gates: one area hook per page is fine for now; assumes revisiting a higher-level gate, such as per route group, once more areas arrive.
- [x] Sync to Durable Objects with Google sign-in: assumes a separate design later; read tools move to the Worker by changing their run location.

**For implementation.** Settled when building; the design does not depend on the answer.

- [x] Model: assumes a Workers AI instruction model with function calling and structured output, picked against a small test set of phrases and swappable in `assistantLimits`.
- [ ] `ARCHITECTURE.md` says the app has no backend API; it needs the Worker endpoints, the provider placement and the assistant contracts added after implementation.
- [x] Eval suite: a later phase, after the assistant works. Cloudflare's AI Gateway Evaluations are deprecated for new accounts, so expect our own on Vitest; choose when ready.

**Risks (pre-mortem: six months on, why did this fail?)**

- [ ] **The free model extracts fields badly.** Wrong values land in the form and users stop trusting it. Mitigation: form review before save, client validation, a phrase test set in tests, and a swappable model.
- [ ] **The daily free allowance runs out.** The assistant is down until the reset. Mitigation: hard caps and the per-IP limit; monitor usage and revisit a paid plan if the limit is hit regularly.
- [ ] **The service worker intercepts assistant requests.** The installed PWA gets stale or broken responses. Mitigation: exclude API routes from caching and the navigation fallback, and test in the installed app.
- [ ] **Dates land on the wrong day.** "Last night" near midnight or across time zones picks the wrong date. Mitigation: send local now and time zone, and the date field is highlighted in the form for review.
- [ ] **The public endpoint is abused before protections exist.** The free allowance is burned and the assistant goes down for the day. Mitigation: kill switch, per-IP limit and request caps now; add a bot check or sign-in when it happens.
- [ ] **A secret is committed to the public repo.** Mitigation: secrets only in the dashboard, `wrangler secret` or gitignored local files; secret scanning on; extra review on config changes.
- [ ] **New areas bloat the prompt.** Small models get worse as tools pile up. Mitigation: each request exposes only its own area's tools; monitor accuracy as areas are added.
- [ ] **Read-tool round trips add latency and spend the allowance faster.** A question that needs a lookup costs two model calls. Mitigation: cap findSessions results and tool calls per message; monitor.
