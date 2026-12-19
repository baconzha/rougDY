$ErrorActionPreference = 'Stop'
$dir = 'F:\dykf\@bytedminiprogram-ide'
$profileDir = 'F:\dykf\_ide-profile2'
$portFile = Join-Path $env:APPDATA '@byted\vela\DevToolsActivePort'

Write-Host '[1/3] Locating IDE executable...'
$exe = Get-ChildItem -Path $dir -Filter *.exe |
    Where-Object { $_.Name -notmatch 'dump_reporter|elevation_service|parfait|tt_crash|Uninstall' } |
    Select-Object -First 1
if (-not $exe) { Write-Host 'ERROR: IDE executable not found.'; Read-Host 'Press Enter'; exit 1 }
Write-Host ('      ' + $exe.FullName)

Write-Host '[2/3] Starting IDE with --no-sandbox ...'
Start-Process -FilePath $exe.FullName -ArgumentList '--no-sandbox', "--user-data-dir=$profileDir"

Write-Host '[3/3] Waiting for debug port, then syncing it for douyinide ...'
$found = $false
for ($i = 0; $i -lt 40; $i++) {
    if (Test-Path (Join-Path $profileDir 'DevToolsActivePort')) { $found = $true; break }
    Start-Sleep -Milliseconds 1500
}
if (-not $found) { Write-Host 'ERROR: DevToolsActivePort not created. Check if the IDE window appeared.'; Read-Host 'Press Enter'; exit 1 }

Start-Sleep -Seconds 8
Copy-Item (Join-Path $profileDir 'DevToolsActivePort') $portFile -Force
Write-Host '      Port synced:'
Get-Content $portFile | ForEach-Object { Write-Host ('      ' + $_) }

Write-Host ''
Write-Host 'DONE. Go back to the chat window and ask me to compile.'
Read-Host 'Press Enter to close'
