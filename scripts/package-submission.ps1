$ErrorActionPreference = 'Stop'
$Repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Parent = Split-Path $Repo -Parent
$Stage = Join-Path $Parent '.fleetwise-package-stage'
$Zip = Join-Path $Parent 'fleetwise-submission.zip'

if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
if (Test-Path $Zip) { Remove-Item $Zip -Force }

New-Item -ItemType Directory -Path $Stage | Out-Null
$Destination = Join-Path $Stage 'fleetwise'
New-Item -ItemType Directory -Path $Destination | Out-Null

$excludedDirectories = @('node_modules', 'dist', 'coverage', '.vite')
$excludedFiles = @('.DS_Store', 'fleetwise-submission.zip')

Get-ChildItem -LiteralPath $Repo -Force | ForEach-Object {
  if ($excludedDirectories -contains $_.Name) { return }
  if ($excludedFiles -contains $_.Name) { return }
  Copy-Item -LiteralPath $_.FullName -Destination $Destination -Recurse -Force
}

$forbidden = Get-ChildItem -LiteralPath $Destination -Recurse -Force |
  Where-Object { $_.FullName -match '[\\/](node_modules|dist|coverage|\.vite)([\\/]|$)' }
if ($forbidden) { throw 'Generated content entered the package stage.' }
if (-not (Test-Path (Join-Path $Destination '.git'))) { throw 'Git history is missing from package stage.' }

Compress-Archive -Path $Destination -DestinationPath $Zip -CompressionLevel Optimal
Remove-Item $Stage -Recurse -Force

$Size = [Math]::Round((Get-Item $Zip).Length / 1MB, 2)
Write-Host "Created $Zip ($Size MB), including .git and excluding dependencies/build output."
