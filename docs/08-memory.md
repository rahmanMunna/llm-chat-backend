# 8. Memory: how a new chat knows who you are

## What we are doing

You say "My name is Munna" in one chat. In a **brand-new** chat, the assistant knows it.

## The idea

The model still has no memory. **Our database remembers, and our backend tells the model.**

1. After each message, a **second LLM call** extracts lasting facts about the user as JSON.
2. Facts are saved in `memories`, linked to the **user** (not the chat).
3. Every prompt, in every chat, gets the user's facts added to the **system prompt**.

## How: `backend/src/memory/`

| File | Contents |
|---|---|
| `memory.entity.ts` | The `memories` table |
| `memory.service.ts` | `factsFor`, `buildSystemPrompt`, `learnInBackground`, `learn`, `list`, `remove`, `mightContainFacts`, `parseFacts` |
| `memory.controller.ts` | `GET /api/memories`, `DELETE /api/memories/:id` |
| `memory.module.ts` | Imports `LlmModule` (reuses `LLM_PROVIDER`), exports `MemoryService` |

## Reading facts (every chat turn)

Called by `ChatService.chat()` step 2–3:

- `factsFor(userId)` → up to **50** facts, oldest first.
- `buildSystemPrompt(base, facts)` → appends:

```
What you remember about this user from earlier conversations
(use it when relevant; do not list it unless asked):
- Name is Munna
- Is learning NestJS
```

## Learning facts (after the reply)

Called by `ChatService.chat()` step 5b: `memory.learnInBackground(userId, conversationId, message)`.

```
learnInBackground
  ├─ mightContainFacts(message)?   no → return (no LLM call)
  └─ learn(...)  NOT awaited, .catch → warning log
        1. known = factsFor(userId); already 50? stop
        2. LLM call: [system: EXTRACTION_PROMPT,
                      user: "KNOWN FACTS: ... USER MESSAGE: \"\"\"...\"\"\""]
           options: temperature 0, maxTokens 1024
        3. parseFacts(answer)          → string[]
        4. drop duplicates (ignore case), keep max 5
        5. INSERT INTO memories (user_id, content, source_conversation_id)
```

### Why each piece exists

| Piece | Why |
|---|---|
| **Background, not awaited** | The user gets the reply without waiting for a second LLM call |
| **`.catch()` on the promise** | An unhandled promise rejection can crash Node. Any failure here becomes a warning; the chat is never affected |
| **Runs after `saveTurn`** | Only learn from messages that were actually saved |
| **`mightContainFacts`** | Regex for first-person words: `i, i'm, my, me, mine, myself...` and Bengali `আমি, আমার, আমাকে`. Facts about the user almost always use them. Skips plain questions ("What is a 502?") and **saves free-tier quota** |
| **Only the user's message is analysed** | Facts about the user come from what the user says, not the model's reply |
| **`temperature: 0`** | Extraction should be consistent, not creative |
| **`maxTokens: 1024`** | Room for reasoning models to think before the JSON |
| **`"""` around the message** | Marks clearly where user text starts/ends; reduces (not eliminates) prompt injection |
| **Known facts sent to the model** | It can skip facts we have, even when worded differently |
| **Duplicates also removed in code** | Never rely on the model alone for rules that matter |

### The extraction prompt (`EXTRACTION_PROMPT`)

It is a **function spec written in English**: what to save (name, job, location,
projects, skills, tools, stable preferences), what **not** to save (questions, small talk,
temporary states, facts about others, **secrets and sensitive data**: passwords, keys,
card/ID numbers, health, religion, politics), the output format
`{"facts": ["..."]}`, and what to return when nothing is new (`{"facts": []}`).

This pattern, **an LLM used as a text → JSON function**, is useful far beyond memory.

### Parsing model output safely: `parseFacts(text)`

Real models often answer like this, even when told "JSON only":

```
Sure! Here is the JSON:
```json
{"facts": ["Name is Munna", "Is learning NestJS"]}
```
```

So `parseFacts`:
1. finds the first `{...}` block with a regex,
2. `JSON.parse` inside `try/catch`,
3. keeps only non-empty strings up to 200 characters, whitespace normalised.

Anything unexpected → `[]`. **Never a crash.**

## Limits and their impact

| Constant | Value | Why | Raising it | Lowering it |
|---|---|---|---|---|
| `MAX_MEMORIES_PER_USER` | 50 | Every fact goes into **every** prompt | Remembers more, costs more tokens per message | Cheaper, forgets more |
| `MAX_NEW_FACTS_PER_MESSAGE` | 5 | Stops one long message flooding memory | — | — |
| `MAX_FACT_LENGTH` | 200 chars | Facts must be short statements | — | — |

## Managing memory (the user stays in control)

| What | Where |
|---|---|
| See facts | Sidebar → **Memory** panel (`frontend/js/memory.js`) or `GET /api/memories` |
| Forget a fact | Panel: ✕ then **Forget**; or `DELETE /api/memories/:id` |
| Delete the chat a fact came from | The fact **stays** (`source_conversation_id` becomes NULL) |

A system that remembers people should be **transparent and correctable**. That is why
the panel exists.

## Known limits (future improvements)

| Limit | Example | Better approach |
|---|---|---|
| Add-only | "I moved to Rajshahi" adds a fact; "Lives in Dhaka" stays | Let the model return add / update / delete operations against fact ids |
| Model mistakes | A joke saved as a fact | The visible panel lets users correct it |
| All facts in every prompt | 50 facts = many tokens every message | Embeddings + pgvector: send only facts relevant to the current question (RAG) |
| Two LLM calls per message | Free quota runs out faster | First-person filter (done), a cheaper extraction model, or extract every few messages |
