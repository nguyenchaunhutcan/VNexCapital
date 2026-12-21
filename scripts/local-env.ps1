$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$localRoot = Join-Path $projectRoot '.local'
$toolsFile = Join-Path $localRoot 'tools.json'
if (-not (Test-Path -LiteralPath $toolsFile)) {
    throw 'Missing .local/tools.json. See HUONG_DAN_CHAY.md for the local setup.'
}
$localTools = Get-Content -LiteralPath $toolsFile -Raw | ConvertFrom-Json
$env:JAVA_HOME = $localTools.javaHome
$env:Path = "$($localTools.javaHome)\bin;$($localTools.mavenHome)\bin;$($localTools.postgresHome)\Library\bin;$env:Path"

