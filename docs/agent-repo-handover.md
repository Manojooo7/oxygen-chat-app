# Handover: switching the agent repo to this frontend

**For:** the team that owns `dbx-disa-analytics-agentic-ai` (`apps/multi-agent-app/agent-openai-agents-sdk`).
**Status:** the change below was written and tested locally (full Oxygen deck generated end to end) but **not committed** to the agent repo. It's yours to apply.

## Why

Today `scripts/start_app.py` clones `databricks/app-templates` on every start and text-patches it with `scripts/patch_frontend.py`. Both steps can fail silently: no UI, a missing ChoiceForm, or every message crashing. The UI that ships has also never been code-reviewed.

This repo is that same template (`e2e-chatbot-app-next` @ `c09cc0b`, see `UPSTREAM.md`) with the Oxygen changes as normal, reviewed code, plus fixes for ISS-03/04/05. The agent repo only needs to fetch it.

## What to change in the agent repo

1. **`scripts/start_app.py`:** clone this repo at a pinned tag instead of cloning and patching the template (diff below).
2. **Delete `scripts/patch_frontend.py`** and **`frontend-oxygen/`.** Their contents now live here (`client/src/components/choice-form.tsx`, `message.tsx`, `messages.tsx`).
3. Nothing else references them. `app.yaml`, `API_PROXY` and `CHAT_APP_PORT` stay as they are.

Behaviour after the change:
- Clones `OXYGEN_FRONTEND_REPO` (default `https://github.com/Manojooo7/oxygen-chat-app.git`) at `OXYGEN_FRONTEND_REF` (default `v1.0.0`) with `git clone --depth 1 --branch <ref>`. Both can be overridden in `.env`.
- An existing `e2e-chatbot-app-next/` folder is used as-is, so a developer can drop a local checkout of this repo there.
- **A missing UI now fails the start (exit 1)** instead of silently running backend-only. `--no-ui` still runs the backend alone.

### Diff (`scripts/start_app.py`)

```diff
@@ imports
 import re
-import shutil
 import socket
@@ after FRONTEND_READY
+# Oxygen chat UI: our vendored copy of databricks/app-templates e2e-chatbot-app-next.
+# Pinned to a tag; override with OXYGEN_FRONTEND_REF / OXYGEN_FRONTEND_REPO in .env.
+FRONTEND_REPO = "https://github.com/Manojooo7/oxygen-chat-app.git"
+FRONTEND_REF = "v1.0.0"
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

## Before merging it

- **The tag must exist.** `v1.0.0` is created in this repo after the high-priority-fixes PR is merged into `main`. Until then, set `OXYGEN_FRONTEND_REF=main` (or a branch) in `.env` to try it.
- **Repo location / visibility:** this repo is currently **public on a personal GitHub account**, which is why Databricks Apps can clone it without credentials. If it moves into the `BWT3-EMU` org or goes private, update `OXYGEN_FRONTEND_REPO` and give the app a way to authenticate the clone.
- **Updating the UI later:** merge here → new tag (`v1.0.1`, …) → bump `FRONTEND_REF` in the agent repo. Each UI change is then a one-line, reviewable bump.
- **Latest UI release: `v1.2.0`.** Low-priority fixes: smoother rendering and scrolling, a placeholder until the ChoiceForm is usable, an early Stop that really stops the agent call, and separate radio groups per form. To use it, change `OXYGEN_FRONTEND_REF` (or `FRONTEND_REF`) from `v1.1.0` to `v1.2.0`. No other agent-side change is needed, and the contract below is unchanged. Details are in `docs/changes-from-template.md`.
- **Next UI release: `v1.3.0` (not tagged yet).** A main JS file a third smaller (ISS-13), `message.tsx` split into part renderers (ISS-17), and ChoiceForm labels that may contain `]]`. Nothing changes on the agent side. When it's tagged, change `OXYGEN_FRONTEND_REF` from `v1.2.0` to `v1.3.0`.

## How it was tested

- Logic check (scratch folder): clones at a given ref; reuses an existing folder; a missing tag fails cleanly; `run()` then exits 1.
- End to end on Windows with `OXYGEN_FRONTEND_REF=feature/high-priority-fixes`: `uv run start-app` → clone → `npm install` / `build` → full deck for MIDNIGHT MOTIVE (P18-49, P2+, Big Data, Composite, L7, 2025-01-01 to 2025-03-31). The ChoiceForm rendered and sent choices, Oxygen tool cards started collapsed, sections 1–3 completed, and the report link appeared.
- That Windows run also used some local-only fixes (`npm.cmd`, UTF-8 npm output, kaleido version) just to run the app on a Windows laptop. They are **not requested here** and nothing in this handover depends on them. Databricks Apps runs on Linux.

## Contract this repo keeps with the agent

| | |
|---|---|
| `API_PROXY` | Express sends model calls here (the agent's `http://localhost:8000/invocations`) |
| Port | Express listens on `CHAT_APP_PORT` (3000) in production |
| Routes | The agent proxies only `/`, `/favicon.ico`, `/ping`, `/assets/*`, `/api/*`, `/chat/*` to :3000 |
| Start | `npm install` → `npm run build` → `npm run start` (the build now also runs `tsc --noEmit`) |
| Text contract | The agent writes `[[choices:{json}]]`; the UI renders it as the ChoiceForm. Malformed specs are ignored (no form shown), including one that repeats a group id. Labels may contain `]]` (from v1.3.0) |
| Stop | The Stop button calls `POST /api/chat/:id/stop` (covered by the `/api/*` proxy rule), which aborts our request to `/invocations` (ISS-10) |

