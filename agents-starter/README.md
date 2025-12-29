Here you go — full README, ready to copy-paste into `README.md`:

````markdown
# 🧠 AI Backlog Manager Agent

An AI-powered backlog assistant built on **Cloudflare Workers + Agents**.

This Worker exposes:

- a simple **HTML UI** at `/` to chat with the agent and run a mock cleanup, and  
- a `/agents/chat` endpoint that calls **Cloudflare Workers AI** to answer questions about the backlog manager app, plus  
- a `/cleanup` endpoint that runs a small backlog-cleanup simulation.

The agent is implemented using the `agents` SDK and a `BacklogAgent` Durable Object so it can be extended later with richer tools and state.

> ℹ️ This project started from the official `cloudflare/agents-starter` template and was customized into a backlog-manager demo.

---

## Features

- 💬 **Chat with an AI backlog assistant**

  - `/agents/chat` accepts a list of `{ role, content }` messages.
  - System prompt is tuned to explain what a backlog manager app should do.

- 🧹 **Mock backlog cleanup**

  - `/cleanup` loads `mockIssues.json`, “closes” low-priority unassigned tickets, and returns:
    - `cleanedAt`
    - `closedCount`
    - `closed` issues array

- 🖥️ **Minimal built-in UI**

  - Visiting `/` shows a small HTML page with:
    - a textarea to send a message to `/agents/chat`
    - a button to call `/cleanup`
    - a `<pre>` area that shows JSON responses

- 🧩 **Agents + tools wiring**

  - Reuses the `agents` SDK, `AIChatAgent`, and `tools.ts`/`utils.ts` from the starter.
  - `BacklogAgent` Durable Object is exported and wired for future tool-driven workflows.

- 🔮 **Optional OpenAI support (future scope)**

  - `server.ts` still contains plumbing to support an `OPENAI_API_KEY`.
  - Right now the live `/agents/chat` endpoint uses **Workers AI** instead of OpenAI so it runs within the free Cloudflare environment.

---

## Tech Stack

- **Runtime:** Cloudflare Workers  
- **AI:** Cloudflare Workers AI  
  `@cf/meta/llama-3-8b-instruct` via `env.AI.run(...)`  
- **Agents:** `agents` SDK (`AIChatAgent`, `routeAgentRequest`, tools)  
- **State:** Durable Object `BacklogAgent`  
- **UI:** Plain HTML + vanilla JS in the `/` route (React UI from the starter is still present but not required to run this demo)  
- **Language:** TypeScript  

---

## Endpoints

### `GET /`

Returns a small HTML page that lets you:

- Type a message to the backlog agent.
- Click **“Send to /agents/chat”** to POST to `/agents/chat`.
- Click **“Run /cleanup”** to hit the cleanup endpoint.

---

### `POST /agents/chat`

**Body:**

```json
{
  "messages": [
    {
      "role": "user",
      "content": "Hi! Give me a one-sentence summary of what this backlog manager app is supposed to do."
    }
  ]
}
````

**Behavior:**

* Calls Workers AI:

```ts
const aiRes = await env.AI.run("@cf/meta/llama-3-8b-instruct", {
  messages: [
    {
      role: "system",
      content:
        "You are a helpful backlog manager assistant. Answer concisely and explain what the backlog manager app should do.",
    },
    ...messages,
  ],
});
```

* Returns:

```json
{
  "reply": "The Backlog Manager app is designed to help teams manage and prioritize their product backlog by tracking and organizing user stories, tasks, and bugs."
}
```

---

### `GET /cleanup`

Runs the mock backlog cleanup and returns:

```json
{
  "status": "success",
  "cleanedAt": "2025-12-18T20:57:23.268Z",
  "closedCount": 2,
  "closed": [
    {
      "id": 1,
      "title": "Remove old analytics pipeline",
      "body": "This refers to the deprecated analytics v1 pipeline removed last year.",
      "updatedAt": "2023-01-01",
      "priority": "low",
      "assignee": null
    }
  ]
}
```

This is purely local logic using `mockIssues.json` and does **not** call any external AI.

---

## Project Structure

Only the most relevant files for this demo:

```text
src/
  backlogAgent.js           # Durable Object implementation
  backlogAgent.d.ts         # Lightweight TS types for backlogAgent.js
  client.tsx                # (From starter) React app for richer UIs
  server.ts                 # Worker entrypoint + routes + Chat agent
  tools.ts                  # Tool definitions (from starter, extensible)
  utils.ts                  # Helper utilities for tool calls, messages
  mockIssues.json           # Sample backlog items for /cleanup
  styles.css                # Global styles (used by the React UI)
```

---

## Running Locally

### Prerequisites

* Node.js 18+
* `npm` or `pnpm`
* A Cloudflare account
* `wrangler` CLI

### Setup

Clone and install:

```bash
git clone git@github.com:VrindaHooda/ai-backlog-manager-agent.git
cd ai-backlog-manager-agent/agents-starter   # adjust if your root is different
npm install
```

Create `.dev.vars` from the example:

```bash
cp .dev.vars.example .dev.vars
```

You can leave `OPENAI_API_KEY` empty for now. Workers AI is provided through the `AI` binding defined in `wrangler.jsonc`.

### Start dev server

```bash
npx wrangler dev
```

Then open:

* `http://localhost:8787/` → HTML UI
* `http://localhost:8787/cleanup` → cleanup JSON

You can also call the chat endpoint directly:

```bash
curl -X POST "http://localhost:8787/agents/chat" \
  -H "content-type: application/json" \
  -d '{
    "messages": [
      {
        "role": "user",
        "content": "Hi! Give me a one-sentence summary of what this backlog manager app is supposed to do."
      }
    ]
  }'
```

---

## Extending the Agent

Some ideas for future improvements:

* **Richer backlog tools**

  * Tools that can:

    * filter issues by priority or last-updated time
    * suggest which tickets to pick up next
    * summarize a sprint backlog

* **Persistent state**

  * Use the `BacklogAgent` Durable Object to:

    * store conversation state per backlog
    * track decisions made by the agent

* **Optional OpenAI + AI Gateway**

  * Wire up `OPENAI_API_KEY` and Cloudflare AI Gateway:

    * swap the Workers AI call with `streamText` + OpenAI provider
    * compare behavior/cost between Workers AI and OpenAI

* **React UI**

  * Hook the existing `client.tsx` up to the same endpoints for a more polished UI (tabs for “Chat” vs “Cleanup”, better history view, etc.).

---

## Acknowledgements

This project is based on the official **Cloudflare Agents Starter** template:

* [`cloudflare/agents-starter`](https://github.com/cloudflare/agents-starter)
* [Cloudflare Workers Documentation](https://developers.cloudflare.com/workers/)
* [Cloudflare Agents Documentation](https://developers.cloudflare.com/agents/)

Licensed under the MIT license.
