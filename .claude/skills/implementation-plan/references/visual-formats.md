# Visual formats (implementation-plan)

Reference for the `implementation-plan` skill. Read it before the first sketch or diagram in a session.

Sketches show where a change lands faster than prose does. Use the smallest one that makes the point, place it right
before the bullets it supports, and keep only the files, calls, and components the change touches. Sketches orient the
reader; the bullets and `## Tasks` still carry every exact path, symbol, and signature.

Tag every fence per *Code fences* in SKILL.md's *Configuration*. Diffs use the text fence (`plaintext`), so the `+` / `-` / `~`
marks read cleanly; new signatures, shapes, and pseudocode outside a diff use the logic fence (`typescript`).

In pseudocode, signatures, and status unions, put each comment on its own line directly above the code it describes,
at the same indent, never at the end of a line, where it pushes lines wide and wraps in narrow views.

**File layout diff**: which files a change adds, removes, or edits. `+` is new, `-` is removed, and `~` is edited in
place.

```plaintext
 features/review/
   api/
+    decisions.ts
+      submitDecision
     submissions.ts
~      getSubmission
     ... +5 more
   state/
   ui/
-    LegacyBar.tsx
+    DecisionBar.tsx
```

- Put the mark (or a space for an unchanged entry) in column 0, then indent each level by 2 spaces, with no
  tree-drawing characters (`├──`, `└──`, `│`). End a folder name with `/`.
- Put every entry on its own line, and a folder's children on indented lines under it. Never put two siblings on one
  line. Files keep their extensions, since the plan names exact files.
- List the symbols the change touches as child entries under their file, each with its own mark.
- When a folder holds more than about 6 entries, show the ones the change touches and end it with a `... +N more`
  line. Show an unchanged folder the reader needs for orientation as its bare name (`state/`), with no children.
- Never put a `#` note beside an entry. If anything in the structure is unclear, such as why a file changes, what an
  edit does, or what a new file replaces, clear it up in a short bullet list right after the sketch, not in it.

**Call tree or component tree diff**: where new or moved logic sits in a runtime path, or where UI pieces and state
move. Same `+` / `-` marks. Put a node's details (its module, the state it owns, what it does) on indented plain lines
under it, never beside it, and give them the same mark as their node.

```plaintext
 <ReviewPage>
   (features/review)
   useSubmission(id)
-  <LegacyBar>
-    owns decision state
+  <DecisionBar>
+    owns decision state
+    submitDecision
+      calls checkQuota first
```

**Signature or shape**: when a section adds or changes a contract, show its final form in a logic fence before the
bullets. Copy a contract the design doc already settled instead of rewording it.

```typescript
// one decision per submission and reviewer
submitDecision(submissionId: SubmissionId, kind: DecisionKind) -> Decision
  reject if the submission is closed
  save the decision, then publish DecisionRecorded
```

**Diagram diff**: only when the change alters a call order or the data model. Never use plain-text arrows. Always draw it
as a fenced `mermaid` block, in chat and in the plan file alike.

The rules below are in Mermaid terms.

- Two types only: `sequenceDiagram` for call order, and `erDiagram` for entities, fields, and relationships (a
  migration or schema change). Never draw a flowchart or a state diagram.
- Show a lifecycle change as a text diff of the status union (`status: Draft | Sent | Paid`), in the text fence.
- If the design doc already has that diagram (under **Sequence** or **Contracts**), start from it and redraw it with
  the change marked. Don't draw a new one from scratch, so the reviewer can compare the two directly.
- Give every diagram a title in a `title:` frontmatter block on its first lines, naming the flow or area and the
  change, under about 60 characters and with no colon (the frontmatter is YAML). A redraw of a design doc diagram
  keeps the area name from its title, so the reviewer can match the two (`Submission decisions - add reviewer`).
- Keep only the participants or entities the change touches, about 8 to 10 at most. Declare sequence participants
  with `participant Id as <name>`.
- `erDiagram` field rows render as four columns, in this order: type, name, ref, attrs.
  - type: a portable primitive (`uuid`, `string`, `int`, `decimal`, `bool`, `datetime`, `json`, or `enum`), never an
    engine-specific SQL type or a domain name like `UserId`. The plan's bullets and `## Tasks` carry the exact
    column types for the migration.
  - ref: `PK`, `FK`, or `UK` (`PK, FK` for composite roles).
  - attrs: a quoted, comma-separated list (`"indexed, nullable"`). For an `enum`, the union's name comes first
    (`"DecisionKind, indexed"`). Give a `string` a max length (`"max 200"`) only when it drives a decision.
- Mark only what changed:
  - `sequenceDiagram`: wrap new steps in `rect rgba(128,128,128,0.15)` ... `end` and add a `Note` saying what changed.
    Start a removed step's label with `removed:`.
  - `erDiagram`: for a changed field, put `added` or `removed` first in its attrs (`"added, indexed"`). For a whole
    new or removed entity, mark only its relationship label (`"added: sent via"`) and keep its fields' attrs for
    attributes.
- Labels name real symbols where the plan has them (operation, event, entity, and field names), so they match the
  bullets. The diagram orients; the bullets and `## Tasks` still carry exact types, paths, and migrations.

```mermaid
---
title: Submission decisions - add reviewer
---
erDiagram
  SUBMISSION ||--o{ DECISION : receives
  DECISION {
    uuid id PK
    uuid submissionId FK "indexed"
    enum kind "DecisionKind"
    uuid reviewerId FK "added, indexed"
  }
```
