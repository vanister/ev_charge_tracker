# Visual formats (technical-design)

Reference for the `technical-design` skill. Read it before the first sketch or diagram in a session.

Show the design instead of describing it. A small sketch next to one or two sentences beats a paragraph of prose,
because the reader can see the structure at a glance. Pick the smallest view that makes the current point clear: one
sketch per response is typical, two at most. Keep only the components, calls, fields, and boundaries that matter to the
decision in focus. Every format below is design-level: names and shapes, never implementation syntax.

- Flows over time (who calls whom, in what order) and data models are diagrams, always written in Mermaid (see
  *Diagrams*). These are the only two diagram types.
- How the parts connect, logic, and hierarchies (pseudocode, types, call trees, component trees, file layouts) are
  fenced text sketches, tagged per *Code fences* in SKILL.md's *Configuration*.

## Text sketches

Indented outlines. A diagram would add boxes here without adding meaning. The examples below use the default tags.
Never put a note or comment beside a line: side notes push lines wide, wrap in narrow views, and hide what they
annotate. Put it on its own line instead.

**Pseudocode**: logic, algorithms, and contracts.

```typescript
// intent in one line
Invoice
  id: InvoiceId
  status: Draft | Sent | Paid

  // only drafts can be sent; resending is a separate operation
  send(invoice: Invoice) -> SendResult
    if status is not Draft
      reject as already sent
    render document, queue email
    mark as Sent
```

- Use `//` for comments, indentation for hierarchy, and `->` for return types.
- Put each comment on its own line directly above the code it describes, at the same indent.
- Write plain English inside logic blocks.
- Types and signatures use the same form, without logic: `name: Type` fields, `A | B` unions, and
  `name(arg: Type) -> Result` signatures.
- Show an entity's lifecycle as a status union (`status: Draft | Sent | Paid`), never a diagram. When the transition
  rules matter, write them as pseudocode under the union.

**Call tree**: runtime control flow in a service or orchestration path. It's also how to show which components call
which: one line per call or event.

```typescript
handleSubmit
  validateForm
  SubmissionStore.save
  publish SubmissionCreated
    RoutingWorker.run
      loadWorkflow
      assignReviewer
```

**Component tree**: UI structure, with the state and module boundaries that matter.

```typescript
<ReviewPage>
  (features/review)
  useSubmission(id)
  <ReviewHeader>
  <FieldList>
    <FieldRow>
      (shared/ui)
  <DecisionBar>
    owns decision state
```

- Put a component's details (its module, the state it owns, what it shows) on indented plain lines under it. A module
  label comes first.
- Child components stay `<Tag>` lines, so the brackets tell children apart from details.

**File layout**: where responsibilities live, or the scope of a refactor. One entry per line, nested by indentation.

```plaintext
billing-service/
  Program
  Endpoints/
    InvoiceEndpoints
    PaymentEndpoints
    RefundEndpoints
  Services/
    InvoiceService
    PaymentProcessor
    TaxCalculator
    ... +4 more
  Data/
  README.md
```

- Indent each level by 2 spaces, with no tree-drawing characters (`├──`, `└──`, `│`). End a folder name with `/`.
- Put every entry on its own line, and a folder's children on indented lines under it. Never put two siblings on one
  line.
- Name the real entries (file, class, or module). Drop the extension of a code file; keep it for docs and config
  (`README.md`).
- When a folder holds more than about 6 entries, show the ones the design touches and end it with a `... +N more` line.
  Show a folder the design doesn't touch as its bare name (`Data/`), with no children.
- Never put a `#` note beside an entry. If anything in the structure is still unclear, clear it up in a short bullet
  list right after the sketch.

## Diagrams

Flows over time and entity relationships are diagrams, never plain-text arrows. Always draw them as a fenced `mermaid`
block, in chat and in the design file alike, so the picture in chat matches the file.

The rules below are in Mermaid terms.

- Two types cover the design. Pick by the question the diagram answers:
  - who calls whom, in what order: `sequenceDiagram`
  - what the entities are and how they relate: `erDiagram`
- Never draw a flowchart or a state diagram. How the parts connect is a call tree or component tree plus the sequence
  diagrams, and a lifecycle is a status union in pseudocode.
