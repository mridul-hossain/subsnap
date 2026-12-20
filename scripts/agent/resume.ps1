# Started by the "SubSnap-Resume" scheduled task (see pause.mjs). Opens an interactive agent session in
# Windows Terminal that picks up from docs/handoff/HANDOFF.md. Interactive (not -p) so the statusline keeps
# feeding the usage guard and you can watch or take over.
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

if (Get-Command wt.exe -ErrorAction SilentlyContinue) {
  Start-Process wt.exe -ArgumentList @('-d', "`"$root`"", "`"$claude`"", '--permission-mode', 'acceptEdits', "`"$prompt`"")
} else {
  Start-Process powershell.exe -WorkingDirectory $root -ArgumentList @('-NoExit', '-Command', "& `"$claude`" --permission-mode acceptEdits `"$prompt`"")
}
Add-Content $log "$(Get-Date -Format o) resumed agent session"
Unregister-ScheduledTask -TaskName 'SubSnap-Resume' -Confirm:$false -ErrorAction SilentlyContinue
