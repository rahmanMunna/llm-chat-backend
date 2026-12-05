# 9. The frontend

## What we are doing

A chat page that talks to our API, without any framework, so every step is visible.

## How it is served

NestJS serves the `frontend/` folder itself (`ServeStaticModule` in
`backend/src/app.module.ts`, `rootPath: join(process.cwd(), '..', 'frontend')`).
Page and API share one **origin** (`http://localhost:3000`), so **no CORS** setup is needed.
`exclude: ['/api/{*path}']` keeps API 404s as JSON instead of returning the HTML page.

## Files: one job each

| File | Job | Backend equivalent |
|---|---|---|
| `index.html` | Page structure: sidebar, top bar, chat column, composer | — |
| `css/styles.css` | Look: design tokens (colours, fonts), light/dark themes, mobile drawer | — |
| `js/main.js` | **The flow**: send, retry, open/new/rename/delete chat, start-up. No `fetch`, no `localStorage`, no DOM building | `ChatService` |
| `js/api.js` | **Only file that calls the backend.** `request()` adds `X-User-Id`, sends JSON, turns non-2xx into `ApiError(status, message)` | `OpenAiCompatibleProvider` |
| `js/user.js` | The anonymous user id (`crypto.randomUUID`, `localStorage`) | — |
| `js/session.js` | The open chat id (`conversation_id` in `localStorage`) | `ConversationStore` (tiny) |
| `js/ui.js` | Draws messages, typing dots, errors, receipt line, meter, composer | View layer |
| `js/sidebar.js` | Chat list, active highlight, inline rename, two-step delete, mobile drawer | — |
| `js/memory.js` | Memory panel: list facts, two-step forget | — |
| `js/markdown.js` | **Safe** markdown → DOM for replies | — |
| `js/copy.js` | Copy buttons | — |
| `js/theme.js` | Light/dark toggle, remembered | — |

All JS files are **ES modules** (`<script type="module">`): `import`/`export` like the
backend. Modules only work over `http://`, not `file://`.

## What the browser stores

| `localStorage` key | Value | Why |
|---|---|---|
| `user_id` | The anonymous user UUID | Identity across refreshes |
| `conversation_id` | The open chat | Re-open it after F5 |
| `theme` | `light` / `dark` | Remember the choice |

**Messages are not stored in the browser.** The server is the single source of truth;
the page re-loads them with `GET /api/conversations/:id/messages`.

## Security: never render model output as HTML

LLM output is **untrusted**. If a reply contained `<img src=x onerror="steal()">` and we
inserted it with `innerHTML`, the browser would run it (**XSS**).

- Plain text is always inserted with `textContent`.
- `markdown.js` builds real DOM nodes (`createElement`, `createTextNode`) for headings,
  lists, bold, code blocks and links. It never uses `innerHTML` for model text.
- Links are only created for `http://` and `https://` URLs (`javascript:` links are a
  classic XSS trick).
- `innerHTML` is used only for our own fixed SVG icon strings.

## Important behaviours

| Behaviour | Where | Why |
|---|---|---|
| First message sends **no** `conversation_id` | `api.js sendMessage()` | The backend creates the chat and returns the id |
| Button disabled while waiting | `ui.js setBusy()` | No double-sends (wasted quota) |
| `fetch` doesn't throw on 400/502 | `api.js request()` checks `res.ok` | Same lesson as the backend provider |
| Error messages by status | `main.js handleSend()` | 400 shows the validation text; 404 "chat no longer exists"; 502 and network errors get **Try again** |
| Reply arriving after switching chats is not drawn | `main.js` `view` counter | It belongs to the old chat (it is still saved on the server) |
| Sidebar refreshed after each reply | `main.js refreshSidebar()` | New chat appears; used chat moves to the top |
| Memory panel refreshed 4 s after a reply | `memory.js refreshMemoriesSoon()` | Facts are learned in the background after the reply |
| "New chat" deletes nothing | `main.js startNewChat()` | Old chats stay in the sidebar; delete is explicit |
| Delete and Forget need two clicks | `sidebar.js`, `memory.js` | Irreversible actions get a confirmation, without blocking `confirm()` popups |
| `maxlength="4000"` on the textarea | `index.html` | Convenience only; the backend DTO is the real check |

## Design choices

- Accent: Bangladesh-flag bottle green `#0B6B4F`; flag red reserved for errors.
- Fonts: Instrument Sans (UI), JetBrains Mono (code only), Noto Sans Bengali (fallback for Bengali).
- The **context meter** (top bar) shows `prompt_tokens` of the last request, which grows
  every turn. It makes "the model has no memory, we resend everything" visible.
- Works down to phone width (sidebar becomes a drawer behind ☰); respects reduced motion.
