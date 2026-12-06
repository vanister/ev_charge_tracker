# Dashboard Assistant: Design

**Status:** Draft

Dec 6, 2026

## Goal

Users ask questions about their charging on the Dashboard in plain language, such as "How much did I spend at Work?" or "How much did I save vs gas?", and get an exact answer computed on the device.

- Dashboard only. The assistant on the Sessions list keeps working as it does today.
- Answers cover only the sessions the user's dashboard filters (time range, vehicle, location) already select. A question outside them gets a short reply asking the user to change the filters. Updating filters for the user is a later iteration.
- The model only picks what to compute. The app does all the math, since a small model is unreliable at arithmetic.
- No session data leaves the device: the request carries the question, the active filters and vehicle and location names, nothing else.

## Flow

```mermaid
sequenceDiagram
  actor U as User
  participant D as Dashboard
  participant W as Worker
  participant M as Model
  U->>D: "How much did I spend at each location?"
  D->>W: question + history + dashboard context (filters, names)
  W->>M: dashboard prompt + askStats tool
  M-->>W: askStats(metrics: [totalCost], groupBy: location)
  W-->>D: tool_call
  D->>D: compute over the filtered sessions
  D-->>U: answer card (sentence + rows)
```

One round trip per question, as today. The answer is built locally, so there is no second model call to word it.

## Area and tool

- A new `dashboard` area with its own prompt and one tool, `askStats`, registered like `sessions`.
- `askStats` arguments:
  - `metrics`: one to three of `totalCost`, `totalEnergy`, `sessionCount`, `avgRate`, `avgCostPerSession`, `totalMiles`, `efficiency` (mi/kWh), `costPerMile`, `gasSavings`
  - `groupBy` (optional): `location`, `vehicle` or `month`
  - `sort` (optional, with `groupBy`): `highest` or `lowest`, for "where do I charge most?"
- The prompt tells the model: answer only within the listed filters; for another date range, vehicle or location, reply asking the user to change the filters; never state a number yourself; use `askStats` for every number.
- An unsupported question (for example "why") gets a one or two sentence reply saying what it can answer.

## Context

```ts
DashboardContext = {
  now, timeZone,
  filter: { timeRange: label, vehicle: name | null, location: name | null },
  vehicles: names with short ids,   // for groupBy labels and replies
  locations: names with short ids,
  hasSessions: boolean,             // in the filtered set, so "no data" is a reply, not a card
  hasGasComparison: boolean         // gasSavings needs gas settings
}
```

No session rows, totals or settings values are sent.

## Client

- The `Assistant` takes an area with its context builder and resolver, instead of the sessions-only `sessionsInView` prop. The Dashboard renders it with the dashboard area.
- The provider keeps one conversation per area, so moving between Sessions and Dashboard keeps each thread.
- `useDashboardData` exposes the filtered sessions it already computes, so the resolver reuses the exact set and the existing helpers (`computeStats`, `computeGasComparison`, the monthly chart buckets) instead of filtering again.
- `resolveStatsQuestion(args, filtered, data, now)` returns an assistant message with a read-only answer card:
  - one sentence, such as "You spent $42.18 over the last 31 days."
  - rows per metric, or per group when `groupBy` is set, formatted with `formatCost()` and the date helpers
  - a footer naming the filters used, so the scope is always visible
- A metric that can't be computed (no gas settings, no odometer data) shows "Not enough data" on its row instead of zero.
- History: the card goes back as the tool call plus a tool result of "shown to the user", without the numbers, so follow-ups like "and per month?" work and no computed totals reach the model.

## Worker

- `AssistantArea` and the request schema add `dashboard`; `toolCallSchema` adds `askStats`.
- Logging is unchanged: area, outcome, prompt version, model.

## Evals

- A `dashboard` suite: questions mapped to the expected `askStats` arguments, plus cases that must reply instead (another date range, another vehicle, "why" questions, asking the model to do math).
- Same neuron budget rules as the sessions suites.

## Out of scope

- Changing filters from the assistant (next iteration, on every page).
- Maintenance questions, which can reuse this area later.
- Charts in answers.

## Defaults chosen (open to change)

- Answers are cards with a sentence, not plain text, so numbers stay exact and the filters are visible.
- One conversation per area rather than one shared thread.
