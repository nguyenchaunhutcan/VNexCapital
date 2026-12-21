$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/scripts/local-env.ps1"
foreach ($serviceName in @('frontend', 'backend')) {
    $processFile = Join-Path $localRoot "$serviceName-process.json"
    if (Test-Path -LiteralPath $processFile) {
        $savedProcess = Get-Content -LiteralPath $processFile -Raw | ConvertFrom-Json
        $runningProcess = Get-Process -Id $savedProcess.id -ErrorAction SilentlyContinue
        if ($runningProcess -and $runningProcess.StartTime.ToUniversalTime().ToString('o') -eq $savedProcess.started) {
            Stop-Process -Id $runningProcess.Id
            $runningProcess.WaitForExit(10000) | Out-Null
            Write-Host "Stopped $serviceName."
        }
        Remove-Item -LiteralPath $processFile
    }
}
& "$($localTools.postgresHome)/Library/bin/pg_ctl.exe" -D $localTools.postgresData status *> $null
if ($LASTEXITCODE -eq 0) {
    & "$($localTools.postgresHome)/Library/bin/pg_ctl.exe" -D $localTools.postgresData -m fast -w stop
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL did not stop successfully.' }
}

