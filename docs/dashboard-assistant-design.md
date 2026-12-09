# Dashboard Assistant: Design

**Status:** Accepted

Users ask questions about their charging in natural language from the Dashboard and get exact answers
computed on the device.

The answer card mockup and the question sequence diagram live in the online design doc, not here.

## Assumptions

- Dashboard only. The Sessions assistant keeps working as it does today.
- Answers cover only the sessions the user's current dashboard filters (time range, vehicle, location)
  select. Changing filters from the assistant is a later iteration, on every page.
- The model (Gemma 4 26B on Workers AI) is unreliable at arithmetic, so the app computes every number.
- Free plan budget: about 10,000 neurons a day shared with production, roughly 10 neurons per call.
- No session rows leave the device.
- Builds on URL Filters and Live Sessions, whose PRs have both shipped. The Dashboard filter comes from
  `usePageFilters` (URL first, preferences seed an empty URL), sessions come live from
  `useLiveSessions`, and `approvedCount` no longer exists.

## Answer card

The answer card sits under the assistant's one-line message, like the approval card does on Sessions.
Each row needs a label and a formatted value; a metric that can't be computed shows "Not enough data".
The footer needs the filter labels, so the scope of every answer is visible.

## Sequence

One flow: a question becomes one model call, then a card computed on the device. The model only names
metrics; every number comes from the app.

### Question types

The model sorts every Dashboard question into one of three outcomes. Only the first one produces a
number.

- **Stats question** ("Which location cost the most?"): calls `askStats`; the app computes on the
  filtered sessions and shows the answer card.
- **General question** ("What does cost per mile mean?", "What filters am I on?", "How is gas savings
  figured?"): a text reply, built from the metric definitions in the prompt and the filter labels and
  names in `<context>`.
- **Out of scope** (predictions, data outside the filters, non-charging advice): a short text reply
  naming what it can answer, and suggesting a filter change when that would help.

Text replies never state a figure. A question that needs a number always goes through the tool.

### Delivery

Two PRs, with the model proven against evals before any UI is built around it.

1. **PR A, nothing visible (patch):** the request contract, the Worker's dashboard area and the
   dashboard eval suite. The answer calculations and history replay in the app go with PR B.
2. **Eval gate:** the dashboard suite (and the sessions suite, as a regression check) runs through
   Remote Control on the maintainer's Mac; every case must pass at k = 3 before PR B starts.
3. **PR B, the feature (minor):** per-page assistant setup, a conversation per page, the answer card and
   the Dashboard assistant.

## Components

One shared assistant; each page owns a small setup that builds its context and resolves the model's
tool calls, and the provider keeps a conversation per page.

**Shared assistant**

- `ClientAssistantArea` (config): the page's area name and a `prepare` step that returns the request
  context and a resolver bound to the same data snapshot.
- `AssistantProvider` (provider): one conversation per area plus the active area, set by the mounted
  `Assistant`; switching area closes the panel. It no longer loads sessions data itself.
- `Assistant` (component): takes the page's area instead of the sessions-only `sessionsInView` prop.
- `useSessionsAssistantArea` (hook): today's sessions context and proposal resolving, moved out of the
  provider unchanged.

**Dashboard**

- `useDashboardAssistantArea` (hook): builds `DashboardContext` from the URL filter and active vehicle
  and location names; resolves `askStats`.
- `useDashboardData` (hook): already returns `filteredSessions`; it also exposes all sessions, settings
  and its `now`, which the answers need.
- `resolveStatsQuestion` (helper): runs the existing stats and gas comparison math once per group over
  `filteredSessions`, and returns an answer card, or "No sessions match your current filters." when the
  set is empty.
- `AnswerCard` (component): read-only rows and a footer naming the filters used.
- The Dashboard shows the assistant only when the user has sessions.

```mermaid
flowchart TD
  SessionsList --> SA["Assistant (useSessionsAssistantArea)"]
  Dashboard --> DA["Assistant (useDashboardAssistantArea)"]
  SA --> Panel[AssistantPanel]
  DA --> Panel
  Panel --> Transcript[AssistantTranscript]
  Transcript --> Message[AssistantMessage]
  Message --> ApprovalCard["ApprovalCard (sessions)"]
  Message --> AnswerCard["AnswerCard (dashboard)"]
```

## Contracts

**askStats tool call.** The Worker accepts it only in the `dashboard` area and validates it with the
shared tool call schema; the client resolves it against the filtered sessions.

```typescript
AskStatsArgs = {
  metrics: Metric[]   // 1 to 3
  groupBy?: 'location' | 'vehicle' | 'month'
  sort?: 'highest' | 'lowest'   // with groupBy
}

Metric =
  | 'totalCost' | 'totalEnergy' | 'sessionCount'
  | 'avgRate' | 'avgCostPerSession' | 'totalMiles'
  | 'efficiency' | 'costPerMile' | 'gasSavings'

// the Worker's response, same envelope as today
{
  type: 'tool_call',
  call: { tool: 'askStats', args: AskStatsArgs }
}
```

**DashboardContext.** Built by the client on each send and placed in the escaped `<context>` block
inside the newest user turn, the same way the sessions area sends its context.

```typescript
DashboardContext = {
  now: localDateTime
  timeZone: string
  filter: {
    range: label             // e.g. 'Last 31 Days'
    vehicle: name | null     // null = all
    location: name | null    // null = all
  }
  vehicles: name[]   // active, to recognize names
  locations: name[]
}
```

**Request.** Each page sends its own context; the Worker rejects a dashboard request that carries a
sessions context, and the reverse.

```typescript
AssistantRequest =
  | { area: 'sessions'; context: SessionContext;
      message; history }
  | { area: 'dashboard'; context: DashboardContext;
      message; history }
```

**Answer card.** Built only by the app, from the model's arguments; history replays the call and
"shown to the user", never the numbers.

```typescript
AnswerCard = {
  args: AskStatsArgs   // replayed in history
  title: string        // e.g. 'Total cost by location'
  rows: { label: string; value: string }[]
  scope: string        // filter labels
}
```

## Decisions

- **The model picks metrics from a fixed list; the app computes them.** Every number is exact and
  testable, and only the question and names leave the device. A question the list does not cover gets a
  reply naming what it can answer.
- **The model calls a tool per task; the app builds every card.** The model never writes card contents,
  so it never states a number.
- **The answer card is its own component, next to the approval card.** A shared card frame waits until
  a third card shows a real pattern.
- **Context is the question, the active filters and vehicle and location names only, in the
  `<context>` block of the user turn.** No ids, sessions, totals or data flags; the card shows "Not
  enough data" when a metric can't be computed.
- **One Assistant with an area definition per page, and a conversation per area.** Keeps today's
  Sessions behavior, and no area sees another area's tool calls.
- **A question naming a location or vehicle inside the filters is answered with groupBy.** "How much
  at Work?" with all locations shows cost per location, Work included. A date range, vehicle or
  location outside the filters gets a reply asking the user to change them.
- **A `dashboard` eval suite scores only the model's tool call and replies; the math gets unit tests.**
  18 cases at k = 3 is 54 calls, with a worst-case estimate of about 1,100 neurons, over the 1,000
  cap, so a full run needs forcing; real runs cost about half. Cases: metric picks, groupBy and
  sort, general questions (metric meanings, current filters) get text replies, out-of-scope,
  out-of-filter and "why" questions get replies, "just tell me" still calls the tool, and no text reply
  states a number.
- **Evals before UI.** The tool contract and prompt are proven against the real model before the client
  and card are built around them.
- **Answers use the dashboard's own `filteredSessions`.** `useDashboardData` already filters with the
  URL filter and its `loadedAt` as now, so the card and the dashboard always count the same sessions,
  and a save updates the next answer.
- **Out-of-filter questions stay a reply for now.** When the assistant's `setFilters` tool lands (URL
  filters design), the reply can offer to change the filter instead.
