# Changes from the Databricks template

This repo started as an unmodified copy of the Databricks `e2e-chatbot-app-next` template at commit `c09cc0b` (imported here as commit `4665ade`; see `UPSTREAM.md`). This document lists every change made since: what it does and why. It is for reviewers and for the agent team.

To see the raw diff, run `git diff 4665ade..main`. Use `4665ade..feature/show-choices-tool` to include the ISS-16 work, which isn't merged yet.

## Summary

| Area | Change | Issue | Release |
| --- | --- | --- | --- |
| Frontend | ChoiceForm: the agent's `[[choices:...]]` line becomes radio buttons | Oxygen | v1.0.0 |
| Frontend | Tool cards start collapsed | Oxygen | v1.0.0 |
| Frontend | The chat follows new output unless the user scrolls up | Oxygen | v1.0.0 |
| Frontend | The ChoiceForm spec is validated; each message has its own error boundary | ISS-04 | v1.0.0 |
| Frontend + backend | A cut-off answer shows "Response interrupted" with Retry | ISS-05 | v1.0.0 |
| Frontend | Stop is a clean user abort; placeholder and scroll button fixes | none | v1.0.0 |
| Frontend | The ChoiceForm unlocks after a failed send; one toast per failure | ISS-08 | v1.1.0 |
| Frontend | An error-only reply counts as a failed send and is removed from history | ISS-08 | v1.1.0 |
| Frontend + backend | Stop cancels the agent request | ISS-10 | v1.1.0 |
| Frontend | Running tool cards show elapsed time | ISS-09 | v1.1.0 |
| Backend | No cross-origin API access in production | ISS-12 | v1.1.0 |
| Shared package | Login cache fix for local dev | ISS-07 | v1.0.0 |
| Build | The client build runs a TypeScript check | ISS-03 | v1.0.0 |
| Dev server | `/report` is proxied to the agent | none | v1.1.0 |
| Tests | ChoiceForm unit and e2e tests, elapsed-time unit tests, fake-agent replies | ISS-03, 08, 09 | v1.0.0, v1.1.0 |
| Frontend | Only the streaming message re-renders (the DataStream context is no longer used) | ISS-11 | v1.2.0 |
| Frontend | The unused file-upload code is removed | ISS-19 | v1.2.0 |
| Frontend + backend | An early Stop clears the UI and skips the agent call | ISS-10 follow-up | v1.2.0 |
| Frontend | One scroll mechanism for the chat | ISS-20 | v1.2.0 |
| Frontend | A placeholder shows until the ChoiceForm is usable; no jump after sending | none | v1.2.0 |
| Frontend | `useAppConfig()` is used directly; the deprecated `useConfig()` is removed | ISS-21 | v1.2.0 |
| Frontend | Each ChoiceForm keeps its own radio group | ISS-22 | v1.2.0 |
| Tests | Chat route fixture matches the stream the server sends | none | v1.2.0 |
| Build | The main JS file shrinks by a third (unused icons and Prism languages dropped) | ISS-13 | v1.3.0 |
| Frontend | `message.tsx` is split into part renderers | ISS-17 | v1.3.0 |
| Frontend | A ChoiceForm label may contain `]]` | ISS-22 | v1.3.0 |
| Frontend | The ChoiceForm can be drawn from a `show_choices` tool call | ISS-16 | Branch `feature/show-choices-tool`, not merged |

---

## Frontend (`client/`)

### ChoiceForm: radio buttons from the agent's text (Oxygen)

Files: `client/src/components/choice-form.tsx` (new) and `message.tsx`.

**What:**
- When an assistant message contains a line `[[choices: {json}]]`, the UI hides the line and draws a form of radio buttons instead (for example, Dayparts format: Card / Table).
- The submit button sends the choices as a normal user message, one line per group ("What next? Get report link").
- An option can show a small text box (`textWhen`), for example for episode numbers to exclude.

**Why:** the Oxygen agent asks for deck settings and the next step this way. The agent repo used to text-patch the template to add this at every start (`patch_frontend.py`). Now it is normal, reviewed code.

### Tool cards start collapsed (Oxygen)

File: `message.tsx` (`isOxygenTool`).

**What:** every tool card (Nielsen queries, `save_section`, …) starts closed. The user can open it.

**Why:** a deck runs many tools, and open cards push the actual answer off screen.

### The chat follows new output (Oxygen)

File: `client/src/hooks/use-scroll-to-bottom.tsx` (since v1.2.0; before, `messages.tsx`).

