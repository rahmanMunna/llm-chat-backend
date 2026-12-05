# 12. Troubleshooting: real problems we hit, and the fixes

Each entry: **symptom → cause → fix → lesson**.

## LLM / provider

### `400 ... "YOUR_MODEL:free is not a valid model ID"`
- **Cause:** a placeholder model name was used literally.
- **Fix:** use a real id. Easiest: `openrouter/free`. List current free ids:
  `(Invoke-RestMethod https://openrouter.ai/api/v1/models).data.id | Where-Object { $_ -like "*:free" }`
- **Lesson:** 400 means the **key was accepted** (otherwise 401) and the **body** is wrong.

### `All models failed: model-a:free: HTTP 400 ... | model-b:free: HTTP 400 ...` and the app crashed
- **Cause:** `.env` still had example model names; the early test code had no `try/catch`.
- **Fix:** real ids in `LLM_MODELS`. Errors are now caught (`ChatService` → 502).
- **Lesson:** the fallback loop and the combined error message worked exactly as designed.

### `... returned an empty answer (finish_reason=length, ... had_reasoning=true)`
- **Cause:** a **reasoning** model spent all of `max_tokens` (was 512) on hidden thinking,
  leaving no answer. In one real reply, 17 of 30 completion tokens were reasoning.
- **Fix:** `max_tokens` default raised to **2048**; a specific backup model added after `openrouter/free`.
- **Lesson:** look at the raw response (`finish_reason`, `usage`) before guessing.

### `Auth failed (401). Check LLM_API_KEY`
- **Cause:** wrong or missing key. **Fix:** correct `LLM_API_KEY`, restart.
- **Lesson:** the provider stops immediately on 401: other models would fail the same way.

### Answers take 5–10 seconds
- **Cause:** normal for free models (one real call: 6.8 s). **Fix (planned):** streaming.

### The `usage` object had `cost`, `is_byok`, `cost_details`...
- **Cause:** the provider's raw `usage` was passed through. **Fix:** copy only the three standard fields.
- **Lesson:** the adapter must translate everything, or provider details leak into your API.

## NestJS / TypeScript

### `ERR_MODULE_NOT_FOUND`
- **Cause:** a local import without `.js`. NestJS 12 is ESM: `import ... from './x.js'` even for `.ts` files.

### `ValidationPipe` imported from `@nestjs/common/pipes/index.js`
- **Cause:** VS Code auto-import picked an internal path. **Fix:** import from `@nestjs/common`.
- **Lesson:** only the package root is a stable public API.

### `chat()` throws "Method not implemented"
- **Cause:** VS Code's "implement interface" quick fix generated a stub. **Fix:** write the real method.

### `Cannot access 'Conversation' before initialization`
- **Cause:** circular imports between entities in ESM. **Fix:** wrap relation properties in `Relation<...>` and use `() => Entity`.

### `Nest can't resolve dependencies of ChatService (?, ...)`
- **Cause:** the module providing it isn't imported, or doesn't `export` it.
  **Fix:** e.g. `LlmModule` must `exports: [LLM_PROVIDER]` and be in `ChatModule.imports`.

## Database

### `ECONNREFUSED ... 5433`
- Docker not running, or `DATABASE_URL` port ≠ compose host port. Check `docker compose ps`.

### `password authentication failed`
- `DATABASE_URL` password ≠ compose password. Note: compose credentials are only applied on
  the **first** start of an empty volume.

### Messages of one turn showed in the wrong order
- **Cause:** both rows saved in one transaction got the same `now()` time.
  **Fix:** `created_at` default `clock_timestamp()`.

### `404 Conversation not found` right after an upgrade
- **Cause:** the browser kept an id from an older version (in-memory store, or the old dev user).
  **Fix:** the page clears it automatically; or click **New chat**.

## Frontend

### Page shows without any styling
- **Cause:** `index.html` linked `css/styles.css` but the file was named `style.css`.
  **Fix:** names must match exactly. F12 → Network shows the 404.

### Menu button (☰) visible on desktop
- **Cause:** `.menu-btn { display:none }` was overridden by a later `.icon-btn { display:grid }`
  with the same specificity. **Fix:** `.icon-btn.menu-btn` (two classes win).

### General debugging checklist
1. Backend terminal: the `WARN` / `ERROR` lines say which model failed and why.
2. Browser F12 → **Network**: status code and response body of the failing call.
3. F12 → **Console**: JavaScript errors (module paths, typos in import names).
4. Database: `docker exec -it llmchat-postgres psql -U llmchat -d llmchat`, then `SELECT ...`.
5. Scalar (`/api/docs`): call the endpoint directly to separate frontend from backend problems.
