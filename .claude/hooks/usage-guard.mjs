// PreToolUse hook: blocks feature work once the 5-hour or weekly usage hits the threshold (default 80%).
// Fails open: a guard bug must never stop development, so any error just allows the call.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decide } from './usage-lib.mjs';

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  try {
    const event = JSON.parse(raw || '{}');
    let state = null;
    try {
      state = JSON.parse(readFileSync(join(root, '.claude/state/usage.json'), 'utf8'));
    } catch {
      return; // no snapshot yet: nothing to enforce
    }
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
