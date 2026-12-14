# Assistant (client)

[← Architecture index](../ARCHITECTURE.md)

The Worker side is in [worker.md](./worker.md). Design decisions and lessons are at the end of this doc.

## Hooks and state

The assistant is an optional, online-only feature on the Sessions list and the Dashboard (the Dashboard's is turned off for now, see below). `AssistantProvider` is the single owner of its state (`useImmerState`): one conversation per area (`conversations`), the active area, open state, panel size, sending, disabled. The provider knows nothing about any page's data: each page builds a `ClientAssistantArea` (`{ area, requestReply }`) from its own data (Sessions uses `useSessionsAssistantArea(sessionsInView)`, the Dashboard `useDashboardAssistantArea`) and passes it to `Assistant`, which calls `activate(area)` on mount and when the area changes. Activating a different area closes the panel, so every page opens on its own conversation. A reply that arrives after that area's conversation was reset is dropped. Lists update through the live sessions query, so approving a card needs no counter. The history sent to the model is derived from the area's messages on each send. Each thread survives navigation and is only cleared by the panel's New conversation button or a reload. Nothing assistant-related is written to IndexedDB or `localStorage`.

```ts
function useAssistantContext(): AssistantContextValue;
// messages (the active area's), activeArea, isOpen, panelSize ('half' | 'full'), isSending, isDisabled,
// open(), close(), togglePanelSize(), newConversation(), activate(area),
// send(msg, area: ClientAssistantArea), approve(messageId), discard(messageId)

// Saves an approved card like the session form does: create, or update when the card has a sessionId, then last used vehicle and location (merged into a fresh read of preferences), toast
function useSaveAssistantSession(): (card: ApprovalCard) => Promise<Result<void>>;

function useOnlineStatus(): { isOnline: boolean };
```

**One round trip per message.** `send` calls the page's `requestReply`. For sessions, the hook takes the active vehicles and locations from `useVehiclesAndLocations`, reads user preferences and the date format fresh (they can change while the page stays open), takes the sessions the list is showing, builds the context, posts the message with the history and waits for one JSON response. A reply is shown as text. A `tool_call` response goes to the area's resolver; for sessions every call is a proposal, resolved against local data into an approval card (Approve, Discard) or a short question. The request type is a union on area: Sessions sends a `SessionsRequest` and the Dashboard a `DashboardRequest`. The sessions hook's resolver guards on `call.tool === 'proposeSession'` and shows the default notice for any other tool, since the Worker only sends a sessions tool to the sessions area and anything else is a bad response. `toHistory` keeps only user messages that got an assistant reply, capped to the last exchanges, so each user turn is followed by the assistant's turns and a failed send leaves nothing behind. A card is sent as three turns (an answer card is replayed the same way, see below): an assistant tool call holding the arguments the model called `proposeSession` with (its id is the card message's id), a `tool` result with the card's outcome and the fields the app filled in (last, so the `MAX_TOOL_RESULT_CHARS` clamp only trims those), then the card's text as an assistant turn, which keeps turns alternating for chat templates that expect a reply after a tool result. The model needs these to revise or refer to a proposal, and seeing its own calls in the standard tool shape keeps it from copying a text description instead of calling the tool. Replaying the raw arguments means a revision never has to turn display text (names, `$0.45/kWh`, formatted dates) back into ids and local date-times. Card states are `pending`, `approved`, `discarded` and `replaced`: a new card marks any earlier pending card replaced, so only one can be approved at a time. A reply that arrives after a new conversation started is dropped. A request times out after 30 seconds, and any unexpected error ends the send with the default notice, so the input never stays locked.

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
| `AssistantMessage`    | One message bubble, plus its `ApprovalCard` or `AnswerCard` when it has one             |
| `AssistantInput`      | Textarea that grows to `maxRows` (default 2), Enter sends and Shift+Enter adds a line, disabled while sending or offline; `useAssistantInputFocus` focuses it on open and after each reply on fine pointers only, since on touch screens the keyboard would cover the panel or a new card |
| `AnswerCard`          | Read-only card on the Dashboard: title, one row per `AnswerRow` (label left, value right, "Not enough data" muted), then the scope the numbers cover |
| `ApprovalCard`        | Title, `ApprovalCardRow` per field ("default" tag before the value), then `ApprovalCardActions` (Approve, Discard) or `ApprovalCardStatus` (Approved, Discarded, Replaced by a newer proposal) |

`index.html` sets `interactive-widget=resizes-content`, so the `dvh` heights keep the panel above the software keyboard without JS.

## Helpers

```ts
// assistantHelpers.ts
createMessage(role, text, extras?): AssistantMessage   // ids come from generateId()
buildAssistantRequest(message, history, context): SessionsRequest
toHistory(messages): Turn[]                            // answered user messages only, last exchanges, cards as tool call, tool result and card text
createFailedReply(): AssistantReply                    // the default notice when a send fails
toAssistantReply(result, resolve): AssistantReply      // what a round trip shows

// app/clients/assistantClient.ts
postAssistantMessage(request, fetchFn?): Promise<Result<AssistantResponse>>
```

## Session assistant helpers (`app/helpers/sessionAssistantHelpers.ts`)

Named function declarations; the clock and time zone are parameters. `resolveProposal` returns a ready-to-show message, so its id is random.

```ts
toShortId(id): ShortId
buildSessionContext(data: AssistantData, now, timeZone): SessionContext
resolveProposal(args, data: AssistantData, now): AssistantMessage   // a pending card, or a question
```

Resolving: one resolver handles both actions and every session form field (vehicle, location, energy, rate, date, odometer, gas price, notes). Ids from the model need at least `SHORT_ID_LENGTH` characters and must start a record's id (case-insensitive), so a truncated id asks which one instead of picking whichever record starts with it, while a full id the model echoes still matches. The model gives rates and gas prices in dollars; gas price is stored in cents. A create fills clear defaults (last used vehicle and location, the location's default rate, now, and the Settings gas price or `DEFAULT_GAS_PRICE_CENTS`, as the form does) and marks those rows `isDefaulted` on the card, which holds ready-made `rows`; a missing energy asks "How many kWh did you add?". An update must name one of the newest `MAX_CONTEXT_SESSIONS` sessions in view, the only ones the model was shown; when the list holds more, a miss asks the user to narrow the filters. It keeps the stored value for any field the model left out, and puts the session's id on the card as `sessionId`. The card also keeps the model's `args` for the history. The card shows energy to 1 decimal and the rate as currency with 2 decimals, or 3 when the rate has a third; the saved values are not rounded.

## Dashboard assistant (`app/helpers/dashboardAssistantHelpers.ts`)

The Dashboard answers questions about the sessions its filters show. `useDashboardAssistantArea` takes the page's filter, filtered and unfiltered sessions, vehicles, locations and settings from `useDashboardData`, sends only the filter's names, the vehicle and location names and the history (never session data), and resolves an `askStats` call locally. The Assistant is rendered only once the user has sessions, and only while `DASHBOARD_ASSISTANT_ENABLED` (`constants.ts`) is true. It is off for now, while the assistant tools are redesigned; the hook, helpers, answer card, Worker area and evals stay so it can return by flipping the flag.

```ts
buildDashboardContext({ vehicles, locations, filter }, now, timeZone): DashboardContext
buildAnswerScope(context): string                       // "Last 3 Months · All vehicles · All locations"
resolveStatsQuestion(args: AskStatsArgs, data: StatsData): AssistantMessage   // an answer card, or a sentence when no sessions match
```

- No new math: each group runs `computeStats` and `computeGasComparison`, the same functions behind the stat cards, so a total matches the page. Per-group figures can differ slightly from the page total, since savings use each vehicle's own efficiency and odometer checks run per group. Savings use the group's own vehicle when grouping by vehicle, else the filtered vehicle.
- A metric the data cannot support (savings without settings, miles with no energy) shows "Not enough data" instead of a made-up number. Miles, efficiency and cost per mile are estimated from energy when there are no odometer readings, as on the stat cards, and the row says "(est.)".
- Without `groupBy` the card has one row per metric; with it, one row per group with the metrics joined by " · ". Months run oldest first, locations and vehicles A to Z, unless `sort` orders groups by the first metric with empty values last. A record that no longer exists is labeled "Unknown".
- An answer card replays in the history as the `askStats` call, the tool result "The app showed the answer to the user.", then the card's title, the shape the evals fixed, so follow-ups such as "and by vehicle?" can build on it.
- The card is not saved anywhere and has no actions; like every conversation it lives until a reload or New conversation.

## Design decisions and lessons

Why v1 differs from the original plan, and what smoke testing taught.

| Area | Chosen | Why |
| ---- | ------ | --- |
| Transport | One request, one JSON response | Replies are short; streaming added parsing and failure modes for little gain |
| Edits | Updates use the same approval card as adds | One flow, no race with an open form |
| Read tools | None; context carries up to 30 sessions in view | One round trip per message |
| Record references | First 5 characters of each id | No handle table to keep; a miss becomes a question |
| Card actions | Approve, Discard | Open-in-form was cut |
| Validation | Parse once on the Worker; client checks ids and dates | Salvage logic hid real model errors |
| Opt-out | Settings > AI Assistant, per device | Privacy-focused app |

Lessons:

- The model needs to see its own cards. Card turns are sent as their fields and outcome, not as prose, or follow-ups go to the wrong session.
- Ids are for tool arguments, names are for replies, or ids leak into replies.
- Tell the model to leave out vehicle, location, rate and date the user did not mention; the app fills them.
- Long-lived providers hold stale copies, so the area hook reads preferences and settings on each send.
- Fields the tool lacks end up in notes (odometer did until it had its own field).
- A send can hang once for an unknown reason, so the client times out at 30 s.

Known issues: at full height the backup-reminder toast can cover the panel header buttons.

Ideas not built: slide the panel down on close, and Workers AI structured output (JSON mode) in place of tool-call parsing.
