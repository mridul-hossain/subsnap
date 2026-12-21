# Started by the "SubSnap-Resume" scheduled task (see pause.mjs). Opens an interactive agent session in
# Windows Terminal that picks up from docs/handoff/HANDOFF.md, named by sprint, and opens the project in VS Code.
# Interactive (not -p) so the statusline keeps feeding the usage guard and you can watch or take over.
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$paused = Join-Path $root '.claude\state\paused.json'
$log = Join-Path $root '.claude\state\resume.log'

if (-not (Test-Path $paused)) { Add-Content $log "$(Get-Date -Format o) no pause marker, nothing to do"; exit 0 }
$p = Get-Content $paused -Raw | ConvertFrom-Json
if ((Get-Date) -lt ([DateTime]::Parse($p.resumeAt))) { Add-Content $log "$(Get-Date -Format o) too early (resumeAt $($p.resumeAt))"; exit 0 }

Remove-Item $paused
$prompt = 'Auto-resume after a usage-limit pause. Read CLAUDE.md and docs/handoff/HANDOFF.md, set the handoff status to ACTIVE, add a docs/devlog entry for the resume, then continue with the next steps listed there. Obey the usage guard if it fires again.'
$claude = (Get-Command claude -ErrorAction SilentlyContinue).Source
if (-not $claude) { $claude = Join-Path $env:USERPROFILE '.local\bin\claude.exe' }

# Title the conversation by sprint so it is easy to find in the VS Code history (same local store as the CLI).
$handoff = Get-Content (Join-Path $root 'docs\handoff\HANDOFF.md') -Raw
$sprint = if ($handoff -match '\*\*Sprint:\*\*\s*(\d+)') { $Matches[1] } else { '?' }
$dot = [char]0x00B7  # middle dot; PowerShell 5.1 reads BOM-less scripts as ANSI, so no literal non-ASCII here
$name = "SubSnap $dot Sprint $sprint $dot Auto-resume $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
$sessionId = [guid]::NewGuid().ToString()
$claudeArgs = @('--session-id', $sessionId, '--name', "`"$name`"", '--permission-mode', 'acceptEdits', "`"$prompt`"")

if (Get-Command wt.exe -ErrorAction SilentlyContinue) {
  Start-Process wt.exe -ArgumentList (@('-d', "`"$root`"", "`"$claude`"") + $claudeArgs)
} else {
  Start-Process powershell.exe -WorkingDirectory $root -ArgumentList @('-NoExit', '-Command', "& `"$claude`" $($claudeArgs -join ' ')")
}

# Open the project in VS Code too. The run keeps going unattended in the terminal; open the conversation in VS Code
# (link below, or Past Conversations) once it has finished or paused, so two processes never write one session.
$code = (Get-Command code.cmd -ErrorAction SilentlyContinue).Source
if ($code) { Start-Process $code -ArgumentList "`"$root`"" -WindowStyle Hidden }
Add-Content $log "$(Get-Date -Format o) resumed agent session '$name' -> vscode://anthropic.claude-code/open?session=$sessionId"
Unregister-ScheduledTask -TaskName 'SubSnap-Resume' -Confirm:$false -ErrorAction SilentlyContinue
