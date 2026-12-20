import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bindingWindow,
  decide,
  fromOauthUsage,
  isFresh,
  isHandoffAction,
  toMs,
} from '../../.claude/hooks/usage-lib.mjs';

const NOW = Date.parse('2026-12-19T20:00:00Z');
const inOneHour = Math.floor((NOW + 3600_000) / 1000); // epoch seconds, as the API sends
const state = (five, week, fiveReset = inOneHour, weekReset = inOneHour + 86400 * 3) => ({
  rateLimits: {
    five_hour: { used_percentage: five, resets_at: fiveReset },
    seven_day: { used_percentage: week, resets_at: weekReset },
  },
});

test('toMs handles seconds, ms and ISO', () => {
  assert.equal(toMs(1766174400), 1766174400000);
  assert.equal(toMs(1766174400000), 1766174400000);
  assert.equal(toMs('2026-12-19T20:00:00Z'), NOW);
  assert.equal(toMs(null), null);
});

test('below threshold allows everything', () => {
  assert.equal(
    decide({ state: state(79, 50), tool: 'Bash', input: { command: 'npm test' }, nowMs: NOW })
      .action,
    'allow',
  );
});

test('at 80% on the 5-hour window denies feature work', () => {
  const d = decide({
    state: state(80, 10),
    tool: 'Edit',
    input: { file_path: 'src/app/index.tsx' },
    nowMs: NOW,
  });
  assert.equal(d.action, 'deny');
  assert.match(d.reason, /HANDOFF\.md/);
});

test('weekly limit also blocks, and wins when it resets later', () => {
  const w = bindingWindow(state(85, 90).rateLimits, 80, NOW);
  assert.equal(w.name, 'seven_day');
});

test('a window that already reset does not block', () => {
  const past = Math.floor((NOW - 60_000) / 1000);
  assert.equal(
    decide({ state: state(95, 10, past), tool: 'Bash', input: { command: 'npm test' }, nowMs: NOW })
      .action,
    'allow',
  );
});

test('handoff actions stay allowed while over the limit', () => {
  for (const [tool, input] of [
    ['Write', { file_path: 'D:\\Projects\\subsnap\\docs\\handoff\\HANDOFF.md' }],
    ['Edit', { file_path: 'docs/devlog/2026-12.md' }],
    ['Read', { file_path: 'src/app/index.tsx' }],
    ['Bash', { command: 'git commit -m "wip"' }],
    ['Bash', { command: 'git push -u origin feat/x' }],
    ['Bash', { command: 'node scripts/agent/pause.mjs' }],
  ]) {
    assert.equal(
      decide({ state: state(90, 10), tool, input, nowMs: NOW }).action,
      'allow',
      `${tool} ${JSON.stringify(input)}`,
    );
  }
});

test('force push and other tools are still denied', () => {
  assert.equal(isHandoffAction('Bash', { command: 'git push --force' }), false);
  assert.equal(isHandoffAction('Bash', { command: 'npx expo install foo' }), false);
  assert.equal(isHandoffAction('Write', { file_path: 'src/domain/x.ts' }), false);
  assert.equal(isHandoffAction('Agent', {}), false);
});

test('no snapshot means no enforcement', () => {
  assert.equal(
    decide({ state: null, tool: 'Bash', input: { command: 'x' }, nowMs: NOW }).action,
    'allow',
  );
});

test('fromOauthUsage maps utilization to used_percentage and ignores other keys', () => {
  const rl = fromOauthUsage({
    five_hour: { utilization: 81, resets_at: '2026-12-19T21:00:00+00:00' },
    seven_day: { utilization: 27, resets_at: '2026-12-26T03:00:00+00:00' },
    extra_usage: { utilization: null },
    limits: {},
  });
  assert.deepEqual(rl, {
    five_hour: { used_percentage: 81, resets_at: '2026-12-19T21:00:00+00:00' },
    seven_day: { used_percentage: 27, resets_at: '2026-12-26T03:00:00+00:00' },
  });
  assert.equal(
    decide({ state: { rateLimits: rl }, tool: 'Edit', input: {}, nowMs: NOW }).action,
    'deny',
  );
});

test('fromOauthUsage returns null for an unusable body', () => {
  assert.equal(fromOauthUsage(null), null);
  assert.equal(fromOauthUsage({ five_hour: { utilization: null } }), null);
});

test('isFresh accepts a recent snapshot and rejects old or missing ones', () => {
  const at = (msAgo) => ({ capturedAt: new Date(NOW - msAgo).toISOString() });
  assert.equal(isFresh(at(30_000), NOW), true);
  assert.equal(isFresh(at(120_000), NOW), false);
  assert.equal(isFresh(null, NOW), false);
  assert.equal(isFresh({}, NOW), false);
});
