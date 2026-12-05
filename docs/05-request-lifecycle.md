# 5. The 360° request lifecycle

**One chat message, from the key press to the database and back, with every file and function.**

> Prefer to watch it? Open [`simulation/index.html`](simulation/index.html): the same
> steps, with the browser, request, server, prompt, LLM and database shown changing.

## Overview

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant B as Browser (frontend/js)
    participant G as UserIdGuard
    participant C as ChatController
    participant S as ChatService
    participant DB as PostgreSQL
    participant M as MemoryService
    participant L as OpenRouter (LLM)

    U->>B: types message, presses Enter
    B->>C: POST /api/chat (X-User-Id, {message, conversation_id?})
    Note over B,C: ValidationPipe checks the body (ChatRequestDto)
    G->>DB: INSERT user ... ON CONFLICT DO NOTHING
    C->>S: chat(userId, message, conversationId?)
    S->>DB: find conversation (owned) or INSERT a new one
    par load context
        S->>DB: last 20 messages of this chat
        S->>DB: facts about this user
    end
    S->>L: POST /chat/completions (Bearer key, messages)
    L-->>S: { choices[0].message.content, model, usage }
    S->>DB: TRANSACTION: INSERT user msg + assistant msg, bump updated_at
    S-->>B: 200 { conversation_id, reply, model, usage, latency_ms }
    B->>U: shows the reply
    S-)M: learnInBackground(...)  (not awaited)
    M->>L: extraction call → {"facts": [...]}
    M->>DB: INSERT new facts into memories
```

(The diagram renders on GitHub and in VS Code with a Mermaid extension. The tables below
contain the same information as plain text.)

## Part A: in the browser

| # | What happens | File | Function |
|---|---|---|---|
| A1 | User presses Enter. The form's submit handler runs | `frontend/js/main.js` | `form` submit listener → `handleSend(text)` |
| A2 | Text is trimmed and the box cleared | `frontend/js/ui.js` | `takeInput()` |
| A3 | The user's bubble is drawn, the button is disabled, "typing" dots appear | `ui.js` | `addUserMessage()`, `setBusy(true)`, `showTyping()` |
| A4 | Get the browser's user id (created once with `crypto.randomUUID()`) | `frontend/js/user.js` | `getUserId()` |
| A5 | Get the open chat id from `localStorage` (none for a new chat) | `frontend/js/session.js` | `getConversationId()` |
| A6 | Build and send the request | `frontend/js/api.js` | `sendMessage()` → `request()` |

The request on the wire:

```http
POST /api/chat
X-User-Id: 3f1c2b9e-8a4d-4c2e-9b1a-7d6e5f4a3b2c
Content-Type: application/json

{ "message": "What is my name?", "conversation_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7" }
```

First message of a new chat: `conversation_id` is **left out entirely**.

## Part B: entering the backend

| # | What happens | File | Function / thing |
|---|---|---|---|
| B1 | Route matched: global prefix `api` + `@Controller('chat')` + `@Post()` | `backend/src/main.ts`, `chat/chat.controller.ts` | `setGlobalPrefix('api')`, `ChatController.chat` |
| B2 | **Guard** runs before the method: header present and a valid UUID? Otherwise **401** | `users/user-id.guard.ts` | `UserIdGuard.canActivate()` |
| B3 | Create the user row on first visit (idempotent) | `users/users.service.ts` | `ensureExists()` → `INSERT ... ON CONFLICT DO NOTHING` |
| B4 | Store the id on the request | `user-id.guard.ts` | `request.userId = userId` |
| B5 | **ValidationPipe**: JSON → `ChatRequestDto`, trim, check rules, reject unknown fields. Otherwise **400** | `main.ts` (global pipe), `chat/dto/chat-request.dto.ts` | `ValidationPipe`, `@IsNotEmpty`, `@MaxLength(4000)`, `@IsUUID` |
| B6 | Controller reads the user id and calls the service | `chat.controller.ts` | `@CurrentUserId()` (`users/current-user-id.decorator.ts`) → `chatService.chat(userId, dto.message, dto.conversation_id)` |

## Part C: the service builds the turn (`chat/chat.service.ts`, `ChatService.chat`)

| # | Step in code | What happens | Calls |
|---|---|---|---|
| C1 | `// 1.` with `conversation_id` | Check it exists **and** belongs to this user. Otherwise **404** | `ConversationsService.assertOwned()` → `ConversationStore.exists()` |
| C1' | `// 1.` without `conversation_id` | Create a conversation; title = first message cut to 60 chars | `makeTitle()`, `ConversationStore.create()` → `INSERT INTO conversations` |
| C2 | `// 2.` | Load in parallel: last 20 messages of this chat + all facts of this user | `Promise.all([ store.recentMessages(), memory.factsFor() ])` |
| C3 | `// 3.` | Build `messages`: system (+facts) → history → new message | `MemoryService.buildSystemPrompt()` |
| C4 | `// 4.` | Call the LLM through the interface | `this.llm.chat(messages)` |

