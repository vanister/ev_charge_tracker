---
name: implementation-plan
description: Implementation planning workflow, step 2 after an optional /technical-design. Gathers context from project docs and the user first (no codebase scanning without permission), challenges the approach, then writes a scannable implementation plan a sonnet-level or open-source model can execute without extra context. Use for "/implementation-plan", "plan this", "make a plan for", "how should we implement", or before any change needing more than a few edits.
---

# implementation-plan

Plan first, code later. Nothing gets edited until the user approves the plan.

Besides the plan files, the only docs this skill may write are the `docs/` doc that covers the change and the date in
`ARCHITECTURE.md`, and only per Phase 6.

## Configuration

- **Output**: two Markdown files per feature, with `<feature>` in kebab case (the same name as the design's):
  - `docs/temp/<feature>-plan.md`: the plan, with an As built section added by the implementing session
  - `docs/temp/<feature>-tasks.md`: the task checklist
  - `docs/temp/` is gitignored, so plans stay local. Never write a plan to `docs/`, which holds only the architecture
    docs for built code. Never edit the design file.
- **Status**: a `**Status:**` line under the plan's title, one of:
  - `Draft`: still being worked out
  - `Accepted`: agreed, not yet built; set when the plan is approved in the *Review loop*
  - `Built`: shipped; set in Phase 6 along with the design's
  - `Superseded`: link the file that replaced it
- **Small changes**: PR comment fixes and small refactors need no plan or task list: agree on the changes, then make
  them.
- **Abandoned plans**: delete the files instead of keeping them.
- **Writing**: write the files in Phase 5, after the user confirms the Phase 3 summary. Track decisions in chat until
  then. When the harness blocks writes (for example plan mode), write the files once writes are allowed.
- **Code fences**: every fence gets a language tag, for highlighting only. Plan sketches stay pseudocode.
  - `typescript` for pseudocode, signatures, shapes, and status unions
  - `plaintext` for file layouts, every diff sketch, and anything else that isn't logic
  - `mermaid` for diagrams
  - `json` for a literal payload

## Phase 1: Understand (docs first, no code scanning)

Get context from docs and the user before you touch source code.

- Restate the goal in one sentence. If it has more than one reading, ask before going further.
- Find the design from `/technical-design`:
  - If the context points to one (a file path in the user's message, or a design written earlier this session), use it
    without asking and read the file. If you can't open it, ask the user to paste it. Say "Using design from <path>" in
    one line.
  - Otherwise ask: "Is there a design? Give a path, run `/technical-design` first, or skip. [skip]" Never require
    it, and don't search for design files yourself.
  - With a design, its **Goal**, **Mockup**, **Sequence**, **Components**, **Contracts**, and **Decisions** are
    settled. Ask only about build gaps (files, migration order, tests).
- Read docs before any source code: `AGENTS.md`, then `ARCHITECTURE.md`, then the `docs/` doc for each area the plan
  touches, found through the table in `ARCHITECTURE.md`.
- Follow `AGENTS.md` for this session. Where it conflicts with this skill, say so in one line and ask which wins.
- If the docs don't cover what the plan needs:
  1. Ask the user for the missing context, naming exactly what's missing.
  2. If gaps remain, ask permission to scan, naming the directories and what you're looking for.
  3. Scan only after a yes, only within the approved scope. Ask again before going beyond it.
- Stay inside the current project folders whatever the user answers: no sibling repos, package caches, global
  installs, system paths, or decompiling. If a search misses twice, ask the user what they're looking for.

## Phase 2: Challenge (back-and-forth)

Run it in rounds, as a conversation, not a handoff.

- With a design, its decisions are settled: challenge only how to build it. If the code contradicts the design, say
  so and ask before deviating.
- Each round, raise at least one challenge (a weak assumption, scope creep, a risk or edge case, or a simpler
  alternative) with your recommended answer.
- Wait for the user's reply before the next round. When they push back, weigh it and challenge again if it's still
  weak. Don't agree just to move on.
- Stop the rounds only when no open question would still change the plan.
- Options are lettered (A, B, C). Questions are numbered, one per item, each ending with its recommended default in
  brackets, so the user can answer by number and letter ("1. B, 2. yes"). Keep numbering continuous within a
  response, and ask only questions whose answers change the plan.

## Phase 3: Summarize and confirm

Show a summary in chat, scannable in under 30 seconds:

- Goal: one sentence.
- Approach: 1-2 sentences.
- Key decisions, plus rejected options when they matter.
- Files touched, as a file layout diff sketch (see *Visual formats*).
- Out of scope.
- Remaining risks.

Then ask one question: "1. Write the full plan from this summary? [yes]". If the user revises anything, show the
revised summary and ask again.

## Phase 4: Write the plan

Keep the plan scannable in under 30 seconds.

- Follow the *Plan skeleton*. Start each section with 1-2 short sentences, then bullets.
- Include only three things: files touched, the change, and open questions. Skip rationale unless it changes the
  approach, and don't restate context.
- Where a section changes structure, open it with one diff from *Visual formats*: a text diff for a call path,
  component tree, file layout, or status union, or a diagram diff for an interaction order or schema. Skip it for a
  single edit.
- Nest bullets at most 4 levels. Avoid tables; write "condition - outcome" bullets. Use a table only to compare 3+
  options across 3+ attributes.
- Include the review step the change needs: `evs-review`, then `npm run build`, `npm test` and `npm run lint`.

Write the tasks so a weaker model (Sonnet or an open-source model) can execute them with only the plan and tasks files
as context: no conversation history, no codebase exploration beyond the named files.

- Group tasks under `### <Section name>` headings matching the plan's sections, in dependency order. Each group is a
  numbered checklist (`- [ ] 1. <step>`), numbered continuously across groups. Close with a `### Wrap-up` group.
- One change per task: one file, or one symbol across a few files. Split anything bigger.
- Name the exact file path, symbol, and action (add, change, remove), with explicit inputs and outputs and the
  signatures or shapes for anything new.
- Name the earlier task number when a task depends on one.
- Make every decision in the plan. Never leave "choose", "decide", "if needed", or "as appropriate".
- Restate any detail a task needs instead of pointing back ("as discussed", "same as above").
- End each task with how to verify it: a command, a test, or the exact expected behavior.
- The last tasks write the *As built* record and update the docs, with the file paths spelled out in each task.
- Before presenting, reread the tasks as if you had no other context, and fix any that need more to execute.

## Phase 5: Approval

The plan files are the one write allowed before approval.

- Write the plan to `docs/temp/<feature>-plan.md` and the tasks to `docs/temp/<feature>-tasks.md`. Reply with both
  paths and the task count, then run the *Review loop*.
- **Harness plan mode** (for example Claude Code): present the plan through its approval step, and write the files once
  the user approves.
- If the user changes something, update the files and say what changed. Don't start implementing because the user
  answered part of it.

### Review loop

The user reviews the files and replies in chat with questions and changes. For each point:

- question: answer in chat, no edit
- requested change: make it in the files and say what changed
- change that weakens the plan: reply with the concern and a recommendation, and change it only after the user confirms
- the user's call: say so and add it to `## Open questions`

After each pass, post one line: points handled, and which still need the user.

When the plan is approved, set the status line to `**Status:** Accepted` and end with the handoff line, so
implementation runs in a fresh session with clean context:

```plaintext
Handoff: in a new session, implement the plan at docs/temp/<feature>-plan.md. Read only the plan and tasks files.
```

The reviewed files are the source of truth. Implement in this session only if the user asks.

## Phase 6: Docs update (last step)

Run this only after every planned change is implemented and after the code review (done or declined).

- Update the `docs/` doc that covers the change so it describes the built code, and the date in `ARCHITECTURE.md`.
  Fold in the key reasons from the design and plan: decisions, rejected options, and lessons. The `docs/` doc is the
  source of truth from then on; the design and plan are historical and may name old paths.
- If no doc covers the area, say so and propose where it goes. If the change left every doc accurate, say so and stop.
- Set the status line of the design and the plan to `**Status:** Built`.
- After writing, list what changed in each doc.

## As built

The record of what shipped, written by the implementing session before Phase 6, so the plan shows both the intent and
the result.

- An `## As built` section at the end of `docs/temp/<feature>-plan.md`.
- Contents: what was built, each difference from the design and plan with its reason, tasks done, tasks left, and open
  issues. A new session can resume from it.
- Never edit the design or the plan sections to match what was built; differences go here.

## Visual formats

Sketches show where a change lands faster than prose does: use the smallest one that makes the point, right before
the bullets it supports. Before the first sketch or diagram, read `references/visual-formats.md`. It covers the file
layout diff, call and component tree diffs, signatures and shapes, and sequence and ER diagram diffs.

## Plan skeleton

`docs/temp/<feature>-plan.md`:

```markdown
# <Feature>: Plan

**Status:** Draft

<date>

## Goal

<1 sentence.>

Design: <path, or "none">

## <Section name>

<1-2 sentences.>

<optional diff in the text fence: file layout, call tree, component tree, or status union>
<optional sequence or ER diagram diff>
<optional new signature or shape in the logic fence>

- `app/path/File.ts`: `symbolName`, <change>
  - <sub-detail: input/output, edge case>

## Decisions

- **<Choice>.** <Reason.> (only decisions that change the approach)

## Rejected

- **<Option>.** <Why not.> (drop the section when none matter)

## Open questions

**For <owner>.** The plan assumes <default if unanswered>.

- [ ] <question>

**Risks**

- [ ] **<Risk>.** <Impact, then the mitigation, or "monitor" and when to revisit.>
```

`docs/temp/<feature>-tasks.md`:

```markdown
# <Feature>: Tasks

Read only the plan and the tasks. Follow `AGENTS.md`.

### <Section name>

- [ ] 1. <step with exact path and symbol>
- [ ] 2. <step>

### <Next section name>

- [ ] 3. <step, naming task 1 or 2 when it depends on one>

### Wrap-up

- [ ] 4. Run `evs-review`, then `npm run build`, `npm test` and `npm run lint`.
- [ ] 5. Add the `## As built` section to `docs/temp/<feature>-plan.md`: what was built, each difference from the design
  and plan with its reason, tasks done, tasks left, and open issues.
- [ ] 6. Update the `docs/` doc that covers the change and the date in `ARCHITECTURE.md`, then set the design and plan
  status to `Built`.
- [ ] 7. Bump the version per `AGENTS.md` Versioning, if this PR hasn't yet.
```

- **Title and date**: the feature name, then the date.
- **Open questions**: checkboxes grouped by who answers them, each group stating the default the plan assumes. Drop
  **Risks** when there are none.