**What:**
- While an answer streams, the chat stays scrolled to the bottom.
- It stops following as soon as the user scrolls up (mouse wheel, touch, arrow keys, Page Up, Home or the scrollbar).
- Scrolling back near the bottom, sending a message or pressing ↓ turns it on again.

**Why:** long decks stream for minutes, and the template didn't keep up with growing tool cards and text. See ISS-20 below for how this became the only scroll logic.

### The ChoiceForm spec is validated; each message has its own error boundary (ISS-04)

Files: `choice-form.tsx` (`isChoiceSpec`) and `messages.tsx`.

**What:**
- The form's JSON is checked before the form is drawn. It needs at least one group, and each group needs a string id, a string label and a non-empty list of string options. A bad spec draws no form.
- Each message is wrapped in its own error boundary. If one message fails to render, it shows "This message couldn't be displayed" instead of crashing the chat.

**Why:** the model writes the spec, and it can be malformed. Before this, a group without options crashed the whole chat to a blank screen.

### "Response interrupted" with Retry (ISS-05)

File: `client/src/components/chat.tsx`. The backend part is described under Backend below.

**What:**
- If an answer stops before it finishes (agent unreachable, network drop, server error mid-stream), the chat shows "Response interrupted." with a **Retry** button that asks again.
- A connection error also shows one toast.

**Why:** a cut-off answer used to just stop and look complete, with the tool cards showing "Completed" and nothing after them.

### Stop is a clean user abort; placeholder and scroll button fixes (no issue)

Files: `chat.tsx`, `message.tsx` and `messages.tsx`.

**What:**
- Pressing Stop ends the answer without counting it as an error.
- The "Generating response" placeholder shows only while an answer is actually loading.
- The scroll-to-bottom button moved up, so it no longer sits on the input box.

**Why:** found while testing ISS-05. Stop triggered the "Response interrupted" banner and left the placeholder spinning.

### The ChoiceForm unlocks after a failed send (ISS-08)

Files: `chat.tsx`, `choice-form.tsx`, `message.tsx` and `messages.tsx`.

**What:**
- If sending a form answer fails, the form unlocks again with the user's selection kept, so they can resend.
- Resending replaces the failed answer instead of adding a second one.
- One failure now shows one toast, not several.

**Why:** the form used to stay locked ("Sent") after a failure, and the user had to type the answer by hand.

### An error-only reply counts as a failed send (ISS-08, second part)

Files: `chat.tsx` (`isErrorOnlyReply`), `messages.tsx` and `message.tsx`.

**What:**
- When the agent is unreachable before it sends any text, our server retries once. If that also fails, it ends the answer normally, with only an error in it.
- The UI now treats such a reply as a failed send: the Retry banner shows and the form unlocks.
- Resending from the form, or clicking Retry, also deletes the failed answer and the error reply from the database. This uses the template's existing `DELETE /api/messages/:id/trailing`.

**Why:** found when testing with the database on. The banner never appeared, the form stayed locked, and after a reload the form answer showed twice.

### Elapsed time on tool cards (ISS-09)

Files: `client/src/lib/tool-elapsed.ts` (new), `client/src/components/elements/tool.tsx` and `message.tsx`.

**What:**
- A running tool card shows how long the tool has been running (`m:ss`), ticking every second. The time freezes when the tool finishes.
- Tools that take under 1 s show no time.
- A tool that was already running when the page loaded shows no time, rather than a wrong one.

**Why:** deck steps can take minutes. Without a timer, the user can't tell a slow step from a stuck one. The second half of ISS-09, progress text, needs progress events from the agent.

### Only the streaming message re-renders (ISS-11)

Files: `App.tsx`, `chat.tsx`, `message.tsx`, `messages.tsx`; `data-stream-provider.tsx` kept.

