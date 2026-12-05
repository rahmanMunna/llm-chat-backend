# 10. API reference

Base URL: `http://localhost:3000/api` · Interactive docs: `http://localhost:3000/api/docs` (Scalar)
· OpenAPI JSON: `/api/openapi.json`

**Every endpoint requires the header `X-User-Id: <uuid>`** (missing/invalid → 401).
In Scalar, enter a UUID once under **Authentication**; it is remembered.

## Summary

| Method | Path | Controller | Service method |
|---|---|---|---|
| POST | `/chat` | `ChatController.chat` | `ChatService.chat` |
| GET | `/conversations` | `ConversationsController.list` | `ConversationsService.list` |
| GET | `/conversations/:id/messages` | `ConversationsController.messages` | `ConversationsService.messages` |
| PATCH | `/conversations/:id` | `ConversationsController.rename` | `ConversationsService.rename` |
| DELETE | `/conversations/:id` | `ConversationsController.remove` | `ConversationsService.remove` |
| GET | `/memories` | `MemoryController.list` | `MemoryService.list` |
| DELETE | `/memories/:id` | `MemoryController.remove` | `MemoryService.remove` |

## POST `/chat`: send a message

Request body (`ChatRequestDto`):

| Field | Required | Rules | Notes |
|---|---|---|---|
| `message` | yes | string, trimmed, not empty, ≤ 4000 chars | — |
| `conversation_id` | no | UUID | **Leave out on the first message**; send the returned id afterwards |

Unknown fields → 400 (`forbidNonWhitelisted`).

Response 200:

```json
{
  "conversation_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "reply": "Your name is Munna.",
  "model": "particle-ai/particle-1:free",
  "usage": { "prompt_tokens": 122, "completion_tokens": 29, "total_tokens": 151 },
  "latency_ms": 6800
}
```

| Status | When |
|---|---|
| 200 | Replied (POST returns 200, not 201, via `@HttpCode(200)`: sending a message is an action) |
| 400 | Validation failed |
| 401 | Missing/invalid `X-User-Id` |
| 404 | `conversation_id` doesn't exist or isn't yours |
| 502 | The LLM provider failed (all models). Body: "The AI service is unavailable right now. Please try again." Details are only in the server log |

## GET `/conversations`: the sidebar

Most recently used first, max 50.

```json
[
  { "id": "7c9e...", "title": "My name is Munna and I am learning…",
    "created_at": "2026-12-05T12:02:11.502Z", "updated_at": "2026-12-05T12:04:37.918Z" }
]
```

## GET `/conversations/:id/messages`

Oldest first. Only `user` and `assistant` messages (the system prompt is never stored).

```json
[
  { "role": "user", "content": "My name is Munna and I am learning NestJS" },
  { "role": "assistant", "content": "Nice to meet you, Munna! ..." }
]
```

400 if `:id` is not a UUID (`ParseUUIDPipe`), 404 if not found / not yours.

## PATCH `/conversations/:id`: rename

Body (`RenameConversationDto`): `{ "title": "About me" }` (trimmed, 1–120 chars, same limit
as the `varchar(120)` column). Response: `{ "id": "...", "title": "About me" }`.

## DELETE `/conversations/:id`

Deletes the chat and its messages (DB cascade). Memory facts learned from it **stay**.
Response: `{ "deleted": true }`.

## GET `/memories`

```json
[ { "id": "5e6f...", "content": "Name is Munna", "created_at": "2026-12-05T12:02:15.004Z" } ]
```

## DELETE `/memories/:id`: forget a fact

Response: `{ "deleted": true }`. 404 if not found / not yours.

## Error body format (all errors)

```json
{ "statusCode": 400, "message": ["message should not be empty"], "error": "Bad Request" }
```

`message` is an **array** for validation errors and a **string** otherwise. The frontend
handles both with `[].concat(data.message).join(', ')`.

## Testing from PowerShell

```powershell
$u = "11111111-1111-4111-8111-111111111111"
curl.exe -s -X POST http://localhost:3000/api/chat -H "X-User-Id: $u" -H "Content-Type: application/json" -d "{\"message\":\"Hi, my name is Munna\"}"
curl.exe -s http://localhost:3000/api/conversations -H "X-User-Id: $u"
curl.exe -s http://localhost:3000/api/memories -H "X-User-Id: $u"
```

## How the docs are generated

`backend/src/main.ts`: `DocumentBuilder` (title, description, `addApiKey(... 'X-User-Id' ..., 'user-id')`)
→ `SwaggerModule.createDocument` scans controllers and DTO decorators
(`@ApiProperty`, `@ApiOperation`, `@ApiOkResponse`, `@ApiSecurity('user-id')`, ...)
→ JSON at `/api/openapi.json` → Scalar UI at `/api/docs` (`persistAuth: true`).
Docs are disabled when `NODE_ENV=production`.

Response classes in `chat/dto/chat-response.dto.ts` use `implements ChatReply` (etc.), so
the build fails if the docs drift from the real types.
