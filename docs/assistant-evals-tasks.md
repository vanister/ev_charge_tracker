# Assistant Evals: Tasks

Design: [assistant-evals-design.md](./assistant-evals-design.md)

Run `evs-review` after each task, and `npm test`, `npm run lint` and `npm run build` at the end of each phase.

## Phase 1. Upgrade Vitest to 5

- [ ] Read the Vitest 5 migration notes and upgrade `vitest` and any `@vitest/*` packages
- [ ] Fix config and test breakages until `npm test`, lint and build pass

## Phase 2. Shared assistant turn

- [ ] Extract build prompt, model call and response mapping from `handleRequest` (`worker/assistant/assistantEndpoint.ts`) into one assistant turn function that returns the response and the raw model output
- [ ] Make the endpoint call it, with no change in behavior
- [ ] Add unit tests for the turn with a fake `ModelClient`, and keep the endpoint tests passing

## Phase 3. Workers AI REST client

- [ ] Add a REST `ModelClient` that calls the Workers AI REST API with an account id and API token
- [ ] Unwrap the REST envelope and reuse `parseWorkersAiResponse` and the quota and capacity error codes
- [ ] Read the model name from env, defaulting to the Worker's default model
- [ ] Add a gitignored local env file for credentials and a committed example file
- [ ] Add unit tests with a fake `fetch` for success, envelope errors, quota and capacity

## Phase 4. Eval suite skeleton

- [ ] Install `vitest-evals`
- [ ] Add an evals Vitest config that only picks up eval files under `evals/`, and keep them out of `npm test`
- [ ] Make sure the TypeScript configs cover `evals/`
- [ ] Add an `eval` npm script that runs the suite with the `vitest-evals` reporter and the JSON reporter writing to a gitignored raw results file
- [ ] Add the custom harness that calls the assistant turn with the REST client
- [ ] Add the case type and the shared context fixture
- [ ] Add pure scoring helpers (outcome, args, safety, trial pass, case pass rate) with unit tests
- [ ] Add trials and the case threshold and suite minimum
- [ ] Write 3 cases and run them end to end, then confirm scores and harness data appear in the raw JSON

## Phase 5. Summary reporter and history

- [ ] Add the summary type with `schemaVersion`
- [ ] Add a custom reporter that maps raw results to a summary and writes one file per run to the committed history folder
- [ ] Include run id, git sha, dirty flag, versions, model and the filter for partial runs
- [ ] Add unit tests for the mapping
- [ ] Wire the reporter into the `eval` script

## Phase 6. Dataset

- [ ] Write about 15 to 20 cases across create, update, missing-info, ambiguous, off-topic, injection and dates
- [ ] Run the full suite and commit the first baseline summary

## Phase 7. Local stdio MCP server

- [ ] Add the MCP TypeScript SDK and a stdio server entry under `evals/`
- [ ] Add an npm script to start it and register it in the repo's `.mcp.json`
- [ ] Add a history reader and pure helpers for list, compare and trends, with unit tests
- [ ] Add the `list_runs`, `get_run`, `compare_runs` and `get_trends` tools
- [ ] Add `run_evals` with one run at a time, a trials cap and a missing credentials error
- [ ] Check each tool by hand from Claude Code

## Phase 8. Docs

- [ ] Update `ARCHITECTURE.md` with the shared turn, REST client, eval suite, summary format and MCP server
- [ ] Add `evals/` to the project structure in `AGENTS.md`
- [ ] Add how to run evals and set credentials to `README.md`

## Later

- [ ] Reply quality judge using a Workers AI judge harness, for reply cases only
