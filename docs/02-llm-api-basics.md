# 2. LLM API basics: what we actually send and receive

## What we are doing

Calling a hosted LLM (through OpenRouter) from our server.

## How

One HTTP request. Nothing else. No SDK is required; we use Node's built-in `fetch`.

```http
POST https://openrouter.ai/api/v1/chat/completions
Authorization: Bearer sk-or-v1-xxxxxxxxxxxxxxxx
Content-Type: application/json

{
  "model": "openrouter/free",
  "messages": [
    { "role": "system",    "content": "You are a helpful assistant for software engineers..." },
    { "role": "user",      "content": "My name is Munna." },
    { "role": "assistant", "content": "Nice to meet you, Munna!" },
    { "role": "user",      "content": "What is my name?" }
  ],
  "temperature": 0.7,
  "max_tokens": 2048
}
```

Response (shortened):

```json
{
  "model": "nvidia/nemotron-3-nano-30b-a3b:free",
  "choices": [
    {
      "message": { "role": "assistant", "content": "Your name is Munna." },
      "finish_reason": "stop"
    }
  ],
  "usage": { "prompt_tokens": 41, "completion_tokens": 6, "total_tokens": 47 }
}
```

This format is called **OpenAI-compatible chat completions**. OpenRouter, Groq, OpenAI,
Together, and a local Ollama all accept it. That is why our code works with any of them
by changing only `LLM_BASE_URL` (see [11-configuration.md](11-configuration.md)).

## Request: every part explained

### URL: `{LLM_BASE_URL}/chat/completions`

| What | Why | Impact of the value |
|---|---|---|
| Base URL of the provider + the fixed path `/chat/completions` | The path is the same for every OpenAI-compatible provider | Wrong base URL → network error or 404. Missing `s` in `completions` → 404 |

### Header: `Authorization: Bearer <API key>`

| What | Why | Impact |
|---|---|---|
| Your secret key, after the word `Bearer` | Proves the request is from your account (billing, limits) | Wrong/missing key → **401**. Leaked key → others spend your quota. Lives only in `backend/.env` |

OpenRouter also accepts two optional headers we send: `HTTP-Referer` and `X-Title`
(your app's name in their dashboard). Other providers ignore them; our code only adds
them when the base URL contains `openrouter.ai`.

### Body field: `model`

| What | Why | Impact of the value |
|---|---|---|
| Which model answers, e.g. `openrouter/free`, `z-ai/glm-4.5-air:free` | Different models differ in quality, speed, price, context size | Wrong id → **400** "not a valid model ID". `:free` models cost nothing but have rate limits. `openrouter/free` picks a random free model each time, so style and speed vary |

We keep a **list** in `LLM_MODELS` and try them in order (fallback). See [03-llm-adapter.md](03-llm-adapter.md).

### Body field: `messages` (the most important part)

An array of `{ role, content }`. **This is the whole conversation, sent every time.**

| Role | Written by | Meaning |
|---|---|---|
| `system` | **Us** (the developer) | Hidden rules: who the assistant is, how it behaves. The user never sees it |
| `user` | The end user | What they typed |
| `assistant` | The model, earlier | Its previous answers. We send them back so it "remembers" |

Order matters: **system first, then the conversation oldest → newest, the new question last.**
Models pay most attention to the beginning and the end.

> Inside the model, these become one long text with special marker tokens
> (a **chat template**), roughly `<|system|>...<|user|>...<|assistant|>`.
> The model continues writing after the last `<|assistant|>` marker. That
> continuation is the answer.

### Body field: `temperature`

| What | Why | Impact of the value |
|---|---|---|
| Randomness, usually 0 to 1 (some providers allow up to 2) | Different tasks need different behaviour | **0** → almost the same answer every time: use for extraction, classification, JSON. **0.7** → natural chat (our default). **> 1** → creative but can ramble |

We use **0.7** for chat and **0** for memory extraction.

### Body field: `max_tokens`

| What | Why | Impact of the value |
|---|---|---|
| Maximum length of the answer, in tokens | Caps cost and response time | Too low → answers cut off, **or empty** with reasoning models (they spend tokens "thinking" first; see [12-troubleshooting.md](12-troubleshooting.md)). Too high → slower and more expensive answers possible. We use **2048** for chat, **1024** for extraction |

## Response: every part explained

| Field | Meaning | What we do with it |
|---|---|---|
| `choices[0].message.content` | **The answer text** | Show it, save it |
| `choices[0].finish_reason` | Why it stopped: `stop` = finished, `length` = hit `max_tokens` | Logged when the answer is empty, to explain why |
| `choices[0].message.reasoning` | (some models) the hidden "thinking" text | Not shown; only used in the empty-answer diagnostic |
| `model` | The model that **actually** answered | Shown and saved. Important with `openrouter/free`, which picks one for you |
| `usage.prompt_tokens` | Tokens we sent (system + facts + history + message) | Shown as "Context sent", saved per message |
| `usage.completion_tokens` | Tokens the model wrote, **including hidden reasoning** | Shown and saved |
| `usage.total_tokens` | The sum | Saved for cost analysis |

OpenRouter adds extra fields (`cost`, `is_byok`, `cost_details`, ...). We **do not** pass
them on: the adapter keeps only the three standard token fields, so switching provider
never changes our own response format.

## Tokens: the unit of everything

- A **token** is a piece of a word. In English, roughly **¾ of a word** (100 tokens ≈ 75 words).
  Bengali and code use more tokens per word.
- Providers charge and limit by tokens.
- Every model has a **context window**: the maximum tokens per request (prompt + answer).
- Because we re-send history, **prompt tokens grow every turn**. That is why we send only
  the last 20 messages (see [04-prompt-building.md](04-prompt-building.md)).

## HTTP status codes from the provider, and what they mean

| Status | Meaning | Where the problem is | What our code does |
|---|---|---|---|
| 200 | OK | — | Use the answer (unless it's empty) |
| 400 | Key accepted, body invalid | Usually the **model id** | Try the next model |
| 401 / 403 | Key rejected | `LLM_API_KEY` | **Stop immediately** (every model would fail) |
| 404 | Model or path not found | Model id or URL | Try the next model |
| 429 | Rate limited | Free-tier limits | Try the next model |
| 5xx | Provider problem | Not us | Try the next model |
| no response | Timeout / network | Network or slow model | Try the next model |

## Free tier limits (OpenRouter, at the time of writing)

Without buying credits: about **50 requests per day** and **20 per minute** on free models.
Memory extraction is a second LLM call, so it uses quota too (see [08-memory.md](08-memory.md)).
