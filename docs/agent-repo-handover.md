# Handover: running the agent with the Oxygen frontend repo

**For:** the team that owns `dbx-disa-analytics-agentic-ai` (`apps/multi-agent-app/agent-openai-agents-sdk`).
**Frontend repo:** https://github.com/Manojooo7/oxygen-chat-app, maintained by the frontend owner.
**Current release:** `v1.1.0`.

## In short

- The chat UI now lives in its own repo. It is the Databricks `e2e-chatbot-app-next` template (`c09cc0b`, see `UPSTREAM.md`) with the Oxygen changes as normal, reviewed and tested code.
- The agent repo stops cloning the template and text-patching it (`scripts/patch_frontend.py`, `frontend-oxygen/`). It clones this repo at a **pinned tag** instead.
- **Please try it on a separate branch first** (steps below). Nothing is committed to the agent repo yet; the change is yours to apply.

## Who does what

| | Frontend owner | Agent team |
|---|---|---|
| UI code, tests, releases (tags) | ✅ | |
| `scripts/start_app.py`, `app.yaml`, `databricks.yml`, deploy | | ✅ |
| The tag the agent runs (`FRONTEND_REF`) | proposes new tags | bumps it in the agent repo |
| Agent-side behaviour (prompts, tools, `[[choices:...]]` output) | | ✅ |

UI bugs or requests: open an issue or PR on the frontend repo. Each fix ships as a new tag, and taking it is a one-line bump in the agent repo.

## Releases

| Tag | Contents |
|---|---|
| `v1.0.0` | Template plus the Oxygen UI: ChoiceForm, collapsed tool cards, auto-scroll. Fixes for ISS-01, 03, 04 and 05: per-message error boundary, ChoiceForm spec validation, "Response interrupted" with Retry. |
| `v1.1.0` | **ISS-08:** the form unlocks after a failed send and keeps the selection; the failed answer is removed from history. **ISS-10:** Stop cancels the agent request. **ISS-09:** elapsed time on running tool cards. **ISS-12:** no cross-origin API access in production. |

## Try it on a branch

