// PreToolUse hook: blocks feature work once the 5-hour or weekly usage hits the threshold (default 80%).
// Usage comes from the statusline snapshot (terminal CLI). Where no statusline runs (the VS Code extension), a stale
// or missing snapshot is refreshed from the account usage endpoint, using the local Claude login token. The token
// is only sent to api.anthropic.com and is never printed, logged or written anywhere.
// Fails open: a guard bug must never stop development, so any error just allows the call.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { decide, fromOauthUsage, isFresh } from './usage-lib.mjs';

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const snapshotPath = join(root, '.claude/state/usage.json');

const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
};

const refresh = async () => {
  const token = readJson(join(homedir(), '.claude/.credentials.json'))?.claudeAiOauth?.accessToken;
  if (!token) return null;
  const res = await fetch('https://api.anthropic.com/api/oauth/usage', {
    headers: { Authorization: `Bearer ${token}`, 'anthropic-beta': 'oauth-2025-04-20' },
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) return null;
  const rateLimits = fromOauthUsage(await res.json());
  if (!rateLimits) return null;
  const state = { capturedAt: new Date().toISOString(), source: 'usage-endpoint', rateLimits };
  mkdirSync(join(root, '.claude/state'), { recursive: true });
  writeFileSync(snapshotPath, JSON.stringify(state, null, 2));
  return state;
};

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', async () => {
  try {
    const event = JSON.parse(raw || '{}');
    let state = readJson(snapshotPath);
    if (!isFresh(state, Date.now())) state = (await refresh().catch(() => null)) ?? state;
    if (!state) return; // no usage data at all: nothing to enforce
    const d = decide({ state, tool: event.tool_name, input: event.tool_input, nowMs: Date.now() });
    if (d.action === 'deny') {
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason: d.reason,
          },
        }),
      );
    }
  } catch {
    // fail open
  }
});