- Keep it to about 8 to 10 participants or entities. If it needs more, the topic is too wide; split it or zoom in.
- Labels are design-level: component names, operation names, events, and entity and field names. No URLs, HTTP
  verbs, SQL types, or library names. Exception: name an existing system the design replaces as it is today (for
  example `localStorage`), because it's a fact, not a choice.
- Give every diagram a title in a `title:` frontmatter block on its first lines (see the examples below), so a reader
  of the design doc knows what each one shows before tracing it. The title names the flow or area and the point it
  makes, in design-level words, under about 60 characters (for example `Submission routing - async after save`).
  Don't put a colon in it: the frontmatter is YAML, and an unquoted colon breaks the diagram.
  A redraw keeps the same title, so the user can match it to the earlier version.
- Keep the source plain: no themes, init directives, or per-element styling, except the title and the change
  highlighting below.

**Sequence diagram**: interactions between components for one flow, including the failure path that matters.

```mermaid
---
title: Submission routing - async after save
---
sequenceDiagram
  participant Client as Web client
  participant Api as Submission API
  participant Store as Submission store
  participant Queue as Event queue
  Client->>Api: submitForm
  Api->>Store: save
  alt save fails
    Store-->>Api: error
    Api-->>Client: retryable error
  end
  Api-)Queue: SubmissionCreated
  Api-->>Client: accepted
```

- `->>` for calls, `-->>` for replies, `-)` for async events, and `alt` / `opt` / `loop` for branches.
- Declare participants with `participant Id as <name>`, so the diagram shows design-level names (component, hook,
  or service) while the source stays short.

**Data model**: entities, their fields, relationships, and cardinality. No DDL.

```mermaid
---
title: Workflow approvals - one record per decision
---
erDiagram
  WORKFLOW ||--|{ STEP : contains
  STEP ||--o{ APPROVAL : records
  APPROVAL {
    uuid id PK
    uuid stepId FK "indexed"
    enum decision "ApprovalDecision"
    datetime decidedAt "nullable"
  }
```

- Each field row renders as four columns, in this order: type, name, ref, attrs.
  - type: a portable primitive, so the column reads as types at a glance: `uuid`, `string`, `int`, `decimal`,
    `bool`, `datetime`, `json`, or `enum`. Never an engine-specific SQL type, and never a domain name like `UserId`
    (it reads as a second name column).
  - ref: `PK`, `FK`, or `UK`, combined with commas for composite roles (`PK, FK`).
  - attrs: a quoted, comma-separated list (`"indexed"`, `"nullable"`, `"indexed, nullable"`). For an `enum`, put
    the union's name first (`"DeliveryStatus, indexed"`) and define its values in pseudocode. Give a `string` a
    max length (`"max 200"`) only when it drives a design decision.
- Show fields only for the entities in focus; others can be bare boxes.

**Changing a settled diagram**: redraw it and mark only what changed, so the user sees the delta at a glance.

- `sequenceDiagram`: wrap new steps in `rect rgba(128,128,128,0.15)` ... `end` and add a `Note` saying what changed.
  Start a removed step's label with `removed:`.
- `erDiagram`: for a changed field, put `added` or `removed` first in its attrs (`"added, indexed"`). For a whole new
  or removed entity, mark only its relationship label (`"added: sent via"`) and keep its fields' attrs for attributes.

```mermaid
---
title: Submission routing - async after save
---
sequenceDiagram
  participant Client as Web client
  participant Api as Submission API
  participant Quota as Quota check
  participant Store as Submission store
  Client->>Api: submitForm
  rect rgba(128,128,128,0.15)
    Api->>Quota: checkQuota
    Quota-->>Api: allowed
    Note over Api,Quota: added quota check before save
  end
  Api->>Store: save
```

## Changes and dense views

**Diff sketch**: what changes when the surrounding text sketch already exists. Works on any of the text formats, and
always uses the text fence so the `+` / `-` marks read cleanly.

```plaintext
 handleSubmit
   validateForm
+  checkQuota
   SubmissionStore.save
   publish SubmissionCreated
```

**Visual page**: only for something too dense for text, such as a UI wireframe (the doc's **Mockup**), a side-by-side
comparison of options, or a large status space. It's a picture of the design, not production code. Make one focused
page with real labels, as an HTML file in `docs/temp/` the user can open.

Place each sketch right after the sentence it supports, never in a block of visuals at the end.
