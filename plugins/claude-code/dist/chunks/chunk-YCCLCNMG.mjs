import { createRequire as __pwCreateRequire } from "node:module";
const require = __pwCreateRequire(import.meta.url);
import {
  WAKE_PROMPT
} from "./chunk-JQBGP4IW.mjs";

// packages/client/src/hook-dialect.ts
var HOOK_DIALECTS = ["claude", "gemini", "cursor"];
var CLAUDE_EVENTS = {
  "session-start": "SessionStart",
  "user-prompt-submit": "UserPromptSubmit",
  "post-tool-use": "PostToolUse",
  stop: "Stop"
};
var GEMINI_EVENTS = {
  "session-start": "SessionStart",
  "user-prompt-submit": "BeforeAgent",
  "post-tool-use": "AfterTool",
  stop: "AfterAgent"
};
var fromSubagent = (raw) => typeof raw.agent_id === "string" && raw.agent_id !== "";
var nonEmpty = (out) => Object.keys(out).length > 0 ? out : null;
var text = (v) => typeof v === "string" ? v : void 0;
function claudeLike(names) {
  return (event, o) => {
    if (!o) return null;
    const out = {};
    if (o.warning) out.systemMessage = o.warning;
    if (o.context !== void 0) out.hookSpecificOutput = { hookEventName: names[event], additionalContext: o.context };
    if (o.blockReason !== void 0) {
      out.decision = "block";
      out.reason = o.blockReason;
    } else if (o.wake) {
      out.decision = "block";
      out.reason = WAKE_PROMPT;
    }
    return nonEmpty(out);
  };
}
var claude = {
  name: "claude",
  input: (raw) => raw,
  canShow: () => true,
  wakeText: false,
  warns: true,
  output: claudeLike(CLAUDE_EVENTS)
};
var gemini = {
  name: "gemini",
  input: (raw) => raw,
  canShow: () => true,
  wakeText: true,
  warns: true,
  output: claudeLike(GEMINI_EVENTS)
};
var cursor = {
  name: "cursor",
  input: (raw) => {
    const roots = raw.workspace_roots;
    const root = Array.isArray(roots) && typeof roots[0] === "string" && roots[0] !== "" ? roots[0] : void 0;
    const input = {};
    const session = text(raw.conversation_id);
    const cwd = root ?? text(raw.cwd);
    const prompt = text(raw.prompt);
    if (session !== void 0) input.session_id = session;
    if (cwd !== void 0) input.cwd = cwd;
    if (prompt !== void 0) input.prompt = prompt;
    return input;
  },
  canShow: (event) => event !== "user-prompt-submit",
  wakeText: true,
  warns: false,
  output: (event, o) => {
    if (event === "user-prompt-submit") return { continue: true };
    if (!o) return null;
    if (event === "stop") return o.wake ? { followup_message: WAKE_PROMPT } : null;
    return o.context !== void 0 ? { additional_context: o.context } : null;
  }
};
var DIALECTS = { claude, gemini, cursor };
function hookDialect(env) {
  const name = env.PAIRWIRE_HOOK_DIALECT?.trim() ?? "";
  return HOOK_DIALECTS.includes(name) ? DIALECTS[name] : claude;
}

export {
  fromSubagent,
  hookDialect
};
