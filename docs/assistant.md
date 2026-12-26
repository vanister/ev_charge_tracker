# Assistant (client)

[← Architecture index](../ARCHITECTURE.md)

The Worker side is in [worker.md](./worker.md). Design decisions and lessons are at the end of this doc.

## Hooks and state

The assistant is an optional, online-only feature on the Sessions list. `AssistantProvider` is the single owner of its state (`useImmerState`): one conversation per area (`conversations`), the active area, open state, panel size, sending, disabled. The provider knows nothing about any page's data: each page builds a `ClientAssistantArea` (`{ area, requestReply }`) from its own data (Sessions uses `useSessionsAssistantArea(sessionsInView)`) and passes it to `Assistant`, which calls `activate(area)` on mount and when the area changes. Activating a different area closes the panel, so every page opens on its own conversation. A reply that arrives after that area's conversation was reset is dropped. Lists update through the live sessions query, so approving a card needs no counter. The history sent to the model is derived from the area's messages on each send. Each thread survives navigation and is only cleared by the panel's New conversation button or a reload. Nothing assistant-related is written to IndexedDB or `localStorage`.

```ts
function useAssistantContext(): AssistantContextValue;
// messages (the active area's), activeArea, isOpen, panelSize ('half' | 'full'), isSending, isDisabled,
// open(), close(), togglePanelSize(), newConversation(), activate(area),
// send(msg, area: ClientAssistantArea), approve(messageId), discard(messageId)

// Saves an approved card like the session form does: create, or update when the card has a sessionId, then last used vehicle and location (merged into a fresh read of preferences), toast
function useSaveAssistantSession(): (card: ApprovalCard) => Promise<Result<void>>;

function useOnlineStatus(): { isOnline: boolean };
```

**One round trip per message.** `send` calls the page's `requestReply`. For sessions, the hook takes the active vehicles and locations from `useVehiclesAndLocations`, reads user preferences and the date format fresh (they can change while the page stays open), takes the sessions the list is showing, builds the context, posts the message with the history and waits for one JSON response. Every success is a typed final reply. An `answer` or `question` is shown as text. A `lookup` goes to `resolveLookup`, which asks which vehicle or location when an id matches none, and otherwise makes a pending message whose text is the question to approve (until the lookup card ships, it shows with no buttons). A `proposal` goes to the area's resolver, resolved against local data into an approval card (Approve, Discard) or a short question. A card's text comes from the resolver: when it filled in the vehicle, location, rate or date, a callout names those fields (`I filled in the vehicle and date, so check those before you approve.`, kept on the card as `callout`), otherwise the fixed line. The context's `defaults` carries the vehicle and location the resolver would fill in (the last used one, or the only one), so the model leaves them out instead of asking; it still guessed wrong when asked to describe defaults, so the prompt tells it never to mention them. Dates in the context carry their `dayOfWeek`, since the model got weekdays wrong when it had to work them out. When the proposal's `text` is set, it replaces the fixed line and goes in front of the callout, never in place of it; when it is `null`, the card's own text shows. A question from the resolver keeps its own text, since it asks for a specific missing field. Each assistant message keeps the model's `reply`, and a proposal the resolver turned into a question keeps that question instead. `toHistory` keeps only user messages that got an assistant reply, capped to the last exchanges, so each user turn is followed by the assistant's replies (the last two, so a lookup and its answer both survive) and a failed send leaves nothing behind. The assistant turn replays the model's own `reply`, and a message with no `reply` is replayed as an answer with its shown text. An approved or discarded card adds an `outcome` to its turn, which the Worker sends as the result of the model's tool call; a pending or replaced card has none. The app does not list the fields it filled in, since an approved session is in the context with those values. Replaying the model's own reply means a revision never has to turn display text (names, `$0.45/kWh`, formatted dates) back into ids and local date-times. Card states are `pending`, `approved`, `discarded` and `replaced`: a new card marks any earlier pending card replaced, so only one can be approved at a time. A reply that arrives after a new conversation started is dropped. A request times out after 30 seconds, and any unexpected error ends the send with the default notice, so the input never stays locked.

