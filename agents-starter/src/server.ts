// Expose the Durable Object so Wrangler can bind it
// @ts-ignore - implementation lives in plain JS
export { BacklogAgent } from "./backlogAgent.js";

import { routeAgentRequest, type Schedule } from "agents";
import { getSchedulePrompt } from "agents/schedule";
import { AIChatAgent } from "agents/ai-chat-agent";

import {
  generateId,
  streamText,
  type StreamTextOnFinishCallback,
  stepCountIs,
  createUIMessageStream,
  convertToModelMessages,
  createUIMessageStreamResponse,
  type ToolSet,
} from "ai";

import { openai } from "@ai-sdk/openai";
import { processToolCalls, cleanupMessages } from "./utils";
import { tools, executions } from "./tools";

const model = openai("gpt-4o-2024-11-20");

export class Chat extends AIChatAgent<Env> {
  async onChatMessage(
    onFinish: StreamTextOnFinishCallback<ToolSet>,
    _options?: { abortSignal?: AbortSignal },
  ) {
    const allTools = {
      ...tools,
      ...this.mcp.getAITools(),
    };

    const stream = createUIMessageStream({
      execute: async ({ writer }) => {
        const cleanedMessages = cleanupMessages(this.messages);

        const processedMessages = await processToolCalls({
          messages: cleanedMessages,
          dataStream: writer,
          tools: allTools,
          executions,
        });

        const result = streamText({
          system: `You are a helpful assistant that can do various tasks.

${getSchedulePrompt({ date: new Date() })}

If the user asks to schedule a task, use the schedule tool to schedule the task.`,
          messages: convertToModelMessages(processedMessages),
          model,
          tools: allTools,
          onFinish: onFinish as unknown as StreamTextOnFinishCallback<
            typeof allTools
          >,
          stopWhen: stepCountIs(10),
        });

        writer.merge(result.toUIMessageStream());
      },
    });

    return createUIMessageStreamResponse({ stream });
  }

  async executeTask(description: string, _task: Schedule<string>) {
    await this.saveMessages([
      ...this.messages,
      {
        id: generateId(),
        role: "user",
        parts: [
          {
            type: "text",
            text: `Running scheduled task: ${description}`,
          },
        ],
        metadata: {
          createdAt: new Date(),
        },
      },
    ]);
  }
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext) {
    const url = new URL(request.url);

    // Minimal in-browser UI for local testing
    if (url.pathname === "/" && request.method === "GET") {
      const html = /* html */ `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Backlog Manager Agent</title>
    <style>
      body { font-family: system-ui, sans-serif; margin: 2rem; background: #111; color: #f5f5f5; }
      h1 { margin-bottom: 0.5rem; }
      textarea { width: 100%; max-width: 600px; height: 80px; margin-top: 0.5rem; }
      button { margin-top: 0.5rem; padding: 0.4rem 0.8rem; cursor: pointer; }
      pre { background: #222; padding: 1rem; max-width: 800px; overflow-x: auto; }
      .row { margin-top: 1.5rem; }
    </style>
  </head>
  <body>
    <h1>Backlog Manager Agent</h1>
    <p>Send a message to the Backlog Manager agent. Try: ‘Give me a one-sentence summary of what this app does.'</p>

    <div class="row">
      <label for="chat-input">Message to agent:</label><br />
      <textarea id="chat-input">Hi! Give me a one-sentence summary of what this backlog manager app is supposed to do.</textarea><br />
      <button onclick="sendChat()">Send to /agents/chat</button>
    </div>

    <div class="row">
      <button onclick="runCleanup()">Run /cleanup</button>
    </div>

    <div class="row">
      <h2>Response</h2>
      <pre id="output">(waiting...)</pre>
    </div>

    <script>
      async function sendChat() {
        const text = document.getElementById('chat-input').value;
        const output = document.getElementById('output');
        output.textContent = 'Sending...';

        try {
          const res = await fetch('/agents/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              messages: [{ role: 'user', content: text }]
            })
          });
          const json = await res.json();
          output.textContent = JSON.stringify(json, null, 2);
        } catch (err) {
          output.textContent = 'Error: ' + err;
        }
      }

      async function runCleanup() {
        const output = document.getElementById('output');
        output.textContent = 'Running cleanup...';

        try {
          const res = await fetch('/cleanup');
          const json = await res.json();
          output.textContent = JSON.stringify(json, null, 2);
        } catch (err) {
          output.textContent = 'Error: ' + err;
        }
      }
    </script>
  </body>
</html>`;

      return new Response(html, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    // Chat endpoint backed by Workers AI
    if (url.pathname === "/agents/chat") {
      let body: any = {};
      try {
        body = await request.json();
      } catch (_) {
        // No body: treat as empty message list
      }

      const messages = body.messages ?? [];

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

      const reply = (aiRes as any).response ?? JSON.stringify(aiRes);
      return Response.json({ reply });
    }

    // Backlog cleanup over local mock issues
    if (url.pathname === "/cleanup") {
      const cleanedAt = new Date().toISOString();
      const issues = await import("./mockIssues.json");
      const closed = issues.default.filter(
        (issue: any) => !issue.assignee && issue.priority === "low",
      );

      return Response.json({
        status: "success",
        cleanedAt,
        closedCount: closed.length,
        closed,
      });
    }

    // Optional OpenAI health check for future extension
    if (url.pathname === "/check-open-ai-key") {
      const hasOpenAIKey = !!process.env.OPENAI_API_KEY;
      if (!hasOpenAIKey) {
        console.error(
          "OPENAI_API_KEY is not set. If you want to use OpenAI directly, add it to .dev.vars and via `wrangler secret bulk .dev.vars`.",
        );
      }

      return Response.json({
        status: "success",
        cleanedAt: new Date().toISOString(),
        closedCount: 0,
        closed: [],
        success: hasOpenAIKey,
      });
    }

    // Everything else goes through the Agents router
    const response = await routeAgentRequest(request, env);
    return response ?? new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
