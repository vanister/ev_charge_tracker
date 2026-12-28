# Assistant (client)

[← Architecture index](../ARCHITECTURE.md)

An optional, online-only assistant on the Sessions list that can add or change a session. The Worker side is in [worker.md](./worker.md).

## State and round trip

- `AssistantProvider` owns all state: one conversation per area, open state, panel size, sending, disabled. It knows nothing about page data.
- Each page builds a `ClientAssistantArea` (`{ area, requestReply, answerLookup }`) and passes it to `Assistant`. Sessions uses `useSessionsAssistantArea(sessionsInView)`.
- Conversations survive navigation and are cleared only by New conversation or a reload. Nothing is written to IndexedDB or `localStorage`.
- A reply that arrives after its conversation was reset is dropped. Requests time out after 30 s, and any unexpected error shows the default notice, so the input never stays locked.
- Each message is one request and one JSON response. Approving a lookup sends a second one: `approve` calls `answerLookup`, which runs `findSessions` over every saved session and asks the question again with the result. The area hook reads preferences and date format fresh on every send.

## Replies

| Reply                | What the app does                                                                  |
| -------------------- | ---------------------------------------------------------------------------------- |
| `answer`, `question` | Shows the text                                                                     |
| `lookup`             | `resolveLookup` asks the user to approve, in a `LookupCard`   |
| `proposal`           | `resolveProposal` makes an approval card (Approve, Discard) or a short question     |

- A card with filled-in vehicle, location, rate or date gets a callout naming those fields. The proposal's `text`, when set, replaces the fixed line but never the callout.
- Card states are `pending`, `approved`, `discarded` and `replaced`. A new proposal replaces any pending card. A new message also replaces an open lookup.
- A message holds its card in one `card` prop, told apart by `type`, with the card's state inside. A new kind of card adds a member to `MessageCard`.
- A lookup is marked approved once a reply arrives, and stays pending after a notice. Discard makes no request.
- Saving (`useSaveAssistantSession`) works like the session form, including last used vehicle and location.

## History

`toHistory` keeps only answered user messages, capped to the last exchanges, with up to two replies each so a lookup and its answer both survive. The model's own `reply` is replayed, so a revision never turns display text back into ids and dates. Approved and discarded cards add an `outcome`, sent as the tool call's result. Pending and replaced cards have none.

## Resolving proposals (`sessionAssistantHelpers.ts`)

- One resolver handles `add` and `update`.
- Ids need at least `SHORT_ID_LENGTH` characters and must start a record's id (case-insensitive), otherwise it asks which one.
- Rates and gas prices arrive in dollars.
- An add fills the last used (or only) vehicle and location, the location's default rate, now and the Settings gas price, and marks those rows as defaulted. A missing energy asks for kWh.
- An update must name one of the newest `MAX_CONTEXT_SESSIONS` sessions in view, and keeps stored values for fields left out.
- The context carries `defaults`, so the model leaves them out instead of asking, and each date's `dayOfWeek`, since the model gets weekdays wrong.

## Lookups (`sessionLookupHelpers.ts`)

`findSessions` runs an approved lookup over all sessions with an active vehicle and location. Both days are inclusive, newest first unless `order` is `asc`, capped at `MAX_FOUND_SESSIONS`. `matched`, `totalKwh` and `totalCost` are taken before the cap.

## Components

In `app/components/assistant/`, no business logic. `Assistant` renders nothing when turned off in Settings or disabled by the server.

- It is portaled to `document.body`, since the page enter animation's stacking context would put the tab bar over the panel.
- `AssistantPanel` is a bottom sheet at half or full height (`dvh`), and full height while the software keyboard is up (`useSoftwareKeyboard` reads the visual viewport, so a hardware keyboard keeps the size). `interactive-widget=resizes-content` in `index.html` keeps it above the keyboard without JS.
- `AssistantInput` focuses automatically on fine pointers only. It is read only (not disabled) while loading and the send button cancels `mousedown`, since otherwise iOS drops the keyboard or loses the tap.

## Helpers

`assistantHelpers.ts` builds messages, requests and history. `app/clients/assistantClient.ts` posts to the API.

## Design decisions and lessons

| Area             | Chosen                                               | Why                                                               |
| ---------------- | ---------------------------------------------------- | ----------------------------------------------------------------- |
| Transport        | One JSON response, no streaming                      | Little gain for the risk, see [Streaming](#streaming-on-hold)     |
| Edits            | Same approval card as adds                           | One flow, no race with an open form                               |
| Read tools       | `findSessions`, run on the device after approval     | Data stays local until the user agrees                            |
| Reply shape      | One tool call per reply                              | Typed routing and evals, Gemma can't call tools with `response_format` |
| Record ids       | First 5 characters                                   | No handle table, a miss becomes a question                        |
| Validation       | Parse once on the Worker, client checks ids and dates | Salvage logic hid real model errors                              |
| Opt-out          | Settings > AI Assistant, per device                  | Privacy-focused app                                               |

- The model needs to see its own cards as tool calls with results, not prose, or follow-ups hit the wrong session.
- Ids are for proposals and names are for text, or ids leak into replies.
- Tell the model to leave out what the user didn't mention, the app fills it. Never ask it to describe defaults, it guesses wrong.
- Fields the tool lacks end up in notes.
- A send once hung for an unknown reason, hence the timeout.

Known issue: at full height the backup reminder toast can cover the panel header buttons.

## Streaming: on hold

Looked at again on 2026-12-28, at v1.21.1, and left out for now.

- Workers AI holds back most of a tool call's arguments until they are written, so `respond` text can't stream. Plain text does, word by word.
- Streaming would mean replacing `respond` with plain text replies. It was added because Gemma answered in text instead of calling a tool, so that could come back.
- The gain is small. In a few test calls whole replies took 0.9 to 1.7 s, words would start about half a second sooner, and cards would gain nothing.

Worth another look if replies get longer, or if Workers AI starts streaming tool arguments. Start by running the evals with plain text replies, before any UI work.

## Removed: Dashboard assistant

A read-only `askStats` assistant shipped in v1.17.2 and was removed in v1.18.3 to take a different direction. Lessons:

- Let the model pick what to compute and never state numbers, the app does the math.
- A fixed list of metrics beat a model-written query, which a small model gets subtly wrong.
- Replay an answer as its tool call plus "shown", never the numbers, so follow-ups call again.
- Ship the Worker area and its evals before any UI.
