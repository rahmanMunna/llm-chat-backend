# llm-chat-backend

A ChatGPT-style chat app built to learn how to integrate an LLM into a backend:
NestJS + PostgreSQL (Docker) + OpenRouter, with chat history, a sidebar of past chats,
and cross-chat memory.

## Learning notes

Start here: **[docs/README.md](docs/README.md)**: step-by-step notes from the big picture
down to every parameter, file and function.

Interactive walkthrough: open **`docs/simulation/index.html`** in a browser to watch one
chat request move through the browser, backend, LLM and database, step by step.

## Run

```powershell
docker compose up -d          # PostgreSQL
cd backend
npm install
npm run start:dev             # http://localhost:3000  (API docs: /api/docs)
```

`backend/.env` needs `LLM_API_KEY`, `LLM_MODELS` and `DATABASE_URL`
(see [docs/11-configuration.md](docs/11-configuration.md)).
