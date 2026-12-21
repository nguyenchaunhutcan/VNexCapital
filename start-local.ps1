# Start the development environment installed on this computer.
# Vite reloads frontend changes. Restart this script after changing Java code.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/scripts/local-env.ps1"

$pgBin = Join-Path $localTools.postgresHome 'Library/bin'
& "$pgBin/pg_ctl.exe" -D $localTools.postgresData status *> $null
if ($LASTEXITCODE -ne 0) {
    $postgresLog = Join-Path (Split-Path $localTools.postgresData -Parent) 'postgres.log'
    $postgresStart = Start-Process -FilePath "$pgBin/pg_ctl.exe" -ArgumentList @('-D', ('"{0}"' -f $localTools.postgresData), '-l', ('"{0}"' -f $postgresLog), '-o', '"-h 127.0.0.1 -p 5432"', '-w', 'start') -WindowStyle Hidden -PassThru -RedirectStandardOutput "$localRoot/postgres-start.log" -RedirectStandardError "$localRoot/postgres-start-error.log"
    if (-not $postgresStart.WaitForExit(30000)) { throw "PostgreSQL start timed out. Check $postgresLog." }
    & "$pgBin/pg_ctl.exe" -D $localTools.postgresData status *> $null
    if ($LASTEXITCODE -ne 0) { throw "PostgreSQL failed to start. Check $postgresLog and .local/postgres-start-error.log." }
}

if (-not (Test-NetConnection 127.0.0.1 -Port 8080 -InformationLevel Quiet -WarningAction SilentlyContinue)) {
    Push-Location "$projectRoot/backend"
    try {
        & "$($localTools.mavenHome)/bin/mvn.cmd" -B -ntp package -DskipTests
        if ($LASTEXITCODE -ne 0) { throw 'Backend build failed.' }
    } finally { Pop-Location }
    # Keep the launcher argument relative: Java on Windows can misdecode accented paths.
    $backendProcess = Start-Process -FilePath "$env:JAVA_HOME/bin/java.exe" -ArgumentList @('-jar', 'target/equifolio-backend-1.0.0-SNAPSHOT.jar') -WorkingDirectory "$projectRoot/backend" -WindowStyle Hidden -PassThru -RedirectStandardOutput "$localRoot/backend.log" -RedirectStandardError "$localRoot/backend-error.log"
    @{ id = $backendProcess.Id; started = $backendProcess.StartTime.ToUniversalTime().ToString('o') } | ConvertTo-Json | Set-Content "$localRoot/backend-process.json"
    $backendReady = $false
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        Start-Sleep -Seconds 1
        $backendProcess.Refresh()
        if ($backendProcess.HasExited) { throw 'Backend exited. Check .local/backend.log and .local/backend-error.log.' }
        if (Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue) { $backendReady = $true; break }
    }
    if (-not $backendReady) { throw 'Backend did not start within 60 seconds. Check .local/backend.log.' }
} else {
    Write-Host 'Port 8080 is already in use; no additional backend was started.'
}

if (-not (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue)) {
    $vitePath = Join-Path $projectRoot 'frontend/node_modules/vite/bin/vite.js'
    if (-not (Test-Path -LiteralPath $vitePath)) { throw 'Run npm ci in frontend first.' }
    $frontendProcess = Start-Process -FilePath $localTools.node -ArgumentList @(('"{0}"' -f $vitePath), '--host', '127.0.0.1', '--strictPort') -WorkingDirectory "$projectRoot/frontend" -WindowStyle Hidden -PassThru -RedirectStandardOutput "$localRoot/frontend.log" -RedirectStandardError "$localRoot/frontend-error.log"
    @{ id = $frontendProcess.Id; started = $frontendProcess.StartTime.ToUniversalTime().ToString('o') } | ConvertTo-Json | Set-Content "$localRoot/frontend-process.json"
    Start-Sleep -Seconds 2
    $frontendProcess.Refresh()
    if ($frontendProcess.HasExited) { throw 'Frontend exited. Check .local/frontend-error.log.' }
} else {
    Write-Host 'Port 5173 is already in use; no additional frontend was started.'
}
Write-Host 'Frontend: http://127.0.0.1:5173'
Write-Host 'Backend:  http://localhost:8080'
Write-Host 'Logs:     .local/'

