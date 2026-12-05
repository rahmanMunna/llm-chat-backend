# 1. The big picture

## What we are building

A ChatGPT-style web app:

- a **chat page** where you type a message and get an answer from an LLM,
- a **sidebar** with your previous chats (open, rename, delete),
- **memory**: facts about you ("Name is Munna") learned in one chat and known in every new chat,
- everything **saved in PostgreSQL**, so nothing is lost when the server restarts.

The LLM itself is **not ours**. We rent it through **OpenRouter**, a service that gives
one API key and one HTTP endpoint for many models (including free ones).

## The one idea everything is built on

> **An LLM API is a stateless HTTP endpoint. You POST the whole conversation as JSON,
> you get one answer back as JSON. The model remembers nothing between calls.**

Everything else in this project exists because of that sentence:

| Because the LLM... | ...our backend has to |
|---|---|
| needs an API key | keep the key secret on the server, never in the browser |
| remembers nothing | store every message and re-send the recent ones each time |
| knows nothing about the user | store facts about the user and add them to every prompt |
| is slow (1–10 s) and sometimes fails | use timeouts, try other models, and never save half a turn |
| returns untrusted text | validate it, parse it carefully, and never render it as HTML |

## Why the browser never calls the LLM directly

The browser *could* POST to OpenRouter. We don't, because:

1. **The API key would be public.** Anything in the browser can be read in DevTools.
2. **No control.** No login, no per-user limits, no validation, no logging.
3. **Lock-in.** Changing provider would mean changing the frontend.
4. **No memory.** The browser can't safely hold every user's history and facts.

So the backend sits in the middle as a **proxy + orchestrator**.

## The architecture

```
┌────────────── Browser ──────────────┐
│ frontend/index.html + js/*.js        │
│ stores only: user_id, conversation_id│
└──────────────┬──────────────────────┘
               │ HTTP + JSON  (same origin: http://localhost:3000)
┌──────────────▼────────────── NestJS backend ─────────────────────────────┐
│                                                                           │
│  main.ts            global /api prefix, ValidationPipe, API docs          │
│                                                                           │
│  users/             UserIdGuard → "who is calling?"  @CurrentUserId()     │
│                                                                           │
│  chat/              ChatController      POST /api/chat                    │
│                     ChatService         orchestrates one chat turn        │
│                     ConversationsController/Service  list/open/rename/del │
│                     ConversationStore   all SQL for conversations+messages│
│                                                                           │
│  memory/            MemoryService       learn facts, add them to prompts  │
│                     MemoryController    list/forget facts                 │
│                                                                           │
│  llm/               LlmProvider (interface) + LLM_PROVIDER (DI token)     │
│                     OpenAiCompatibleProvider  the ONLY code that calls    │
│                                               the LLM over HTTP           │
│                                                                           │
│  database/          TypeORM connection to PostgreSQL                      │
└───────────┬──────────────────────────────────────────────┬────────────────┘
            │ SQL                                          │ HTTPS + API key
┌───────────▼──────────┐                      ┌────────────▼─────────────┐
│ PostgreSQL (Docker)  │                      │ OpenRouter                │
│ users, conversations │                      │ POST /chat/completions    │
│ messages, memories   │                      │ many models, some free    │
└──────────────────────┘                      └───────────────────────────┘
```

## One chat turn in ten lines

1. Browser sends `POST /api/chat` with the message (and the chat id, if it's not the first message).
2. `UserIdGuard` reads the `X-User-Id` header → knows **who**.
3. `ChatService` finds or creates the **conversation**.
4. It loads the **last 20 messages** of this chat and **all facts** about this user.
5. It builds the prompt: **system prompt + facts → history → new message**.
6. `OpenAiCompatibleProvider` POSTs it to OpenRouter with the **API key** in a header.
7. The answer comes back (text, model name, token counts).
8. The question **and** the answer are saved **together** in one database transaction.
9. The reply goes back to the browser.
10. In the background, a **second LLM call** looks for new facts about the user and saves them.

The full detailed version, with every file and function: [05-request-lifecycle.md](05-request-lifecycle.md).

## Technology used

| Part | Technology | Version used |
|---|---|---|
| Backend framework | NestJS (ES modules) | 12 |
| Language | TypeScript | 6 |
| Database | PostgreSQL + pgvector image, in Docker | 18 |
| ORM | TypeORM + `@nestjs/typeorm` | 1.x / 12 |
| Validation | class-validator + class-transformer | 0.15 |
| API docs | `@nestjs/swagger` (OpenAPI) + Scalar UI | 12 / 1.2 |
| LLM provider | OpenRouter (OpenAI-compatible API) | — |
| HTTP client | Node's built-in `fetch` | Node 24 |
| Frontend | Plain HTML + CSS + JavaScript modules (no framework) | — |

## Design patterns that keep coming back

Learn these once; they appear in every feature.

| Pattern | Where | Why |
|---|---|---|
| **Interface + DI token** | `LlmProvider` + `LLM_PROVIDER` | Swap OpenRouter for another provider, a mock, or our own model by changing one line |
| **Adapter** | `OpenAiCompatibleProvider` | Only one class knows the provider's request/response format |
| **Thin controller, logic in services** | `*.controller.ts` vs `*.service.ts` | HTTP concerns separate from business rules |
| **Validate at the door** | DTOs + `ValidationPipe`, `ParseUUIDPipe`, guard | After the controller, data can be trusted |
| **Ownership in every query** | `WHERE user_id = ...` in the store and memory service | A user can never touch another user's data |
| **All-or-nothing writes** | `ConversationStore.saveTurn` transaction | Never a question saved without its answer |
| **Treat model output as untrusted** | `parseFacts`, `textContent`, safe markdown renderer | Models return broken JSON, HTML, or worse |