- **Each page sends its own context, typed by area.** A request can't mix pages, and the provider stops
  knowing about sessions.
- **Each page owns its assistant setup.** Building context and resolving calls live next to the page's
  data, so adding the next page is one hook.
- **Grouped answers reuse the existing stats and gas comparison math per group.** No new calculations to
  get wrong; miles estimates still use all sessions.
- **No matching sessions is a plain message, not a card.** An empty card reads like a bug.
- **The Dashboard assistant shows only when the user has sessions.** The empty state has nothing to ask
  about.
- **General dashboard questions get a text reply from metric definitions in the prompt.** The model can
  explain what a metric means or which filters are on without seeing any stats, and a short definition
  list keeps those answers consistent with the app's math.
- **Two PRs with an eval gate between them.** PR A proves the model with no visible change; PR B builds
  the UI on a contract that already passes.
- **The eval gate runs through Remote Control on the maintainer's Mac.** The cloud session can't log in
  to Wrangler.
- **No location or vehicle narrowing on askStats for now.** groupBy covers named places and vehicles
  inside the filters. The eval suite is the safety net that lets the tool contract change direction
  quickly once real questions show a need.

## Rejected

- **A query language the model writes.** More expressive, but a small model writes broken or subtly
  wrong queries that are hard to validate.
- **Sending totals and letting the model answer.** The model would state numbers it can get wrong, and
  totals would leave the device.
- **A generic showCard tool the model fills in.** The model would write the values, which brings back
  wrong numbers.
- **A shared card frame now.** Two card kinds are not enough of a pattern to justify it yet.
- **Data flags in the context (has sessions, has gas settings).** They leak a little about the data on
  every request, and the card already covers missing data.
- **Short ids in the context.** No dashboard tool argument references a record.
- **One conversation shared across pages.** The dashboard model would see sessions tool calls for a tool
  it lacks, which confuses a small model and costs tokens.
- **Conversations cleared on leaving the page.** Simpler, but drops the Sessions conversation that
  survives navigation today.
- **Asking the user to set the filter for a name already inside it.** Strictest, but annoying when the
  answer is already on screen.
- **Evals that also run the resolver and check the card.** Couples evals to app code, so a math bug
  looks like a model failure.
- **No dashboard evals.** Prompt or model changes would regress unseen.

## Resolved questions

- **Narrowing askStats to one location or vehicle:** no narrowing for now. groupBy stays the only way to
  scope inside the filters; the eval suite makes it cheap to add later.
- **Follow-up history:** history keeps the `askStats` call plus a tool result of "shown to the user",
  without the numbers. Sending the numbers, or no history, were rejected.
- **Out-of-filter questions once `setFilters` exists:** decided in the setFilters design.

## Risks

- **The model states numbers or skips the tool.** Users see made-up totals. Mitigation: a prompt rule
  plus an eval case that fails any reply containing a figure; evals gate the build.
- **The metric list is too narrow.** Most questions end in "I can answer..." replies. Monitor the
  `reply` vs `tool_call` outcome per area in the Worker log; add metrics from what users ask.
- **Shared neuron budget.** Dashboard use eats into the 10,000 daily neurons Sessions also needs.
  Monitor usage after launch; the per-IP rate limit already caps one user.
- **The model misjudges what is inside the filters.** "This month" against "Last 31 days" gets the wrong
  reply. Mitigation: boundary cases in the eval suite.
- **The per-area refactor regresses Sessions.** Mitigation: Sessions evals and unit tests run in PR B,
  plus a browser check of approve, discard and revise on Sessions.