## Questions for the agent team

Three tracker items depend on the agent side. What we found in the agent repo, and what we need to know.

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
- The 300 s limit is **not set** in the agent code or in ours, so it is most likely the Databricks Apps proxy (please confirm).
- The agent's own limits are lower: model calls `timeout=240s` (`agent.py:998`), MCP session `240s` (`agent.py:4255`), SQL waits `50s` with retries (`agent.py:410`).
- A whole deck is **one** request that streams for several minutes.

Questions:
1. Where exactly is the 300 s limit (Databricks Apps proxy, load balancer, other), and is it a **total** request time or an **idle** time with no bytes sent?
2. If it is idle time: can the agent send keep-alive / progress events during long tools (e.g. every 15–30 s while a Nielsen query or chart render runs)? The UI can show progress text once such events exist (ISS-09 second half).
3. If it is total time: can it be raised for this app, or should a deck be split into several shorter requests (e.g. one per section)?
4. What are the slowest step and a full deck's total time in production today?
5. When the limit hits, what is left behind: a half-written report session, and can the user continue from it?

Already covered on our side: a cut connection shows **"Response interrupted." + Retry** (ISS-05), and running tool cards show elapsed time (ISS-09). Only the agent / platform side can make long decks finish.

### ISS-15: re-sending the whole conversation on every request

What we found:
- The agent keeps **no chat history of its own**: the `@stream` handler (`agent.py:4386`) runs `Runner.run_streamed` on the full `request.input` list we send.
- It **needs** that history: it reads the deck request, the `new_report_session` call and output (the deck's `session_id`), the confirmed section plan and the `save_section` calls to know which stage the deck is at.
- It already trims before the model sees it (`compress_messages`, `_shrink_old_outputs` at `agent.py:4077`), but the full history still travels over the network every time:

| Hop | Sent today |
|---|---|
| Browser → our server | With the database (the deployed app has Lakebase bound): only the new message. Ephemeral mode (no database, local dev only): the whole conversation |
| Our server → agent | Always the whole conversation (this is the part that matters in production) |

So we cannot simply cut history on our side: it would break stage detection and lose the report `session_id`.

Questions:
1. Could the agent keep conversation history server-side, keyed by the conversation id header we already send (`CONTEXT_HEADER_CONVERSATION_ID`, see our `server/src/routes/chat.ts`), so we send only the new message?
2. If not: may we shorten old tool outputs on our side using exactly your `_shrink_old_outputs` rule (same tools, older than the last user message, cut to 300 characters)? The agent would lose nothing it does not already drop. If yes, please tell us whenever that rule changes.
3. Has a long deck in production ever hit a request-size limit?