## Components

None hold business logic. Long class lists are split into `clsx` arguments by concern (position, layout, color, states). `Assistant` is portaled to `document.body`, because the page's enter animation creates a stacking context that would otherwise put the tab bar on top of the panel.

| Component             | Role                                                                                    |
|-----------------------|-----------------------------------------------------------------------------------------|
| `Assistant`           | `assistantArea` prop (the page's `ClientAssistantArea`); nothing when the user turned it off in Settings or the server disabled it, the panel when open, else the button |
| `AssistantButton`     | Fixed sparkles button above the tab bar, at the right edge of the `max-w-2xl` content column like the panel |
| `AssistantPanel`      | Bottom sheet at half or full height (`dvh`) that slides up on open, down on close, and eases between heights (all skipped with reduced motion); `useAssistantPanelExit` keeps it mounted and inert until the slide down ends, then the button returns; New conversation on the left, expand or shrink and close on the right; Escape closes it (`useEscapeKey`) |
| `AssistantTranscript` | `AssistantEmptyState` when empty, messages, `AssistantThinking` while sending, scrolls to the newest |
| `AssistantEmptyState` | Short guidance on what the active area can do, with example messages from `ASSISTANT_EMPTY_STATES`                   |
| `AssistantThinking`   | Cycles through `ASSISTANT_THINKING_WORDS` every `ASSISTANT_THINKING_INTERVAL_MS`        |
| `AssistantMessage`    | One message bubble, plus its `ApprovalCard` when it has one                             |
| `AssistantInput`      | Textarea that grows to `maxRows` (default 2), Enter sends and Shift+Enter adds a line, locked while sending or offline; `useAssistantInputFocus` focuses it on open and after each reply on fine pointers only, since on touch screens the keyboard would cover the panel or a new card. The field is read only, not disabled, while a reply loads, and the send button cancels `mousedown`, so the keyboard stays up between messages: a disabled field loses focus, and iOS blurs the field on a button tap, which moves the button and loses the tap |
| `ApprovalCard`        | Title, `ApprovalCardRow` per field ("default" tag before the value), then `ApprovalCardActions` (Approve, Discard) or `ApprovalCardStatus` (Approved, Discarded, Replaced by a newer proposal) |

`index.html` sets `interactive-widget=resizes-content`, so the `dvh` heights keep the panel above the software keyboard without JS. While the field is focused on a touch screen the panel takes the full height (`ASSISTANT_PANEL_KEYBOARD_CLASS`), since half of the space above the keyboard is too cramped.

## Helpers

```ts
// assistantHelpers.ts
createMessage(role, text, extras?): AssistantMessage   // ids come from generateId()
buildAssistantRequest(message, history, context, lookup?): SessionsRequest
toHistory(messages): Turn[]                            // answered user messages only, last exchanges, replies as the model's JSON plus card notes
createFailedReply(): AssistantReply                    // the default notice when a send fails
toAssistantReply(result, resolve, resolveLookup): AssistantReply // what a round trip shows

// app/clients/assistantClient.ts
postAssistantMessage(request, fetchFn?): Promise<Result<AssistantResponse>>
```

## Session lookup helpers (`app/helpers/sessionLookupHelpers.ts`)

`resolveLookup(args, data)` turns the model's `findSessions` args into the message the user approves. `findSessions(args, data, sessions)` runs an approved lookup over every saved session: only those with an active vehicle and location, days compared as `YYYY-MM-DD` with both ends included, newest first unless `order` is `asc`, cut to `limit` and never more than `MAX_FOUND_SESSIONS`. `matched`, `totalKwh` and `totalCost` (dollars) are taken before the cut.

## Session assistant helpers (`app/helpers/sessionAssistantHelpers.ts`)

Named function declarations; the clock and time zone are parameters. `resolveProposal` returns a ready-to-show message, so its id is random.

```ts
toShortId(id): ShortId
buildSessionContext(data: AssistantData, now, timeZone): SessionContext   // with each date's dayOfWeek and the resolver's defaults
resolveProposal(proposal: ProposeSession, data: AssistantData, now): AssistantMessage   // a pending card, or a question
```

Resolving: one resolver handles both types, `add` and `update`, reading fields from `proposal.session` (empty when left out), and every session form field (vehicle, location, energy, rate, date, odometer, gas price, notes). Ids from the model need at least `SHORT_ID_LENGTH` characters and must start a record's id (case-insensitive), so a truncated id asks which one instead of picking whichever record starts with it, while a full id the model echoes still matches. The model gives rates and gas prices in dollars; gas price is stored in cents. An add fills clear defaults (last used vehicle and location, the location's default rate, now, and the Settings gas price or `DEFAULT_GAS_PRICE_CENTS`, as the form does) and marks those rows `isDefaulted` on the card, which holds ready-made `rows`; a missing energy asks "How many kWh did you add?". An update must name, as `session.id`, one of the newest `MAX_CONTEXT_SESSIONS` sessions in view, the only ones the model was shown; when the list holds more, a miss asks the user to narrow the filters. It keeps the stored value for any field the model left out, and puts the session's id on the card as `sessionId`. The card shows energy to 1 decimal and the rate as currency with 2 decimals, or 3 when the rate has a third; the saved values are not rounded.

