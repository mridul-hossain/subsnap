// Run by the agent (or you) when the usage guard fires: records the pause and schedules the automatic resume
// as a one-time Windows scheduled task "SubSnap-Resume" a few minutes after the blocking window resets.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bindingWindow, describe, THRESHOLD } from '../../.claude/hooks/usage-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const stateDir = join(root, '.claude/state');
const GRACE_MS = 3 * 60 * 1000;
const FALLBACK_MS = 5 * 60 * 60 * 1000; // unknown reset time: try again in 5 hours

let state = null;
try {
  state = JSON.parse(readFileSync(join(stateDir, 'usage.json'), 'utf8'));
} catch {}
const now = Date.now();
const w = bindingWindow(state?.rateLimits, THRESHOLD, now);
const resumeAt = new Date((w?.resetsAt ?? now + FALLBACK_MS) + GRACE_MS);

mkdirSync(stateDir, { recursive: true });
writeFileSync(
  join(stateDir, 'paused.json'),
  JSON.stringify(
    {
      pausedAt: new Date(now).toISOString(),
      resumeAt: resumeAt.toISOString(),
      window: w?.name ?? null,
      pct: w?.pct ?? null,
    },
    null,
    2,
  ),
);

if (process.platform !== 'win32') {
  console.log(
    `Paused. Not on Windows: start the agent manually after ${resumeAt.toLocaleString()}.`,
  );
  process.exit(0);
}

const script = join(root, 'scripts/agent/resume.ps1');
// Register-ScheduledTask takes a DateTime, so no locale-dependent date strings are involved.
const ps = `
$a = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "${script}"'
$t = New-ScheduledTaskTrigger -Once -At ([DateTime]::Parse('${resumeAt.toISOString()}').ToLocalTime())
$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -WakeToRun -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'SubSnap-Resume' -Action $a -Trigger $t -Settings $s -Force | Out-Null
`;
try {
  execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { stdio: 'inherit' });
  console.log(
    `Paused (${w ? describe(w) : 'reset time unknown'}). Auto-resume scheduled for ${resumeAt.toLocaleString()}.`,
  );
} catch (e) {
  console.error(
    `Could not register the resume task: ${e.message}. Start the agent manually after ${resumeAt.toLocaleString()}.`,
  );
  process.exit(1);
}