1. In the agent repo, branch from your main line: `git checkout -b test/oxygen-frontend`.
2. Apply the `scripts/start_app.py` change below, then delete `scripts/patch_frontend.py` and `frontend-oxygen/`.
3. Delete any old `e2e-chatbot-app-next/` folder. An existing folder is used as-is, so the old patched template would keep running.
4. Check `.env` (see [Configuration](#configuration)), then run `uv run start-app` and open http://localhost:8000.
5. Work through the [test checklist](#test-checklist).
6. Optionally, deploy the branch to your dev target (`databricks bundle deploy`) and repeat the checklist there.

## Configuration

| Variable | Needed for | Notes |
|---|---|---|
| `OXYGEN_FRONTEND_REF` | Which UI version to clone | Defaults to `FRONTEND_REF` in `start_app.py` (`v1.1.0`). Can be any tag or branch of the frontend repo |
| `OXYGEN_FRONTEND_REPO` | Where to clone from | Defaults to `https://github.com/Manojooo7/oxygen-chat-app.git` |
| `PGHOST`, `PGUSER`, `PGDATABASE`, `PGPORT` | Chat history (sidebar, reopening chats, ISS-08 history cleanup) | Locally: your Lakebase instance, with the CLI login as the password. Deployed: the app's database resource sets them. Without them the UI runs in **ephemeral mode** ("Chat history is disabled") |
| `MLFLOW_EXPERIMENT_ID` | Thumbs up/down feedback | Already in the agent's `app.yaml` and `.env`. Without it, feedback shows as disabled |
| `API_PROXY` | UI → agent calls | Set by `start_app.py` (`http://localhost:<port>/invocations`). No change |

`start_app.py` loads the agent's `.env`, and the UI process inherits it, so the frontend needs no `.env` of its own.

## Change to `scripts/start_app.py`

Behaviour after the change:
- It clones `OXYGEN_FRONTEND_REPO` at `OXYGEN_FRONTEND_REF` with `git clone --depth 1 --branch <ref>`.
- An existing `e2e-chatbot-app-next/` folder is used as-is, so a developer can drop a local checkout of the frontend repo there.
- **A missing UI now fails the start (exit 1)** instead of silently running backend-only. `--no-ui` still runs the backend alone.

```diff
@@ imports
 import re
-import shutil
 import socket
@@ after FRONTEND_READY
+# Oxygen chat UI: our vendored copy of databricks/app-templates e2e-chatbot-app-next.
+# Pinned to a tag; override with OXYGEN_FRONTEND_REF / OXYGEN_FRONTEND_REPO in .env.
+FRONTEND_REPO = "https://github.com/Manojooo7/oxygen-chat-app.git"
+FRONTEND_REF = "v1.1.0"
@@ class ProcessManager
     def clone_frontend_if_needed(self):
-        (the whole body: sparse clone of databricks/app-templates, checkout of
-         OXYGEN_TEMPLATE_REF / c09cc0b, rename temp-app-templates/..., rmtree)
+        """Get the Oxygen chat UI (our own repo, pinned to a tag).
+
+        An existing e2e-chatbot-app-next/ folder is used as-is, so a local
+        checkout of the frontend repo can be dropped in for development.
+        """
+        frontend_dir = Path("e2e-chatbot-app-next")
+        repo = os.environ.get("OXYGEN_FRONTEND_REPO", FRONTEND_REPO)
+        ref = os.environ.get("OXYGEN_FRONTEND_REF", FRONTEND_REF)
+        if frontend_dir.exists():
+            print(f"Using existing {frontend_dir}/ (delete it to clone {ref})")
+            return True
+
+        print(f"Cloning Oxygen frontend {repo} at {ref}...")
+        result = subprocess.run(
+            ["git", "clone", "--depth", "1", "--branch", ref, repo, str(frontend_dir)],
+            capture_output=True,
+            text=True,
+        )
+        if result.returncode != 0:
+            print(f"ERROR: could not clone {repo} at {ref}:\n{result.stderr[-500:]}")
+            return False
+        return True
@@ def run(self, backend_args=None)
         if not self.no_ui:
             if not self.clone_frontend_if_needed():
-                print("WARNING: Failed to clone frontend. Continuing with backend only.")
-                self.no_ui = True
-            else:
-                # Oxygen: patch the chat screen (radio choices, collapsed cards, auto-scroll)
-                subprocess.run(
-                    [sys.executable, str(Path(__file__).parent / "patch_frontend.py")],
-                    check=False,
-                )
-                # Set API_PROXY environment variable for frontend to connect to backend
-                os.environ["API_PROXY"] = f"http://localhost:{self.port}/invocations"
+                # Fail loudly: a backend-only Oxygen app has no usable UI.
+                print("ERROR: frontend not available. Use --no-ui to run the backend only.")
+                return 1
+            # Set API_PROXY environment variable for frontend to connect to backend
+            os.environ["API_PROXY"] = f"http://localhost:{self.port}/invocations"
@@ after the npm install / build loop
-                # Oxygen: log whether the built chat screen has the radio form code
-                dist_js = list(Path("e2e-chatbot-app-next/client/dist/assets").glob("*.js"))
-                has_form = any(
-                    "[[choices:" in f.read_text(errors="ignore") for f in dist_js
-                )
-                print(f"[oxygen patch] built bundle has choices code: {has_form} ({len(dist_js)} js files)")
```

**Updating the UI later:** the frontend owner tags a new release, and you change `FRONTEND_REF` (or set `OXYGEN_FRONTEND_REF` in `.env` to try it first).

## Test checklist

Run it at http://localhost:8000 (locally) or on the deployed dev app.

| # | Check | Expected |
|---|---|---|
| 1 | Start the app | Log shows `Cloning Oxygen frontend ... at v1.1.0`, then npm install/build, then both servers ready |
| 2 | Generate a deck (e.g. MIDNIGHT MOTIVE, P18-49 and P2+, Big Data, Composite, L7, 2025-01-01 to 2025-03-31) | The ChoiceForm renders. Tool cards start collapsed and show elapsed time while running. Sections save and the report link appears |
| 3 | Open the report link | The report preview opens; PDF and PPT download |
| 4 | Click Stop during a reply | The reply stops with no error toast. The agent log shows no further `save_section` for that request |
| 5 | Refresh, then reopen the chat from the sidebar | The chat and the deck are still there (needs the database) |
| 6 | Thumbs up/down on a reply | The vote stays selected and appears on the reply's trace in the MLflow experiment |
| 7 | Stop the agent, then click the form's button | "Response interrupted" with Retry appears, and the form unlocks with the selection kept |
| 8 | Restart the agent, resend from the form, then refresh | The agent answers. After the refresh the history holds **one** answer, not two |

## How the frontend was tested (`v1.1.0`)

- Client type-check passes.
- Playwright, with the mocked agent: **118 passed, 10 skipped**. Of the remaining two:
  - `routes/chat.test.ts`, "Ada can invoke chat generation", **also fails at `v1.0.0`**. The template's test fixture expects a `finish` part that the template's server doesn't send (`sendFinish: false`). It is test-only and not from the Oxygen changes. The fixture is fixed on branch `chore/housekeeping`, for the next release.
  - `routes/token-forwarding.test.ts` is flaky under parallel load and passes on its own.
- Manual tests on Windows against the real agent, with Lakebase and MLflow on:
  - every item in the checklist above;
  - a production build served through `:8000`.
- The Windows run also used local-only fixes to `start_app.py` (`npm.cmd`, UTF-8 npm output, kaleido version), just to run the app on a Windows laptop. They are **not requested here**, and nothing in this handover depends on them. Databricks Apps runs on Linux.

## Contract between the frontend and the agent

| | |
|---|---|
| `API_PROXY` | Express sends model calls here (the agent's `http://localhost:8000/invocations`) |
| Port | Express listens on `CHAT_APP_PORT` (3000) in production |
| Routes | The agent proxies only `/`, `/favicon.ico`, `/ping`, `/assets/*`, `/api/*` and `/chat/*` to :3000. It serves `/report/*` itself |
| Start | `npm install` → `npm run build` → `npm run start` (the build also runs `tsc --noEmit`) |
| ChoiceForm | The agent writes `[[choices:{json}]]` in its text, and the UI renders it as the form. Malformed specs are ignored (no form is shown). This branch also draws the form from a `show_choices` tool call (ISS-16) |
| Stop | The Stop button calls `POST /api/chat/:id/stop` (covered by the `/api/*` rule), which aborts the UI's request to `/invocations` (ISS-10) |
| Conversation id | The UI sends the chat id to the agent in the `CONTEXT_HEADER_CONVERSATION_ID` header |

## Open questions for the agent team

### Setup and deployment

1. **Repo location:** the frontend repo is **public on a personal GitHub account**, which is why Databricks Apps can clone it without credentials. Should it move into the `BWT3-EMU` org? If it moves or goes private, `OXYGEN_FRONTEND_REPO` changes and the app needs a way to authenticate the clone.
2. **Clone at deploy time:** the app clones from GitHub on every start. Is outbound access to github.com guaranteed in the deployed app? If not, we can vendor the UI into the bundle or build it in CI.
3. **Database and MLflow in the deployed app:** please confirm the deployed app has the Lakebase resource bound (`PG*` set) and `MLFLOW_EXPERIMENT_ID` set. Chat history and feedback depend on them.
4. **Scaling:** Stop (ISS-10) and stream resume keep in-flight requests in the UI server's memory, so they assume **one** app instance (today's setup). Will the app ever run more than one instance?

### ISS-02: plotly version (chart export), High, no owner yet

What we found:
- `pyproject.toml` has `plotly>=5.22.0` with **no upper bound**, next to `kaleido==0.2.1` (the image-export engine charts rely on).
- `uv.lock` is **not committed**, so every fresh install, including a deploy, gets the newest plotly of that day. A local install today resolves to **plotly 7.2.0**. Newer plotly versions move to the new kaleido and drop the 0.2.x engine, which is how chart and PDF export break.

Questions:
1. Which plotly version does the deployed app run today, and do chart images and the PDF/PPTX exports work there right now?
2. Pin `plotly<6` (keeping `kaleido==0.2.1`), or move to plotly 6+ with kaleido 1.x? Kaleido 1.x needs Chrome on the machine: is that available on Databricks Apps?
3. Can `uv.lock` be committed so deploys install exactly the tested versions?
4. Who owns this, and by when?

### ISS-06: long deck steps cut off at ~300 s, High

What we found:
- **We have no evidence of the cutoff yet.** The claim comes only from the tracker (finding F24 in the technical assessment). Our local decks always finished, but a local run has no Databricks proxy in front of it, so that proves nothing either way.
- The 300 s limit is **not set** in the agent code or in ours. If it exists, it is most likely the Databricks Apps proxy (please confirm).
- The agent's own limits are lower: model calls `timeout=240s` (`agent.py:998`), MCP session `240s` (`agent.py:4255`), SQL waits `50s` with retries (`agent.py:410`).
- A whole deck is **one** request that streams for several minutes.

Questions:
0. What evidence is behind F24 (an error, a log, a specific deck)? If there is none, please time a large deck on the deployed app (long date range, several demos). A stop at about 5 minutes with "Response interrupted" is the proof.
1. Where exactly is the 300 s limit (Databricks Apps proxy, load balancer, other), and is it a **total** request time or an **idle** time with no bytes sent?
2. If it is idle time: can the agent send keep-alive or progress events during long tools (e.g. every 15–30 s while a Nielsen query or chart render runs)? The UI can show progress text once such events exist (the second half of ISS-09).
3. If it is total time: can it be raised for this app, or should a deck be split into several shorter requests (e.g. one per section)?
4. What are the slowest step and a full deck's total time in production today?
5. When the limit hits, what is left behind: a half-written report session? Can the user continue from it?

Already covered on the UI side: a cut connection shows **"Response interrupted."** with Retry (ISS-05), and running tool cards show elapsed time (ISS-09). Only the agent or platform side can make long decks finish.

### ISS-14: who may open a report link, Medium

Report links (`/report/<session_id>`, plus `/pdf` and `/pptx`) are served by the agent (`start_server.py:197`) with **no check on who asks**. Anyone who can reach the app and has the link can view and download the report. The id is a random UUID, so it can't be guessed, but it can be forwarded.

Questions:
1. Is that acceptable ("shareable link" within the workspace)? If yes, we just record the decision.
2. If not: can the agent store the creator's user id with the report session and check `X-Forwarded-User` on `/report/*`? There is no UI change either way.

### ISS-15: re-sending the whole conversation on every request

What we found:
- The agent keeps **no chat history of its own**: the `@stream` handler (`agent.py:4386`) runs `Runner.run_streamed` on the full `request.input` list we send.
- It **needs** that history: it reads the deck request, the `new_report_session` call and output (the deck's `session_id`), the confirmed section plan and the `save_section` calls to know which stage the deck is at.
- It already trims before the model sees it (`compress_messages`, `_shrink_old_outputs` at `agent.py:4077`), but the full history still travels over the network every time:

| Hop | Sent today |
|---|---|
| Browser → UI server | With the database (the deployed app): only the new message. Ephemeral mode (no database, local dev only): the whole conversation |
| UI server → agent | Always the whole conversation (this is the part that matters in production) |

So we cannot simply cut history on the UI side: it would break stage detection and lose the report `session_id`.

Questions:
1. Could the agent keep conversation history server-side, keyed by the conversation id header we already send (`CONTEXT_HEADER_CONVERSATION_ID`), so we send only the new message?
2. If not: may we shorten old tool outputs on our side using exactly your `_shrink_old_outputs` rule (same tools, older than the last user message, cut to 300 characters)? The agent would lose nothing it does not already drop. If yes, please tell us whenever that rule changes.
3. Has a long deck in production ever hit a request-size limit?

### ISS-16: ChoiceForm as a `show_choices` tool call, Medium

Today the model writes `[[choices:{json}]]` in its text, and the UI parses it out. Since `v1.0.0` a malformed spec can't break the page, but then no form appears. Partial lines while streaming and `]]` inside the JSON (ISS-22) are further edge cases.

Proposal: the model calls a function tool, `show_choices(spec)`, with the same JSON as its arguments. It reaches the UI like any other tool call, with no new stream format.

What the agent changes:
1. Add a `show_choices` function tool whose argument is a Pydantic `ChoiceSpec` (groups with id, label and options, optionally default, textWhen and textPlaceholder; an optional submit label). A bad spec is then rejected in the agent, and the model can retry.
2. End the turn right after it, e.g. `tool_use_behavior=StopAtTools(stop_at_tool_names=["show_choices"])`. Without this, the agent loop carries on and may continue the deck without waiting for the user's choice.
3. In `system_prompt.py`, change lines 104, 382 and 419 from "print `[[choices:`" to "call `show_choices`".

UI side: **done and tested on this branch** (`feature/show-choices-tool`). A fake agent sends a real-format `show_choices` call, and the e2e test checks that the form appears with no tool card and that the answer is sent. The text format keeps working, so either side can ship first. This branch is merged once the agent side is confirmed. Full detail with payloads: `docs/iss-16-choiceform-structure.md`.

Questions:
1. Is the agent team OK with this approach?
2. Who owns the agent side, and when?

### ISS-18: a refresh during a running deck, Medium

With the database, finished chats survive a refresh. A deck **in progress** survives only while the UI server process lives: it is saved when the reply finishes, and resuming reads the server's in-memory stream cache. A restart or redeploy mid-deck loses the running reply. The agent may still finish and save sections in the report session.

Options, cheapest first:

| Option | Who | Notes |
|---|---|---|
| 1. Accept it | Nobody | Restarts mid-deck are rare, and Retry exists. The agent counts the sections already saved (prompt rule 5.1.4), so Retry may continue the deck. It can't if the report session was created inside the lost reply, because its `session_id` is lost too |
| 2. Save the unfinished reply every few seconds | UI | After a restart the user sees what was generated, including the `session_id`, so Retry can continue |
| 3. The agent exposes the deck's progress, e.g. `GET /report/<session_id>/status` | Both | The UI shows "3 of 3 sections saved" and offers to continue |
| 4. Keep the stream outside server memory (e.g. Redis) | UI + platform | Survives restarts and supports several instances. Heavy for a rare event |

Our plan: start with option 1 and test it (restart the UI server mid-deck, click Retry, see whether the deck continues). If it starts over, option 2 is the smallest fix on our side.

Questions:
1. Is losing a running deck on a restart acceptable?
2. If not, can the agent expose the session's progress (option 3)?
3. What does the agent do when our connection is cut mid-deck: stop, or finish some steps anyway?
