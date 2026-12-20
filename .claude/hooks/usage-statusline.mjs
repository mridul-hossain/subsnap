// Project statusLine: snapshots rate_limits for the usage guard, then renders the user's global statusline
// (from ~/.claude/settings.json) so their normal display is unchanged, prefixed with the usage numbers.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { THRESHOLD } from './usage-lib.mjs';

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let prefix = '';
  try {
    const input = JSON.parse(raw || '{}');
    const rl = input.rate_limits;
    if (rl) {
      mkdirSync(join(root, '.claude/state'), { recursive: true });
      writeFileSync(
        join(root, '.claude/state/usage.json'),
        JSON.stringify({ capturedAt: new Date().toISOString(), rateLimits: rl }, null, 2),
      );
      const fmt = (w) => (w?.used_percentage == null ? '–' : `${Math.round(w.used_percentage)}%`);
      const hot = [rl.five_hour, rl.seven_day].some((w) => Number(w?.used_percentage) >= THRESHOLD);
      prefix = `${hot ? '⛔' : '⏱'} 5h ${fmt(rl.five_hour)} · wk ${fmt(rl.seven_day)} │ `;
    }
  } catch {
    // never break the statusline
  }
  let rest = '';
  try {
    const cmd = JSON.parse(readFileSync(join(homedir(), '.claude/settings.json'), 'utf8'))
      ?.statusLine?.command;
    if (cmd)
      rest =
        spawnSync(cmd, { input: raw, shell: true, encoding: 'utf8', timeout: 4000 }).stdout ?? '';
  } catch {
    // global statusline missing or failed
  }
  process.stdout.write(prefix + (rest.trim() || 'SubSnap'));
});
