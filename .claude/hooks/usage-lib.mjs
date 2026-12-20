// Pure logic for the usage guard. No I/O here so it can be unit-tested (scripts/agent/usage-lib.test.mjs).
// Claude Code's statusline input carries rate_limits.{five_hour,seven_day}.{used_percentage,resets_at}.
// Within one window, usage only grows until it resets, so an old snapshot is a lower bound: still safe to act on.

export const THRESHOLD = Number(process.env.SUBSNAP_USAGE_THRESHOLD ?? 80);

/** resets_at may arrive as epoch seconds, epoch ms or an ISO string; normalise to epoch ms. */
export const toMs = (v) => {
  if (v == null) return null;
  if (typeof v === 'number') return v < 1e12 ? v * 1000 : v;
  const n = Number(v);
  if (!Number.isNaN(n)) return toMs(n);
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
};

/** The window that blocks work: at/over threshold and not yet reset. If several, the one resetting last. */
export const bindingWindow = (rateLimits, threshold, nowMs) => {
  let best = null;
  for (const [name, w] of Object.entries(rateLimits ?? {})) {
    const pct = Number(w?.used_percentage);
    const resetsAt = toMs(w?.resets_at);
    if (!Number.isFinite(pct) || pct < threshold) continue;
    if (resetsAt != null && resetsAt <= nowMs) continue; // already reset
    if (!best || (resetsAt ?? Infinity) > (best.resetsAt ?? Infinity))
      best = { name, pct, resetsAt };
  }
  return best;
};

/** A snapshot younger than this is reused instead of asking the usage endpoint again. */
export const FRESH_MS = 60_000;

export const isFresh = (state, nowMs) => {
  const at = Date.parse(state?.capturedAt ?? '');
  return Number.isFinite(at) && nowMs - at < FRESH_MS;
};

/** Maps the account usage endpoint ({five_hour: {utilization, resets_at}, ...}) to statusline-shaped rate limits. */
export const fromOauthUsage = (body) => {
  const out = {};
  for (const name of ['five_hour', 'seven_day']) {
    const w = body?.[name];
    if (Number.isFinite(w?.utilization))
      out[name] = { used_percentage: w.utilization, resets_at: w.resets_at };
  }
  return Object.keys(out).length ? out : null;
};

// While over the limit, only the work needed to hand off cleanly is allowed.
const HANDOFF_PATH = /(^|[\\/])(docs[\\/](handoff|devlog)[\\/]|CHANGELOG\.md$)/;
const HANDOFF_BASH =
  /^\s*(git\s+(status|diff|add|commit|stash|log|switch|checkout|push(?!.*--force))\b|node\s+["']?(\$CLAUDE_PROJECT_DIR\/)?scripts\/agent\/pause\.mjs)/;

export const isHandoffAction = (tool, input = {}) => {
  if (['Read', 'Glob', 'Grep', 'LS'].includes(tool)) return true;
  if (['Write', 'Edit', 'MultiEdit'].includes(tool))
    return HANDOFF_PATH.test(input.file_path ?? '');
  if (tool === 'Bash' || tool === 'PowerShell') return HANDOFF_BASH.test(input.command ?? '');
  return false;
};

export const describe = (w) => {
  const when = w.resetsAt ? new Date(w.resetsAt).toLocaleString() : 'unknown';
  const label =
    w.name === 'five_hour' ? '5-hour window' : w.name === 'seven_day' ? 'weekly limit' : w.name;
  return `${label} at ${Math.round(w.pct)}% (resets ${when})`;
};

/** PreToolUse decision. state = contents of .claude/state/usage.json (or null). */
export const decide = ({ state, tool, input, nowMs, threshold = THRESHOLD }) => {
  const w = bindingWindow(state?.rateLimits, threshold, nowMs);
  if (!w || isHandoffAction(tool, input)) return { action: 'allow' };
  return {
    action: 'deny',
    window: w,
    reason:
      `Usage guard: ${describe(w)} is at or over ${threshold}%. Stop feature work now. ` +
      'Hand off: (1) update docs/handoff/HANDOFF.md (status PAUSED, what is done, in progress, next steps, open questions), ' +
      '(2) add a docs/devlog entry, (3) commit the WIP on the current feature branch (never main), ' +
      '(4) run `node scripts/agent/pause.mjs` to schedule the automatic resume, then end your turn.',
  };
};
