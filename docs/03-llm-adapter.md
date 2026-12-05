# 3. The LLM adapter: how the backend calls the LLM

## What we are doing

Making the rest of the backend able to say "here is a conversation, give me an answer"
**without knowing which company or model is behind it**.

## How

Three pieces in `backend/src/llm/`:

```
llm-provider.interface.ts   WHAT we need  (types, the LlmProvider interface, LLM_PROVIDER token, LlmError)
openai-compatible.provider.ts  HOW we do it (fetch, headers, timeout, fallback, translation)
llm.module.ts               WHICH implementation is used (one line: useClass)
```

```
ChatService ──depends on──▶ LlmProvider (interface) ◀──implements── OpenAiCompatibleProvider
MemoryService ─────────────▶        ▲                ◀──implements── MockLlmProvider (tests)
                                    │                ◀──implements── (future) our own model
                             LLM_PROVIDER token
```

This is the **Dependency Inversion Principle** (the "D" in SOLID): high-level code depends
on an abstraction, not on a concrete provider.

## `llm-provider.interface.ts`: the contract

| Export | What | Why |
|---|---|---|
| `ChatRole` | `'system' \| 'user' \| 'assistant'` | A typo like `'asistant'` becomes a compile error, not a 400 at runtime |
| `ChatMessage` | `{ role, content }` | Exactly the shape the API expects, so history needs no conversion |
| `LlmUsage` | optional `prompt_tokens`, `completion_tokens`, `total_tokens` | Some providers omit them, so each field is optional |
| `LlmResult` | `{ text, model, usage, latencyMs }` | **Our** format. Every provider is translated into this |
| `ChatOptions` | optional `temperature`, `maxTokens` | Inputs are optional (the provider has defaults); outputs are strict |
| `LlmProvider` | `chat(messages, options?) → Promise<LlmResult>` | The one method every implementation must have |
| `LLM_PROVIDER` | `Symbol('LLM_PROVIDER')` | **Interfaces don't exist at runtime**, so Nest needs a real value to inject by |
| `LlmError` | `class LlmError extends Error` | Lets `ChatService` tell "LLM failed" (→ 502) apart from our own bugs (→ 500) |

Rule learned here: **inputs may be optional, outputs should be strict.** Handle missing
data once, at the edge (the provider), so everyone else gets clean values.

## `openai-compatible.provider.ts`: step by step

Class: `OpenAiCompatibleProvider implements LlmProvider`, decorated with `@Injectable()`.

### Constructor: read configuration once

| Field | From `.env` | Processing | Why |
|---|---|---|---|
| `baseUrl` | `LLM_BASE_URL` (default `https://openrouter.ai/api/v1`) | trailing `/` removed | Avoid `//chat/completions` |
| `apiKey` | `LLM_API_KEY` | — | Secret, never in code |
| `models` | `LLM_MODELS` | split on `,`, trimmed, empty removed | A list = primary + fallbacks |
| `timeoutMs` | `LLM_TIMEOUT_MS` (default 60000) | `Number(...)` | Env values are always strings |

The provider is a **singleton** (one instance for the whole app), so reading config once is enough.

### `headers()` (private)

Builds `Authorization: Bearer <key>` and `Content-Type: application/json`, plus the two
OpenRouter-only headers when the URL is OpenRouter.

### `chat(messages, options = {})`: the core

```
1. apiKey empty?  models empty?            → throw LlmError (clear message, no HTTP call)
2. for each model in models:
     a. fetch POST {baseUrl}/chat/completions
          body: { model, messages, temperature: options.temperature ?? 0.7,
                  max_tokens: options.maxTokens ?? 2048 }
          signal: AbortSignal.timeout(timeoutMs)
        no response (timeout / network)    → log warning, try next model
     b. status 401 / 403                   → throw LlmError immediately (wrong key)
     c. status 429 or ≥ 500                → log warning, try next model
     d. any other non-2xx (400, 404)       → log first 200 chars of body, try next model
     e. 200 but empty content              → log finish_reason / model / tokens / reasoning, try next
     f. 200 with content                   → return LlmResult
3. loop ended                              → throw LlmError("All models failed: a: HTTP 429 | b: timeout")
```

Why each decision:

| Decision | Reason |
|---|---|
| `fetch` has **no timeout by default** → `AbortSignal.timeout` | One stuck model would hang the request forever |
| `try/catch` only around `fetch` | `fetch` throws only when **no** response arrived. A 401 or 500 is a normal response with a status code |
| Stop on 401, continue on 429 | A wrong key fails for every model; a rate limit is per model |
| `?? 0.7` not `\|\| 0.7` | `temperature: 0` is valid; `0 \|\| 0.7` would turn it into 0.7 |
| Empty answer counts as failure | Free models sometimes return HTTP 200 with no text (often a reasoning model that ran out of `max_tokens`) |
| Only first 200 chars of error bodies logged | Provider error pages can be huge |
| `OpenAiChatResponse` type with every field optional | Outside data is untrusted; optional chaining never crashes |
| Translate to `LlmResult`, keep only 3 usage fields | Our format never depends on the provider's extras |
| `latencyMs` measured with `performance.now()` | Latency per model is a key production metric |

## `llm.module.ts`: choosing the implementation

```ts
providers: [{ provide: LLM_PROVIDER, useClass: OpenAiCompatibleProvider }],
exports: [LLM_PROVIDER],
```

| Part | Meaning |
|---|---|
| `provide: LLM_PROVIDER` | The key other classes ask for |
| `useClass: OpenAiCompatibleProvider` | **The one line to change** to use a mock or another provider |
| `exports` | Lets `ChatModule` and `MemoryModule` inject it |

Consumers inject it like this (the type is the interface, the key is the token):

```ts
constructor(@Inject(LLM_PROVIDER) private readonly llm: LlmProvider) {}
```

## Testing without internet: the mock provider

```ts
@Injectable()
export class MockLlmProvider implements LlmProvider {
  async chat(messages: ChatMessage[]): Promise<LlmResult> {
    const last = messages[messages.length - 1]?.content ?? '';
    return { text: `MOCK reply to: "${last}"`, model: 'mock-model',
             usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, latencyMs: 0 };
  }
}
```

Change `useClass` to `MockLlmProvider` and the whole app runs with no key and no network.

## Switching provider (no code change)

| Provider | `LLM_BASE_URL` | Example `LLM_MODELS` |
|---|---|---|
| OpenRouter | `https://openrouter.ai/api/v1` | `openrouter/free,<another>:free` |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |
| Local Ollama | `http://localhost:11434/v1` | `llama3.1` |

Restart the backend after editing `.env` (it is read once at startup).
