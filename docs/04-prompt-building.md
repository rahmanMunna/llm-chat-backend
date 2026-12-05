# 4. Building the prompt: what exactly we send to the LLM

## What we are doing

Turning "the user typed one message" into the full `messages` array the LLM needs.

## How

Done in `ChatService.chat()` (`backend/src/chat/chat.service.ts`), steps 2 and 3:

```ts
const [history, facts] = await Promise.all([
  this.store.recentMessages(conversationId, MAX_HISTORY_MESSAGES),  // this chat
  this.memory.factsFor(userId),                                     // this user, all chats
]);

const messages: ChatMessage[] = [
  { role: 'system', content: this.memory.buildSystemPrompt(this.systemPrompt, facts) },
  ...history,
  { role: 'user', content: message },
];
```

## The four layers, in order

```
┌─────────────────────────────────────────────────────────────┐
│ 1. SYSTEM PROMPT          from .env SYSTEM_PROMPT            │  rules / personality
│ 2. + MEMORY FACTS         MemoryService.buildSystemPrompt    │  who the user is (all chats)
├─────────────────────────────────────────────────────────────┤
│ 3. HISTORY                last 20 messages of THIS chat      │  what was said here
│    user / assistant / user / assistant ...  (oldest first)   │
├─────────────────────────────────────────────────────────────┤
│ 4. NEW USER MESSAGE       what was just typed                │  the question
└─────────────────────────────────────────────────────────────┘
```

A real example (second message in a chat, user has two facts):

```json
[
  { "role": "system", "content": "You are a helpful assistant for software engineers. Answer clearly and briefly.\n\nWhat you remember about this user from earlier conversations\n(use it when relevant; do not list it unless asked):\n- Name is Munna\n- Is learning NestJS" },
  { "role": "user", "content": "Explain dependency injection in NestJS" },
  { "role": "assistant", "content": "Dependency injection means a class asks for what it needs..." },
  { "role": "user", "content": "Show me a short example" }
]
```

## Layer 1: the system prompt

| What | Hidden instructions that set the assistant's behaviour |
|---|---|
| Source | `SYSTEM_PROMPT` in `backend/.env`, read once in the `ChatService` constructor |
| Stored in DB? | **No.** It is added fresh on every request |
| Why not stored | Changing `.env` immediately changes the behaviour of **all** chats, old and new |
| Impact of the value | This is the biggest lever on the product. Same model + "You are a Bengali tutor" vs "You are a support agent for a phone shop" = two different products |
| Security note | Models give `system` more authority than `user`, which helps against "ignore your instructions" (prompt injection), but it is not a complete defence |

## Layer 2: memory facts

| What | Facts about the user learned in any chat ("Name is Munna") |
|---|---|
| Source | `memories` table, `MemoryService.factsFor(userId)`, oldest first, max 50 |
| Added by | `MemoryService.buildSystemPrompt(base, facts)`: appends a short header + one `- fact` per line |
| No facts | The system prompt is returned unchanged |
| Why in the system prompt | It is background knowledge, not part of the conversation |
| Impact | This is **why a brand-new chat knows your name**. Each fact costs tokens on **every** message, so the 50 limit matters |

Details: [08-memory.md](08-memory.md).

## Layer 3: history (this chat only)

| What | The last messages of **this** conversation, oldest → newest |
|---|---|
| Source | `ConversationStore.recentMessages(conversationId, 20)` |
| Query | `ORDER BY created_at DESC LIMIT 20`, then reversed into reading order |
| New conversation | Returns `[]`. No special case needed |
| Why only 20 | Every past message is re-sent each turn. Without a limit, tokens (cost + latency) grow forever and eventually exceed the model's context window |
| Why an even number | 20 = 10 complete question/answer pairs. An odd cut could start with an answer whose question was dropped |
| Impact of `MAX_HISTORY_MESSAGES` | Higher → remembers more of a long chat, costs more per message. Lower → cheaper, forgets earlier parts of the chat |

**History vs memory** (easy to confuse):

| | History | Memory facts |
|---|---|---|
| Scope | One conversation | All conversations of a user |
| Content | Exact messages | Short extracted facts |
| Answers | "What did I just say?" | "Who am I?" |

## Layer 4: the new message

The text the user just typed, already **trimmed and validated** by `ChatRequestDto`
(not empty, at most 4000 characters).

## Why this order

- **Rules first**: the model reads them before anything else.
- **Conversation in time order**: the model understands it as a dialogue.
- **Newest message last**: models pay most attention to the start and the end.

## Watching the cost grow

Each assistant row in `messages` stores `prompt_tokens`. In a real test:

| Turn | Messages sent | Prompt tokens |
|---|---|---|
| 1 | system + user | 33 |
| 2 | system + 2 history + user | 122 |

The "Context sent" meter at the top of the chat page shows this number after every reply.

## Files and functions involved

| Step | File | Function |
|---|---|---|
| Load history | `chat/conversation.store.ts` | `recentMessages()` |
| Load facts | `memory/memory.service.ts` | `factsFor()` |
| Merge facts into system prompt | `memory/memory.service.ts` | `buildSystemPrompt()` |
| Assemble the array | `chat/chat.service.ts` | `chat()` steps 2–3 |
| Send it | `llm/openai-compatible.provider.ts` | `chat()` |
