/**
 * ai-log plugin for OpenCode — captures every user prompt into
 * `.ai-log/session.jsonl` via the canonical `scripts/log_hook.py`.
 *
 * Mechanism: the `chat.message` hook fires when a new user message is
 * created (input: { sessionID, agent?, model? }, output: { message, parts }).
 * The plugin extracts text parts and pipes a JSON payload to
 * `scripts/log_hook.py --tool=opencode`, which normalizes + appends the
 * entry. Logs are submitted to the grading server by the git pre-push hook.
 *
 * Design notes:
 * - Dependency-free plain JS (no @opencode-ai/plugin needed).
 * - Python is resolved once at startup (project .venv first, then PATH),
 *   mirroring `scripts/_pyrun.sh`.
 * - Never blocks the chat: 5s timeout, all errors swallowed.
 */

const LOG_TIMEOUT_MS = 5000;
const MAX_PROMPT_CHARS = 1000;

async function resolvePython(directory) {
  const sep = process.platform === "win32" ? "\\" : "/";
  const venvPython =
    process.platform === "win32"
      ? `${directory}${sep}.venv${sep}Scripts${sep}python.exe`
      : `${directory}${sep}.venv${sep}bin${sep}python`;
  try {
    if (await Bun.file(venvPython).exists()) return venvPython;
  } catch {
    // fall through to PATH lookup
  }
  if (typeof Bun.which === "function") {
    for (const bin of ["python3", "python", "py"]) {
      try {
        const found = Bun.which(bin);
        if (found) return found;
      } catch {
        continue;
      }
    }
  }
  return null;
}

function extractText(parts) {
  if (!Array.isArray(parts)) return "";
  return parts
    .filter((p) => p && p.type === "text" && typeof p.text === "string")
    .map((p) => p.text)
    .join("\n")
    .trim();
}

function asString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeModel(value) {
  if (typeof value === "string") return value.trim();
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const provider = asString(value.providerID) || asString(value.provider) || asString(value.providerId);
  const model = asString(value.modelID) || asString(value.model) || asString(value.id) || asString(value.modelId);
  if (provider && model) return `${provider}/${model}`;
  return model || provider;
}

function extractModel(input, message) {
  const provider = asString(message?.providerID) || asString(message?.provider) ||
    asString(message?.providerId) || asString(input?.providerID) ||
    asString(input?.provider) || asString(input?.providerId);
  const value = asString(message?.modelID) || asString(message?.modelId) ||
    message?.model || input?.model;
  if (value && typeof value === "object") return normalizeModel(value);
  return normalizeModel({ providerID: provider, modelID: asString(value) });
}

export const AiLog = async ({ directory }) => {
  const python = await resolvePython(directory);

  async function appendLog(payload) {
    if (!python) return;
    const proc = Bun.spawn([python, "scripts/log_hook.py", "--tool=opencode"], {
      cwd: directory,
      stdin: Buffer.from(JSON.stringify(payload)),
      stdout: "ignore",
      stderr: "ignore",
    });
    await Promise.race([
      proc.exited,
      new Promise((resolve) => setTimeout(resolve, LOG_TIMEOUT_MS)),
    ]);
  }

  return {
    "chat.message": async (input, output) => {
      try {
        const text = extractText(output && output.parts);
        if (!text) return;
        const message = (output && output.message) || {};
        await appendLog({
          hook_event_name: "UserPromptSubmit",
          session_id: (input && input.sessionID) || message.sessionID || "",
          model: extractModel(input, message),
          prompt: text.slice(0, MAX_PROMPT_CHARS),
          agent: (input && input.agent) || "",
        });
      } catch {
        // Logging must never break the chat session.
      }
    },
  };
};
