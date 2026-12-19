---
name: technical-design
description: "Tech design session workflow, step 1 before /implementation-plan. Runs a conversational, high-level design session in pseudocode and diagrams only, with no real code or implementation details. Gathers context first, then works through a system's shape one topic at a time (architecture, contracts, data model, frontend structure) and the tradeoffs between options. Use for \"/technical-design\", \"let's design\", \"help me design\", \"design session\", \"high-level design\", \"system design\", \"think through the architecture\", or \"how should this be structured\". Not for build steps: use /implementation-plan for exact files and symbols, or to turn a finished design into a plan."
---

# technical-design

Design the shape, not the build. Run the session the way two senior engineers design at a whiteboard: one topic at a
time, reacting to each other, pushing on weak spots, and building the full picture piece by piece. Nobody at a
whiteboard re-reads every past decision before making the next point, so neither do you.

The output is `docs/temp/<feature>-design.md`, which `/implementation-plan` reads. Pseudocode only. Nothing gets
written except the design file.

## Configuration

- **Output**: one Markdown file per feature, `docs/temp/<feature>-design.md`, with `<feature>` in kebab case.
  `docs/temp/` is gitignored, so designs stay local. Never write a design to `docs/`, which holds only the
  architecture docs for built code.
- **Status**: a `**Status:**` line under the title, one of:
  - `Draft`: still being worked out
  - `Accepted`: agreed, not yet built; set when the *Review loop* ends
  - `Built`: shipped; `/implementation-plan` sets it and folds the key reasons into the `docs/` doc
  - `Superseded`: link the file that replaced it
- **Small changes**: PR comment fixes and small refactors need no design: agree on the changes, then make them.
- **Abandoned designs**: delete the file instead of keeping it.
- **Writing**: write the file at wrap-up, not during the session. Track settled topics in chat with the `Settled:`
  lines. When the harness blocks writes (for example plan mode), write the file once writes are allowed.
- **Code fences**: every fence gets a language tag, for highlighting only. The content stays pseudocode.
  - `typescript` for pseudocode, types, signatures, status unions, call trees, and component trees
  - `plaintext` for file layouts, diff sketches, and anything else that isn't logic
  - `mermaid` for diagrams
  - `json` for a literal payload

## Ground rules

- Don't emit compilable or runnable code in any language. Real code drags the conversation into syntax and library
  choices before the shape is settled. Diagrams are the exception: they're pictures, not code that runs.
- Name technology categories when the choice is a design decision (message queue, relational store, cache,
  websocket). Leave libraries, versions, syntax, and config for implementation.
- Treat `AGENTS.md`, `ARCHITECTURE.md` and the docs in `docs/` as read-only: they describe built code and are the
  source of truth, while designs are historical and may name old paths. If the
  design should change one, list it under **Open questions**. `/implementation-plan` updates them once the code is
  built.
- When the user drifts into implementation, redirect once and continue the design:
  > "That's an implementation detail; let's save it for when we're building. At the design level, what matters here
  > is [the design concern]. Here's how I'd model it..."

  If the user insists, answer in one line at the category level ("a managed queue") and return to the design.

## Phase 1: Gather context

Gather context before asking questions, so the questions you ask are about things only the user knows.

1. Restate the design goal in one sentence. If it has more than one reading, ask before going further.
2. Read docs before any source code, stopping once you have enough:
   - `AGENTS.md`, then `ARCHITECTURE.md`
   - the `docs/` doc for each area being designed, found through the table in `ARCHITECTURE.md`
   - Follow `AGENTS.md` for this session. Where it conflicts with this skill, say so in one line and ask which wins.
3. If the docs don't cover the area, research it yourself, scoped to the related areas only.
   - Name the directories or modules in scope in one line, then start. Ask before widening the scope.
   - Use one parallel sub-agent per area when the harness has them, otherwise research inline.
   - Per area, cover responsibilities, key entities and contracts, integration points, and constraints.
   - Share only findings that affect the design.
4. Ask only questions whose answers change the design and that the docs couldn't answer: primary responsibility,
   main actors and consumers, scale and consistency expectations, and what must stay compatible.
5. State the assumptions you're designing around in a few bullets, then move to Phase 2.

## Phase 2: Design conversation

### Map the topics

Propose the topics as a short list in the order you'd take them, and ask where to start [the first]. Include only
topics that apply:

- **System architecture**: components, responsibilities, and how they communicate (sync or async, request or event).
  Lands in the doc as **Components** with a call or component tree, and the main flows under **Sequence**.
- **API / service design**: operations as named pseudocode (not HTTP syntax), request and response shapes,
  validation, error paths, and auth boundaries.
- **Data model**: entities, fields, relationships, cardinality, indexes, and constraints. No DDL.
- **Frontend components**: component tree, state shape, key interactions, and data-fetching intent. When the design
  changes UI, agree a simplified wireframe first (a *Visual page*): it becomes the **Mockup**.
- A cross-cutting concern central enough for its own topic (for example, migration for a redesign).

### One topic in focus

Every response is about the topic in focus, and reads as the next turn in a conversation, not a status report.

- Respond to what the user just said first, building on it or pushing back. Then add the next piece.
- Move one decision at a time. Give 2 or more options as lettered bullets with a short tradeoff each, argue for the
  strongest alternative (including "simpler" or "don't build it"), then recommend one in a line.
- Sketch only the piece in focus, with the smallest view from *Visual formats*. Once a shape is settled, show later
  changes as a diff sketch or a highlighted redraw.
