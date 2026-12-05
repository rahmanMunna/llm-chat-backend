# 11. Configuration: every setting, why it exists, and what changing it does

## Environment variables (`backend/.env`)

`.env` is read **once at startup** by `ConfigModule.forRoot({ isGlobal: true })`
(`app.module.ts`). After editing it, **restart** the backend (`start:dev` does not watch it).
`.env` is in `.gitignore`; `.env.example` (fake values) is committed instead.

| Variable | Example | Used in | What it is | Impact of changing it |
|---|---|---|---|---|
| `PORT` | `3000` | `main.ts` | HTTP port | Page and API move to the new port |
| `LLM_BASE_URL` | `https://openrouter.ai/api/v1` | `OpenAiCompatibleProvider` constructor | Provider address | Switch provider with no code change (Groq: `https://api.groq.com/openai/v1`, Ollama: `http://localhost:11434/v1`) |
| `LLM_API_KEY` | `sk-or-v1-...` | `headers()` | Secret account key | Wrong → every chat 502 (log says 401). Missing → warning at startup. **Never commit, never log in full** |
| `LLM_MODELS` | `openrouter/free,<id>:free` | `chat()` loop | Ordered list: first = primary, rest = fallbacks | First model answers most requests. Add more entries for resilience against rate limits. A wrong id is skipped with a 400 warning |
| `LLM_TIMEOUT_MS` | `60000` | `AbortSignal.timeout()` | Max wait per model | Lower → fail over faster but may cut off slow good answers. Higher → users wait longer on a stuck model |
| `SYSTEM_PROMPT` | `You are a helpful assistant...` | `ChatService` constructor | The assistant's rules and personality | Changes the behaviour of **every** chat immediately (it is never stored per chat) |
| `DATABASE_URL` | `postgres://llmchat:llmchat_dev_password@localhost:5433/llmchat` | `database.module.ts` | Where Postgres is | Missing → the app refuses to start. Port/password must match `docker-compose.yml` |
| `NODE_ENV` | (unset) / `production` | `database.module.ts`, `main.ts` | Environment | `production` turns **off** `synchronize` and the API docs |

## Constants in code

| Constant | Value | File | Why | Raise it → | Lower it → |
|---|---|---|---|---|---|
| default `temperature` | 0.7 | `openai-compatible.provider.ts` | Natural chat | More varied/creative | More predictable |
| default `max_tokens` | 2048 | same | Room for reasoning models | Longer answers possible, higher worst-case cost | Risk of cut-off or **empty** answers |
| `MAX_HISTORY_MESSAGES` | 20 | `chat/chat.service.ts` | Limits tokens per request; even = whole pairs | Remembers more of long chats, costs more | Cheaper, forgets earlier parts |
| `TITLE_MAX_LENGTH` | 60 | `chat/chat.service.ts` | Sidebar titles from the first message | Longer titles | Shorter titles |
| `SIDEBAR_LIMIT` | 50 | `chat/conversations.service.ts` | Max chats listed | Longer list, bigger response | Older chats hidden |
| `MAX_MEMORIES_PER_USER` | 50 | `memory/memory.service.ts` | Facts are in every prompt | More memory, more tokens per message | Cheaper, remembers less |
| `MAX_NEW_FACTS_PER_MESSAGE` | 5 | same | Prevent flooding | — | — |
| `MAX_FACT_LENGTH` | 200 | same | Facts should be short | — | — |
| extraction `temperature` / `maxTokens` | 0 / 1024 | `MemoryService.learn()` | Consistent JSON; room to think | — | — |
| message `@MaxLength` | 4000 | `chat/dto/chat-request.dto.ts` | ~1000 tokens; cost control | Longer messages allowed | Shorter |
| title `@MaxLength` | 120 | `chat/dto/rename-conversation.dto.ts` | Must equal the DB column `varchar(120)` | Must change the column too | — |
| meter full scale | 8000 tokens | `frontend/js/ui.js` `METER_FULL_AT` | Visual only | — | — |
| memory refresh delay | 4000 ms | `frontend/js/memory.js` | Background extraction takes a few seconds | — | — |

## Global behaviour switches (`backend/src/main.ts`)

| Setting | Value | Effect |
|---|---|---|
| `setGlobalPrefix('api')` | `api` | All routes start with `/api` |
| `ValidationPipe.whitelist` | `true` | Strips fields not in the DTO |
| `ValidationPipe.forbidNonWhitelisted` | `true` | Rejects them with 400 instead (clearer for clients) |
| `ValidationPipe.transform` | `true` | Builds real DTO instances, runs `@Transform` (trim) |
| Docs | enabled unless `NODE_ENV=production` | `/api/docs`, `/api/openapi.json` |

## Docker (`docker-compose.yml`)

See [06-database.md](06-database.md) for every line. The values that must match `DATABASE_URL`:
user `llmchat`, password, database `llmchat`, host port `5433`.
