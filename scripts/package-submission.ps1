$ErrorActionPreference = 'Stop'
$Repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Parent = Split-Path $Repo -Parent
$Stage = Join-Path ([IO.Path]::GetTempPath()) ("fleetwise-package-" + [guid]::NewGuid().ToString('N'))
$Zip = Join-Path $Parent 'fleetwise-submission.zip'

if (Test-Path $Zip) { Remove-Item $Zip -Force }

New-Item -ItemType Directory -Path $Stage | Out-Null
$Destination = Join-Path $Stage 'fleetwise'
New-Item -ItemType Directory -Path $Destination | Out-Null

$excludedDirectories = @('node_modules', 'dist', 'coverage', '.vite', '.cache', 'playwright-report', 'test-results')
$excludedFiles = @('*.zip', '*.log', '*.pem', '*.key', '*.p12', '*.pfx', '*.p8', '.env', '.env.*', '.DS_Store')
try {
  & robocopy.exe $Repo $Destination /E /XJ /R:1 /W:1 /NFL /NDL /NJH /NJS /XD $excludedDirectories /XF $excludedFiles | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy failed with exit code $LASTEXITCODE" }

  $files = @(Get-ChildItem -LiteralPath $Destination -Force -Recurse -File)
  $expandedBytes = ($files | Measure-Object -Property Length -Sum).Sum
  if ($expandedBytes -gt 800MB) { throw 'Expanded archive would exceed 800 MB.' }
  if ($files | Where-Object { $_.Length -gt 100MB }) { throw 'A file in the archive would exceed 100 MB.' }
  if (-not (Test-Path (Join-Path $Destination '.git'))) { throw 'Git history is missing from package stage.' }
  if ($files | Where-Object { $_.FullName -match '[\\/](node_modules|dist|coverage|\.vite|\.cache|playwright-report|test-results)([\\/]|$)' }) {
    throw 'Generated content entered the package stage.'
  }
  if ($files | Where-Object { $_.Name -eq '.env' -or ($_.Name -like '.env.*' -and $_.Name -ne '.env.example') }) {
    throw 'An environment file entered the package stage.'
  }
  if ($files | Where-Object { $_.Extension -in @('.zip', '.log', '.pem', '.key', '.p12', '.pfx', '.p8') }) {
    throw 'An archive, log, or credential file entered the package stage.'
  }

  & tar.exe -a -c -f $Zip -C $Stage fleetwise
  if ($LASTEXITCODE -ne 0) { throw "tar failed with exit code $LASTEXITCODE" }
  $archiveBytes = (Get-Item $Zip).Length
  if ($archiveBytes -gt 200MB) { throw 'Archive would exceed 200 MB.' }

  $Size = [Math]::Round($archiveBytes / 1MB, 2)
  Write-Host "Created $Zip ($Size MB compressed; $([Math]::Round($expandedBytes / 1MB, 2)) MB expanded), including .git and excluding dependencies/build output."
} finally {
  for ($attempt = 1; (Test-Path $Stage) -and $attempt -le 5; $attempt++) {
    try {
      Remove-Item $Stage -Recurse -Force -ErrorAction Stop
    } catch {
      if ($attempt -eq 5) { throw }
      Start-Sleep -Milliseconds 500
    }
  }
}