## Removed: Dashboard assistant

A read-only Dashboard assistant (`askStats` tool, answer card, `dashboard` Worker area and eval suite) shipped in v1.17.2 to v1.18.0, was turned off in v1.18.1 and removed in v1.18.3 to make room for a different direction. Lessons worth keeping:

- Let the model pick what to compute, never state numbers: the app computed every figure on the device with the stat card math, since a small model is unreliable at arithmetic.
- A fixed list of metrics beat a query the model writes, which a small model gets subtly wrong.
- Replay an answer as its tool call plus "the answer was shown", never the numbers, so a follow-up calls the tool again instead of reusing figures.
- Ship the Worker area and its eval suite before any UI, so the prompt and tool contract are proven first.

## Design decisions and lessons

Why v1 differs from the original plan, and what smoke testing taught.

| Area | Chosen | Why |
| ---- | ------ | --- |
| Transport | One request, one JSON response | Replies are short; streaming added parsing and failure modes for little gain |
| Edits | Updates use the same approval card as adds | One flow, no race with an open form |
| Read tools | None; context carries up to 30 sessions in view | One round trip per message |
| Reply shape | One tool call per reply, `respond` or `proposeSession`, which the Worker turns into a typed reply (`answer`, `question` or `proposal`) | The app routes by type and evals check intent; Gemma can't call tools while `response_format` is set |
| Record references | First 5 characters of each id | No handle table to keep; a miss becomes a question |
| Card actions | Approve, Discard | Open-in-form was cut |
| Validation | Parse once on the Worker; client checks ids and dates | Salvage logic hid real model errors |
| Opt-out | Settings > AI Assistant, per device | Privacy-focused app |

Lessons:

- The model needs to see its own cards. Cards are replayed as the tool calls that made them, with what the user did as the result, not as prose, or follow-ups go to the wrong session.
- Ids are for proposals, names are for text, or ids leak into replies.
- Tell the model to leave out vehicle, location, rate and date the user did not mention; the app fills them.
- Long-lived providers hold stale copies, so the area hook reads preferences and settings on each send.
- Fields the tool lacks end up in notes (odometer did until it had its own field).
- A send can hang once for an unknown reason, so the client times out at 30 s.

Known issues: at full height the backup-reminder toast can cover the panel header buttons.

Ideas not built: slide the panel down on close.