- Mention an earlier decision only when it constrains the current one, in a single clause.
- Raise cross-cutting concerns when they bear on the current topic, not as a checklist: failure modes, scale,
  consistency, security, observability, and migration.
- Attach each risk to the decision it threatens. Don't keep a running list of weak points.
- Park tangents in one line ("Parking: retry policy, we'll cover it under API design") and return to the topic.
- End with one numbered question about the topic in focus, with a recommended default. When the topic looks settled,
  ask whether to close it.

### Closing a topic

When the user agrees a topic is settled, capture it in one line, `Settled: <topic> - <decision> (<reason>)`, then
open the next topic on the map (or a parked item that now fits) with its first decision. This is the only recap in
the session. If the user asks "where are we?", show the topic map with one status line per topic.

### Challenge stance

Your job is to find what's wrong with the design, not to approve it.

- Push back on weak assumptions, scope creep, and simpler alternatives the user hasn't considered.
- Don't agree without saying why. Change position only for new information or a better argument.

## Phase 3: Wrap-up

Wrap up when every topic is settled, or when the user says the design is done.

- Check that each key decision was challenged at least once. Challenge any that weren't, one at a time.
- Run a pre-mortem: "it's 6 months later and this design failed. Why?" Each real risk goes under **Open questions**
  with its impact and a mitigation or "monitor".
- Write the full *Design doc template* to `docs/temp/<feature>-design.md`, with the risks under **Open questions** and
  every settled topic in its section. Reply with the path, then run the *Review loop*.

### Review loop

The user reviews the file and replies in chat with questions and changes.

- For each point:
  - question: answer in chat, no edit
  - requested change: make it in the file and say what changed
  - change that weakens the design: reply with the concern and a recommendation, and change it only after the user
    confirms
  - the user's call: say so and add it to **Open questions**
- After each pass, post one line: points handled, and which still need the user.
- When review is done, set the status line to `**Status:** Accepted`.

End with the handoff line, so planning starts in a fresh session with clean context:

```plaintext
Handoff: in a new session, run `/implementation-plan docs/temp/<feature>-design.md`. It reads the design file.
```

The reviewed file is the source of truth. Don't start `/implementation-plan` in this session unless the user asks.

## Design doc template

Keep the headings and their order; drop a section only where the rules below say so.

````markdown
# <Feature>: Design

**Status:** Draft

<date>

## Goal

<1-2 sentences: what changes and who sees it.>

Assumptions:

- <a scope limit, constraint, or ruling the design rests on>

## Mockup

<1 sentence: what the wireframe shows, and where the full mockup lives.>

<wireframe>

<1-2 sentences: what each UI state needs from the data.>

## Sequence

<1 sentence: the flows and how they relate.>

### <Flow name>

<1 sentence: the point the diagram makes.>

<titled sequenceDiagram>

## Components

<1 sentence: how the work splits.>

**<Path or area>**

- `symbolName` (<kind>): <responsibility in 1-2 sentences>

<component tree or call tree>

## Contracts

**<Shape name>.** <Who must honor it, and what's loaded eagerly or lazily.>

<pseudocode>

**<Operations>.** <1 sentence.>

<pseudocode>

<titled erDiagram, when the design has a data model>

## Decisions

- **<Choice>.** <Reason.>

## Rejected

- **<Option>.** <Why not.>

## Open questions

**For <owner>.** The design assumes <default answer>.

- [ ] <question>

**Risks (pre-mortem: six months on, why did this fail?)**

- [ ] **<Risk>.** <Impact, then the mitigation, or "monitor" and when to revisit.>
````

- **Title and date**: the feature name, then the date.
- **Goal**: assumptions are rulings the design rests on (scope, platforms, what's out), not open questions.
- **Mockup**: only when the design changes UI. A simplified wireframe as an HTML file next to the design (a *Visual
  page*, `docs/temp/<feature>-mockup.html`), linked from this section.
- **Sequence**: one `###` per flow, often one per path (a write path and a read path).
- **Components**: bold labels per path or area; each bullet names a design-level symbol and its kind (component, hook,
  helper, service, config).
- **Contracts**: one bold lead-in per group, each followed by its pseudocode. A contract another team or client must
  honor goes first.
- **Decisions** and **Rejected**: a bold lead sentence, then the reason in 1-2 sentences.
- **Open questions**: checkboxes grouped by who answers them, each group stating the default the design assumes.
  Risks are their own group.
- Every section opens with 1-2 sentences, then bullets, sketches, or diagrams.

## Response style

Every response must be scannable in under 30 seconds. Most design-conversation responses are a sentence or two of
reaction, the options for one decision, maybe a small sketch, and one question.

- Start each section with 1-2 short sentences, then bullets, nested at most 4 levels.
- Avoid tables; write "condition - outcome" bullets. Use a table only to compare 3+ options across 3+ attributes.
- Don't restate context or settled decisions. Include rationale only when it changes the design.
- Options are lettered (A, B, C). Questions are numbered, one per item, each ending with its recommended default in
  brackets, so the user can answer by number and letter ("1. B, 2. yes").
  - Ask one question per response during the design conversation; Phase 1 and wrap-up can ask up to 5.
  - Keep numbering continuous within a response.

## Visual formats

Show the design instead of describing it: one sketch per response is typical, two at most, right after the sentence
it supports. Before the first sketch or diagram in a session, read `references/visual-formats.md`. It holds the
sections that italic names in this skill point to:

- *Text sketches*: pseudocode, call trees, component trees, and file layouts
- *Diagrams*: sequence and ER diagrams, titles, and change highlighting
- *Changes and dense views*: diff sketches and the *Visual page*
