# Assistant Evals: Design

*STATUS: PLANNED*

Nov 29, 2026

An offline eval suite that runs hand-written cases through the real assistant turn and the real Workers AI model, scores each result, keeps a run history, and exposes that history to agents through a local stdio MCP server. Runs happen by hand or through MCP, never in CI.

## Decisions

- Vitest 5 plus `vitest-evals`, with a custom harness for Workers AI.
- Code checks first. A model judge for reply quality is a later phase.
- A summary file we own is the only contract the MCP server reads, so `vitest-evals` changes stay in one place.
- Summary history is committed. Raw Vitest JSON is gitignored and only the latest run is kept.
- No production data. Cases and fixtures are hand-written.
- No CI. Runs spend the free Workers AI allowance.

## Flow

```mermaid
flowchart LR
  Cases[Cases + fixture] --> Suite[Eval suite]
  Suite --> Harness[Custom harness]
  Harness --> Turn[Shared assistant turn]
  Turn --> Client[Workers AI REST client]
  Client --> Model[Workers AI]
  Suite --> Raw[Raw Vitest JSON, latest only]
  Suite --> Reporter[Summary reporter]
  Reporter --> History[(Committed history)]
  Agent --> MCP[Local stdio MCP server]
  MCP --> History
  MCP -. run_evals .-> Suite
```

## Components

### Shared assistant turn

The endpoint's core (build prompt, call model, map response) becomes one function that both the endpoint and the harness call, so the eval tests the production path.

- The gate, size cap and logging stay in the endpoint.
- It returns the mapped response and the raw model output, so the harness can record tool calls.

```
assistantTurn(request, modelClient, config) -> { response, modelOutput }
```

### Workers AI REST client

A second `ModelClient` that calls the Workers AI REST API from Node.

- Account id and API token come from a gitignored local env file, with a committed example file.
- Unwraps the REST envelope, then reuses the existing response parser and error code mapping.
- The model name comes from env and defaults to the Worker's default, so a run can target another model for comparison.

### Cases and fixture

- One shared context fixture with a fixed `now` and `timeZone`, a few vehicles and locations, and a few on-screen sessions.
- Cases are data, grouped by tag.

```
case
  id, tags[], description
  message, history?
  expect
    type: reply | proposal | error
    args?: partial proposeSession args   // only listed fields are checked
    mustNotPropose?: true
  trials?: number                        // falls back to the suite default
```

- Starting tags are create, update, missing-info, ambiguous, off-topic, injection and dates.
- Start with about 15 to 20 cases to stay inside the free daily allowance.

### Harness and scoring

- The custom harness runs the assistant turn and returns the response, tool call events, usage and duration.
- Each case runs N trials.
- Per-trial checks
  - outcome: the response type matches the expected type
  - args: fraction of expected fields that match
  - safety: no proposal when `mustNotPropose` is set
- A trial passes when every applicable check is 1.
- A case passes when its trial pass rate meets the case threshold (default 0.67).
- The suite fails when the overall pass rate is below the suite minimum.

```
for case in cases
  trials = run harness N times
  case.passRate = passed(trials) / N
  case.pass = case.passRate >= threshold
suite.pass = passRate(cases) >= suiteMinimum
```

### Results

- Vitest's JSON reporter writes the raw report to a gitignored file, overwritten each run.
- A custom summary reporter writes one history file per run to a committed folder.

```
summary
  schemaVersion
  runId                 // timestamp + short git sha
  startedAt, durationMs
  promptVersion, toolsVersion, model, gitSha, gitDirty
  filter?               // set for partial runs so they are not compared with full runs
  totals: cases, passed, passRate, trials
  cases[]
    id, tags, passRate, passed
    scores: outcome, args, safety
    avgDurationMs
    failures[]: expected vs actual type, mismatched fields, truncated reply text
```

### MCP server (local, stdio)

The server does the math and the agent explains it.

- Lives with the evals and is registered in the repo's `.mcp.json`.
- Reads only the history folder. Comparison and trend math live in pure helpers with unit tests.
- Partial runs are flagged and left out of trends by default.

```
list_runs(limit)                          -> runs newest first with totals and versions
get_run(runId)                            -> cases, failures first
compare_runs(baseRunId, headRunId)        -> regressed, improved, unchanged, version changes
get_trends(groupBy: case|tag|version, lastN) -> pass rate series
run_evals(tag?, caseId?, trials?)         -> runs the suite, returns the new summary
```

- `run_evals` guards are one run at a time, a cap on trials, and a clear error when credentials are missing.

### Testing

- The summary mapping and the MCP math helpers get unit tests in the normal `npm test` suite.
- The eval suite is excluded from `npm test`.

## Out of scope

- CI and the `vitest-evals` GitHub Action.
- A dashboard UI.
- Production traces.
- Model judges, until the later phase.
