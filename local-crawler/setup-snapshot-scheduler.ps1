$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$taskName = "Gugujik Snapshot Capture"
$action = "cmd.exe /c cd /d `"$repoRoot`" && node local-crawler\capture-snapshots.js"

schtasks /Create /TN $taskName /TR $action /SC DAILY /ST 23:30 /F | Out-Host

Write-Host "스냅샷 캡처 작업 스케줄러 등록 완료: $taskName"
Write-Host "매일 23:30에 그날 쌓인 snapshot_requests 대기열을 한 번에 처리합니다."
