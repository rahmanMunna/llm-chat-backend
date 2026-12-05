# 13. Roadmap

## Done

| Area | What |
|---|---|
| LLM integration | OpenRouter via an adapter (`LlmProvider` + `LLM_PROVIDER`), timeout, model fallback, clean `LlmResult` |
| API | `/api/chat`, conversations (list/open/rename/delete), memories (list/forget), validation, Scalar docs |
| Storage | PostgreSQL 18 (pgvector image) in Docker, TypeORM, transactions; chats survive restarts |
| Users | Anonymous per-browser id, `UserIdGuard`, `@CurrentUserId()`, ownership in every query |
| Memory | Background fact extraction (2nd LLM call), injected into every chat, visible and deletable |
| Frontend | Chat page, safe markdown, sidebar, memory panel, dark mode, mobile layout |
| Notes | This folder + the interactive simulation |

## Next: login (real user verification)

| Step | What |
|---|---|
| A | `users`: `email`, `password_hash`, `name`; `refresh_tokens` table; `JWT_SECRET` |
| B | Argon2id password hashing + register / login |
| C | Access token (JWT) + refresh token (HttpOnly cookie), refresh / logout |
| D | `JwtAuthGuard` replaces `UserIdGuard`; `/auth/me`; Bearer auth in Scalar |
| E | Frontend: sign in / create account, auto-refresh on 401, sign out |

## Then

| Priority | What | Why |
|---|---|---|
| High | **Streaming** (Server-Sent Events) | Words appear while the model writes |
| High | **Migrations** instead of `synchronize` | Safe schema changes once data matters |
| Medium | **Redis**: cache active history + facts, rate-limit login | Fewer DB reads; stop password guessing |
| Medium | Email verification, password reset, Google sign-in | Real account features |

## Small improvements noted

- Return model/tokens/latency in the history endpoint (receipt line for reopened chats).
- Memory updates ("moved to Rajshahi" replaces "lives in Dhaka").
- LLM-written chat titles.
- Clean up empty conversations left when a first LLM call fails.
- Delete the unused `frontend/css/style.css`.

## Course lessons still ahead

| Lesson | Topic | How it connects |
|---|---|---|
| 3 | Prompt engineering + **tool calling** | The LLM calls backend functions |
| 4 | **RAG** | pgvector (already in the Postgres image); relevant-only memory |
| 5 | **Fine-tuning** (QLoRA) | Plug the model in through `LLM_PROVIDER` |
| 6 | Make it **your own** product | Persona, branding, model aliasing, self-hosting |

## Production readiness (when deploying)

Tests (services with `MockLlmProvider`, e2e), Docker for the app, Helmet + CORS, secrets
management, request logging and LLM cost/latency dashboards (data already in `messages`), deployment.
