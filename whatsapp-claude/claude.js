const Anthropic = require("@anthropic-ai/sdk");
const { tools, executeTool } = require("./tools");

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// In-memory conversation history per phone number
const sessions = new Map();

const SYSTEM_PROMPT = `You are a coding assistant accessible via WhatsApp. You can help the user build software, run commands, edit files, and interact with GitHub — all through chat.

You have tools to:
- Run shell commands (git, npm, node, ls, cat, etc.)
- Read and write files in the workspace
- Call the GitHub API (create PRs, issues, list branches, etc.)

Keep responses concise since they appear in WhatsApp. Use plain text — no markdown headers. Use short bullet points when listing things.

When asked to do something, just do it using the tools. Confirm what you did after completing the task.`;

function getHistory(from) {
  if (!sessions.has(from)) sessions.set(from, []);
  return sessions.get(from);
}

function clearHistory(from) {
  sessions.set(from, []);
}

async function chat(from, userMessage) {
  if (userMessage.trim().toLowerCase() === "/reset") {
    clearHistory(from);
    return "Session cleared. Starting fresh.";
  }

  const history = getHistory(from);
  history.push({ role: "user", content: userMessage });

  // Agentic loop — keep going until no more tool calls
  while (true) {
    const response = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      tools,
      messages: history,
    });

    history.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "end_turn") {
      const text = response.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      return text || "Done.";
    }

    if (response.stop_reason === "tool_use") {
      const toolResults = [];
      for (const block of response.content) {
        if (block.type !== "tool_use") continue;
        const result = await executeTool(block.name, block.input);
        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: String(result),
        });
      }
      history.push({ role: "user", content: toolResults });
      continue;
    }

    break;
  }

  return "Something went wrong. Try again.";
}

module.exports = { chat };
