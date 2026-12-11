# ISS-16: how the ChoiceForm gets to the screen, today and proposed

## The four parties

| Who | What it is |
|---|---|
| **Model** | The LLM inside the agent. It writes the answer text and decides which tools to call |
| **Agent** | The Python app (`agent_server/`, port 8000). Runs the model and the tools, and streams the result |
| **Our server** | The Express app in this repo (port 3000). Passes the stream from the agent to the browser |
| **Browser** | The React UI in this repo. Draws the chat and the ChoiceForm |

The ChoiceForm is the box of radio buttons, for example:

```
What next?   (o) Preview report   ( ) Get report link   ( ) Modify something
[ Go ]
```

The form is described by a small JSON object, the **spec**:

```json
{
  "groups": [
    {
      "id": "next",
      "label": "What next?",
      "options": ["Preview report", "Get report link", "Modify something"],
      "default": "Preview report"
    }
  ],
  "submit": "Go"
}
```

The spec is the same today and in the proposal. **Only the way it travels changes.**

---

## Today: the spec is hidden inside the answer text

```mermaid
sequenceDiagram
    participant M as Model
    participant A as Agent
    participant S as Our server
    participant B as Browser
    M->>A: answer TEXT, ending with a line [[choices: {spec}]]
    A->>S: the same text, in small pieces
    S->>B: the same text, in small pieces
    B->>B: search the text for "[[choices:", cut it out, parse the JSON
    B->>B: draw the form (or nothing, if the JSON is broken)
```

### Step by step

**1. The model writes it as text.** The agent's prompt (`system_prompt.py:104` and `:419`) tells the model to type this line at the end of its answer:

```
Progress: 3 of 3 sections saved (100% done).
[[choices: {"groups":[{"id":"next","label":"What next?","options":["Preview report","Get report link","Modify something"],"default":"Preview report"}],"submit":"Go"}]]
```

**2. The agent sends it as text.** To the agent, this line is just more answer text. It streams it in pieces:

```json
{"type": "response.output_text.delta", "delta": "Progress: 3 of 3 sections saved (100% done).\n[[choi"}
{"type": "response.output_text.delta", "delta": "ces: {\"groups\":[{\"id\":\"next\",\"label\":\"What n"}
{"type": "response.output_text.delta", "delta": "ext?\",\"options\":[\"Preview report\", ..."}
```

**3. Our server passes it on as text,** unchanged.

**4. The browser digs it out.** `extractChoices()` in `choice-form.tsx` searches the text for `[[choices:`, cuts that line out, parses the JSON and checks it. If anything is wrong, **no form appears**.

### Why this is fragile

- The **model types the JSON by hand**. One missing quote or bracket, and there's no form.
- **Nobody checks it before the browser.** The agent doesn't know whether the JSON is valid.
- While the answer streams, **half of the line** arrives first, so the browser has to hide it.
- A `]]` inside the JSON ends the line too early (ISS-22).

---

## Proposed: the spec travels as a tool call

The model already calls tools (`save_section`, `get_full_report_link`, …), and the browser already shows them as tool cards. The proposal adds one more tool, `show_choices`. **Calling it means "show this form".**

```mermaid
sequenceDiagram
    participant M as Model
    participant A as Agent
    participant S as Our server
    participant B as Browser
    M->>A: call tool show_choices(spec)
    A->>A: check spec against the schema (Pydantic)
    A->>S: a tool call item: name "show_choices", arguments = spec
    S->>B: a tool part: toolName "show_choices", input = spec
    B->>B: draw the form straight from input.spec
```

### Step by step

**1. The model calls a tool instead of writing text.** The agent team adds this tool:

```python
class ChoiceGroup(BaseModel):
    id: str
    label: str
    options: list[str] = Field(min_length=1)
    default: str | None = None
    textWhen: str | None = None
    textPlaceholder: str | None = None

class ChoiceSpec(BaseModel):
    groups: list[ChoiceGroup] = Field(min_length=1)
    submit: str = "Start"

@function_tool
def show_choices(spec: ChoiceSpec) -> str:
    """Show the user a choices form. End your turn after calling this."""
    return "shown"
```

The prompt changes from "print `[[choices: ...]]`" to "call `show_choices`".

**2. The agent checks it and sends it as a tool call.** The SDK validates the spec against `ChoiceSpec` first, and a broken spec never leaves the agent. Then it sends the same kind of items it already sends for every tool:

