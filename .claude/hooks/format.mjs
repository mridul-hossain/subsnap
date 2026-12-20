// PostToolUse hook: prettier-format the file Claude just edited. Never blocks Claude on a formatting failure.
import { execFileSync } from 'node:child_process';

let input = '';
process.stdin.on('data', (chunk) => (input += chunk));
process.stdin.on('end', () => {
  try {
    const file = JSON.parse(input)?.tool_input?.file_path;
    if (file)
      execFileSync('npx', ['prettier', '--write', '--ignore-unknown', file], {
        stdio: 'ignore',
        shell: true,
      });
  } catch {
    // never block Claude on a formatting failure
  }
});
