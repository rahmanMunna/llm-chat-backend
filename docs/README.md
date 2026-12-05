# Learning notes: integrating an LLM into a backend

These notes explain **how this project works and why**, from the big picture down to
each parameter. They are written so that someone who has never integrated an LLM
(or me, two years from now) can read them in order and understand everything.

> **Interactive version:** open [`simulation/index.html`](simulation/index.html) in a browser
> (double-click the file). It walks through one chat request step by step and shows
> what changes in the browser, the HTTP request, the server, the prompt, the LLM call
> and the database at every step.

## Read in this order

| # | File | What you learn |
|---|---|---|
| 1 | [01-big-picture.md](01-big-picture.md) | What we built, the architecture, the main ideas in one page |
| 2 | [02-llm-api-basics.md](02-llm-api-basics.md) | What an LLM API really is: one HTTP POST. Every request/response field explained |
| 3 | [03-llm-adapter.md](03-llm-adapter.md) | How the backend calls the LLM: interface, DI token, timeout, fallback, error handling |
| 4 | [04-prompt-building.md](04-prompt-building.md) | What we send: system prompt, memory facts, history, the new message, and why in that order |
| 5 | [05-request-lifecycle.md](05-request-lifecycle.md) | **The 360° flow:** browser → guard → service → LLM → database → response, with every file and function |
| 6 | [06-database.md](06-database.md) | PostgreSQL in Docker, the four tables, sample rows, indexes, transactions |
| 7 | [07-users-and-identity.md](07-users-and-identity.md) | How a user is identified today, ownership checks, and what login will change |
| 8 | [08-memory.md](08-memory.md) | Cross-chat memory: fact extraction with a second LLM call, injection, limits |
| 9 | [09-frontend.md](09-frontend.md) | The chat page: modules, state, safe rendering (XSS), sidebar, memory panel |
| 10 | [10-api-reference.md](10-api-reference.md) | Every endpoint with request/response examples and status codes |
| 11 | [11-configuration.md](11-configuration.md) | **Every setting and constant:** what it is, why it exists, what changing it does |
| 12 | [12-troubleshooting.md](12-troubleshooting.md) | Real errors we hit while building this, and how each was fixed |
| 13 | [13-roadmap.md](13-roadmap.md) | What is done and what comes next |

## The project in one diagram

```
 Browser (frontend/)                    NestJS backend (backend/src/)                     Outside
┌──────────────────┐   POST /api/chat   ┌───────────────────────────────────────┐
│ chat page        │ ─────────────────▶ │ UserIdGuard     who is calling?       │
│ sidebar          │   X-User-Id        │ ChatController  HTTP only             │
│ memory panel     │                    │ ChatService     builds the prompt     │ ──▶ OpenRouter
│ localStorage:    │ ◀───────────────── │ LlmProvider     calls the LLM         │     (the LLM)
│  user_id         │   JSON reply       │ ConversationStore / MemoryService     │
│  conversation_id │                    └───────────────────┬───────────────────┘
└──────────────────┘                                        │ TypeORM
                                                            ▼
                                                  PostgreSQL (Docker)
                                                  users · conversations · messages · memories
```

## How to run the project

```powershell
# 1. database
cd F:\Dev\llm-chat-backend
docker compose up -d

# 2. backend (serves the frontend too)
cd backend
npm install
npm run start:dev
```

- Chat page: http://localhost:3000
- API docs (Scalar): http://localhost:3000/api/docs
- Raw OpenAPI spec: http://localhost:3000/api/openapi.json

`backend/.env` must contain at least `LLM_API_KEY`, `LLM_MODELS` and `DATABASE_URL`
(see [11-configuration.md](11-configuration.md)).

## Keeping these notes up to date

When a new feature is added (login, streaming, RAG, ...):
1. add or update the matching file here,
2. add its rows to [11-configuration.md](11-configuration.md) and [10-api-reference.md](10-api-reference.md),
3. add a new scenario or step to the simulation if the request flow changed,
4. move the item in [13-roadmap.md](13-roadmap.md) from "next" to "done".