```json
{"type": "response.output_item.done", "item": {
  "type": "function_call",
  "call_id": "call_abc",
  "name": "show_choices",
  "arguments": "{\"spec\": {\"groups\": [{\"id\": \"next\", \"label\": \"What next?\", \"options\": [\"Preview report\", \"Get report link\", \"Modify something\"], \"default\": \"Preview report\"}], \"submit\": \"Go\"}}"
}}
{"type": "response.output_item.done", "item": {
  "type": "function_call_output",
  "call_id": "call_abc",
  "output": "shown"
}}
```

**3. Our server turns it into a tool part.** The Databricks provider we already use does this for every agent tool call:

```json
{
  "type": "dynamic-tool",
  "toolName": "show_choices",
  "toolCallId": "call_abc",
  "state": "output-available",
  "input": { "spec": { "groups": [ "..." ], "submit": "Go" } },
  "output": "shown"
}
```

**4. The browser draws the form directly.** If `toolName` is `"show_choices"`, it draws `<ChoiceForm spec={input.spec} />` instead of a tool card. There's no text to search and no JSON to parse.

---

## The user's answer doesn't change

In both cases, clicking **Go** sends a normal chat message from the user, one line per group:

```
What next? Modify something (insight 2 in Section 1)
```

The agent reads it exactly as it does today.

---

## Side by side

| | Today | Proposed |
|---|---|---|
| Who creates the spec | The model, **typed as text** | The model, **as tool arguments** |
| Checked by | The browser only | The agent (schema), then the browser |
| How it travels | Inside the answer text | As its own tool call |
| Browser work | Search the text, cut, parse, check | Read `input.spec` |
| Broken spec | No form appears | Rejected in the agent; the model can retry |
| Half a line while streaming | Yes, must be hidden | No |
| `]]` inside the JSON (ISS-22) | Breaks the parser | Not possible |

## Who changes what

| Step | Who | Change |
|---|---|---|
| 1 | Frontend (us) | Draw the form from a `show_choices` tool part **and** keep reading the old `[[choices:` text. Safe to ship before the agent changes |
| 2 | Agent team | Add the `show_choices` tool, end the turn after it, and change prompt lines 104 and 419 to call it |
| 3 | Frontend (us) | After the agent is deployed, delete the text parser (also closes ISS-22) |

## Not yet confirmed

### 1. The UI side is tested with a fake agent; the real agent is not

**Tested (UI side):** our tests now include a fake agent that sends exactly the data from step 2 of the proposal: a short text, a `function_call` item named `show_choices` with the spec as its arguments, and the tool result (`mockShowChoicesStream` in `tests/helpers.ts`). The e2e test "renders the form from a show_choices tool call (ISS-16)" in `tests/e2e/choice-form.test.ts` checks that:
- our server and the Databricks library pass it to the browser as a `show_choices` tool part, as described in step 3;
- the browser draws the ChoiceForm from it, and shows no tool card;
- picking an option and clicking **Start** sends the normal answer message ("Pick a demo P2+").

The old `[[choices:` text format still works alongside it (its tests pass too). So step 1 of "Who changes what" is done and tested, and can ship before the agent changes anything.

**Not tested yet (agent side):** the real agent has no `show_choices` tool, so nobody has watched one go through from the real agent. To confirm, the agent team adds the tool on their test branch and checks that the form appears.

### 2. The agent must stop and wait after `show_choices`

**Normally, calling a tool does not end the agent's turn.** The loop is:

```
model calls a tool → the tool runs → the result goes back to the model → the model keeps going
```

That is right for tools like `save_section`: the model saves a section, sees "saved" and carries on with the next step.

**For `show_choices`, carrying on is wrong.** Showing a form means "stop and wait for the user to choose". If the loop continues, the model gets "shown" back and keeps talking. It might:
- write extra text under the form ("Please pick an option above…"), which is harmless but messy;
- or, worse, **not wait**: guess an answer and continue the deck with options the user never picked.

**Today this problem does not exist.** The form line is the last thing the model writes, and an answer that ends in text with no tool call ends the turn. The agent stops and waits for the user.

**The fix is one setting.** The OpenAI Agents SDK, which the agent is built on, can end the turn as soon as a named tool is called:

```python
agent = Agent(
    ...,
    tools=[..., show_choices],
    tool_use_behavior=StopAtTools(stop_at_tool_names=["show_choices"]),
)
```

Then `show_choices` behaves like today's last line: the form appears, and the agent waits until the user answers.

**Why the agent team must confirm it:** they own that code. The agent is a long, custom setup (`agent.py`), so they need to check that this setting fits how they run the model.
