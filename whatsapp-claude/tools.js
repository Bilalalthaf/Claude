const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const axios = require("axios");

const WORKSPACE = process.env.WORKSPACE_DIR || process.cwd();

function safeExec(cmd, cwd = WORKSPACE) {
  try {
    return {
      success: true,
      output: execSync(cmd, { cwd, timeout: 30000, encoding: "utf8" }).trim(),
    };
  } catch (err) {
    return { success: false, output: err.stderr || err.message };
  }
}

const tools = [
  {
    name: "run_command",
    description:
      "Run a shell command in the workspace (git, npm, node, ls, etc.)",
    input_schema: {
      type: "object",
      properties: {
        command: { type: "string", description: "Shell command to run" },
      },
      required: ["command"],
    },
  },
  {
    name: "read_file",
    description: "Read the contents of a file in the workspace",
    input_schema: {
      type: "object",
      properties: {
        file_path: {
          type: "string",
          description: "Relative path to the file from workspace root",
        },
      },
      required: ["file_path"],
    },
  },
  {
    name: "write_file",
    description: "Create or overwrite a file with given content",
    input_schema: {
      type: "object",
      properties: {
        file_path: { type: "string", description: "Relative path to the file" },
        content: { type: "string", description: "Content to write" },
      },
      required: ["file_path", "content"],
    },
  },
  {
    name: "list_files",
    description: "List files in a directory",
    input_schema: {
      type: "object",
      properties: {
        dir_path: {
          type: "string",
          description: "Relative path to directory (default: workspace root)",
          default: ".",
        },
      },
    },
  },
  {
    name: "github_api",
    description:
      "Call the GitHub API to create PRs, issues, list branches, etc.",
    input_schema: {
      type: "object",
      properties: {
        method: {
          type: "string",
          enum: ["GET", "POST", "PATCH", "DELETE"],
          description: "HTTP method",
        },
        endpoint: {
          type: "string",
          description:
            "GitHub API endpoint, e.g. /repos/owner/repo/pulls or /repos/owner/repo/issues",
        },
        body: {
          type: "object",
          description: "Request body for POST/PATCH requests",
        },
      },
      required: ["method", "endpoint"],
    },
  },
];

async function executeTool(name, input) {
  switch (name) {
    case "run_command": {
      const result = safeExec(input.command);
      return result.output || (result.success ? "(no output)" : "Command failed");
    }

    case "read_file": {
      const full = path.join(WORKSPACE, input.file_path);
      try {
        return fs.readFileSync(full, "utf8");
      } catch {
        return `File not found: ${input.file_path}`;
      }
    }

    case "write_file": {
      const full = path.join(WORKSPACE, input.file_path);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, input.content, "utf8");
      return `Written: ${input.file_path}`;
    }

    case "list_files": {
      const dir = path.join(WORKSPACE, input.dir_path || ".");
      try {
        return fs.readdirSync(dir).join("\n");
      } catch {
        return `Cannot list: ${input.dir_path}`;
      }
    }

    case "github_api": {
      if (!process.env.GITHUB_TOKEN) return "GITHUB_TOKEN not set";
      try {
        const res = await axios({
          method: input.method,
          url: `https://api.github.com${input.endpoint}`,
          headers: {
            Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
            Accept: "application/vnd.github+json",
          },
          data: input.body,
        });
        return JSON.stringify(res.data, null, 2);
      } catch (err) {
        return `GitHub API error: ${err.response?.data?.message || err.message}`;
      }
    }

    default:
      return `Unknown tool: ${name}`;
  }
}

module.exports = { tools, executeTool };
