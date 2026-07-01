# Windows 작업 스케줄러 등록: 매일 09:00 KST 로컬 크롤러 실행
# 관리자 권한으로 실행: 우클릭 → "PowerShell로 실행"

$TaskName = "GugujikLocalCrawler"
$ScriptPath = "C:\Users\dbtlg\gugujik-jobs\local-crawler\crawl.js"
$LogPath = "C:\Users\dbtlg\gugujik-jobs\local-crawler\crawl.log"

# node.exe 경로 확인
$NodePath = (Get-Command node -ErrorAction SilentlyContinue)?.Source
if (-not $NodePath) {
    Write-Error "node.js를 찾을 수 없습니다. node.js를 먼저 설치하세요."
    exit 1
}
Write-Host "Node.js 경로: $NodePath"

# 기존 작업 제거 후 재등록
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue

$Action = New-ScheduledTaskAction `
    -Execute $NodePath `
    -Argument $ScriptPath `
    -WorkingDirectory "C:\Users\dbtlg\gugujik-jobs\local-crawler"

# 매일 09:00 KST 실행
$Trigger = New-ScheduledTaskTrigger -Daily -At "09:00AM"

$Settings = New-ScheduledTaskSettingsSet `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 10) `
    -StartWhenAvailable `
    -RunOnlyIfNetworkAvailable

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $Action `
    -Trigger $Trigger `
    -Settings $Settings `
    -Description "구직 도우미 - 매일 오전 9시 네이버 채용공고 수집" `
    -RunLevel Highest

Write-Host "`n작업 등록 완료!" -ForegroundColor Green
Write-Host "작업 이름: $TaskName"
Write-Host "실행 시간: 매일 09:00 KST"
Write-Host "`n즉시 테스트 실행:"
Write-Host "  Start-ScheduledTask -TaskName '$TaskName'"
