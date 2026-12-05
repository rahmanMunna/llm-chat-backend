# 7. Users and identity

## What we are doing

Knowing **which user** sent a request, so each user only sees their own chats and memory.

## Three words that are easy to mix up

| Word | Question | Status in this project |
|---|---|---|
| **Identification** | Who do you *claim* to be? | ✅ `X-User-Id` header |
| **Authentication** | *Prove* it | ❌ Not yet: no login, no password |
| **Authorization** | What may you touch? | ✅ Every query filters by `user_id` |

## How it works today (anonymous user per browser)

### 1. The browser creates the id: `frontend/js/user.js`, `getUserId()`

```js
let id = localStorage.getItem('user_id');
if (!id) {
  id = crypto.randomUUID();          // random, created in the browser
  localStorage.setItem('user_id', id);
}
```

- Created **once**, on first use, and kept forever in `localStorage`.
- **The server is never asked.** The user id is invented by the browser.
- `users.id` has a database default (`@PrimaryGeneratedColumn('uuid')`), but for users it
  is **never used**: the backend inserts the browser's id explicitly.

### 2. The browser sends it: `frontend/js/api.js`, `request()`

Every API call goes through `request()`, which adds:

```
X-User-Id: 3f1c2b9e-8a4d-4c2e-9b1a-7d6e5f4a3b2c
```

### 3. The backend checks it: `backend/src/users/user-id.guard.ts`, `UserIdGuard.canActivate()`

```
header missing or not a UUID      → 401 Unauthorized
INSERT INTO users (id) ... ON CONFLICT DO NOTHING   (UsersService.ensureExists)
request.userId = id
```

A **guard** runs **before** the controller method. If it throws, the method never runs.
It is applied with `@UseGuards(UserIdGuard)` on `ChatController`, `ConversationsController`
and `MemoryController`.

### 4. Controllers read it: `backend/src/users/current-user-id.decorator.ts`

```ts
chat(@CurrentUserId() userId: string, @Body() dto: ChatRequestDto) { ... }
```

`@CurrentUserId()` is a **custom parameter decorator**: like `@Body()`, but it returns
`request.userId`. Controllers never read headers themselves.

### 5. Ownership in every query

| File | Example |
|---|---|
| `chat/conversation.store.ts` | `existsBy({ id, userId })`, `find({ where: { userId } })`, `delete({ id, userId })`, `update({ id, userId }, ...)` |
| `memory/memory.service.ts` | `find({ where: { userId } })`, `delete({ id, userId })` |

Someone else's conversation id simply isn't found → **404** (not 403: a 403 would confirm
that the id exists).

## What this does NOT protect against

| Situation | Result |
|---|---|
| Someone copies your `user_id` from DevTools | They **become you** (the server trusts any valid UUID) |
| You clear browser data | New id → new, empty user. Old data still in the DB, unreachable |
| Another device | Different user, no shared chats |
| The id never expires | No logout, no way to revoke a leaked id |

**Today a "user" means "whoever holds this UUID."** Good enough to separate browsers and
build per-user features; not real security.

## What login will change (planned)

| Today | With login |
|---|---|
| Browser invents the id | Postgres creates it at **registration** |
| `X-User-Id: <uuid>` | `Authorization: Bearer <signed JWT>` |
| Guard checks "is it a UUID?" | Guard checks the **signature** (only the server knows `JWT_SECRET`) and the **expiry** |
| Anyone can claim any id | Must prove the password once, then hold a token that can't be forged |
| `UserIdGuard` | `JwtAuthGuard` |
| `@CurrentUserId()` | **Unchanged.** That's why it was built as a decorator |

Planned pieces:

- `users`: `email` (unique), `password_hash` (Argon2id), `name`
- `refresh_tokens` table (stored as hashes, so logout and revocation work)
- `POST /api/auth/register`, `/login`, `/refresh`, `/logout`, `GET /api/auth/me`
- Access token (JWT, 15 min, kept in a JS variable) + refresh token (7 days, HttpOnly cookie)

Key security rules for that step:

- **Hash** passwords (one-way), never encrypt or store them as text. Use a slow,
  memory-hard algorithm (Argon2id), never plain SHA-256.
- Same error for "no such email" and "wrong password" (don't reveal who has an account).
- Do the hash work even when the email doesn't exist (timing must not reveal it).
- Rate-limit login attempts.
- The JWT payload is readable by anyone: put only the user id in it, never secrets.