## Part D: the LLM call (`llm/openai-compatible.provider.ts`, `chat`)

| # | What happens |
|---|---|
| D1 | For each model in `LLM_MODELS`: `fetch` POST `{LLM_BASE_URL}/chat/completions` with `Authorization: Bearer <LLM_API_KEY>`, body `{ model, messages, temperature: 0.7, max_tokens: 2048 }`, timeout `LLM_TIMEOUT_MS` |
| D2 | 401/403 → throw `LlmError` at once. 429/5xx/timeout/400/404/empty answer → warn and try the next model |
| D3 | Success → translate to `LlmResult { text, model, usage: {3 token fields}, latencyMs }` |
| D4 | All failed → throw `LlmError('All models failed: ...')` |

## Part E: saving and replying

| # | Step in code | What happens | Calls |
|---|---|---|---|
| E1 | `// 4.` catch | `LlmError` → log the detail, throw **502** with a generic message. **Nothing is saved** | `BadGatewayException` |
| E2 | `// 5.` | **One transaction**: INSERT user message, INSERT assistant message (with model, tokens, latency), UPDATE `conversations.updated_at` | `ConversationStore.saveTurn()` → `dataSource.transaction()` |
| E3 | `// 5b.` | Start memory learning **without waiting** | `MemoryService.learnInBackground()` |
| E4 | `// 6.` | Return the public response; Nest turns it into JSON | — |

The response:

```json
{
  "conversation_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "reply": "Your name is Munna.",
  "model": "particle-ai/particle-1:free",
  "usage": { "prompt_tokens": 122, "completion_tokens": 29, "total_tokens": 151 },
  "latency_ms": 6800
}
```

## Part F: back in the browser (`frontend/js/main.js`, `handleSend`)

| # | What happens | Function |
|---|---|---|
| F1 | Remove the typing dots | `typing.remove()` |
| F2 | If the user switched chats while waiting, stop (don't draw into the wrong chat) | `myView !== view` check |
| F3 | Save the chat id (a new chat gets its id now) | `saveConversationId(data.conversation_id)` |
| F4 | Draw the reply with safe markdown + the receipt line (model, seconds, tokens) | `addAssistantMessage()` → `renderMarkdown()` |
| F5 | Update the "Context sent" meter with `prompt_tokens` | `updateMeter()` |
| F6 | Refresh the sidebar (new chat appears / used chat moves to top) | `refreshSidebar()` → `GET /api/conversations` |
| F7 | 4 seconds later, refresh the Memory panel (facts are learned in the background) | `refreshMemoriesSoon()` → `GET /api/memories` |
| F8 | Re-enable the input | `setBusy(false)` |

## Part G: background memory learning (`memory/memory.service.ts`)

| # | What happens | Function |
|---|---|---|
| G1 | Skip unless the message has first-person words (I, my, me, আমি, আমার...) | `mightContainFacts()` |
| G2 | Load known facts; stop if the user already has 50 | `factsFor()` |
| G3 | Second LLM call: extraction prompt + known facts + the user's message, `temperature 0` | `learn()` → `this.llm.chat(...)` |
| G4 | Find the `{...}` in the answer, parse JSON, keep valid strings | `parseFacts()` |
| G5 | Drop duplicates (case-insensitive), max 5 new | `learn()` |
| G6 | INSERT into `memories` with `source_conversation_id` | `this.memories.insert()` |
| G7 | Any error → one warning log line; the chat is never affected | `.catch()` in `learnInBackground()` |

## What the database looks like after one first message

```
users          +1 row (first visit only)        id = browser's UUID
conversations  +1 row                           title = "Hi, my name is Munna and I am learning…"
messages       +2 rows                          user + assistant (model, tokens, latency)
memories       +N rows (background, a moment later)   "Name is Munna", "Is learning NestJS"
```

## Failure paths

| Where | Cause | Status | Saved? |
|---|---|---|---|
| Guard | No/invalid `X-User-Id` | 401 | Nothing |
| ValidationPipe | Empty message, > 4000 chars, bad UUID, unknown field | 400 | Nothing |
| `assertOwned` | Chat doesn't exist or isn't yours | 404 | Nothing |
| Provider | Every model failed / wrong key | 502 | A new chat's empty conversation row may remain; **no messages** |
| Transaction | DB error while saving | 500 | **Nothing** (rolled back) |
| Memory learning | Extraction failed or bad JSON | — (reply already sent) | No facts; warning in log |

## Other requests use the same entry path

`GET /api/conversations`, `GET /api/conversations/:id/messages`, `PATCH`, `DELETE`, and
`/api/memories` all go through B1–B6 (route → guard → validation → controller with
`@CurrentUserId()`), then a service method that filters by `user_id`. See
[10-api-reference.md](10-api-reference.md).