**What:**
- The app no longer writes data parts into `DataStreamProvider` or reads it.
- `data-stream-provider.tsx` stays in the repo, unused, with a header comment on its likely origin (the artifacts panel in Vercel's chatbot) and how to reuse it safely. Comments mark where it was called.

**Why:** nothing ever read the stored data, but every data part re-rendered the whole message list. While a second answer streamed, older messages went from 1–3 re-renders to 0–2.

### The unused file-upload code is removed (ISS-19)

Files: `multimodal-input.tsx`, `chat.tsx`, `tests/pages/chat.ts`.

**What:**
- The upload function, attachment state, hidden file input and preview are removed from the input box. A comment points to the original: `git show 4665ade:client/src/components/multimodal-input.tsx`.
- Messages that already contain file parts still display them.

**Why:** nothing opened the file picker, and the server has no `/api/files/upload` route. Real upload would also need a storage route and agent support for files.

### An early Stop clears the "Generating response" placeholder (ISS-10 follow-up)

File: `messages.tsx`.

**What:** the message list re-renders when the chat status changes, even if no message changed.

**Why:** after a Stop while waiting for the first reply, the status went back to ready but the list didn't redraw, so the placeholder stayed until an unrelated update. The server half of this fix is under ISS-10 below.

### One scroll mechanism (ISS-20)

Files: `client/src/hooks/use-scroll-to-bottom.tsx`, `use-messages.tsx`, `messages.tsx`, `multimodal-input.tsx`.

**What:**
- The template's scroll hook (two copies), Oxygen's follow code and two scroll-on-send effects are now one hook. It follows output, lets go when the user scrolls up, sticks again on send or ↓, and drives the ↓ button.
- The input box's copy of the hook was never attached to the list, so its ↓ button never showed. It is removed; the list's ↓ button carries `data-testid="scroll-to-bottom-button"`.
- The hook also follows when the list box itself gets shorter (the input area grows after an answer), which left the view a few pixels above the bottom.
- The `use-stick-to-bottom` library inside `Conversation` stays. Its element never scrolls (the outer box does), so it has no effect.

**Why:** one send scrolled three times, and the mechanisms could fight each other.

### A placeholder until the ChoiceForm is usable; no jump after sending

Files: `choice-form.tsx`, `message.tsx`, `messages.tsx`, `use-messages.tsx`.

**What:**
- While the latest reply contains a `[[choices:` line and is still streaming, a skeleton placeholder shows instead of a disabled form. The form appears once it can be used.
- The template's `min-h-96` on the newest answer (its "scroll padding") is removed.
- A message re-renders when it stops being the latest, so the ChoiceForm locks and unlocks correctly. The removed padding prop used to trigger this by accident.

**Why:** a greyed-out form looked broken. The 384px minimum height made the answer a mostly empty block as soon as the agent started replying, and the chat scrolled down into it.

### `useAppConfig()` is used directly (ISS-21)

Files: `chat-header.tsx`, `sidebar-history.tsx`; `hooks/use-config.ts` deleted.

**What:** both components call `useAppConfig()` from `AppConfigContext`. The deprecated `useConfig()` alias, which only returned `useAppConfig()`, is deleted.

**Why:** one way to read the config, and no deprecated code.

### Each ChoiceForm keeps its own radio group (ISS-22)

File: `choice-form.tsx`.

**What:**
- Radio names carry a per-form `useId()` prefix.
- Option keys include the index.
- A spec that repeats a group id is rejected like other malformed specs: the text shows and no form appears.

**Why:** radio names were the bare group id, so two forms with a group `demo` shared one radio group, and picking in one cleared the other. Repeated labels or group ids from the model would give duplicate React keys or merged answers.

**`]]` inside the spec (v1.3.0):** `extractChoices` ended the line at the first `]]`, so an option label such as `Only [[pilot]]` cut the JSON short and no form appeared. It now tries each `]]` in turn until the JSON parses. If none does, the line ends at the first `]]`, as before.

### `message.tsx` is split into part renderers (ISS-17)

Files: `message.tsx`, `message-text-part.tsx` (new) and `message-tool-parts.tsx` (new).

**What:**
- `message.tsx` (568 → 330 lines) keeps `PreviewMessage` and its memo, the attachment, reasoning, name, source and error parts, the message actions, and `AwaitingResponseMessage`. It decides which renderer each part gets.
- `message-text-part.tsx` renders a text part: the markdown, the ChoiceForm with its placeholder, and the retry that replaces a failed answer.
- `message-tool-parts.tsx` renders tool groups and tool cards, both MCP-approval and normal. The output block, copied in both before, is one helper now.
- Two unused imports from the template (`AnimatedAssistantIcon`, `ChatPart`) are gone.

**Why:** one file held every kind of message part, so each change risked the others. The code moved without behaviour changes, checked by the full suite.

### The main bundle shrinks by a third (ISS-13)

Files: `client/vite.config.ts` and `client/src/components/elements/code-block.tsx`.

**What:**
- The build treats files in `src/components/icons/` as free of side effects, so icons nothing imports are dropped. Each icon file sets `displayName` at the top level, which made the bundler keep all 446 though the app uses about 20.
- `CodeBlock` uses `PrismLight` with only JSON registered, instead of the full Prism build with about 300 languages. Its only use is the tool card's input. Another language would show as plain text until it's registered.
- Mermaid and Shiki's languages already loaded lazily. katex and `rehype-raw` stay, because `streamdown` imports them statically.

**Why:** the main file loads before the page can show anything. It went from 2,504 KB to 1,640 KB (733 KB to 481 KB gzipped).

### The ChoiceForm from a `show_choices` tool call (ISS-16, not merged)

Files: `choice-form.tsx` and `message.tsx`, on branch `feature/show-choices-tool`.

**What:**
- If the agent sends the form as a tool call named `show_choices`, with the spec as its arguments, the UI draws the ChoiceForm from it instead of a tool card.
- It uses the same validation and the same send and retry logic as the text form.
- The old `[[choices:` text keeps working.

**Why:** this is the proposed fix for the fragile form text. The agent checks the spec against a schema and sends it as structured data. The UI side ships first, and then the agent team adds the tool. Details are in `docs/iss-16-choiceform-structure.md`.

---

### The message box draft is kept per chat

File: `client/src/components/multimodal-input.tsx`.

**What:** the draft is saved in `localStorage` under `input:<chatId>` instead of the template's single `input` key.

**Why:** every chat and every tab shared one draft, and `useLocalStorage` syncs it across tabs. Text typed in one chat appeared in another chat's empty box and could be sent from the wrong chat. The plain template has the same bug.

**Trade-off:** a new chat gets a new id on each page load, so a draft typed on the home page no longer survives a reload. Each chat leaves one small key in `localStorage`, emptied when its message is sent.

## Backend (`server/`)

### Interrupted answers are reported to the browser (ISS-05)

File: `server/src/lib/stream-fallback.ts`.

**What:** when the stream from the agent fails partway through, the server now sends an error part ("Response interrupted: lost connection to the agent.") to the browser before closing.

**Why:** without it, the stream ended cleanly, and the browser couldn't tell an interrupted answer from a finished one.

### Stop cancels the agent request (ISS-10)

Files: `server/src/routes/chat.ts` and `client/src/components/chat.tsx`.

**What:**
- A new endpoint, `POST /api/chat/:id/stop`, which the Stop button calls.
- The server keeps each running request's abort controller and user id in memory. Stop aborts the request, but only for the user who started it, and returns 204.
- The abort signal is passed to the agent call, and the server skips its fallback retry after an abort.

**Why:** Stop used to stop only the browser from listening. The agent kept working and kept saving deck sections.

**Early Stop (v1.2.0):** a Stop sent while the request was still setting up (access check, database loads and saves) found nothing to cancel, so the agent still answered and the answer was saved. The stop endpoint now remembers such a Stop for up to a minute. The request ends before calling the agent, but only if the Stop came from the same user and after the request started.

**Limit:** the controllers and early Stops live in one server's memory, so this assumes the app runs as one copy. A Stop that reaches the server before the message request itself is ignored.

### No cross-origin API access in production (ISS-12)

File: `server/src/index.ts`.

**What:** CORS is now `origin: false` in production, so no other site can call the API from a browser. In development it allows `http://localhost:3000`. Before, it was `origin: true`, which allowed any site.

**Why:** the UI and the API are always served from the same origin, so cross-origin access was never needed. It only made attacks easier.

### The mock server loads on Windows (ISS-03)

File: `server/src/index.ts`.

**What:** the test mock server's modules are now imported through `file://` URLs.

**Why:** on Windows, Node's module loader refused plain `C:\...` paths, so the tests couldn't run there.

---

## Shared packages (`packages/`)

### Login cache fix for local dev (ISS-07)

File: `packages/auth/src/databricks-auth.ts`.

**What:** the cached Databricks user identity is reused only while the cached host is still valid too. Otherwise, both are fetched again.

**Why:** the two caches expired at different times. So 10–30 minutes after opening the app in local dev, messages failed until a restart.

**Still to confirm:** the first message after 15+ minutes idle works.

### Tool type fix (ISS-03)

File: `packages/core/src/types.ts`.

**What:** `ChatTools` now points at the AI SDK's general tool type.

**Why:** the new TypeScript check needed it to pass. Two utility files still import it.

---

## Build and config

| Change | Files | Why |
| --- | --- | --- |
| The client build runs `tsc --noEmit` before `vite build` (ISS-03) | `client/package.json`; adds `@types/react-syntax-highlighter` | Type errors now fail the build instead of reaching users |
| `jsx: react-jsx` in the root TypeScript config (ISS-03) | `tsconfig.json` | Lets the tests type-check the client components |
| The deprecated `baseUrl` setting is removed | `client/tsconfig.json` | Removes a TypeScript deprecation warning |
| Local notes and tool caches are ignored | `.gitignore` | Keeps the `.doc/` notes and editor caches out of git |
| `/report` is proxied to the agent on port 8000 in dev | `client/vite.config.ts` | Only the agent serves reports, so report links opened blank under `npm run dev` |
| Icon files are treated as free of side effects (ISS-13) | `client/vite.config.ts` | Lets the build drop unused icons; see ISS-13 above |

---

## Tests (`tests/`)

| Test | Checks | Issue |
| --- | --- | --- |
| `tests/unit/choice-form.test.ts` | `extractChoices` with a valid spec, a missing `]]`, bad JSON and missing options | ISS-03, 04 |
| `tests/e2e/choice-form.test.ts`: draws the form | The form appears, the raw line is hidden, and a choice is sent | ISS-03 |
| `tests/e2e/choice-form.test.ts`: failed send | The form unlocks and keeps the selection | ISS-08 |
| `tests/e2e/choice-form.test.ts`: agent unreachable | The Retry banner shows, the form unlocks, and the failed answer is dropped | ISS-08 |
| `tests/e2e/choice-form.test.ts`: tool call (branch only) | The form is drawn from a `show_choices` tool call, with no tool card | ISS-16 |
| `tests/unit/tool-elapsed.test.ts` | The elapsed-time rules: ticking, freezing, under 1 s, and a tool already running at page load | ISS-09 |
| `tests/routes/chat-stop.test.ts` | Stop on one chat leaves the same user's other chat streaming; another user can't stop a chat | ISS-10 |
| `tests/e2e/choice-form.test.ts`: placeholder | A placeholder shows while the reply streams, then the usable form | none |
| `tests/e2e/choice-form.test.ts`: two forms | Two forms on the page keep separate selections | ISS-22 |
| `tests/unit/choice-form.test.ts`: repeated group id | A spec with a repeated group id gives no form | ISS-22 |
| `tests/unit/choice-form.test.ts`: `]]` inside the JSON | A label containing `]]` still parses | ISS-22 |
| `tests/e2e/chat.test.ts`: two scroll tests | Auto-scroll after sending; the ↓ button appears when scrolled up and hides on click. Template tests, turned on (they were `fixme`) | ISS-20 |

The fake agent in `tests/api-mocking/api-mock-handlers.ts` (helpers in `tests/helpers.ts`) has new replies for these tests:
- a reply with a `[[choices:` line;
- an HTTP 500 for one form answer;
- a `show_choices` tool call;
- a slow reply (`slow answer`) that a test can stop mid-stream;
- a form reply that keeps streaming after the `[[choices:` line (`trigger slow choice form`).

The route test "Ada can invoke chat generation" had failed since the template import. Its fixture (`tests/prompts/routes.ts`) expected a `finish` part, but the template's server sends none in the normal streaming path (`sendFinish: false`). The fixture now matches what the server sends. No app code changed.

Results on `v1.1.0`: 118 passed and 10 skipped, plus that one fixture failure, now fixed. On `v1.2.0`: 125 passed and 8 skipped before the fixture fix, which adds one more pass. With ISS-13 and ISS-17: 127 passed, 12 skipped, none failed. The ISS-13 build was also checked with the e2e tests against the built files (`vite preview`). The token-forwarding route test can be flaky under load; it passes on retry.

---

## Docs

| File | Purpose |
| --- | --- |
| `docs/agent-repo-handover.md` | For the agent team: how to run the agent with this UI on a test branch, the configuration, a test checklist and open questions (branch version is the latest) |
| `docs/iss-16-choiceform-structure.md` | Today's ChoiceForm text format compared with the proposed `show_choices` tool call, step by step (branch only) |
| `docs/changes-from-template.md` | This file |

## Not changed

Everything else is the template as imported:
- authentication;
- the database layer and its migrations;
- chat history and feedback;
- streaming and resume (`StreamCache`);
- the Databricks AI provider.

To pull upstream fixes, diff against `4665ade`.
